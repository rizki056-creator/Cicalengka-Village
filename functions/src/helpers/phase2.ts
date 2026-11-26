import { Timestamp, type Firestore, type Transaction } from 'firebase-admin/firestore';
import balanceConfig from '../config/balance.json';
import bankConfig from '../config/bank.json';
import businessConfig from '../config/business.json';
import clinicConfig from '../config/clinic.json';
import coursesConfig from '../config/courses.json';
import economyConfig from '../config/economy.json';
import furnitureConfig from '../config/furniture.json';
import housingConfig from '../config/housing.json';
import interiorsConfig from '../config/interiors.json';
import jobsConfig from '../config/jobs.json';
import productsConfig from '../config/products.json';
import taxConfig from '../config/tax.json';
import trainScheduleConfig from '../config/trainSchedule.json';
import vehiclesJson from '../config/vehicles.json';
import workSystemConfig from '../config/workSystem.json';
import { db } from './firebase';
import { DEFAULT_DECAY_RATES, type ComputedSurvivalStats } from './stats';
import { computeFaintReviveOutcome, EFFECTIVE_POLICY_VERSION } from './vitals';

export {
  balanceConfig,
  bankConfig,
  businessConfig,
  clinicConfig,
  coursesConfig,
  economyConfig,
  furnitureConfig,
  housingConfig,
  jobsConfig,
  productsConfig,
  taxConfig,
  trainScheduleConfig,
  workSystemConfig,
};
export * from './jobRules';

export type ZoneId = 'cicalengka' | 'rancaekek' | 'bandung' | 'nagreg';

export const DEFAULT_SKILLS = {
  komunikasi: 0,
  fisik: 0,
  hitung: 0,
  teknis: 0,
};

export const GAME_EPOCH_MS = 1_704_067_200_000;
export const GAME_DAY_DURATION_MS = Number(balanceConfig.timeScale.gameDayDurationMs ?? 3_600_000);

const VERSIONED_CONFIG_IDS = new Set(['game', 'balance', 'economy', 'housing', 'jobs', 'clinic']);

export async function ensurePhase2Configs(): Promise<void> {
  const configs: Array<[string, Record<string, unknown>]> = [
    [
      'game',
      {
        dayDurationMs: GAME_DAY_DURATION_MS,
        epochMs: GAME_EPOCH_MS,
        hungerDecayPerHour: DEFAULT_DECAY_RATES.hungerDecayPerHour,
        thirstDecayPerHour: DEFAULT_DECAY_RATES.thirstDecayPerHour,
        energyDecayPerHour: DEFAULT_DECAY_RATES.energyDecayPerHour,
        startingMoney: Number(economyConfig.startingMoney ?? 100_000),
        policyVersion: EFFECTIVE_POLICY_VERSION,
      },
    ],
    [
      'balance',
      {
        ...(balanceConfig as unknown as Record<string, unknown>),
        policyVersion: EFFECTIVE_POLICY_VERSION,
      },
    ],
    ['jobs', { ...(jobsConfig as unknown as Record<string, unknown>), policyVersion: EFFECTIVE_POLICY_VERSION }],
    ['clinic', { ...(clinicConfig as unknown as Record<string, unknown>), policyVersion: EFFECTIVE_POLICY_VERSION }],
    ['courses', coursesConfig as unknown as Record<string, unknown>],
    ['trainSchedule', trainScheduleConfig as unknown as Record<string, unknown>],
    ['economy', { ...(economyConfig as unknown as Record<string, unknown>), policyVersion: EFFECTIVE_POLICY_VERSION }],
    ['housing', { ...(housingConfig as unknown as Record<string, unknown>), policyVersion: EFFECTIVE_POLICY_VERSION }],
    ['furniture', furnitureConfig as unknown as Record<string, unknown>],
    ['bank', bankConfig as unknown as Record<string, unknown>],
    ['business', businessConfig as unknown as Record<string, unknown>],
    ['products', productsConfig as unknown as Record<string, unknown>],
    ['tax', taxConfig as unknown as Record<string, unknown>],
    ['interiors', interiorsConfig as unknown as Record<string, unknown>],
    ['workSystem', { ...(workSystemConfig as unknown as Record<string, unknown>), policyVersion: EFFECTIVE_POLICY_VERSION }],
  ];

  for (const [id, payload] of configs) {
    const ref = db.collection('config').doc(id);
    const snap = await ref.get();
    const needsMigration =
      VERSIONED_CONFIG_IDS.has(id) && Number(snap.data()?.policyVersion || 0) < EFFECTIVE_POLICY_VERSION;
    if (!snap.exists || needsMigration) {
      await ref.set(payload, { merge: true });
    }
  }
}

