"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resignJob = exports.applyJob = void 0;
exports.evaluateLazyDismissal = evaluateLazyDismissal;
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const firebase_1 = require("../helpers/firebase");
const phase2_1 = require("../helpers/phase2");
const location_1 = require("../helpers/location");
const JOB_ID_TO_LOCATION_ID = {
    kasir_minimarket: 'minimarket',
    pedagang_pasar: 'pasar',
    kurir: 'pos_kurir',
    ojek_online: 'pangkalan_ojek',
    sopir_angkot: 'terminal_angkot',
    sopir_logistik: 'pasar_grosir',
    polisi: 'polsek',
    agen_properti: 'kantor_agen',
    buruh_pabrik: 'factory_rancaekek',
    guru_honorer: 'school_bandung',
    staf_gedung_sate: 'gedung_sate',
    barista_braga: 'koridor_braga',
    operator_gudang_rancaekek: 'gudang_ekspedisi_rancaekek',
    kasir_dangdeur: 'ruko_dangdeur',
    mekanik_nagreg: 'bengkel_nagreg',
    pemandu_wisata_nagreg: 'kios_oleh_oleh_nagreg',
};
/**
 * Cek pemecatan secara lazy berdasarkan jarak waktu sejak shift terakhir / diterima kerja.
 */
