"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getRuteArmadaConfig = getRuteArmadaConfig;
exports.isRuteArmadaWorkplace = isRuteArmadaWorkplace;
exports.getRuteWorkplaceConfig = getRuteWorkplaceConfig;
exports.getRuteExteriorStationCoords = getRuteExteriorStationCoords;
exports.createInitialRuteStationStates = createInitialRuteStationStates;
exports.normalizeRuteStationStates = normalizeRuteStationStates;
exports.normalizeRuteBatch = normalizeRuteBatch;
exports.generateRuteArmadaBatch = generateRuteArmadaBatch;
exports.getNextActionableStop = getNextActionableStop;
exports.validateRutePickupBatch = validateRutePickupBatch;
exports.validateRuteCompleteStop = validateRuteCompleteStop;
exports.validateRuteReturnParcel = validateRuteReturnParcel;
const traffic_json_1 = __importDefault(require("../config/traffic.json"));
const workSystem_json_1 = __importDefault(require("../config/workSystem.json"));
function createLocalRng(seed, salt = 0) {
    let state = (seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function getRuteArmadaConfig() {
    return workSystem_json_1.default.ruteArmada;
}
function isRuteArmadaWorkplace(workplaceId) {
    return (workplaceId === 'pos_kurir' ||
        workplaceId === 'pangkalan_ojek' ||
        workplaceId === 'terminal_angkot' ||
        workplaceId === 'pasar_grosir');
}
function getRuteWorkplaceConfig(workplaceId) {
    const cfg = getRuteArmadaConfig();
    if (workplaceId === 'pangkalan_ojek')
        return cfg.workplaces.pangkalan_ojek;
    if (workplaceId === 'terminal_angkot')
        return cfg.workplaces.terminal_angkot;
    if (workplaceId === 'pasar_grosir')
        return cfg.workplaces.pasar_grosir;
    return cfg.workplaces.pos_kurir;
}
function getRuteExteriorStationCoords(workplaceId) {
    if (!isRuteArmadaWorkplace(workplaceId))
        return null;
    const wpCfg = getRuteWorkplaceConfig(workplaceId);
    return wpCfg.stations;
}
function createInitialRuteStationStates(workplaceId) {
    void workplaceId;
    return {
        availablePoolCount: 8,
        totalBatchesDispatched: 0,
        totalStopsCompleted: 0,
        totalReturnedParcels: 0,
        lastDispatchedAtMs: 0,
    };
}
function normalizeRuteStationStates(raw, workplaceId) {
    const base = createInitialRuteStationStates(workplaceId);
    if (!raw || typeof raw !== 'object')
        return base;
    const r = raw;
    return {
        availablePoolCount: typeof r.availablePoolCount === 'number'
            ? Math.max(2, Math.min(12, Math.round(r.availablePoolCount)))
            : base.availablePoolCount,
        totalBatchesDispatched: typeof r.totalBatchesDispatched === 'number'
            ? Math.max(0, Math.round(r.totalBatchesDispatched))
            : 0,
        totalStopsCompleted: typeof r.totalStopsCompleted === 'number'
            ? Math.max(0, Math.round(r.totalStopsCompleted))
            : 0,
        totalReturnedParcels: typeof r.totalReturnedParcels === 'number'
            ? Math.max(0, Math.round(r.totalReturnedParcels))
            : 0,
        lastDispatchedAtMs: typeof r.lastDispatchedAtMs === 'number' ? Math.max(0, Math.round(r.lastDispatchedAtMs)) : 0,
    };
}
function normalizeRuteBatch(raw) {
    if (!raw || typeof raw !== 'object')
        return null;
    const r = raw;
    if (!Array.isArray(r.stops) || typeof r.workplaceId !== 'string')
        return null;
    if (!isRuteArmadaWorkplace(r.workplaceId))
        return null;
    return {
        batchIndex: typeof r.batchIndex === 'number' ? Math.max(0, Math.round(r.batchIndex)) : 0,
        workplaceId: r.workplaceId,
        sequential: Boolean(r.sequential),
        requiresVehicle: Boolean(r.requiresVehicle),
        loadPlanId: typeof r.loadPlanId === 'string' ? r.loadPlanId : null,
        weightKg: typeof r.weightKg === 'number' ? Math.max(0, Math.round(r.weightKg)) : 0,
        onboardPassengers: typeof r.onboardPassengers === 'number' ? Math.max(0, Math.round(r.onboardPassengers)) : 0,
        startedAtMs: typeof r.startedAtMs === 'number' ? Math.max(0, Math.round(r.startedAtMs)) : 0,
        stops: r.stops.map((s) => s),
    };
}
function generateRuteArmadaBatch(params) {
    const cfg = getRuteArmadaConfig();
    const batchIndex = Math.max(0, Math.floor(params.batchIndex));
    const rankIndex = Math.max(0, Math.floor(params.rankIndex ?? 0));
    const rng = createLocalRng(params.seed, batchIndex * 43 + 911);
    const nowMs = params.nowMs ?? Date.now();
    if (params.workplaceId === 'pos_kurir') {
        const wpCfg = cfg.workplaces.pos_kurir;
        const pool = [...wpCfg.targets];
        // Deterministic Fisher-Yates shuffle
        for (let i = pool.length - 1; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1));
            [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        const stopCount = rankIndex >= 2 ? 4 : rankIndex >= 1 ? 3 : 2;
        const selected = pool.slice(0, stopCount);
        const stops = selected.map((t, idx) => {
            const pinCode = wpCfg.pins[(batchIndex + idx + Math.floor(rng() * wpCfg.pins.length)) % wpCfg.pins.length] || '482';
            const isFragile = idx === 0 || (rankIndex >= 2 && idx === 2);
            const codAmount = rankIndex >= 1 && idx % 2 === 1
                ? wpCfg.codPool[(batchIndex + idx) % wpCfg.codPool.length] || 35000
                : 0;
            let unexpectedEvent = null;
            if (codAmount > 0 && (idx === 1 || rng() > 0.55)) {
                unexpectedEvent = 'cod_uang_besar';
            }
            else if (rankIndex >= 1 && codAmount === 0 && idx === 2) {
                unexpectedEvent = 'rumah_kosong';
            }
            const buyerPaidCash = codAmount > 0
                ? unexpectedEvent === 'cod_uang_besar'
                    ? codAmount <= 50000
                        ? 100000
                        : codAmount + 25000
                    : codAmount
                : 0;
            return {
                stopIndex: idx,
                stopId: `${t.id}_b${batchIndex}_${idx}`,
                unitKey: `pos_kurir_u${batchIndex * 4 + idx}`,
                label: t.label,
                x: t.x,
                z: t.z,
                kind: 'parcel',
                actorName: t.recipientName,
                resiCode: `KPE-${((params.seed + batchIndex * 17 + idx * 9) % 899) + 100}`,
                pinCode,
                manifestCode: `BATCH-${batchIndex + 1}`,
                isFragile,
                codAmount,
                buyerPaidCash,
                boarded: 0,
                alighted: 0,
                fareTotal: 0,
                unexpectedEvent,
                status: 'pending',
            };
        });
        return {
            batchIndex,
            workplaceId: 'pos_kurir',
            sequential: false,
            requiresVehicle: false,
            loadPlanId: null,
            weightKg: stopCount * 4,
            onboardPassengers: 0,
            startedAtMs: nowMs,
            stops,
        };
    }
    if (params.workplaceId === 'pangkalan_ojek') {
        const wpCfg = cfg.workplaces.pangkalan_ojek;
        const pairs = [...wpCfg.orderPairs];
        const primaryIdx = (batchIndex + Math.floor(rng() * pairs.length)) % pairs.length;
        const secondaryIdx = (primaryIdx + 1) % pairs.length;
        const p1 = pairs[primaryIdx];
        const p2 = pairs[secondaryIdx];
        const stops = [
            {
                stopIndex: 0,
                stopId: `${p1.pickup.id}_b${batchIndex}_0`,
                unitKey: `pangkalan_ojek_u${batchIndex * 4}`,
                label: p1.pickup.label,
                x: p1.pickup.x,
                z: p1.pickup.z,
                kind: 'ojek_pickup',
                actorName: p1.passengerName,
                resiCode: `OJL-${batchIndex + 1}A`,
                pinCode: 'SNI',
                manifestCode: `ORDER-${batchIndex + 1}A`,
                isFragile: false,
                codAmount: 0,
                buyerPaidCash: 0,
                boarded: 1,
                alighted: 0,
                fareTotal: p1.fareRp,
                unexpectedEvent: null,
                status: 'pending',
            },
            {
                stopIndex: 1,
                stopId: `${p1.dropoff.id}_b${batchIndex}_1`,
                unitKey: `pangkalan_ojek_u${batchIndex * 4 + 1}`,
                label: p1.dropoff.label,
                x: p1.dropoff.x,
                z: p1.dropoff.z,
                kind: 'ojek_dropoff',
                actorName: p1.passengerName,
                resiCode: `OJL-${batchIndex + 1}A`,
                pinCode: 'SNI',
                manifestCode: `ORDER-${batchIndex + 1}A`,
                isFragile: false,
                codAmount: rankIndex >= 1 ? p1.fareRp : 0,
                buyerPaidCash: rankIndex >= 1 ? p1.fareRp : 0,
                boarded: 0,
                alighted: 1,
                fareTotal: p1.fareRp,
                unexpectedEvent: rankIndex >= 1 && rng() > 0.5 ? 'penumpang_salah_halte' : null,
                status: 'pending',
            },
        ];
        if (rankIndex >= 1) {
            stops.push({
                stopIndex: 2,
                stopId: `ojek2_${p2.pickup.id}_b${batchIndex}_2`,
                unitKey: `pangkalan_ojek_u${batchIndex * 4 + 2}`,
                label: `Order #2 · ${p2.pickup.label}`,
                x: p2.pickup.x,
                z: p2.pickup.z,
                kind: 'ojek_pickup',
                actorName: p2.passengerName,
                resiCode: `OJL-${batchIndex + 1}B`,
                pinCode: 'SNI',
                manifestCode: `ORDER-${batchIndex + 1}B`,
                isFragile: false,
                codAmount: 0,
                buyerPaidCash: 0,
                boarded: 1,
                alighted: 0,
                fareTotal: p2.fareRp,
                unexpectedEvent: null,
                status: 'pending',
            });
            if (rankIndex >= 2) {
                stops.push({
                    stopIndex: 3,
                    stopId: `ojek2_${p2.dropoff.id}_b${batchIndex}_3`,
                    unitKey: `pangkalan_ojek_u${batchIndex * 4 + 3}`,
                    label: `Order #2 · ${p2.dropoff.label}`,
                    x: p2.dropoff.x,
                    z: p2.dropoff.z,
                    kind: 'ojek_dropoff',
                    actorName: p2.passengerName,
                    resiCode: `OJL-${batchIndex + 1}B`,
                    pinCode: 'SNI',
                    manifestCode: `ORDER-${batchIndex + 1}B`,
                    isFragile: false,
                    codAmount: p2.fareRp,
                    buyerPaidCash: p2.fareRp,
                    boarded: 0,
                    alighted: 1,
                    fareTotal: p2.fareRp,
                    unexpectedEvent: null,
                    status: 'pending',
                });
            }
        }
        return {
            batchIndex,
            workplaceId: 'pangkalan_ojek',
            sequential: true,
            requiresVehicle: true,
            loadPlanId: null,
            weightKg: 0,
            onboardPassengers: 0,
            startedAtMs: nowMs,
            stops,
        };
    }
    if (params.workplaceId === 'terminal_angkot') {
        const wpCfg = cfg.workplaces.terminal_angkot;
        const farePerSeat = Number(cfg.angkotFarePerSeat ?? 5000);
        const deltas = wpCfg.passengerDeltas;
        const passengerNames = ['Warga Stasiun', 'Ibu Belanja', 'Anak Sekolah', 'Karyawan Pabrik'];
        const stops = traffic_json_1.default.halteSpots.map((h, idx) => {
            const d = deltas[(idx + batchIndex) % deltas.length] ?? { boarded: 2, alighted: 1 };
            const fareTotal = d.boarded * farePerSeat;
            const unexpectedEvent = rankIndex >= 1 && idx === 2 ? 'penumpang_salah_halte' : null;
            return {
                stopIndex: idx,
                stopId: `${h.id}_b${batchIndex}`,
                unitKey: `terminal_angkot_u${batchIndex * 4 + idx}`,
                label: h.label,
                x: h.x,
                z: h.z,
                kind: 'angkot_halte',
                actorName: passengerNames[idx % passengerNames.length],
                resiCode: `TRY-${batchIndex + 1}-${idx + 1}`,
                pinCode: String(fareTotal),
                manifestCode: `TRAYEK-${batchIndex + 1}`,
                isFragile: false,
                codAmount: fareTotal,
                buyerPaidCash: fareTotal,
                boarded: d.boarded,
                alighted: d.alighted,
                fareTotal,
                unexpectedEvent,
                status: 'pending',
            };
        });
        return {
            batchIndex,
            workplaceId: 'terminal_angkot',
            sequential: true,
            requiresVehicle: true,
            loadPlanId: null,
            weightKg: 0,
            onboardPassengers: 0,
            startedAtMs: nowMs,
            stops,
        };
    }
    // pasar_grosir -> sopir_logistik
    const wpCfg = cfg.workplaces.pasar_grosir;
    const pool = [...wpCfg.deliverySpots];
    for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const dropCount = rankIndex >= 1 ? 3 : 2;
    const chosenDrops = pool.slice(0, dropCount);
    const chosenPlan = wpCfg.cargoLoadPlans.find((p) => p.id === params.loadPlanId) ?? wpCfg.cargoLoadPlans[0];
    const stops = chosenDrops.map((spot, idx) => {
        const manifestCode = wpCfg.manifests[(batchIndex + idx) % wpCfg.manifests.length] || 'SJ-204B';
        const codAmount = rankIndex >= 1 && idx === 1
            ? wpCfg.invoiceCodPool[(batchIndex + idx) % wpCfg.invoiceCodPool.length] || 60000
            : 0;
        const unexpectedEvent = rankIndex >= 1 && idx === 0 ? 'muatan_geser' : null;
        return {
            stopIndex: idx,
            stopId: `${spot.id}_b${batchIndex}_${idx}`,
            unitKey: `pasar_grosir_u${batchIndex * 4 + idx}`,
            label: spot.label,
            x: spot.x,
            z: spot.z,
            kind: 'logistik_drop',
            actorName: spot.receiverName,
            resiCode: manifestCode,
            pinCode: manifestCode,
            manifestCode,
            isFragile: idx === dropCount - 1,
            codAmount,
            buyerPaidCash: codAmount,
            boarded: 0,
            alighted: 0,
            fareTotal: 0,
            unexpectedEvent,
            status: 'pending',
        };
    });
    return {
        batchIndex,
        workplaceId: 'pasar_grosir',
        sequential: true,
        requiresVehicle: true,
        loadPlanId: chosenPlan.id,
        weightKg: chosenPlan.weightKg,
        onboardPassengers: 0,
        startedAtMs: nowMs,
        stops,
    };
}
function getNextActionableStop(batch) {
    if (!batch)
        return null;
    const pending = batch.stops.find((s) => s.status === 'pending');
    if (pending)
        return pending;
    return batch.stops.find((s) => s.status === 'needs_return') ?? null;
}
function validateRutePickupBatch(params) {
    if (!isRuteArmadaWorkplace(params.workplaceId)) {
        return { ok: false, reason: 'Lokasi kerja ini bukan stasiun rute armada.' };
    }
    const existing = normalizeRuteBatch(params.currentBatchRaw);
    if (existing && existing.stops.some((s) => s.status === 'pending' || s.status === 'needs_return')) {
        return {
            ok: false,
            reason: 'Selesaikan semua titik pada batch rute aktif terlebih dahulu sebelum muat ulang.',
        };
    }
    const cfg = getRuteArmadaConfig();
    const sub = (params.submissionRaw || {});
    const minBatchMs = Number(cfg.minBatchLoadMs ?? 1200);
    const measuredMs = typeof sub.carryDurationMs === 'number'
        ? sub.carryDurationMs
        : typeof sub.elapsedMs === 'number'
            ? sub.elapsedMs
            : params.elapsedSinceLastEventMs;
    if (measuredMs > 0 && measuredMs < minBatchMs) {
        return {
            ok: false,
            reason: 'Proses sortir & pemuatan di pangkalan terlalu singkat. Pastikan muatan disiapkan rapi.',
        };
    }
    if (params.workplaceId === 'pasar_grosir') {
        const wpCfg = cfg.workplaces.pasar_grosir;
        const planId = typeof sub.loadPlanId === 'string' && sub.loadPlanId.trim() ? sub.loadPlanId.trim() : 'balanced_sembako';
        const plan = wpCfg.cargoLoadPlans.find((p) => p.id === planId);
        if (!plan) {
            return { ok: false, reason: 'Rencana susunan muatan logistik tidak dikenal.' };
        }
        if (!plan.isBalanced || plan.weightKg > Number(cfg.logistikMaxWeightKg ?? 120)) {
            return {
                ok: false,
                reason: `Muatan ${plan.weightKg}kg melebihi batas gandar aman (${cfg.logistikMaxWeightKg}kg). Pilih susunan seimbang!`,
            };
        }
    }
    const batch = generateRuteArmadaBatch({
        workplaceId: params.workplaceId,
        seed: params.seed,
        batchIndex: params.batchIndex,
        rankIndex: params.rankIndex,
        loadPlanId: sub.loadPlanId ?? null,
        nowMs: params.nowMs,
    });
    const nextStationStates = {
        ...params.stationStates,
        availablePoolCount: Math.max(2, params.stationStates.availablePoolCount - 1),
        totalBatchesDispatched: params.stationStates.totalBatchesDispatched + 1,
        lastDispatchedAtMs: params.nowMs,
    };
    const carryingLabel = params.workplaceId === 'pos_kurir'
        ? `${batch.stops.length} Paket Batch #${batch.batchIndex + 1}`
        : params.workplaceId === 'pasar_grosir'
            ? `Kargo Grosir (${batch.weightKg}kg · ${batch.stops.length} toko)`
            : params.workplaceId === 'terminal_angkot'
                ? `Kartu Trayek Putaran #${batch.batchIndex + 1}`
                : `Order CikOjek #${batch.batchIndex + 1}`;
    return {
        ok: true,
        batch,
        nextStationStates,
        qualityScore: 95,
        carryingLabel,
        summaryNote: `${carryingLabel} berhasil dimuat. Ikuti panah 3D menuju titik pertama!`,
    };
}
function validateRuteCompleteStop(params) {
    const batch = normalizeRuteBatch(params.currentBatchRaw);
    if (!batch) {
        return {
            ok: false,
            reason: 'Ambil batch/order/trayek di pangkalan atau loket terlebih dahulu!',
        };
    }
    if (batch.workplaceId !== params.workplaceId) {
        return { ok: false, reason: 'Batch rute tidak cocok dengan tempat kerja aktif.' };
    }
    if (batch.requiresVehicle && !params.hasValidVehicle) {
        return {
            ok: false,
            reason: 'Kendaraan dinas yang sesuai syarat SIM & jenis armada wajib digunakan untuk titik ini.',
        };
    }
    const cfg = getRuteArmadaConfig();
    const minInterval = Number(cfg.minStopIntervalMs ?? 2800);
    if (params.priorStopCount > 0 && params.elapsedSinceLastEventMs < minInterval) {
        return {
            ok: false,
            reason: 'Waktu tempuh antar titik terlalu singkat / tidak wajar.',
        };
    }
    const sub = (params.submissionRaw || {});
    const targetStopIndex = batch.stops.findIndex((s) => s.stopId === sub.stopId && s.status === 'pending');
    if (targetStopIndex < 0) {
        return { ok: false, reason: 'Titik tujuan tidak ditemukan atau sudah diselesaikan.' };
    }
    if (batch.sequential) {
        const firstPendingIdx = batch.stops.findIndex((s) => s.status === 'pending');
        if (targetStopIndex !== firstPendingIdx) {
            return {
                ok: false,
                reason: `Ikuti urutan rute! Selesaikan "${batch.stops[firstPendingIdx]?.label}" terlebih dahulu.`,
            };
        }
    }
    const stop = batch.stops[targetStopIndex];
    if (params.coords && typeof params.coords.x === 'number' && typeof params.coords.z === 'number') {
        const dist = Math.hypot(params.coords.x - stop.x, params.coords.z - stop.z);
        const maxRadius = params.hasValidVehicle
            ? Number(cfg.stopArrivalRadiusVehicle ?? 8.0) + 6
            : Number(cfg.stopArrivalRadiusOnFoot ?? 5.5) + 4;
        if (dist > maxRadius) {
            return {
                ok: false,
                reason: `Dekati titik "${stop.label}" di peta 3D terlebih dahulu sebelum serah terima.`,
            };
        }
    }
    let qualityScore = 96;
    let isError = false;
    let incidentResolved = false;
    let codDelta = 0;
    let markedReturnOnly = false;
    let nextOnboard = batch.onboardPassengers;
    let summaryNote = `${stop.label} selesai!`;
    let nextStatus = 'delivered';
    if (params.workplaceId === 'pos_kurir') {
        if (stop.unexpectedEvent === 'rumah_kosong' && sub.actionMode === 'mark_return') {
            nextStatus = 'needs_return';
            markedReturnOnly = true;
            incidentResolved = true;
            qualityScore = 94;
            summaryNote = `Rumah ${stop.actorName} kosong — bawa paket ${stop.resiCode} kembali ke Rak Sortir Pos Kurir!`;
        }
        else {
            const pinClean = typeof sub.pinEntered === 'string' ? sub.pinEntered.trim() : '';
            if (pinClean !== stop.pinCode) {
                isError = true;
                qualityScore -= 28;
                summaryNote = `PIN serah terima ${stop.resiCode} salah (${pinClean || '-'}, seharusnya ${stop.pinCode}).`;
            }
            else {
                summaryNote = `Paket ${stop.resiCode} diterima ${stop.actorName} dengan PIN ${stop.pinCode}.`;
            }
            if (stop.unexpectedEvent === 'rumah_kosong' && sub.actionMode === 'safe_locker') {
                incidentResolved = true;
                qualityScore = Math.min(100, qualityScore + 2);
            }
            if (stop.isFragile && sub.isRaining && !sub.rainCoverApplied) {
                isError = true;
                qualityScore = Math.max(40, qualityScore - 22);
                summaryNote = `Paket pecah belah ${stop.resiCode} basah terkena hujan karena tanpa pelindung!`;
            }
            if (stop.codAmount > 0) {
                const expectedChange = Math.max(0, stop.buyerPaidCash - stop.codAmount);
                const givenChange = typeof sub.changeGivenRp === 'number' ? Math.round(sub.changeGivenRp) : expectedChange;
                if (Math.abs(givenChange - expectedChange) > 500) {
                    isError = true;
                    qualityScore = Math.max(40, qualityScore - 24);
                    summaryNote = `Kembalian COD ${stop.resiCode} meleset (seharusnya Rp ${expectedChange.toLocaleString('id-ID')}).`;
                }
                else if (stop.unexpectedEvent === 'cod_uang_besar') {
                    incidentResolved = true;
                }
                codDelta = stop.codAmount;
            }
        }
    }
    else if (params.workplaceId === 'pangkalan_ojek') {
        if (stop.kind === 'ojek_pickup') {
            if (sub.helmGiven === false) {
                isError = true;
                qualityScore -= 25;
                summaryNote = `Penumpang ${stop.actorName} berangkat tanpa helm SNI!`;
            }
            else {
                summaryNote = `${stop.actorName} memakai helm SNI & naik motor menuju tujuan.`;
            }
            nextOnboard = Math.min(1, nextOnboard + 1);
        }
        else {
            nextOnboard = Math.max(0, nextOnboard - 1);
            if (stop.unexpectedEvent === 'penumpang_salah_halte' && sub.rerouteConfirmed === false) {
                isError = true;
                qualityScore -= 22;
                summaryNote = `${stop.actorName} diturunkan sebelum titik koordinasi baru.`;
            }
            else {
                if (stop.unexpectedEvent === 'penumpang_salah_halte') {
                    incidentResolved = true;
                }
                summaryNote = `Order ${stop.resiCode} (${stop.actorName}) tiba di tujuan dengan rating prima!`;
            }
            if (stop.codAmount > 0) {
                codDelta = stop.codAmount;
            }
        }
    }
    else if (params.workplaceId === 'terminal_angkot') {
        const maxSeats = Number(cfg.angkotMaxSeats ?? 9);
        nextOnboard = Math.max(0, Math.min(maxSeats, nextOnboard - stop.alighted + stop.boarded));
        const collected = typeof sub.fareCollectedRp === 'number' ? Math.round(sub.fareCollectedRp) : stop.fareTotal;
        if (collected !== stop.fareTotal) {
            isError = true;
            qualityScore -= 25;
            summaryNote = `Ongkos di ${stop.label} tidak pas (terkumpul Rp ${collected.toLocaleString('id-ID')}, seharusnya Rp ${stop.fareTotal.toLocaleString('id-ID')}).`;
        }
        else {
            summaryNote = `${stop.label}: +${stop.boarded} naik, ${stop.alighted} turun · Ongkos Rp ${stop.fareTotal.toLocaleString('id-ID')} pas!`;
        }
        if (stop.unexpectedEvent === 'penumpang_salah_halte') {
            if (sub.rerouteConfirmed === false) {
                isError = true;
                qualityScore -= 18;
            }
            else {
                incidentResolved = true;
            }
        }
        codDelta = Math.max(0, collected);
    }
    else if (params.workplaceId === 'pasar_grosir') {
        const manifestInput = typeof sub.manifestMatched === 'string' ? sub.manifestMatched.trim().toUpperCase() : '';
        if (manifestInput !== stop.manifestCode) {
            isError = true;
            qualityScore -= 28;
            summaryNote = `Kode surat jalan di ${stop.label} tidak cocok (diberikan ${manifestInput || '-'}, seharusnya ${stop.manifestCode}).`;
        }
        else {
            summaryNote = `Kargo ${stop.manifestCode} dibongkar rapi di ${stop.label} (${stop.actorName}).`;
        }
        if (stop.unexpectedEvent === 'muatan_geser') {
            if (!sub.strapSecured) {
                isError = true;
                qualityScore = Math.max(40, qualityScore - 22);
                summaryNote = `Muatan bak bergeser di jalan dan belum diikat tali terpal sebelum bongkar!`;
            }
            else {
                incidentResolved = true;
            }
        }
        if (stop.codAmount > 0) {
            codDelta = stop.codAmount;
        }
    }
    const nextStops = batch.stops.map((s, idx) => idx === targetStopIndex ? { ...s, status: nextStatus } : s);
    const nextBatch = {
        ...batch,
        onboardPassengers: nextOnboard,
        stops: nextStops,
    };
    const nextStationStates = {
        ...params.stationStates,
        totalStopsCompleted: params.stationStates.totalStopsCompleted + (markedReturnOnly ? 0 : 1),
    };
    return {
        ok: true,
        nextBatch,
        nextStationStates,
        completedStop: { ...stop, status: nextStatus },
        markedReturnOnly,
        qualityScore: Math.max(35, Math.min(100, qualityScore)),
        isError,
        incidentResolved,
        codDelta,
        summaryNote,
    };
}
function validateRuteReturnParcel(params) {
    if (params.workplaceId !== 'pos_kurir') {
        return { ok: false, reason: 'Pengembalian paket retur hanya berlaku untuk Kurir Pos.' };
    }
    const batch = normalizeRuteBatch(params.currentBatchRaw);
    if (!batch) {
        return { ok: false, reason: 'Tidak ada batch paket kurir aktif.' };
    }
    const idx = batch.stops.findIndex((s) => s.status === 'needs_return' && (!params.stopId || s.stopId === params.stopId));
    if (idx < 0) {
        return { ok: false, reason: 'Tidak ada paket berstatus retur rumah kosong di tas kurirmu.' };
    }
    if (params.coords && typeof params.coords.x === 'number' && typeof params.coords.z === 'number') {
        const bay = getRuteWorkplaceConfig('pos_kurir').stations.loading_bay;
        const dist = Math.hypot(params.coords.x - bay.x, params.coords.z - bay.z);
        if (dist > 10) {
            return { ok: false, reason: 'Kembali ke Rak Sortir Pos Kurir untuk mencatat retur paket.' };
        }
    }
    const returnedStop = { ...batch.stops[idx], status: 'returned' };
    const nextBatch = {
        ...batch,
        stops: batch.stops.map((s, i) => (i === idx ? returnedStop : s)),
    };
    const nextStationStates = {
        ...params.stationStates,
        totalReturnedParcels: params.stationStates.totalReturnedParcels + 1,
    };
    return {
        ok: true,
        nextBatch,
        nextStationStates,
        returnedStop,
        qualityScore: 95,
        summaryNote: `Paket retur ${returnedStop.resiCode} (${returnedStop.label}) tercatat rapi di Rak Pos Kurir.`,
    };
}
//# sourceMappingURL=ruteArmadaRuntime.js.map