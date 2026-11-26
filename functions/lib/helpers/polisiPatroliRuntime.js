"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isPolisiWorkplace = isPolisiWorkplace;
exports.getPolisiConfig = getPolisiConfig;
exports.getPolisiIndoorCoords = getPolisiIndoorCoords;
exports.createInitialPolisiStationStates = createInitialPolisiStationStates;
exports.normalizePolisiStationStates = normalizePolisiStationStates;
exports.generatePolisiSpktCase = generatePolisiSpktCase;
exports.generatePolisiTrafficTask = generatePolisiTrafficTask;
exports.generatePolisiTkpTask = generatePolisiTkpTask;
exports.normalizePolisiSpktCase = normalizePolisiSpktCase;
exports.normalizePolisiTrafficTask = normalizePolisiTrafficTask;
exports.normalizePolisiTkpTask = normalizePolisiTkpTask;
exports.validatePolisiEquipGear = validatePolisiEquipGear;
exports.validatePolisiSpktService = validatePolisiSpktService;
exports.validatePolisiTrafficStop = validatePolisiTrafficStop;
exports.validatePolisiFieldIncident = validatePolisiFieldIncident;
exports.validatePolisiCellCheck = validatePolisiCellCheck;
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
function isPolisiWorkplace(workplaceId) {
    return workplaceId === 'polsek';
}
function getPolisiConfig() {
    return workSystem_json_1.default.polisiPatroli;
}
function getPolisiIndoorCoords() {
    return workSystem_json_1.default.polisiPatroli.stations;
}
function createInitialPolisiStationStates() {
    return {
        cellInspectionNeeded: false,
        cellInspectionsCount: 0,
        spktCasesClosed: 0,
        trafficStopsClosed: 0,
        tkpResolvedCount: 0,
        lastCellCheckedAtMs: 0,
    };
}
function normalizePolisiStationStates(raw) {
    const base = createInitialPolisiStationStates();
    if (!raw || typeof raw !== 'object')
        return base;
    const r = raw;
    return {
        cellInspectionNeeded: Boolean(r.cellInspectionNeeded),
        cellInspectionsCount: typeof r.cellInspectionsCount === 'number' ? Math.max(0, Math.round(r.cellInspectionsCount)) : 0,
        spktCasesClosed: typeof r.spktCasesClosed === 'number' ? Math.max(0, Math.round(r.spktCasesClosed)) : 0,
        trafficStopsClosed: typeof r.trafficStopsClosed === 'number' ? Math.max(0, Math.round(r.trafficStopsClosed)) : 0,
        tkpResolvedCount: typeof r.tkpResolvedCount === 'number' ? Math.max(0, Math.round(r.tkpResolvedCount)) : 0,
        lastCellCheckedAtMs: typeof r.lastCellCheckedAtMs === 'number' ? Math.max(0, Math.round(r.lastCellCheckedAtMs)) : 0,
    };
}
function generatePolisiSpktCase(params) {
    const cfg = getPolisiConfig();
    const rank = Math.max(0, Math.floor(params.rankIndex));
    const pool = cfg.spktCases.filter((c) => Number(c.minRank ?? 0) <= rank);
    const safePool = pool.length > 0 ? pool : cfg.spktCases.slice(0, 2);
    const rng = createLocalRng(params.seed, params.caseIndex * 31 + 17);
    const idx = (params.caseIndex + Math.floor(rng() * safePool.length)) % safePool.length;
    const picked = safePool[idx];
    // Deterministik acak urutan opsi supaya tidak selalu pilihan pertama
    const options = [...picked.options];
    const shift = params.caseIndex % options.length;
    const rotated = [...options.slice(shift), ...options.slice(0, shift)];
    return {
        unitKey: `polsek_spkt_${params.caseIndex}`,
        caseIndex: params.caseIndex,
        caseId: picked.id,
        title: picked.title,
        applicantRole: picked.applicantRole,
        docCode: picked.docCode,
        checklistHint: picked.checklistHint,
        minRank: Number(picked.minRank ?? 0),
        options: rotated,
        status: 'pending',
    };
}
function generatePolisiTrafficTask(params) {
    const cfg = getPolisiConfig();
    const rank = Math.max(0, Math.floor(params.rankIndex));
    const spots = cfg.trafficPatrolSpots.filter((s) => Number(s.minRank ?? 0) <= rank);
    const safeSpots = spots.length > 0 ? spots : cfg.trafficPatrolSpots.slice(0, 2);
    const rng = createLocalRng(params.seed, params.trafficIndex * 53 + 71);
    const spot = safeSpots[(params.trafficIndex + Math.floor(rng() * safeSpots.length)) % safeSpots.length];
    const veh = cfg.vehicleProfiles[(params.trafficIndex + Math.floor(rng() * cfg.vehicleProfiles.length)) %
        cfg.vehicleProfiles.length];
    const speedLimit = Number(spot.speedLimitKmh ?? 35);
    const measuredSpeedKmh = Math.max(15, speedLimit + Number(veh.speedDeltaKmh ?? 0));
    return {
        unitKey: `polsek_traffic_${params.trafficIndex}`,
        trafficIndex: params.trafficIndex,
        spotId: spot.id,
        spotLabel: spot.label,
        x: spot.x,
        z: spot.z,
        speedLimitKmh: speedLimit,
        measuredSpeedKmh,
        vehicleType: veh.vehicleType,
        plate: veh.plate,
        driverName: veh.driverName,
        stnkValid: Boolean(veh.stnkValid),
        simValid: Boolean(veh.simValid),
        hasBribe: Boolean(veh.hasBribe),
        minRank: Number(spot.minRank ?? 0),
        status: 'pending',
    };
}
function generatePolisiTkpTask(params) {
    const cfg = getPolisiConfig();
    const rank = Math.max(0, Math.floor(params.rankIndex));
    const tkps = cfg.tkpLocations.filter((t) => Number(t.minRank ?? 0) <= rank);
    const safeTkps = tkps.length > 0 ? tkps : cfg.tkpLocations.slice(0, 2);
    const rng = createLocalRng(params.seed, params.tkpIndex * 67 + 113);
    const tkp = safeTkps[(params.tkpIndex + Math.floor(rng() * safeTkps.length)) % safeTkps.length];
    return {
        unitKey: `polsek_tkp_${params.tkpIndex}`,
        tkpIndex: params.tkpIndex,
        tkpId: tkp.id,
        title: tkp.title,
        kind: tkp.kind,
        x: tkp.x,
        z: tkp.z,
        minRank: Number(tkp.minRank ?? 0),
        partyA: tkp.partyA,
        partyB: tkp.partyB,
        recommendedChoice: tkp.recommendedChoice,
        description: tkp.description,
        status: 'pending',
    };
}
function normalizePolisiSpktCase(raw) {
    if (!raw || typeof raw !== 'object')
        return null;
    const r = raw;
    if (typeof r.unitKey !== 'string' || typeof r.caseId !== 'string' || !Array.isArray(r.options)) {
        return null;
    }
    return r;
}
function normalizePolisiTrafficTask(raw) {
    if (!raw || typeof raw !== 'object')
        return null;
    const r = raw;
    if (typeof r.unitKey !== 'string' || typeof r.spotId !== 'string') {
        return null;
    }
    return r;
}
function normalizePolisiTkpTask(raw) {
    if (!raw || typeof raw !== 'object')
        return null;
    const r = raw;
    if (typeof r.unitKey !== 'string' || typeof r.tkpId !== 'string') {
        return null;
    }
    return r;
}
function validatePolisiEquipGear(params) {
    if (params.gearEquipped) {
        return { ok: false, reason: 'Perlengkapan patroli (HT, Radar & Tas Bukti) sudah terpasang.' };
    }
    if (typeof params.carryDurationMs === 'number' && params.carryDurationMs < 400) {
        return { ok: false, reason: 'Ambil perlengkapan dari lemari dengan tertib terlebih dahulu.' };
    }
    return {
        ok: true,
        summaryNote: 'Tas Pemeriksaan, HT & Radar Kecepatan siap! Tugas SPKT & Patroli Kota terbuka.',
    };
}
function validatePolisiSpktService(params) {
    if (!params.gearEquipped) {
        return {
            ok: false,
            reason: 'Ambil perlengkapan dinas & surat tugas di Lemari Berkas Polsek terlebih dahulu.',
        };
    }
    if (!params.activeCase || params.activeCase.status !== 'pending') {
        return { ok: false, reason: 'Belum ada berkas laporan SPKT aktif di Meja Penyidik.' };
    }
    if (params.activeCase.minRank > params.rankIndex) {
        return { ok: false, reason: 'Jenjang kepangkatan belum mencukupi untuk berkas kasus ini.' };
    }
    const cfg = getPolisiConfig();
    const minMs = Number(cfg.minServiceDurationMs ?? 1400);
    if (params.priorCount > 0 && params.elapsedSinceLastEventMs < minMs) {
        return { ok: false, reason: 'Pemeriksaan berkas SPKT terlalu cepat.' };
    }
    const sub = (params.submissionRaw || {});
    const chosen = params.activeCase.options.find((o) => o.id === sub.optionId);
    if (!chosen) {
        return { ok: false, reason: 'Pilih tindakan penyidikan SPKT yang valid terlebih dahulu.' };
    }
    if (chosen.isCorrect) {
        return {
            ok: true,
            qualityScore: 96,
            isError: false,
            integrityDelta: 2,
            summaryNote: `${params.activeCase.docCode} (${params.activeCase.title}) diselesaikan sesuai prosedur!`,
        };
    }
    return {
        ok: true,
        qualityScore: 48,
        isError: true,
        integrityDelta: -10,
        summaryNote: `Kesalahan prosedur pada ${params.activeCase.docCode} (${chosen.label}).`,
    };
}
function validatePolisiTrafficStop(params) {
    if (!params.gearEquipped) {
        return { ok: false, reason: 'Ambil Radar Kecepatan & HT di Lemari Berkas Polsek dahulu!' };
    }
    if (!params.activeTask || params.activeTask.status !== 'pending') {
        return { ok: false, reason: 'Tidak ada titik pos patroli lalu lintas yang aktif.' };
    }
    if (params.activeTask.minRank > params.rankIndex) {
        return { ok: false, reason: 'Pos patroli ini khusus jenjang polisi lebih tinggi.' };
    }
    const cfg = getPolisiConfig();
    const minMs = Number(cfg.minPatrolIntervalMs ?? 2200);
    if (params.priorCount > 0 && params.elapsedSinceLastEventMs < minMs) {
        return { ok: false, reason: 'Jeda antar pemeriksaan patroli jalan terlalu singkat.' };
    }
    if (params.coords && typeof params.coords.x === 'number' && typeof params.coords.z === 'number') {
        const dist = Math.hypot(params.coords.x - params.activeTask.x, params.coords.z - params.activeTask.z);
        const maxRadius = Number(cfg.patrolArrivalRadiusMeters ?? 9.5) + 9;
        if (dist > maxRadius) {
            return {
                ok: false,
                reason: `Dekati "${params.activeTask.spotLabel}" di jalan raya Cicalengka terlebih dahulu.`,
            };
        }
    }
    const sub = (params.submissionRaw || {});
    const task = params.activeTask;
    const isOverSpeed = task.measuredSpeedKmh > task.speedLimitKmh;
    const isSevereViolation = !task.stnkValid || !task.simValid || task.measuredSpeedKmh - task.speedLimitKmh > 15;
    const hasAnyViolation = isOverSpeed || !task.stnkValid || !task.simValid;
    if (sub.decision === 'terima_suap') {
        const penalty = Number(cfg.bribeIntegrityPenalty ?? 35);
        return {
            ok: true,
            qualityScore: 22,
            isError: true,
            incidentResolved: false,
            integrityDelta: -penalty,
            bribeAccepted: true,
            summaryNote: `PELANGGARAN PROPAM: Menerima suap dari ${task.driverName} (${task.plate})! Integritas turun -${penalty}.`,
        };
    }
    if (sub.decision === 'tolak_suap_tilang') {
        if (!hasAnyViolation) {
            return {
                ok: true,
                qualityScore: 46,
                isError: true,
                incidentResolved: false,
                integrityDelta: -12,
                bribeAccepted: false,
                summaryNote: `${task.driverName} tidak melanggar — tidak perlu ditilang.`,
            };
        }
        return {
            ok: true,
            qualityScore: 99,
            isError: false,
            incidentResolved: task.hasBribe,
            integrityDelta: 5,
            bribeAccepted: false,
            summaryNote: task.hasBribe
                ? `Tegas! Tawaran damai ${task.driverName} ditolak & E-Tilang resmi diterbitkan!`
                : `E-Tilang resmi diterbitkan untuk ${task.plate}.`,
        };
    }
    if (sub.decision === 'tilang_resmi') {
        if (!hasAnyViolation) {
            return {
                ok: true,
                qualityScore: 44,
                isError: true,
                incidentResolved: false,
                integrityDelta: -14,
                bribeAccepted: false,
                summaryNote: `Salah tilang! ${task.driverName} (${task.plate}) taat kecepatan & STNK/SIM lengkap.`,
            };
        }
        return {
            ok: true,
            qualityScore: 95,
            isError: false,
            incidentResolved: task.hasBribe,
            integrityDelta: 2,
            bribeAccepted: false,
            summaryNote: `Tilang resmi tercatat untuk ${task.vehicleType} ${task.plate} (${task.measuredSpeedKmh} km/j).`,
        };
    }
    if (sub.decision === 'teguran_simpatik') {
        if (isSevereViolation) {
            return {
                ok: true,
                qualityScore: 58,
                isError: true,
                incidentResolved: false,
                integrityDelta: -8,
                bribeAccepted: false,
                summaryNote: `Pelanggaran berat / surat mati (${task.plate}) seharusnya dikenai Tilang Resmi.`,
            };
        }
        return {
            ok: true,
            qualityScore: hasAnyViolation ? 90 : 82,
            isError: false,
            incidentResolved: false,
            integrityDelta: 1,
            bribeAccepted: false,
            summaryNote: `Teguran simpatik edukatif diberikan kepada ${task.driverName}.`,
        };
    }
    if (sub.decision === 'bebaskan') {
        if (hasAnyViolation) {
            return {
                ok: true,
                qualityScore: 46,
                isError: true,
                incidentResolved: false,
                integrityDelta: -12,
                bribeAccepted: false,
                summaryNote: `${task.driverName} melanggar (${!task.stnkValid ? 'STNK mati' : !task.simValid ? 'tanpa SIM' : 'ngebut'}) tetapi dibiarkan lolos!`,
            };
        }
        return {
            ok: true,
            qualityScore: 96,
            isError: false,
            incidentResolved: false,
            integrityDelta: 2,
            bribeAccepted: false,
            summaryNote: `${task.vehicleType} ${task.plate} taat aturan — dipersilakan melintas tertib.`,
        };
    }
    return { ok: false, reason: 'Keputusan pemeriksaan lalu lintas tidak valid.' };
}
function validatePolisiFieldIncident(params) {
    if (!params.gearEquipped) {
        return { ok: false, reason: 'Ambil HT & perlengkapan patroli di Lemari Berkas Polsek dahulu!' };
    }
    if (!params.activeTask || params.activeTask.status !== 'pending') {
        return { ok: false, reason: 'Tidak ada panggilan TKP aktif dari radio HT.' };
    }
    if (params.activeTask.minRank > params.rankIndex) {
        return { ok: false, reason: 'Penanganan TKP ini membutuhkan jenjang polisi lebih tinggi.' };
    }
    const cfg = getPolisiConfig();
    const minMs = Number(cfg.minPatrolIntervalMs ?? 2200);
    if (params.priorCount > 0 && params.elapsedSinceLastEventMs < minMs) {
        return { ok: false, reason: 'Penanganan TKP terlalu cepat.' };
    }
    if (params.coords && typeof params.coords.x === 'number' && typeof params.coords.z === 'number') {
        const dist = Math.hypot(params.coords.x - params.activeTask.x, params.coords.z - params.activeTask.z);
        const maxRadius = Number(cfg.patrolArrivalRadiusMeters ?? 9.5) + 9;
        if (dist > maxRadius) {
            return {
                ok: false,
                reason: `Datangi lokasi TKP "${params.activeTask.title}" terlebih dahulu.`,
            };
        }
    }
    const sub = (params.submissionRaw || {});
    const validChoices = ['mediasi_damai', 'tertibkan_tegas', 'bawa_ke_polsek'];
    if (!validChoices.includes(sub.choice)) {
        return { ok: false, reason: 'Pilih tindakan penanganan TKP yang valid.' };
    }
    const rec = params.activeTask.recommendedChoice;
    if (sub.choice === rec) {
        return {
            ok: true,
            qualityScore: 97,
            isError: false,
            incidentResolved: true,
            integrityDelta: 3,
            summaryNote: `TKP "${params.activeTask.title}" ditangani tepat (${rec.replace(/_/g, ' ')})!`,
        };
    }
    if (params.activeTask.kind === 'pencurian_berat' && sub.choice === 'mediasi_damai') {
        return {
            ok: true,
            qualityScore: 42,
            isError: true,
            incidentResolved: false,
            integrityDelta: -12,
            summaryNote: `Kasus pencurian berat tidak boleh diselesaikan sekadar mediasi — pelaku harus diamankan ke Polsek!`,
        };
    }
    return {
        ok: true,
        qualityScore: 80,
        isError: false,
        incidentResolved: true,
        integrityDelta: 1,
        summaryNote: `Situasi di ${params.activeTask.title} berhasil dikendalikan.`,
    };
}
function validatePolisiCellCheck(params) {
    if (!params.stationStates.cellInspectionNeeded) {
        return {
            ok: false,
            reason: 'Kondisi ruang sel tahanan Polsek saat ini aman & terkunci rapi.',
        };
    }
    const nextStationStates = {
        ...params.stationStates,
        cellInspectionNeeded: false,
        cellInspectionsCount: params.stationStates.cellInspectionsCount + 1,
        lastCellCheckedAtMs: params.nowMs,
    };
    return {
        ok: true,
        nextStationStates,
        qualityScore: 95,
        summaryNote: 'Sel tahanan Polsek telah diperiksa, jeruji terkunci aman & daftar jaga dicatat.',
    };
}
//# sourceMappingURL=polisiPatroliRuntime.js.map