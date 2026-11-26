import { Timestamp, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db, ENFORCE_APP_CHECK, FUNCTIONS_REGION, rtdb } from '../helpers/firebase';
import {
  economyConfig,
  evaluateJobNonVehicleEligibility,
  evaluateVehicleForJobServer,
  jobsConfig,
} from '../helpers/phase2';
import { assertNearLocation, type DynamicLocationTarget } from '../helpers/location';

const JOB_ID_TO_LOCATION_ID: Record<string, string> = {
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
export function evaluateLazyDismissal(
  tx: Transaction,
  firestore: Firestore,
  uid: string,
  charData: FirebaseFirestore.DocumentData,
  nowMs: number
) {
  const currentJob = charData.currentJob;
  if (!currentJob) return { fired: false, missedShifts: 0 };

  const lastWorkMs = Number(currentJob.lastShiftAtMs || currentJob.hiredAtMs || nowMs);
  const elapsed = Math.max(0, nowMs - lastWorkMs);
  const missed = Math.floor(elapsed / economyConfig.expectedShiftIntervalMs);

  if (missed >= economyConfig.maxMissedShiftsBeforeFiring) {
    tx.update(firestore.collection('characters').doc(uid), {
      currentJob: null,
      activeShift: null,
      updatedAt: Timestamp.fromMillis(nowMs),
    });
    if (currentJob.employmentId) {
      tx.update(
        firestore.collection('characters').doc(uid).collection('employments').doc(String(currentJob.employmentId)),
        {
          status: 'fired',
          endedAtMs: nowMs,
          reason: `Bolos kerja ${missed} periode berturut-turut`,
        }
      );
    }
    return { fired: true, missedShifts: missed };
  }

  return { fired: false, missedShifts: missed };
}

export const applyJob = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan.');
    }

    const uid = request.auth.uid;
    const data = request.data as { jobId?: unknown };
    const jobId = typeof data?.jobId === 'string' ? data.jobId.trim() : '';

    const job = jobsConfig.jobs.find((j) => j.id === jobId);
    if (!job) {
      throw new HttpsError('invalid-argument', 'Lowongan pekerjaan tidak ditemukan.');
    }

    const charRef = db.collection('characters').doc(uid);
    const charPre = await charRef.get();
    if (!charPre.exists) {
      throw new HttpsError('not-found', 'Karakter belum dibuat.');
    }
    const charPreData = charPre.data()!;
    const currentZonePre = String(charPreData.currentZone || 'cicalengka');
    if (currentZonePre !== job.zone) {
      throw new HttpsError(
        'failed-precondition',
        `Lowongan ini berada di zona ${job.zone.toUpperCase()}. Naik kereta dari Stasiun dulu.`
      );
    }

    const mappedLocId = JOB_ID_TO_LOCATION_ID[jobId];
    const dynJobTargets: DynamicLocationTarget[] = mappedLocId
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
    await assertNearLocation(
      rtdb,
      uid,
      charPreData,
      mappedLocId ? [mappedLocId] : [],
      0,
      dynJobTargets,
      `Datangi ${job.location.label} terlebih dahulu untuk melamar pekerjaan ini.`
    );

    const nowMs = Date.now();
    const now = Timestamp.fromMillis(nowMs);
    const ownedVehPre = await db.collection('vehicles').where('ownerId', '==', uid).limit(6).get();

    const result = await db.runTransaction(async (tx) => {
      const charDoc = await tx.get(charRef);
      if (!charDoc.exists) {
        throw new HttpsError('not-found', 'Karakter belum dibuat.');
      }
      const vehDocs = await Promise.all(ownedVehPre.docs.map((d) => tx.get(d.ref)));
      const vehiclesList = vehDocs
        .filter((d) => d.exists)
        .map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }));

      const charData = charDoc.data()!;
      const dismissal = evaluateLazyDismissal(tx, db, uid, charData, nowMs);
      const effectiveJob = dismissal.fired ? null : charData.currentJob;

      if (effectiveJob) {
        throw new HttpsError(
          'failed-precondition',
          `Kamu masih bekerja sebagai ${String(effectiveJob.title)}. Resign dulu jika ingin pindah.`
        );
      }

      const nonVehElig = evaluateJobNonVehicleEligibility(job, charData, nowMs);
      if (!nonVehElig.eligible && nonVehElig.reason) {
        throw new HttpsError('failed-precondition', nonVehElig.reason);
      }

      const vehCheck = evaluateVehicleForJobServer(
        job.id,
        vehiclesList,
        charData.drivingVehicleId ? String(charData.drivingVehicleId) : null,
        charData,
        nowMs
      );
      if (vehCheck.requiresVehicle && vehCheck.errorReason) {
        throw new HttpsError('failed-precondition', vehCheck.errorReason);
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
  }
);

export const resignJob = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan.');
    }

    const uid = request.auth.uid;
    const charRef = db.collection('characters').doc(uid);
    const nowMs = Date.now();

    await db.runTransaction(async (tx) => {
      const charDoc = await tx.get(charRef);
      if (!charDoc.exists) {
        throw new HttpsError('not-found', 'Karakter tidak ditemukan.');
      }
      const charData = charDoc.data()!;
      if (!charData.currentJob) {
        throw new HttpsError('failed-precondition', 'Kamu sedang tidak terikat pekerjaan.');
      }
      if (charData.activeWorkSession?.status === 'working' || charData.activeShift) {
        throw new HttpsError('failed-precondition', 'Selesaikan shift aktif terlebih dahulu.');
      }

      const empId = charData.currentJob.employmentId;
      const curJobId = String(charData.currentJob.jobId || '');
      if (curJobId.startsWith('biz_')) {
        const bizId = curJobId.slice(4);
        const bizEmpRef = db.collection('businesses').doc(bizId).collection('employees').doc(`emp_${uid}`);
        const bizEmpDoc = await tx.get(bizEmpRef);
        if (bizEmpDoc.exists) {
          tx.update(bizEmpRef, { status: 'resigned' });
        }
      }

      tx.update(charRef, {
        currentJob: null,
        updatedAt: Timestamp.fromMillis(nowMs),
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
  }
);
