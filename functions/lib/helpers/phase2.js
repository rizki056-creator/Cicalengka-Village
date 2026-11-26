"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.GAME_DAY_DURATION_MS = exports.GAME_EPOCH_MS = exports.DEFAULT_SKILLS = exports.workSystemConfig = exports.trainScheduleConfig = exports.taxConfig = exports.productsConfig = exports.jobsConfig = exports.housingConfig = exports.furnitureConfig = exports.economyConfig = exports.coursesConfig = exports.clinicConfig = exports.businessConfig = exports.bankConfig = exports.balanceConfig = void 0;
exports.ensurePhase2Configs = ensurePhase2Configs;
exports.appendTransaction = appendTransaction;
exports.applyFaintingOutcome = applyFaintingOutcome;
exports.getDeterministicTrainState = getDeterministicTrainState;
exports.computeRankForJob = computeRankForJob;
exports.evaluateVehicleForJobServer = evaluateVehicleForJobServer;
const firestore_1 = require("firebase-admin/firestore");
const balance_json_1 = __importDefault(require("../config/balance.json"));
exports.balanceConfig = balance_json_1.default;
const bank_json_1 = __importDefault(require("../config/bank.json"));
exports.bankConfig = bank_json_1.default;
const business_json_1 = __importDefault(require("../config/business.json"));
exports.businessConfig = business_json_1.default;
const clinic_json_1 = __importDefault(require("../config/clinic.json"));
exports.clinicConfig = clinic_json_1.default;
const courses_json_1 = __importDefault(require("../config/courses.json"));
exports.coursesConfig = courses_json_1.default;
const economy_json_1 = __importDefault(require("../config/economy.json"));
exports.economyConfig = economy_json_1.default;
const furniture_json_1 = __importDefault(require("../config/furniture.json"));
exports.furnitureConfig = furniture_json_1.default;
const housing_json_1 = __importDefault(require("../config/housing.json"));
exports.housingConfig = housing_json_1.default;
const interiors_json_1 = __importDefault(require("../config/interiors.json"));
const jobs_json_1 = __importDefault(require("../config/jobs.json"));
exports.jobsConfig = jobs_json_1.default;
const products_json_1 = __importDefault(require("../config/products.json"));
exports.productsConfig = products_json_1.default;
const tax_json_1 = __importDefault(require("../config/tax.json"));
exports.taxConfig = tax_json_1.default;
const trainSchedule_json_1 = __importDefault(require("../config/trainSchedule.json"));
exports.trainScheduleConfig = trainSchedule_json_1.default;
const vehicles_json_1 = __importDefault(require("../config/vehicles.json"));
const workSystem_json_1 = __importDefault(require("../config/workSystem.json"));
exports.workSystemConfig = workSystem_json_1.default;
const firebase_1 = require("./firebase");
const stats_1 = require("./stats");
const vitals_1 = require("./vitals");
__exportStar(require("./jobRules"), exports);
exports.DEFAULT_SKILLS = {
    komunikasi: 0,
    fisik: 0,
    hitung: 0,
    teknis: 0,
};
exports.GAME_EPOCH_MS = 1_704_067_200_000;
exports.GAME_DAY_DURATION_MS = Number(balance_json_1.default.timeScale.gameDayDurationMs ?? 3_600_000);
const VERSIONED_CONFIG_IDS = new Set(['game', 'balance', 'economy', 'housing', 'jobs', 'clinic']);
async function ensurePhase2Configs() {
    const configs = [
        [
            'game',
            {
                dayDurationMs: exports.GAME_DAY_DURATION_MS,
                epochMs: exports.GAME_EPOCH_MS,
                hungerDecayPerHour: stats_1.DEFAULT_DECAY_RATES.hungerDecayPerHour,
                thirstDecayPerHour: stats_1.DEFAULT_DECAY_RATES.thirstDecayPerHour,
                energyDecayPerHour: stats_1.DEFAULT_DECAY_RATES.energyDecayPerHour,
                startingMoney: Number(economy_json_1.default.startingMoney ?? 100_000),
                policyVersion: vitals_1.EFFECTIVE_POLICY_VERSION,
            },
        ],
        [
            'balance',
            {
                ...balance_json_1.default,
                policyVersion: vitals_1.EFFECTIVE_POLICY_VERSION,
            },
        ],
        ['jobs', { ...jobs_json_1.default, policyVersion: vitals_1.EFFECTIVE_POLICY_VERSION }],
        ['clinic', { ...clinic_json_1.default, policyVersion: vitals_1.EFFECTIVE_POLICY_VERSION }],
        ['courses', courses_json_1.default],
        ['trainSchedule', trainSchedule_json_1.default],
        ['economy', { ...economy_json_1.default, policyVersion: vitals_1.EFFECTIVE_POLICY_VERSION }],
        ['housing', { ...housing_json_1.default, policyVersion: vitals_1.EFFECTIVE_POLICY_VERSION }],
        ['furniture', furniture_json_1.default],
        ['bank', bank_json_1.default],
        ['business', business_json_1.default],
        ['products', products_json_1.default],
        ['tax', tax_json_1.default],
        ['interiors', interiors_json_1.default],
        ['workSystem', { ...workSystem_json_1.default, policyVersion: vitals_1.EFFECTIVE_POLICY_VERSION }],
    ];
    for (const [id, payload] of configs) {
        const ref = firebase_1.db.collection('config').doc(id);
        const snap = await ref.get();
        const needsMigration = VERSIONED_CONFIG_IDS.has(id) && Number(snap.data()?.policyVersion || 0) < vitals_1.EFFECTIVE_POLICY_VERSION;
        if (!snap.exists || needsMigration) {
            await ref.set(payload, { merge: true });
        }
    }
}
function appendTransaction(tx, firestore, uid, entry) {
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
function applyFaintingOutcome(tx, firestore, uid, stats, currentMoney, currentFaintedCount, nowMs, _homeRespawnPos) {
    if (!stats.didFaint) {
        return {
            fainted: false,
            money: currentMoney,
            cashPaid: 0,
            billedAmount: 0,
            totalFee: 0,
            billId: null,
            hospitalPos: null,
            stats,
        };
    }
    const outcome = (0, vitals_1.computeFaintReviveOutcome)({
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
    let billId = null;
    if (outcome.billedAmount > 0) {
        billId = `hosp_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
        tx.set(firestore.collection('characters').doc(uid).collection('bills').doc(billId), {
            id: billId,
            uid,
            billType: 'hospital_emergency',
            title: outcome.fee > 0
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
    const penalty = clinic_json_1.default.faintPenalty;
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
        policyVersion: vitals_1.EFFECTIVE_POLICY_VERSION,
        statsUpdatedAt: firestore_1.Timestamp.fromMillis(nowMs),
        updatedAt: firestore_1.Timestamp.fromMillis(nowMs),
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
function getDeterministicTrainState(nowMs) {
    const cycleMs = trainSchedule_json_1.default.cycleRealMs;
    const elapsed = Math.max(0, nowMs - exports.GAME_EPOCH_MS);
    const phaseMs = elapsed % cycleMs;
    const boardingOpen = phaseMs >= trainSchedule_json_1.default.arriveEndMs && phaseMs <= trainSchedule_json_1.default.boardingEndMs;
    let nextBoardingInSec = 0;
    if (phaseMs < trainSchedule_json_1.default.arriveEndMs) {
        nextBoardingInSec = Math.ceil((trainSchedule_json_1.default.arriveEndMs - phaseMs) / 1000);
    }
    else if (phaseMs > trainSchedule_json_1.default.boardingEndMs) {
        nextBoardingInSec = Math.ceil((cycleMs - phaseMs + trainSchedule_json_1.default.arriveEndMs) / 1000);
    }
    return {
        boardingOpen,
        phaseMs,
        nextBoardingInSec,
        boardingRemainingSec: boardingOpen
            ? Math.max(0, Math.ceil((trainSchedule_json_1.default.boardingEndMs - phaseMs) / 1000))
            : 0,
    };
}
function computeRankForJob(jobId, totalWorkSec) {
    const job = jobs_json_1.default.jobs.find((j) => j.id === jobId);
    if (!job)
        return { title: 'Pekerja', rankIndex: 0, payMultiplier: 1 };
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
function evaluateVehicleForJobServer(jobId, vehicles, drivingVehicleId, charData, nowMs) {
    const job = jobs_json_1.default.jobs.find((j) => j.id === jobId);
    const vReq = job?.vehicleReq;
    const simCActive = Boolean(charData.simC?.active &&
        (!charData.simC.expiresAtMs ||
            Number(charData.simC.expiresAtMs) > nowMs));
    const simAActive = Boolean(charData.simA?.active &&
        (!charData.simA.expiresAtMs ||
            Number(charData.simA.expiresAtMs) > nowMs));
    const models = vehicles_json_1.default.models;
    const accessories = vehicles_json_1.default.accessories;
    const usable = vehicles.filter((v) => v.status === 'parked' || v.status === 'driving');
    if (!vReq) {
        if (jobId === 'kurir') {
            const motors = usable.filter((v) => {
                const m = models.find((x) => x.id === v.modelId);
                return (m?.category || v.category) === 'motor' && Number(v.condition ?? 100) > 10 && Number(v.fuel ?? 0) > 0;
            });
            const drivenMotor = motors.find((v) => v.id === drivingVehicleId) || null;
            const picked = drivenMotor ||
                motors.find((v) => v.modelId === 'motor_ojek' ||
                    (Array.isArray(v.accessories) && v.accessories.includes('box_kurir'))) ||
                motors[0] ||
                null;
            let bonusRate = 0;
            let bonusLabel = null;
            if (picked) {
                const hasOjolOrBox = picked.modelId === 'motor_ojek' ||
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
        if (!vReq.categories.includes(cat))
            return false;
        if (vReq.allowedModelIds && vReq.allowedModelIds.length > 0) {
            if (!vReq.allowedModelIds.includes(String(v.modelId)))
                return false;
        }
        return true;
    });
    const operational = qualifying.filter((v) => Number(v.condition ?? 100) > 15 && Number(v.fuel ?? 0) > 0);
    const activeDrivenMatch = operational.find((v) => v.id === drivingVehicleId) || null;
    let preferredVehicle = activeDrivenMatch;
    if (!preferredVehicle && operational.length > 0) {
        preferredVehicle =
            operational.find((v) => {
                if (vReq.preferredModelIds?.includes(String(v.modelId)))
                    return true;
                if (vReq.preferredAccessories &&
                    Array.isArray(v.accessories) &&
                    v.accessories.some((a) => vReq.preferredAccessories.includes(String(a)))) {
                    return true;
                }
                return false;
            }) || operational[0];
    }
    let bonusRate = 0;
    let bonusLabel = null;
    if (preferredVehicle) {
        if (jobId === 'ojek_online') {
            const hasBoxOrOjol = preferredVehicle.modelId === 'motor_ojek' ||
                (Array.isArray(preferredVehicle.accessories) &&
                    preferredVehicle.accessories.includes('box_kurir'));
            if (hasBoxOrOjol) {
                bonusRate = 0.2;
                bonusLabel = 'Bonus Motor Ojol / Box +20%';
            }
        }
        else if (jobId === 'sopir_angkot') {
            if (Number(preferredVehicle.condition ?? 0) >= 75) {
                bonusRate = 0.15;
                bonusLabel = 'Bonus Angkot Prima +15%';
            }
        }
        else if (jobId === 'sopir_logistik') {
            const m = models.find((x) => x.id === preferredVehicle.modelId);
            const baseTrunk = Number(m?.trunkCapacity || 60);
            const accBonus = (Array.isArray(preferredVehicle.accessories) ? preferredVehicle.accessories : []).reduce((sum, accId) => {
                const acc = accessories.find((a) => a.id === accId);
                return sum + Number(acc?.trunkBonus || 0);
            }, 0);
            const totalTrunk = baseTrunk + accBonus;
            bonusRate = Math.min(0.35, Math.max(0, Math.round(((totalTrunk - 50) / 150) * 100) / 100));
            if (bonusRate > 0) {
                bonusLabel = `Bonus Muatan ${totalTrunk} unit (+${Math.round(bonusRate * 100)}%)`;
            }
        }
    }
    let errorReason = null;
    if (!hasValidSim) {
        errorReason = `Butuh SIM ${vReq.requiredSim} aktif untuk pekerjaan ini. Ikuti ujian di Samsat Cicalengka.`;
    }
    else if (qualifying.length === 0) {
        if (jobId === 'sopir_angkot') {
            errorReason = 'Butuh memiliki kendaraan Angkot (mobil_angkot) untuk melamar & bekerja di trayek ini.';
        }
        else if (jobId === 'sopir_logistik') {
            errorReason = 'Butuh memiliki Pickup atau Truk Kecil untuk bekerja sebagai Sopir Logistik.';
        }
        else {
            errorReason = 'Butuh memiliki sepeda motor operasional untuk menjadi pengemudi Ojek Online.';
        }
    }
    else if (operational.length === 0) {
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
//# sourceMappingURL=phase2.js.map