function evaluateLazyDismissal(tx, firestore, uid, charData, nowMs) {
    const currentJob = charData.currentJob;
    if (!currentJob)
        return { fired: false, missedShifts: 0 };
    const lastWorkMs = Number(currentJob.lastShiftAtMs || currentJob.hiredAtMs || nowMs);
    const elapsed = Math.max(0, nowMs - lastWorkMs);
    const missed = Math.floor(elapsed / phase2_1.economyConfig.expectedShiftIntervalMs);
    if (missed >= phase2_1.economyConfig.maxMissedShiftsBeforeFiring) {
        tx.update(firestore.collection('characters').doc(uid), {
            currentJob: null,
            activeShift: null,
            updatedAt: firestore_1.Timestamp.fromMillis(nowMs),
        });
        if (currentJob.employmentId) {
            tx.update(firestore.collection('characters').doc(uid).collection('employments').doc(String(currentJob.employmentId)), {
                status: 'fired',
                endedAtMs: nowMs,
                reason: `Bolos kerja ${missed} periode berturut-turut`,
            });
        }
        return { fired: true, missedShifts: missed };
    }
    return { fired: false, missedShifts: missed };
}
exports.applyJob = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    }
    const uid = request.auth.uid;
    const data = request.data;
    const jobId = typeof data?.jobId === 'string' ? data.jobId.trim() : '';
    const job = phase2_1.jobsConfig.jobs.find((j) => j.id === jobId);
    if (!job) {
        throw new https_1.HttpsError('invalid-argument', 'Lowongan pekerjaan tidak ditemukan.');
    }
    const charRef = firebase_1.db.collection('characters').doc(uid);
    const charPre = await charRef.get();
    if (!charPre.exists) {
        throw new https_1.HttpsError('not-found', 'Karakter belum dibuat.');
    }
    const charPreData = charPre.data();
    const currentZonePre = String(charPreData.currentZone || 'cicalengka');
    if (currentZonePre !== job.zone) {
        throw new https_1.HttpsError('failed-precondition', `Lowongan ini berada di zona ${job.zone.toUpperCase()}. Naik kereta dari Stasiun dulu.`);
    }
    const mappedLocId = JOB_ID_TO_LOCATION_ID[jobId];
    const dynJobTargets = mappedLocId
        ? []
        : [
            {
                id: jobId,
                label: job.location.label,
                zone: job.zone,
                x: job.location.x,
                z: job.location.z,
            },
        ];
    await (0, location_1.assertNearLocation)(firebase_1.rtdb, uid, charPreData, mappedLocId ? [mappedLocId] : [], 0, dynJobTargets, `Datangi ${job.location.label} terlebih dahulu untuk melamar pekerjaan ini.`);
    const nowMs = Date.now();
    const now = firestore_1.Timestamp.fromMillis(nowMs);
    const ownedVehPre = await firebase_1.db.collection('vehicles').where('ownerId', '==', uid).limit(6).get();
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const charDoc = await tx.get(charRef);
        if (!charDoc.exists) {
            throw new https_1.HttpsError('not-found', 'Karakter belum dibuat.');
        }
        const vehDocs = await Promise.all(ownedVehPre.docs.map((d) => tx.get(d.ref)));
        const vehiclesList = vehDocs
            .filter((d) => d.exists)
            .map((d) => ({ id: d.id, ...d.data() }));
        const charData = charDoc.data();
        const dismissal = evaluateLazyDismissal(tx, firebase_1.db, uid, charData, nowMs);
        const effectiveJob = dismissal.fired ? null : charData.currentJob;
        if (effectiveJob) {
            throw new https_1.HttpsError('failed-precondition', `Kamu masih bekerja sebagai ${String(effectiveJob.title)}. Resign dulu jika ingin pindah.`);
        }
        const nonVehElig = (0, phase2_1.evaluateJobNonVehicleEligibility)(job, charData, nowMs);
        if (!nonVehElig.eligible && nonVehElig.reason) {
            throw new https_1.HttpsError('failed-precondition', nonVehElig.reason);
        }
        const vehCheck = (0, phase2_1.evaluateVehicleForJobServer)(job.id, vehiclesList, charData.drivingVehicleId ? String(charData.drivingVehicleId) : null, charData, nowMs);
        if (vehCheck.requiresVehicle && vehCheck.errorReason) {
            throw new https_1.HttpsError('failed-precondition', vehCheck.errorReason);
        }
        const employmentId = `emp_${nowMs}`;
        const newJob = {
            employmentId,
            jobId: job.id,
            title: job.title,
            employer: job.employer,
            rankIndex: 0,
            rankTitle: job.ranks[0].title,
            totalWorkSeconds: 0,
            shiftsCompleted: 0,
            hiredAtMs: nowMs,
            lastShiftAtMs: nowMs,
            consecutivePoorShifts: 0,
        };
        tx.update(charRef, {
            currentJob: newJob,
            updatedAt: now,
        });
        tx.set(charRef.collection('employments').doc(employmentId), {
            uid,
            jobId: job.id,
            title: job.title,
            status: 'active',
            hiredAtMs: nowMs,
        });
        return { currentJob: newJob };
    });
    return { ok: true, ...result };
});
exports.resignJob = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    }
    const uid = request.auth.uid;
    const charRef = firebase_1.db.collection('characters').doc(uid);
    const nowMs = Date.now();
    await firebase_1.db.runTransaction(async (tx) => {
        const charDoc = await tx.get(charRef);
        if (!charDoc.exists) {
            throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
        }
        const charData = charDoc.data();
        if (!charData.currentJob) {
            throw new https_1.HttpsError('failed-precondition', 'Kamu sedang tidak terikat pekerjaan.');
        }
        if (charData.activeWorkSession?.status === 'working' || charData.activeShift) {
            throw new https_1.HttpsError('failed-precondition', 'Selesaikan shift aktif terlebih dahulu.');
        }
        const empId = charData.currentJob.employmentId;
        const curJobId = String(charData.currentJob.jobId || '');
        if (curJobId.startsWith('biz_')) {
            const bizId = curJobId.slice(4);
            const bizEmpRef = firebase_1.db.collection('businesses').doc(bizId).collection('employees').doc(`emp_${uid}`);
            const bizEmpDoc = await tx.get(bizEmpRef);
            if (bizEmpDoc.exists) {
                tx.update(bizEmpRef, { status: 'resigned' });
            }
        }
        tx.update(charRef, {
            currentJob: null,
            updatedAt: firestore_1.Timestamp.fromMillis(nowMs),
        });
        if (empId) {
            const empRef = charRef.collection('employments').doc(String(empId));
            const empSnap = await tx.get(empRef);
            if (empSnap.exists) {
                tx.update(empRef, {
                    status: 'resigned',
                    endedAtMs: nowMs,
                    reason: 'Mengundurkan diri',
                });
            }
        }
    });
    return { ok: true };
});
//# sourceMappingURL=jobs.js.map