export function appendTransaction(
  tx: Transaction,
  firestore: Firestore,
  uid: string,
  entry: {
    type: 'income' | 'expense' | 'penalty';
    category: string;
    amount: number;
    balanceAfter: number;
    description: string;
    nowMs: number;
  }
) {
  const txId = `tx_${entry.nowMs}_${Math.random().toString(36).slice(2, 7)}`;
  const ref = firestore.collection('characters').doc(uid).collection('transactions').doc(txId);
  tx.set(ref, {
    uid,
    type: entry.type,
    category: entry.category,
    amount: entry.amount,
    balanceAfter: entry.balanceAfter,
    description: entry.description.slice(0, 160),
    createdAtMs: entry.nowMs,
  });
}

export function applyFaintingOutcome(
  tx: Transaction,
  firestore: Firestore,
  uid: string,
  stats: ComputedSurvivalStats,
  currentMoney: number,
  currentFaintedCount: number,
  nowMs: number,
  _homeRespawnPos?: { x: number; y: number; z: number; rotY?: number } | null
) {
  if (!stats.didFaint) {
    return {
      fainted: false,
      money: currentMoney,
      cashPaid: 0,
      billedAmount: 0,
      totalFee: 0,
      billId: null as string | null,
      hospitalPos: null as { x: number; y: number; z: number; rotY?: number } | null,
      stats,
    };
  }

  const outcome = computeFaintReviveOutcome({
    currentMoney,
    currentStats: stats,
  });

  if (outcome.fee > 0) {
    appendTransaction(tx, firestore, uid, {
      type: 'penalty',
      category: 'pingsan',
      amount: outcome.fee,
      balanceAfter: outcome.nextMoney,
      description: 'Biaya evakuasi & perawatan darurat IGD Puskesmas Cicalengka',
      nowMs,
    });
  }

  let billId: string | null = null;
  if (outcome.billedAmount > 0) {
    billId = `hosp_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
    tx.set(firestore.collection('characters').doc(uid).collection('bills').doc(billId), {
      id: billId,
      uid,
      billType: 'hospital_emergency',
      title:
        outcome.fee > 0
          ? 'Sisa Tagihan IGD Rumah Sakit Cicalengka'
          : 'Tagihan IGD Rumah Sakit Cicalengka',
      periodIndex: 1,
      amount: outcome.billedAmount,
      baseAmount: outcome.billedAmount,
      lateFee: 0,
      totalDue: outcome.billedAmount,
      status: 'unpaid',
      dueAtMs: nowMs + 72_000_000,
    });
  }

  const penalty = clinicConfig.faintPenalty;
  const revivedStats = outcome.revivedStats;
  const respawnPos = {
    x: Number(penalty.hospitalPos.x),
    y: Number(penalty.hospitalPos.y || 1),
    z: Number(penalty.hospitalPos.z),
    rotY: Number(penalty.hospitalPos.rotY || 0),
  };

  tx.update(firestore.collection('characters').doc(uid), {
    money: outcome.nextMoney,
    health: revivedStats.health,
    hygiene: revivedStats.hygiene,
    mood: revivedStats.mood,
    currentZone: 'cicalengka',
    currentInteriorId: null,
    lastPosition: respawnPos,
    activeShift: null,
    activeWorkSession: null,
    activeSleep: null,
    activeTrip: null,
    activeOjekRide: null,
    passengerVehicleId: null,
    faintedCount: currentFaintedCount + 1,
    policyVersion: EFFECTIVE_POLICY_VERSION,
    statsUpdatedAt: Timestamp.fromMillis(nowMs),
    updatedAt: Timestamp.fromMillis(nowMs),
  });

  return {
    fainted: true,
    money: outcome.nextMoney,
    cashPaid: outcome.fee,
    billedAmount: outcome.billedAmount,
    totalFee: outcome.totalFee,
    billId,
    hospitalPos: respawnPos,
    zeroCashPenaltyApplied: outcome.zeroCashPenaltyApplied,
    stats: revivedStats,
  };
}

export function getDeterministicTrainState(nowMs: number) {
  const cycleMs = trainScheduleConfig.cycleRealMs;
  const elapsed = Math.max(0, nowMs - GAME_EPOCH_MS);
  const phaseMs = elapsed % cycleMs;

  const boardingOpen =
    phaseMs >= trainScheduleConfig.arriveEndMs && phaseMs <= trainScheduleConfig.boardingEndMs;

  let nextBoardingInSec = 0;
  if (phaseMs < trainScheduleConfig.arriveEndMs) {
    nextBoardingInSec = Math.ceil((trainScheduleConfig.arriveEndMs - phaseMs) / 1000);
  } else if (phaseMs > trainScheduleConfig.boardingEndMs) {
    nextBoardingInSec = Math.ceil((cycleMs - phaseMs + trainScheduleConfig.arriveEndMs) / 1000);
  }

  return {
    boardingOpen,
    phaseMs,
    nextBoardingInSec,
    boardingRemainingSec: boardingOpen
      ? Math.max(0, Math.ceil((trainScheduleConfig.boardingEndMs - phaseMs) / 1000))
      : 0,
  };
}

export function computeRankForJob(jobId: string, totalWorkSec: number) {
  const job = jobsConfig.jobs.find((j) => j.id === jobId);
  if (!job) return { title: 'Pekerja', rankIndex: 0, payMultiplier: 1 };

  let rankIndex = 0;
  for (let i = 0; i < job.ranks.length; i++) {
    if (totalWorkSec >= job.ranks[i].minTotalWorkSec) {
      rankIndex = i;
    }
  }
  const rank = job.ranks[rankIndex];
  return {
    title: rank.title,
    rankIndex,
    payMultiplier: rank.payMultiplier,
  };
}

export interface VehicleJobEligibilityResult {
  requiresVehicle: boolean;
  requiredSim: 'A' | 'C' | null;
  hasValidSim: boolean;
  qualifyingVehicles: Array<Record<string, unknown>>;
  operationalVehicles: Array<Record<string, unknown>>;
  activeDrivenMatch: Record<string, unknown> | null;
  preferredVehicle: Record<string, unknown> | null;
  bonusRate: number;
  bonusLabel: string | null;
  errorReason: string | null;
}

export function evaluateVehicleForJobServer(
  jobId: string,
  vehicles: Array<Record<string, unknown>>,
  drivingVehicleId: string | null | undefined,
  charData: Record<string, unknown>,
  nowMs: number
): VehicleJobEligibilityResult {
  const job = jobsConfig.jobs.find((j) => j.id === jobId) as
    | (typeof jobsConfig.jobs)[number] & {
        vehicleReq?: {
          requiredSim: 'A' | 'C';
          categories: string[];
          allowedModelIds?: string[];
          preferredModelIds?: string[];
          preferredAccessories?: string[];
        };
      }
    | undefined;

  const vReq = job?.vehicleReq;
  const simCActive = Boolean(
    (charData.simC as { active?: boolean; expiresAtMs?: number } | undefined)?.active &&
      (!(charData.simC as { expiresAtMs?: number }).expiresAtMs ||
        Number((charData.simC as { expiresAtMs?: number }).expiresAtMs) > nowMs)
  );
  const simAActive = Boolean(
    (charData.simA as { active?: boolean; expiresAtMs?: number } | undefined)?.active &&
      (!(charData.simA as { expiresAtMs?: number }).expiresAtMs ||
        Number((charData.simA as { expiresAtMs?: number }).expiresAtMs) > nowMs)
  );

  const models = vehiclesJson.models as Array<{
    id: string;
    category: string;
    trunkCapacity: number;
  }>;
  const accessories = vehiclesJson.accessories as Array<{ id: string; trunkBonus?: number }>;

  const usable = vehicles.filter((v) => v.status === 'parked' || v.status === 'driving');

  if (!vReq) {
    if (jobId === 'kurir') {
      const motors = usable.filter((v) => {
        const m = models.find((x) => x.id === v.modelId);
        return (m?.category || v.category) === 'motor' && Number(v.condition ?? 100) > 10 && Number(v.fuel ?? 0) > 0;
      });
      const drivenMotor = motors.find((v) => v.id === drivingVehicleId) || null;
      const picked =
        drivenMotor ||
        motors.find(
          (v) =>
            v.modelId === 'motor_ojek' ||
            (Array.isArray(v.accessories) && v.accessories.includes('box_kurir'))
        ) ||
        motors[0] ||
        null;
      let bonusRate = 0;
      let bonusLabel: string | null = null;
      if (picked) {
        const hasOjolOrBox =
          picked.modelId === 'motor_ojek' ||
          (Array.isArray(picked.accessories) && picked.accessories.includes('box_kurir'));
        bonusRate = hasOjolOrBox ? 0.3 : 0.15;
        bonusLabel = hasOjolOrBox ? 'Bonus Motor Ojol / Box Kurir +30%' : 'Bonus Kurir Bermotor +15%';
      }
      return {
        requiresVehicle: false,
        requiredSim: null,
        hasValidSim: true,
        qualifyingVehicles: motors,
        operationalVehicles: motors,
        activeDrivenMatch: drivenMotor,
        preferredVehicle: picked,
        bonusRate,
        bonusLabel,
        errorReason: null,
      };
    }

    return {
      requiresVehicle: false,
      requiredSim: null,
      hasValidSim: true,
      qualifyingVehicles: [],
      operationalVehicles: [],
      activeDrivenMatch: null,
      preferredVehicle: null,
      bonusRate: 0,
      bonusLabel: null,
      errorReason: null,
    };
  }

  const hasValidSim = vReq.requiredSim === 'A' ? simAActive : simCActive;
  const qualifying = usable.filter((v) => {
    const m = models.find((x) => x.id === v.modelId);
    const cat = String(m?.category || v.category || '');
    if (!vReq.categories.includes(cat)) return false;
    if (vReq.allowedModelIds && vReq.allowedModelIds.length > 0) {
      if (!vReq.allowedModelIds.includes(String(v.modelId))) return false;
    }
    return true;
  });

  const operational = qualifying.filter(
    (v) => Number(v.condition ?? 100) > 15 && Number(v.fuel ?? 0) > 0
  );
  const activeDrivenMatch = operational.find((v) => v.id === drivingVehicleId) || null;

  let preferredVehicle: Record<string, unknown> | null = activeDrivenMatch;
  if (!preferredVehicle && operational.length > 0) {
    preferredVehicle =
      operational.find((v) => {
        if (vReq.preferredModelIds?.includes(String(v.modelId))) return true;
        if (
          vReq.preferredAccessories &&
          Array.isArray(v.accessories) &&
          v.accessories.some((a) => vReq.preferredAccessories!.includes(String(a)))
        ) {
          return true;
        }
        return false;
      }) || operational[0];
  }

  let bonusRate = 0;
  let bonusLabel: string | null = null;
  if (preferredVehicle) {
    if (jobId === 'ojek_online') {
      const hasBoxOrOjol =
        preferredVehicle.modelId === 'motor_ojek' ||
        (Array.isArray(preferredVehicle.accessories) &&
          preferredVehicle.accessories.includes('box_kurir'));
      if (hasBoxOrOjol) {
        bonusRate = 0.2;
        bonusLabel = 'Bonus Motor Ojol / Box +20%';
      }
    } else if (jobId === 'sopir_angkot') {
      if (Number(preferredVehicle.condition ?? 0) >= 75) {
        bonusRate = 0.15;
        bonusLabel = 'Bonus Angkot Prima +15%';
      }
    } else if (jobId === 'sopir_logistik') {
      const m = models.find((x) => x.id === preferredVehicle!.modelId);
      const baseTrunk = Number(m?.trunkCapacity || 60);
      const accBonus = (Array.isArray(preferredVehicle.accessories) ? preferredVehicle.accessories : []).reduce(
        (sum: number, accId) => {
          const acc = accessories.find((a) => a.id === accId);
          return sum + Number(acc?.trunkBonus || 0);
        },
        0
      );
      const totalTrunk = baseTrunk + accBonus;
      bonusRate = Math.min(0.35, Math.max(0, Math.round(((totalTrunk - 50) / 150) * 100) / 100));
      if (bonusRate > 0) {
        bonusLabel = `Bonus Muatan ${totalTrunk} unit (+${Math.round(bonusRate * 100)}%)`;
      }
    }
  }

  let errorReason: string | null = null;
  if (!hasValidSim) {
    errorReason = `Butuh SIM ${vReq.requiredSim} aktif untuk pekerjaan ini. Ikuti ujian di Samsat Cicalengka.`;
  } else if (qualifying.length === 0) {
    if (jobId === 'sopir_angkot') {
      errorReason = 'Butuh memiliki kendaraan Angkot (mobil_angkot) untuk melamar & bekerja di trayek ini.';
    } else if (jobId === 'sopir_logistik') {
      errorReason = 'Butuh memiliki Pickup atau Truk Kecil untuk bekerja sebagai Sopir Logistik.';
    } else {
      errorReason = 'Butuh memiliki sepeda motor operasional untuk menjadi pengemudi Ojek Online.';
    }
  } else if (operational.length === 0) {
    errorReason = 'Kendaraan kerjamu habis bensin/baterai atau kondisi di bawah 15%. Isi di SPBU / servis di Bengkel dulu.';
  }

  return {
    requiresVehicle: true,
    requiredSim: vReq.requiredSim,
    hasValidSim,
    qualifyingVehicles: qualifying,
    operationalVehicles: operational,
    activeDrivenMatch,
    preferredVehicle,
    bonusRate,
    bonusLabel,
    errorReason,
  };
}
