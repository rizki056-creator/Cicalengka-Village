"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.claimWage = exports.clockOut = exports.submitWorkEvents = exports.getWorkState = exports.endBreak = exports.startBreak = exports.clockIn = void 0;
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const workSystem_json_1 = __importDefault(require("../config/workSystem.json"));
const business_1 = require("../helpers/business");
const firebase_1 = require("../helpers/firebase");
const housing_1 = require("../helpers/housing");
const ledger_1 = require("../helpers/ledger");
const location_1 = require("../helpers/location");
const market_1 = require("../helpers/market");
const phase2_1 = require("../helpers/phase2");
const stats_1 = require("../helpers/stats");
const vitals_1 = require("../helpers/vitals");
const ruteArmadaRuntime_1 = require("../helpers/ruteArmadaRuntime");
const workRuntime_1 = require("../helpers/workRuntime");
const jobs_1 = require("./jobs");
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
function sanitizeCoords(raw) {
    if (!raw || typeof raw !== 'object')
        return null;
    const obj = raw;
    if (typeof obj.x !== 'number' || typeof obj.z !== 'number')
        return null;
    if (!Number.isFinite(obj.x) || !Number.isFinite(obj.z))
        return null;
    return {
        x: obj.x,
        z: obj.z,
        interiorId: typeof obj.interiorId === 'string' ? obj.interiorId.slice(0, 80) : null,
    };
}
function buildActiveSessionSummary(s) {
    return {
        sessionId: s.sessionId,
        jobId: s.jobId,
        jobTitle: s.jobTitle,
        runtimeFamily: s.runtimeFamily,
        workplaceId: s.workplaceId,
        mode: s.mode,
        status: s.status,
        clockInAtMs: s.clockInAtMs,
        unitsDone: s.counters.unitsDone,
        seed: s.seed,
        ...(s.isTraining ? { isTraining: true } : {}),
    };
}
exports.clockIn = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    }
    const uid = request.auth.uid;
    const reqData = (request.data || {});
    const requestedVehicleId = typeof reqData.vehicleId === 'string' ? reqData.vehicleId.trim() : null;
    const isTraining = Boolean(reqData.isTraining);
    const charRef = firebase_1.db.collection('characters').doc(uid);
    const statsRef = firebase_1.db.collection('character_stats').doc(uid);
    const configRef = firebase_1.db.collection('config').doc('game');
    const sessionRef = firebase_1.db.collection('workSessions').doc(uid);
    const charPre = await charRef.get();
    if (!charPre.exists) {
        throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
    }
    const charPreData = charPre.data();
    const preJobId = String(charPreData.currentJob?.jobId || '');
    if (!preJobId) {
        throw new https_1.HttpsError('failed-precondition', 'Lamar pekerjaan terlebih dahulu.');
    }
    const preIsBiz = preJobId.startsWith('biz_');
    let preBizType = null;
    if (preIsBiz) {
        const preBizId = preJobId.slice(4);
        const bizPre = await firebase_1.db.collection('businesses').doc(preBizId).get();
        if (bizPre.exists) {
            const bDataPre = bizPre.data();
            preBizType = typeof bDataPre.type === 'string' ? bDataPre.type : null;
            const propIdPre = typeof bDataPre.propertyId === 'string' ? bDataPre.propertyId : '';
            const propPre = propIdPre ? await firebase_1.db.collection('properties').doc(propIdPre).get() : null;
            const bizZonePre = String(propPre?.data()?.zone || bDataPre.zone || 'cicalengka');
            if ((charPreData.currentZone || 'cicalengka') !== bizZonePre) {
                throw new https_1.HttpsError('failed-precondition', `Pekerjaan ini berada di zona ${bizZonePre.toUpperCase()}. Naik kereta atau jalan antar-kota dulu.`);
            }
            const bizTarget = (0, location_1.buildDynamicPropertyTarget)(preBizId, propPre?.exists ? propPre.data() : bDataPre, String(bDataPre.name || 'Lokasi Bisnis'));
            await (0, location_1.assertNearLocation)(firebase_1.rtdb, uid, charPreData, [], 0, [bizTarget], `Mendekatlah ke ${bizTarget.label}.`);
        }
    }
    else {
        const jobPre = phase2_1.jobsConfig.jobs.find((j) => j.id === preJobId);
        if (jobPre) {
            if ((charPreData.currentZone || 'cicalengka') !== jobPre.zone) {
                throw new https_1.HttpsError('failed-precondition', `Pekerjaan ini berada di zona ${jobPre.zone.toUpperCase()}. Naik kereta dari Stasiun dulu.`);
            }
            const mappedLocId = JOB_ID_TO_LOCATION_ID[preJobId];
            const dynTargets = mappedLocId
                ? []
                : [
                    {
                        id: preJobId,
                        label: jobPre.location.label,
                        zone: jobPre.zone,
                        x: jobPre.location.x,
                        z: jobPre.location.z,
                    },
                ];
            await (0, location_1.assertNearLocation)(firebase_1.rtdb, uid, charPreData, mappedLocId ? [mappedLocId] : [], 0, dynTargets, `Datangi ${jobPre.location.label} terlebih dahulu untuk absen masuk.`);
        }
    }
    const nowMs = Date.now();
    const now = firestore_1.Timestamp.fromMillis(nowMs);
    const ownedVehPre = await firebase_1.db.collection('vehicles').where('ownerId', '==', uid).limit(6).get();
    const jobConfigPre = (0, workRuntime_1.resolveJobWorkConfig)(preJobId, preBizType);
    const workplaceRef = firebase_1.db.collection('workplaces').doc(jobConfigPre.workplaceId);
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const [charDoc, statsDoc, configDoc, existingSessionDoc, workplaceDoc, ...vehDocs] = await Promise.all([
            tx.get(charRef),
            tx.get(statsRef),
            tx.get(configRef),
            tx.get(sessionRef),
            tx.get(workplaceRef),
            ...ownedVehPre.docs.map((d) => tx.get(d.ref)),
        ]);
        if (!charDoc.exists || !statsDoc.exists) {
            throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
        }
        const charData = charDoc.data();
        const statsData = statsDoc.data();
        if (charData.activeTrip && nowMs < Number(charData.activeTrip.arrivesAtMs || 0)) {
            throw new https_1.HttpsError('failed-precondition', 'Sedang dalam perjalanan kereta.');
        }
        const dismissal = (0, jobs_1.evaluateLazyDismissal)(tx, firebase_1.db, uid, charData, nowMs);
        if (dismissal.fired) {
            return { fired: true, missedShifts: dismissal.missedShifts };
        }
        const currentJob = charData.currentJob;
        if (!currentJob) {
            throw new https_1.HttpsError('failed-precondition', 'Lamar pekerjaan terlebih dahulu.');
        }
        if (charData.activeShift) {
            throw new https_1.HttpsError('failed-precondition', 'Masih ada shift lama yang sedang aktif.');
        }
        if (existingSessionDoc.exists) {
            const ex = existingSessionDoc.data();
            if (ex.status === 'working' || ex.status === 'awaiting_claim') {
                throw new https_1.HttpsError('failed-precondition', ex.status === 'awaiting_claim'
                    ? 'Ambil gaji sesi kerja sebelumnya terlebih dahulu sebelum absen masuk lagi.'
                    : 'Kamu sudah absen masuk di sesi kerja aktif.');
            }
        }
        const currentJobId = String(currentJob.jobId || '');
        const isBizJob = currentJobId.startsWith('biz_');
        const bizId = isBizJob ? currentJobId.slice(4) : '';
        let resolvedBizType = null;
        let resolvedWorkplaceZone = jobConfigPre.zone;
        if (isBizJob) {
            const [bizDoc, empDoc] = await Promise.all([
                tx.get(firebase_1.db.collection('businesses').doc(bizId)),
                tx.get(firebase_1.db.collection('businesses').doc(bizId).collection('employees').doc(`emp_${uid}`)),
            ]);
            if (!bizDoc.exists || bizDoc.data().status !== 'active') {
                throw new https_1.HttpsError('failed-precondition', 'Bisnis tempat bekerja sedang tidak aktif.');
            }
            if (!empDoc.exists || empDoc.data().status !== 'active') {
                throw new https_1.HttpsError('failed-precondition', 'Status karyawanmu sudah tidak aktif di bisnis ini.');
            }
            const bData = bizDoc.data();
            resolvedBizType = typeof bData.type === 'string' ? bData.type : null;
            if (bData.isOpen === false) {
                throw new https_1.HttpsError('failed-precondition', `Usaha ${String(bData.name || 'ini')} sedang tutup sementara.`);
            }
            const bHours = bData.hours;
            if (bHours && typeof bHours.openHour === 'number' && typeof bHours.closeHour === 'number') {
                const gameHour = (0, housing_1.getGameHourFromNow)(nowMs);
                if (!(0, phase2_1.isHourWithinSchedule)(gameHour, bHours.openHour, bHours.closeHour)) {
                    throw new https_1.HttpsError('failed-precondition', `Usaha ${String(bData.name || 'ini')} hanya buka pukul ${String(bHours.openHour).padStart(2, '0')}:00–${String(bHours.closeHour).padStart(2, '0')}:00 WIB.`);
                }
            }
            const bizPropId = typeof bData.propertyId === 'string' ? bData.propertyId : '';
            const bizPropDoc = bizPropId ? await tx.get(firebase_1.db.collection('properties').doc(bizPropId)) : null;
            resolvedWorkplaceZone = String(bizPropDoc?.exists ? bizPropDoc.data()?.zone : bData.zone || 'cicalengka');
        }
        else {
            const job = phase2_1.jobsConfig.jobs.find((j) => j.id === currentJobId);
            if (!job) {
                throw new https_1.HttpsError('not-found', 'Data konfigurasi pekerjaan tidak valid.');
            }
            const nonVehElig = (0, phase2_1.evaluateJobNonVehicleEligibility)(job, charData, nowMs);
            if (nonVehElig.isPoliceSuspended && nonVehElig.reason) {
                throw new https_1.HttpsError('failed-precondition', nonVehElig.reason);
            }
            if (job.requiresCleanRecord && !nonVehElig.meetsCleanRecord && nonVehElig.reason) {
                throw new https_1.HttpsError('failed-precondition', nonVehElig.reason);
            }
        }
        const af = vitals_1.BALANCE_CONFIG.antiFarming;
        const shiftCooldownMs = Number(af.shiftCooldownSec ?? 45) * 1000;
        const lastEndedAtMs = Number(charData.lastShiftEndedAtMs || 0);
        if (!isTraining && lastEndedAtMs > 0 && nowMs - lastEndedAtMs < shiftCooldownMs) {
            const waitSec = Math.ceil((shiftCooldownMs - (nowMs - lastEndedAtMs)) / 1000);
            throw new https_1.HttpsError('resource-exhausted', `Baru menyelesaikan shift. Tunggu ${waitSec} detik lagi.`);
        }
        const dayDurationMs = Number(configDoc.data()?.dayDurationMs ?? phase2_1.GAME_DAY_DURATION_MS);
        const { dayIndex } = (0, vitals_1.getGameDayAndHour)(nowMs, dayDurationMs);
        const maxShiftsPerGameDay = Number(af.maxShiftsPerGameDay ?? 4);
        const shiftsToday = Number(charData.shiftDayIndex ?? -1) === dayIndex ? Number(charData.shiftsToday ?? 0) : 0;
        if (!isTraining && shiftsToday >= maxShiftsPerGameDay) {
            throw new https_1.HttpsError('resource-exhausted', `Batas maksimal ${maxShiftsPerGameDay} shift per hari game telah tercapai.`);
        }
        const rates = (0, vitals_1.resolveEffectiveDecayRates)(configDoc.exists ? configDoc.data() : null);
        const currentStats = (0, stats_1.calculateLazyStats)({
            hunger: Number(statsData.hunger),
            thirst: Number(statsData.thirst),
            energy: Number(statsData.energy),
            health: typeof statsData.health === 'number' ? statsData.health : Number(charData.health ?? 100),
            hygiene: typeof statsData.hygiene === 'number' ? statsData.hygiene : Number(charData.hygiene ?? 100),
            mood: typeof statsData.mood === 'number' ? statsData.mood : Number(charData.mood ?? 80),
            lastCalculatedAtMs: statsData.lastCalculatedAt.toMillis(),
            policyVersion: typeof charData.policyVersion === 'number' ? charData.policyVersion : undefined,
        }, nowMs, rates, {
            isHomeless: Boolean(charData.homeless),
            protectLegacyFaint: typeof charData.policyVersion !== 'number',
        });
        const faintCheck = (0, phase2_1.applyFaintingOutcome)(tx, firebase_1.db, uid, currentStats, Number(charData.money), Number(charData.faintedCount || 0), nowMs);
        if (faintCheck.fainted) {
            tx.update(statsRef, {
                ...faintCheck.stats,
                policyVersion: vitals_1.EFFECTIVE_POLICY_VERSION,
                lastCalculatedAt: now,
            });
            return { fainted: true };
        }
        const jobConfig = (0, workRuntime_1.resolveJobWorkConfig)(currentJobId, resolvedBizType);
        const workGate = (0, vitals_1.validateWorkStartVitals)({
            jobId: currentJobId,
            energyCost: jobConfig.energyCost,
            stats: currentStats,
        });
        if (!workGate.ok) {
            throw new https_1.HttpsError('failed-precondition', workGate.message);
        }
        const vehiclesList = vehDocs
            .filter((d) => d.exists)
            .map((d) => ({ id: d.id, ...d.data() }));
        const vehEligibility = !isBizJob
            ? (0, phase2_1.evaluateVehicleForJobServer)(currentJobId, vehiclesList, requestedVehicleId || (charData.drivingVehicleId ? String(charData.drivingVehicleId) : null), charData, nowMs)
            : null;
        if (vehEligibility?.requiresVehicle && vehEligibility.errorReason) {
            throw new https_1.HttpsError('failed-precondition', vehEligibility.errorReason);
        }
        const slotCtx = (0, workRuntime_1.getWorkplaceSlotContext)(jobConfig.workplaceId, nowMs, dayDurationMs);
        const syncedWorkplace = workRuntime_1.JobRuntime.registerWorkerInWorkplace(workRuntime_1.JobRuntime.syncWorkplaceSlot(workplaceDoc.exists ? workplaceDoc.data() : null, jobConfig.workplaceId, resolvedWorkplaceZone, slotCtx, nowMs, jobConfig.runtimeFamily), uid, nowMs);
        const rankInfo = !isBizJob
            ? (0, phase2_1.computeRankForJob)(currentJobId, Number(currentJob.totalWorkSeconds || 0))
            : { rankIndex: Number(currentJob.rankIndex || 0) };
        const sessionId = `ws_${nowMs}`;
        const session = workRuntime_1.JobRuntime.createInitialSession({
            uid,
            sessionId,
            jobConfig,
            slot: slotCtx,
            assignedVehicleId: vehEligibility?.preferredVehicle ? String(vehEligibility.preferredVehicle.id) : null,
            rankIndex: rankInfo.rankIndex,
            activeWorkerCount: syncedWorkplace.activeWorkerUids.length,
            isTraining,
            nowMs,
        });
        tx.set(sessionRef, session);
        tx.set(workplaceRef, syncedWorkplace);
        tx.update(charRef, {
            activeWorkSession: buildActiveSessionSummary(session),
            health: currentStats.health,
            hygiene: currentStats.hygiene,
            mood: currentStats.mood,
            policyVersion: vitals_1.EFFECTIVE_POLICY_VERSION,
            statsUpdatedAt: now,
            updatedAt: now,
        });
        tx.update(statsRef, {
            hunger: currentStats.hunger,
            thirst: currentStats.thirst,
            energy: currentStats.energy,
            health: currentStats.health,
            hygiene: currentStats.hygiene,
            mood: currentStats.mood,
            policyVersion: vitals_1.EFFECTIVE_POLICY_VERSION,
            lastCalculatedAt: now,
        });
        const queuePreview = (0, workRuntime_1.generateDeterministicQueueUnits)({
            workplaceId: jobConfig.workplaceId,
            runtimeFamily: jobConfig.runtimeFamily,
            seed: slotCtx.seed,
            startCursor: syncedWorkplace.queueCursor,
            count: 8,
        });
        return {
            fired: false,
            fainted: false,
            session,
            workplace: syncedWorkplace,
            queuePreview,
        };
    });
    return { ok: true, ...result };
});
exports.startBreak = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const nowMs = Date.now();
    const sessionRef = firebase_1.db.collection('workSessions').doc(uid);
    const charRef = firebase_1.db.collection('characters').doc(uid);
    const session = await firebase_1.db.runTransaction(async (tx) => {
        const snap = await tx.get(sessionRef);
        if (!snap.exists)
            throw new https_1.HttpsError('not-found', 'Tidak ada sesi kerja aktif.');
        const cur = snap.data();
        if (cur.status !== 'working')
            throw new https_1.HttpsError('failed-precondition', 'Sesi kerja sudah berakhir.');
        if (cur.mode === 'break')
            return cur;
        const maxBreaks = Number(workSystem_json_1.default.sessionRules.maxBreaksPerShift ?? 1);
        if (cur.breaksUsed >= maxBreaks) {
            throw new https_1.HttpsError('failed-precondition', `Jatah istirahat maksimal ${maxBreaks}x per shift telah digunakan.`);
        }
        const idleTimeoutMs = Number(workSystem_json_1.default.sessionRules.idleTimeoutSec ?? 45) * 1000;
        const deltaActive = Math.min(Math.max(0, nowMs - cur.lastEventAtMs), idleTimeoutMs);
        const updated = {
            ...cur,
            mode: 'break',
            breakStartedAtMs: nowMs,
            breaksUsed: cur.breaksUsed + 1,
            activeWorkMs: cur.activeWorkMs + deltaActive,
            lastActiveAtMs: nowMs,
            version: cur.version + 1,
            updatedAtMs: nowMs,
        };
        tx.set(sessionRef, updated);
        tx.update(charRef, {
            activeWorkSession: buildActiveSessionSummary(updated),
            updatedAt: firestore_1.Timestamp.fromMillis(nowMs),
        });
        return updated;
    });
    return { ok: true, session };
});
exports.endBreak = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const nowMs = Date.now();
    const sessionRef = firebase_1.db.collection('workSessions').doc(uid);
    const charRef = firebase_1.db.collection('characters').doc(uid);
    const session = await firebase_1.db.runTransaction(async (tx) => {
        const snap = await tx.get(sessionRef);
        if (!snap.exists)
            throw new https_1.HttpsError('not-found', 'Tidak ada sesi kerja aktif.');
        const cur = snap.data();
        if (cur.status !== 'working')
            throw new https_1.HttpsError('failed-precondition', 'Sesi kerja sudah berakhir.');
        if (cur.mode !== 'break')
            return cur;
        const breakElapsed = Math.max(0, nowMs - Number(cur.breakStartedAtMs || nowMs));
        const updated = {
            ...cur,
            mode: 'active',
            breakStartedAtMs: null,
            totalBreakMs: cur.totalBreakMs + breakElapsed,
            lastActiveAtMs: nowMs,
            lastEventAtMs: nowMs,
            version: cur.version + 1,
            updatedAtMs: nowMs,
        };
        tx.set(sessionRef, updated);
        tx.update(charRef, {
            activeWorkSession: buildActiveSessionSummary(updated),
            updatedAt: firestore_1.Timestamp.fromMillis(nowMs),
        });
        return updated;
    });
    return { ok: true, session };
});
exports.getWorkState = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const reqData = (request.data || {});
    const requestedWorkplaceId = typeof reqData.workplaceId === 'string' ? reqData.workplaceId.trim() : null;
    const nowMs = Date.now();
    const sessionSnap = await firebase_1.db.collection('workSessions').doc(uid).get();
    const session = sessionSnap.exists ? sessionSnap.data() : null;
    const targetWorkplaceId = requestedWorkplaceId || session?.workplaceId || null;
    let workplace = null;
    let queuePreview = [];
    if (targetWorkplaceId) {
        const configSnap = await firebase_1.db.collection('config').doc('game').get();
        const dayDurationMs = Number(configSnap.data()?.dayDurationMs ?? phase2_1.GAME_DAY_DURATION_MS);
        const wpSnap = await firebase_1.db.collection('workplaces').doc(targetWorkplaceId).get();
        const jobCfg = session
            ? (0, workRuntime_1.resolveJobWorkConfig)(session.jobId, session.runtimeFamily === 'lapak_niaga' ? 'jasa' : null)
            : (0, workRuntime_1.resolveJobWorkConfig)('kasir_minimarket');
        const slot = (0, workRuntime_1.getWorkplaceSlotContext)(targetWorkplaceId, nowMs, dayDurationMs);
        workplace = workRuntime_1.JobRuntime.syncWorkplaceSlot(wpSnap.exists ? wpSnap.data() : null, targetWorkplaceId, session?.zone || jobCfg.zone, slot, nowMs, session?.runtimeFamily || jobCfg.runtimeFamily);
        queuePreview = (0, workRuntime_1.generateDeterministicQueueUnits)({
            workplaceId: targetWorkplaceId,
            runtimeFamily: session?.runtimeFamily || jobCfg.runtimeFamily,
            seed: slot.seed,
            startCursor: workplace.queueCursor,
            count: 8,
        });
    }
    return {
        ok: true,
        session,
        workplace,
        queuePreview,
        serverNowMs: nowMs,
    };
});
exports.submitWorkEvents = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const reqData = (request.data || {});
    const sessionId = typeof reqData.sessionId === 'string' ? reqData.sessionId.trim() : '';
    const eventsRaw = Array.isArray(reqData.events) ? reqData.events : [];
    const clientPos = sanitizeCoords(reqData.playerPos);
    if (!sessionId || eventsRaw.length === 0) {
        throw new https_1.HttpsError('invalid-argument', 'sessionId dan minimal satu event kerja wajib dikirim.');
    }
    const nowMs = Date.now();
    const charRef = firebase_1.db.collection('characters').doc(uid);
    const sessionRef = firebase_1.db.collection('workSessions').doc(uid);
    const configRef = firebase_1.db.collection('config').doc('game');
    const charPre = await charRef.get();
    if (!charPre.exists)
        throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
    const charPreData = charPre.data();
    const worldPos = await (0, housing_1.getPlayerWorldPos)(firebase_1.rtdb, uid, charPreData);
    const sessionPreSnap = await sessionRef.get();
    if (!sessionPreSnap.exists)
        throw new https_1.HttpsError('not-found', 'Sesi kerja aktif tidak ditemukan.');
    const sessionPre = sessionPreSnap.data();
    if (sessionPre.sessionId !== sessionId) {
        throw new https_1.HttpsError('failed-precondition', 'ID sesi kerja tidak cocok dengan sesi aktif.');
    }
    // Cek kewajaran posisi: untuk pekerjaan indoor harus dekat lokasi kerja atau berada di dalam interior yang sesuai
    const jobConfigPre = (0, workRuntime_1.resolveJobWorkConfig)(sessionPre.jobId, sessionPre.runtimeFamily === 'lapak_niaga' ? 'jasa' : null);
    const isRouteOrFieldJob = jobConfigPre.runtimeFamily === 'rute_armada' ||
        jobConfigPre.runtimeFamily === 'polisi_patroli' ||
        jobConfigPre.runtimeFamily === 'administrasi_properti';
    if (!isRouteOrFieldJob && sessionPre.jobId.startsWith('biz_')) {
        const preBizId = sessionPre.jobId.slice(4);
        const bizPre = await firebase_1.db.collection('businesses').doc(preBizId).get();
        if (bizPre.exists) {
            const bDataPre = bizPre.data();
            const propIdPre = typeof bDataPre.propertyId === 'string' ? bDataPre.propertyId : '';
            const propPre = propIdPre ? await firebase_1.db.collection('properties').doc(propIdPre).get() : null;
            const bizTarget = (0, location_1.buildDynamicPropertyTarget)(preBizId, propPre?.exists ? propPre.data() : bDataPre, String(bDataPre.name || 'Lokasi Bisnis'));
            await (0, location_1.assertNearLocation)(firebase_1.rtdb, uid, charPreData, [], Number(workSystem_json_1.default.sessionRules.stationToleranceMeters ?? 3.8), [bizTarget], `Kamu harus berada di dalam ${bizTarget.label} untuk memproses tugas karyawan.`);
        }
    }
    else if (!isRouteOrFieldJob && !sessionPre.jobId.startsWith('biz_')) {
        const mappedLocId = JOB_ID_TO_LOCATION_ID[sessionPre.jobId];
        if (mappedLocId) {
            const extraTol = Number(workSystem_json_1.default.sessionRules.stationToleranceMeters ?? 3.8);
            await (0, location_1.assertNearLocation)(firebase_1.rtdb, uid, charPreData, [mappedLocId], extraTol, [], 'Kamu harus berada di tempat kerja untuk memproses aktivitas ini.');
        }
    }
    else if (clientPos && !isRouteOrFieldJob) {
        // Validasi jarak klien vs RTDB/Firestore world pos bila bukan outdoor
        await (0, location_1.assertNearPoint)(firebase_1.rtdb, uid, charPreData, {
            x: clientPos.x,
            z: clientPos.z,
            zone: sessionPre.zone,
            baseRadiusMeters: 6,
        });
    }
    // Validasi jarak event koordinat jika dikirim untuk pekerjaan lapangan
    if (isRouteOrFieldJob && eventsRaw.some((e) => e.coords)) {
        for (const ev of eventsRaw) {
            if (ev.coords && typeof ev.coords.x === 'number' && typeof ev.coords.z === 'number') {
                const dist = Math.hypot(worldPos.x - ev.coords.x, worldPos.z - ev.coords.z);
                const maxFieldDist = Number(workSystem_json_1.default.sessionRules.fieldToleranceMeters ?? 7) + 12;
                if (dist > maxFieldDist && !worldPos.insideLocationId) {
                    throw new https_1.HttpsError('failed-precondition', 'Posisi karakter terlalu jauh dari titik pengiriman/patroli yang dilaporkan.');
                }
            }
        }
    }
    // Validasi jarak stasiun eksterior rute armada (loket / loading bay / rak retur)
    if (jobConfigPre.workMode === 'embodied' &&
        jobConfigPre.runtimeFamily === 'rute_armada') {
        const extStations = (0, ruteArmadaRuntime_1.getRuteExteriorStationCoords)(sessionPre.workplaceId);
        if (extStations) {
            const refPos = clientPos && !clientPos.interiorId ? clientPos : worldPos;
            const maxDepotDist = Number(workSystem_json_1.default.sessionRules.fieldToleranceMeters ?? 7) + 12;
            for (const ev of eventsRaw) {
                if (ev.stationId && extStations[ev.stationId]) {
                    const stPos = extStations[ev.stationId];
                    const dist = Math.hypot(refPos.x - stPos.x, refPos.z - stPos.z);
                    if (dist > maxDepotDist) {
                        throw new https_1.HttpsError('failed-precondition', 'Dekati loket atau area muat pangkalan kerja terlebih dahulu.');
                    }
                }
            }
        }
    }
    // Validasi jarak stasiun kerja di dalam interior tempat kerja bila koordinat interior tersedia
    if (jobConfigPre.workMode === 'embodied' &&
        clientPos?.interiorId === sessionPre.workplaceId) {
        const stationMap = (0, workRuntime_1.getIndoorWorkstationCoords)(sessionPre.workplaceId);
        if (stationMap) {
            const maxStationDist = Number(workSystem_json_1.default.sessionRules.stationToleranceMeters ?? 3.8) + 1.5;
            for (const ev of eventsRaw) {
                if (ev.stationId && stationMap[ev.stationId]) {
                    const stPos = stationMap[ev.stationId];
                    const dist = Math.hypot(clientPos.x - stPos.x, clientPos.z - stPos.z);
                    if (dist > maxStationDist) {
                        throw new https_1.HttpsError('failed-precondition', 'Dekati stasiun kerja yang sesuai terlebih dahulu untuk melakukan aksi ini.');
                    }
                }
            }
        }
    }
    const workplaceRef = firebase_1.db.collection('workplaces').doc(sessionPre.workplaceId);
    const txResult = await firebase_1.db.runTransaction(async (tx) => {
        const [charDoc, sessionDoc, workplaceDoc, configDoc] = await Promise.all([
            tx.get(charRef),
            tx.get(sessionRef),
            tx.get(workplaceRef),
            tx.get(configRef),
        ]);
        if (!sessionDoc.exists)
            throw new https_1.HttpsError('not-found', 'Sesi kerja tidak ditemukan.');
        const curSession = sessionDoc.data();
        if (curSession.sessionId !== sessionId) {
            throw new https_1.HttpsError('failed-precondition', 'Sesi kerja telah berganti.');
        }
        const curCharData = charDoc.exists ? charDoc.data() : charPreData;
        const curRankIndex = !curSession.jobId.startsWith('biz_')
            ? (0, phase2_1.computeRankForJob)(curSession.jobId, Number(curCharData.currentJob?.totalWorkSeconds || 0)).rankIndex
            : Number(curCharData.currentJob?.rankIndex || 0);
        const dayDurationMs = Number(configDoc.data()?.dayDurationMs ?? phase2_1.GAME_DAY_DURATION_MS);
        const slot = (0, workRuntime_1.getWorkplaceSlotContext)(curSession.workplaceId, nowMs, dayDurationMs);
        const jobConfig = (0, workRuntime_1.resolveJobWorkConfig)(curSession.jobId, curSession.runtimeFamily === 'lapak_niaga' ? 'jasa' : null);
        const curWorkplace = workRuntime_1.JobRuntime.syncWorkplaceSlot(workplaceDoc.exists ? workplaceDoc.data() : null, curSession.workplaceId, curSession.zone, slot, nowMs, jobConfig.runtimeFamily);
        const processed = workRuntime_1.JobRuntime.processEventBatch({
            session: curSession,
            workplace: curWorkplace,
            jobConfig,
            events: eventsRaw,
            rankIndex: curRankIndex,
            activeWorkerCount: Math.max(1, curWorkplace.activeWorkerUids.length),
            nowMs,
        });
        tx.set(sessionRef, processed.nextSession);
        tx.set(workplaceRef, processed.nextWorkplace);
        tx.update(charRef, {
            activeWorkSession: buildActiveSessionSummary(processed.nextSession),
            updatedAt: firestore_1.Timestamp.fromMillis(nowMs),
        });
        return processed;
    });
    const queuePreview = (0, workRuntime_1.generateDeterministicQueueUnits)({
        workplaceId: txResult.nextWorkplace.workplaceId,
        runtimeFamily: txResult.nextSession.runtimeFamily,
        seed: txResult.nextWorkplace.seed,
        startCursor: txResult.nextWorkplace.queueCursor,
        count: 8,
    });
    return {
        ok: true,
        session: txResult.nextSession,
        workplace: txResult.nextWorkplace,
        acceptedEventIds: txResult.acceptedEventIds,
        rejectedEvents: txResult.rejectedEvents,
        queuePreview,
    };
});
async function settleWorkSessionClaimInTx(params) {
    const { tx, firestore, uid, nowMs } = params;
    const charRef = firestore.collection('characters').doc(uid);
    const statsRef = firestore.collection('character_stats').doc(uid);
    const configRef = firestore.collection('config').doc('game');
    const sessionRef = firestore.collection('workSessions').doc(uid);
    const treasuryRef = firestore.collection('state').doc('treasury');
    const [charDoc, statsDoc, configDoc, sessionDoc, treasuryDoc] = await Promise.all([
        tx.get(charRef),
        tx.get(statsRef),
        tx.get(configRef),
        tx.get(sessionRef),
        tx.get(treasuryRef),
    ]);
    if (!charDoc.exists || !statsDoc.exists) {
        throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
    }
    if (!sessionDoc.exists) {
        throw new https_1.HttpsError('not-found', 'Sesi kerja tidak ditemukan.');
    }
    const charData = charDoc.data();
    const statsData = statsDoc.data();
    const session = sessionDoc.data();
    if (params.sessionId && session.sessionId !== params.sessionId) {
        throw new https_1.HttpsError('failed-precondition', 'ID sesi kerja tidak sesuai.');
    }
    // Idempotensi ketat: jika sudah pernah diklaim, kembalikan status tanpa membayar ulang
    if (session.status === 'claimed' || session.status === 'abandoned') {
        return {
            alreadyClaimed: true,
            session,
            payEarned: session.status === 'claimed' ? session.wagePreview.netPay : 0,
            incomeTax: session.status === 'claimed' ? session.wagePreview.incomeTax : 0,
            money: Number(charData.money),
        };
    }
    const isBizJob = session.jobId.startsWith('biz_');
    const bizId = isBizJob ? session.jobId.slice(4) : '';
    const workplaceRef = firestore.collection('workplaces').doc(session.workplaceId);
    const dayKey = (0, business_1.getGameDayKey)(nowMs);
    const bizRef = isBizJob ? firestore.collection('businesses').doc(bizId) : null;
    const bizEmpRef = bizRef ? bizRef.collection('employees').doc(`emp_${uid}`) : null;
    const bizReportRef = bizRef ? bizRef.collection('daily_reports').doc(dayKey) : null;
    const empDocRef = !isBizJob && charData.currentJob?.employmentId
        ? charRef.collection('employments').doc(String(charData.currentJob.employmentId))
        : null;
    const [workplaceDoc, bizDoc, bizEmpDoc, bizReportDoc, empDocSnap] = await Promise.all([
        tx.get(workplaceRef),
        bizRef ? tx.get(bizRef) : Promise.resolve(null),
        bizEmpRef ? tx.get(bizEmpRef) : Promise.resolve(null),
        bizReportRef ? tx.get(bizReportRef) : Promise.resolve(null),
        empDocRef ? tx.get(empDocRef) : Promise.resolve(null),
    ]);
    const bizType = bizDoc?.exists ? String(bizDoc.data().type || '') : null;
    const jobConfig = (0, workRuntime_1.resolveJobWorkConfig)(session.jobId, bizType);
    const jobJsonEntry = !isBizJob ? phase2_1.jobsConfig.jobs.find((j) => j.id === session.jobId) : null;
    const dayDurationMs = Number(configDoc.data()?.dayDurationMs ?? phase2_1.GAME_DAY_DURATION_MS);
    const rates = (0, vitals_1.resolveEffectiveDecayRates)(configDoc.exists ? configDoc.data() : null);
    const { dayIndex } = (0, vitals_1.getGameDayAndHour)(nowMs, dayDurationMs);
    const prevShiftsToday = Number(charData.shiftDayIndex ?? -1) === dayIndex ? Number(charData.shiftsToday ?? 0) : 0;
    const shiftNumberToday = prevShiftsToday + 1;
    const currentStats = (0, stats_1.calculateLazyStats)({
        hunger: Number(statsData.hunger),
        thirst: Number(statsData.thirst),
        energy: Number(statsData.energy),
        health: typeof statsData.health === 'number' ? statsData.health : Number(charData.health ?? 100),
        hygiene: typeof statsData.hygiene === 'number' ? statsData.hygiene : Number(charData.hygiene ?? 100),
        mood: typeof statsData.mood === 'number' ? statsData.mood : Number(charData.mood ?? 80),
        lastCalculatedAtMs: statsData.lastCalculatedAt.toMillis(),
        policyVersion: typeof charData.policyVersion === 'number' ? charData.policyVersion : undefined,
    }, nowMs, rates, {
        isHomeless: Boolean(charData.homeless),
        dayDurationMs,
        protectLegacyFaint: typeof charData.policyVersion !== 'number',
    });
    const workedSec = Math.min(1800, Math.max(0, Math.round((nowMs - session.clockInAtMs) / 1000)));
    const currentJob = charData.currentJob || { totalWorkSeconds: 0, shiftsCompleted: 0 };
    const newTotalSec = Number(currentJob.totalWorkSeconds || 0) + workedSec;
    const rankInfo = !isBizJob && jobJsonEntry
        ? (0, phase2_1.computeRankForJob)(jobJsonEntry.id, newTotalSec)
        : { title: String(currentJob.rankTitle || 'Staf Bisnis'), rankIndex: Number(currentJob.rankIndex || 0), payMultiplier: 1 };
    let vehicleBonusRate = 0;
    let usedVehicleId = session.assignedVehicleId;
    if (!isBizJob && jobJsonEntry) {
        const vehEval = (0, phase2_1.evaluateVehicleForJobServer)(jobJsonEntry.id, params.vehiclesList.map((v) => ({ id: v.id, ...v.data })), session.assignedVehicleId || (charData.drivingVehicleId ? String(charData.drivingVehicleId) : null), charData, nowMs);
        if (jobJsonEntry.id === 'kurir' && session.assignedVehicleId && vehEval.preferredVehicle) {
            vehicleBonusRate = vehEval.bonusRate;
        }
        else {
            vehicleBonusRate = vehEval.bonusRate;
            if (vehEval.requiresVehicle && vehEval.preferredVehicle) {
                usedVehicleId = String(vehEval.preferredVehicle.id);
            }
        }
    }
    const vitalsMod = (0, vitals_1.computeWorkShiftVitalsModifiers)({
        stats: currentStats,
        isBizJob,
        shiftNumberToday,
    });
    const bizWage = bizEmpDoc?.exists ? Number(bizEmpDoc.data().wagePerCycle || 25000) : undefined;
    const activeWorkerCount = workplaceDoc.exists
        ? Math.max(1, (workplaceDoc.data().activeWorkerUids || []).length)
        : 1;
    const isTraining = Boolean(session.isTraining);
    const wageBreakdown = params.abandon
        ? {
            ...session.wagePreview,
            grossTotal: 0,
            incomeTax: 0,
            netPay: 0,
            isAfkZeroPay: !isTraining,
        }
        : workRuntime_1.JobRuntime.computeWageBreakdown({
            session,
            jobConfig,
            nowMs,
            bizWagePerCycle: bizWage,
            rankMultiplier: rankInfo.payMultiplier,
            rankIndex: rankInfo.rankIndex,
            activeWorkerCount,
            vehicleBonusRate,
            vitalsPayMultiplier: vitalsMod.totalPayMultiplier,
            incomeTaxRate: market_1.taxConfig.incomeTaxRate,
            dayDurationMs,
        });
    // Penyesuaian selisih uang COD jika belum disetor saat selesai
    let codShortfall = 0;
    if (!params.abandon && !isTraining && session.codCash > 0) {
        const settled = typeof params.settleCodAmount === 'number' ? Math.max(0, params.settleCodAmount) : session.codCash;
        codShortfall = Math.max(0, session.codCash - settled);
    }
    let paidFromSource = isTraining ? 0 : Math.max(0, wageBreakdown.grossTotal - codShortfall);
    let unpaidShortfall = 0;
    if (!params.abandon && !isTraining && isBizJob && bizDoc?.exists && bizRef && bizEmpRef) {
        const bizData = bizDoc.data();
        const bizCash = Number(bizData.cash || 0);
        paidFromSource = Math.min(bizCash, paidFromSource);
        unpaidShortfall = Math.max(0, wageBreakdown.grossTotal - codShortfall - paidFromSource);
        const nextBizPop = Math.min(100, Number(bizData.popularity || 30) + (wageBreakdown.qualityScore >= 70 ? 2 : 1));
        tx.update(bizRef, {
            cash: bizCash - paidFromSource,
            popularity: nextBizPop,
            updatedAtMs: nowMs,
        });
        if (bizEmpDoc?.exists) {
            tx.update(bizEmpRef, {
                lastPaidAtMs: nowMs,
                unpaidWage: Number(bizEmpDoc.data().unpaidWage || 0) + unpaidShortfall,
            });
        }
        if (paidFromSource > 0) {
            (0, business_1.upsertDailyReportInTx)(tx, firestore, bizId, String(bizData.ownerId), dayKey, bizReportDoc?.exists ? bizReportDoc.data() : undefined, { wageCost: paidFromSource }, nowMs);
        }
    }
    const incomeTax = params.abandon || isTraining ? 0 : Math.round(paidFromSource * market_1.taxConfig.incomeTaxRate);
    const netPay = params.abandon || isTraining ? 0 : Math.max(0, paidFromSource - incomeTax);
    const energyFactor = isTraining
        ? 0
        : params.abandon
            ? Number(workSystem_json_1.default.sessionRules.abandonedEnergyFactor ?? 0.4)
            : 1;
    const energyCost = Math.round(jobConfig.energyCost * energyFactor);
    const hygieneCost = Math.round(jobConfig.hygieneCost * energyFactor);
    const nextEnergy = Math.max(0, currentStats.energy - energyCost);
    const nextHygiene = Math.max(0, currentStats.hygiene - hygieneCost);
    const nextMood = isTraining
        ? currentStats.mood
        : Math.max(0, Math.min(100, currentStats.mood + (params.abandon || wageBreakdown.isAfkZeroPay ? -4 : wageBreakdown.qualityScore >= 70 ? 4 : -3)));
    const perfCfg = (0, phase2_1.getJobPerformanceConfig)();
    const effectiveScore = isTraining
        ? wageBreakdown.qualityScore
        : params.abandon || wageBreakdown.isAfkZeroPay
            ? 20
            : wageBreakdown.qualityScore;
    const prevPoor = Number(currentJob.consecutivePoorShifts || 0);
    const nextPoor = isTraining ? prevPoor : effectiveScore < perfCfg.poorScoreThreshold ? prevPoor + 1 : 0;
    const firedPoorPerformance = !isTraining && !params.abandon && nextPoor >= perfCfg.maxPoorShiftsBeforeFiring;
    const skillEval = isTraining || params.abandon || wageBreakdown.isAfkZeroPay
        ? { gains: {}, bonusApplied: false }
        : (0, phase2_1.computeSkillGainForScore)(jobConfig.skillGain, effectiveScore, perfCfg);
    const nextSkills = { ...phase2_1.DEFAULT_SKILLS, ...(charData.skills || {}) };
    for (const [sk, gain] of Object.entries(skillEval.gains)) {
        nextSkills[sk] = (nextSkills[sk] || 0) + (gain ?? 0);
    }
    const polisiBribesAccepted = !isTraining && !params.abandon && session.runtimeFamily === 'polisi_patroli'
        ? Math.max(0, Number(session.state?.bribesAccepted || 0))
        : 0;
    const polisiBribeRepPenalty = polisiBribesAccepted * Number(workSystem_json_1.default.polisiPatroli.bribeReputationPenalty ?? 8);
    const repDelta = isTraining
        ? 0
        : (params.abandon ? -1 : (0, phase2_1.computeReputationDeltaForScore)(effectiveScore, perfCfg)) +
            vitalsMod.lowHygieneReputationDelta -
            polisiBribeRepPenalty;
    const prevRep = typeof charData.reputation === 'number' ? charData.reputation : 60;
    const nextRep = Math.max(0, Math.min(100, prevRep + repDelta));
    const policeSuspendedByPropam = !isTraining && polisiBribesAccepted >= 2;
    const nextMoney = Number(charData.money) + netPay;
    const updatedJob = isTraining
        ? currentJob
        : {
            ...currentJob,
            rankIndex: rankInfo.rankIndex,
            rankTitle: rankInfo.title,
            totalWorkSeconds: newTotalSec,
            shiftsCompleted: Number(currentJob.shiftsCompleted || 0) + (params.abandon ? 0 : 1),
            lastShiftAtMs: nowMs,
            consecutivePoorShifts: nextPoor,
            lastShiftScore: effectiveScore,
        };
    const prevTutorials = Array.isArray(charData.completedJobTutorials)
        ? charData.completedJobTutorials.map((v) => String(v))
        : [];
    const nextTutorials = isTraining && !params.abandon && !prevTutorials.includes(session.jobId)
        ? [...prevTutorials, session.jobId]
        : prevTutorials;
    if (firedPoorPerformance && isBizJob && bizEmpRef && bizEmpDoc?.exists) {
        tx.update(bizEmpRef, { status: 'fired' });
    }
    if (firedPoorPerformance && empDocRef && empDocSnap?.exists) {
        tx.update(empDocRef, {
            status: 'fired',
            endedAtMs: nowMs,
            reason: `Kinerja kerja buruk ${nextPoor} kali berturut-turut`,
        });
    }
    const nowTs = firestore_1.Timestamp.fromMillis(nowMs);
    const charUpdatePayload = {
        money: nextMoney,
        skills: nextSkills,
        reputation: nextRep,
        currentJob: firedPoorPerformance ? null : updatedJob,
        activeWorkSession: null,
        completedJobTutorials: nextTutorials,
        lastShiftEndedAtMs: isTraining ? Number(charData.lastShiftEndedAtMs || 0) || null : nowMs,
        shiftDayIndex: isTraining ? (charData.shiftDayIndex ?? null) : dayIndex,
        shiftsToday: isTraining || params.abandon ? prevShiftsToday : shiftNumberToday,
        completedShifts: Number(charData.completedShifts || 0) + (isTraining || params.abandon || wageBreakdown.isAfkZeroPay ? 0 : 1),
        health: currentStats.health,
        hygiene: nextHygiene,
        mood: nextMood,
        policyVersion: vitals_1.EFFECTIVE_POLICY_VERSION,
        statsUpdatedAt: nowTs,
        updatedAt: nowTs,
    };
    if (policeSuspendedByPropam) {
        const prevPoliceStats = charData.policeStats && typeof charData.policeStats === 'object'
            ? charData.policeStats
            : {};
        charUpdatePayload.policeStats = {
            arrestsCount: 0,
            finesIssued: 0,
            abuseStrikes: 0,
            ...prevPoliceStats,
            suspendedUntilMs: nowMs + 1800000,
        };
    }
    tx.update(charRef, charUpdatePayload);
    tx.update(statsRef, {
        hunger: currentStats.hunger,
        thirst: currentStats.thirst,
        energy: nextEnergy,
        health: currentStats.health,
        hygiene: nextHygiene,
        mood: nextMood,
        policyVersion: vitals_1.EFFECTIVE_POLICY_VERSION,
        lastCalculatedAt: nowTs,
    });
    if (usedVehicleId && !params.abandon && !isTraining) {
        const vSnap = params.vehiclesList.find((v) => v.id === usedVehicleId);
        if (vSnap) {
            const curFuel = Number(vSnap.data.fuel ?? 100);
            const curCond = Number(vSnap.data.condition ?? 100);
            tx.update(vSnap.ref, {
                fuel: Math.max(0, Math.round((curFuel - perfCfg.vehicleShiftFuelCost) * 10) / 10),
                condition: Math.max(5, Math.round((curCond - perfCfg.vehicleShiftConditionWear) * 10) / 10),
                updatedAtMs: nowMs,
            });
        }
    }
    const finalSession = {
        ...session,
        mode: params.abandon ? 'abandoned' : 'completed',
        status: params.abandon ? 'abandoned' : 'claimed',
        codCash: 0,
        wagePreview: { ...wageBreakdown, incomeTax, netPay },
        claimedAtMs: nowMs,
        version: session.version + 1,
        updatedAtMs: nowMs,
    };
    tx.set(sessionRef, finalSession);
    if (workplaceDoc.exists) {
        const updatedWp = workRuntime_1.JobRuntime.unregisterWorkerFromWorkplace(workplaceDoc.data(), uid, nowMs);
        tx.set(workplaceRef, updatedWp);
    }
    if (incomeTax > 0) {
        (0, ledger_1.applyTreasuryCredit)(tx, firestore, treasuryDoc, incomeTax, 'income', nowMs);
    }
    if (netPay > 0) {
        (0, phase2_1.appendTransaction)(tx, firestore, uid, {
            type: 'income',
            category: 'gaji',
            amount: netPay,
            balanceAfter: nextMoney,
            description: `Slip gaji ${jobConfig.jobTitle} (${session.counters.unitsDone} unit, kualitas ${wageBreakdown.qualityScore}%, PPh Rp ${incomeTax.toLocaleString('id-ID')})${firedPoorPerformance ? ' [SP3]' : ''}`,
            nowMs,
        });
        (0, ledger_1.appendLedger)(tx, firestore, {
            from: isBizJob ? `biz:${bizId}` : 'system:employer',
            to: uid,
            amount: netPay,
            taxAmount: incomeTax,
            reason: isBizJob ? 'business_work_session_wage' : 'work_session_income',
            refId: session.sessionId,
            nowMs,
        });
    }
    return {
        alreadyClaimed: false,
        session: finalSession,
        wageBreakdown: finalSession.wagePreview,
        money: nextMoney,
        payEarned: netPay,
        incomeTax,
        score: effectiveScore,
        rankTitle: rankInfo.title,
        skills: nextSkills,
        skillGains: skillEval.gains,
        skillBonusApplied: skillEval.bonusApplied,
        reputation: nextRep,
        reputationDelta: repDelta,
        firedPoorPerformance,
        poorShiftWarnings: nextPoor,
        vehicleUsedId: usedVehicleId,
        vehicleBonusRate,
        vehicleBonusPay: wageBreakdown.vehicleBonusPay,
        unpaidShortfall,
        isTraining,
        completedJobTutorials: nextTutorials,
    };
}
exports.clockOut = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const reqData = (request.data || {});
    const sessionId = typeof reqData.sessionId === 'string' ? reqData.sessionId.trim() : null;
    const abandon = Boolean(reqData.abandon);
    const autoClaim = reqData.autoClaim !== false; // default langsung selesaikan & cairkan atau standby awaiting_claim
    const settleCodAmount = typeof reqData.settleCodAmount === 'number' ? Number(reqData.settleCodAmount) : null;
    const nowMs = Date.now();
    const ownedVehPre = await firebase_1.db.collection('vehicles').where('ownerId', '==', uid).limit(6).get();
    if (autoClaim || abandon) {
        const settled = await firebase_1.db.runTransaction(async (tx) => {
            const vehDocs = await Promise.all(ownedVehPre.docs.map((d) => tx.get(d.ref)));
            const vehiclesList = vehDocs
                .filter((d) => d.exists)
                .map((d) => ({ id: d.id, ref: d.ref, data: d.data() }));
            return settleWorkSessionClaimInTx({
                tx,
                firestore: firebase_1.db,
                uid,
                sessionId,
                abandon,
                settleCodAmount,
                nowMs,
                vehiclesList,
            });
        });
        return { ok: true, ...settled };
    }
    // Mode 2 tahap: clockOut -> awaiting_claim -> claimWage
    const sessionRef = firebase_1.db.collection('workSessions').doc(uid);
    const charRef = firebase_1.db.collection('characters').doc(uid);
    const session = await firebase_1.db.runTransaction(async (tx) => {
        const snap = await tx.get(sessionRef);
        if (!snap.exists)
            throw new https_1.HttpsError('not-found', 'Sesi kerja tidak ditemukan.');
        const cur = snap.data();
        if (sessionId && cur.sessionId !== sessionId) {
            throw new https_1.HttpsError('failed-precondition', 'ID sesi kerja tidak cocok.');
        }
        if (cur.status !== 'working')
            return cur;
        const updated = {
            ...cur,
            mode: 'completed',
            status: 'awaiting_claim',
            breakStartedAtMs: null,
            version: cur.version + 1,
            updatedAtMs: nowMs,
        };
        tx.set(sessionRef, updated);
        tx.update(charRef, {
            activeWorkSession: buildActiveSessionSummary(updated),
            updatedAt: firestore_1.Timestamp.fromMillis(nowMs),
        });
        return updated;
    });
    return { ok: true, session, awaitingClaim: true };
});
exports.claimWage = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    const uid = request.auth.uid;
    const reqData = (request.data || {});
    const sessionId = typeof reqData.sessionId === 'string' ? reqData.sessionId.trim() : null;
    const settleCodAmount = typeof reqData.settleCodAmount === 'number' ? Number(reqData.settleCodAmount) : null;
    const nowMs = Date.now();
    const ownedVehPre = await firebase_1.db.collection('vehicles').where('ownerId', '==', uid).limit(6).get();
    const settled = await firebase_1.db.runTransaction(async (tx) => {
        const vehDocs = await Promise.all(ownedVehPre.docs.map((d) => tx.get(d.ref)));
        const vehiclesList = vehDocs
            .filter((d) => d.exists)
            .map((d) => ({ id: d.id, ref: d.ref, data: d.data() }));
        return settleWorkSessionClaimInTx({
            tx,
            firestore: firebase_1.db,
            uid,
            sessionId,
            abandon: false,
            settleCodAmount,
            nowMs,
            vehiclesList,
        });
    });
    return { ok: true, ...settled };
});
//# sourceMappingURL=workSystem.js.map