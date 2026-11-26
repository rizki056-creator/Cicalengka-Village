"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isPropertiWorkplace = isPropertiWorkplace;
exports.getPropertiConfig = getPropertiConfig;
exports.getPropertiIndoorCoords = getPropertiIndoorCoords;
exports.createInitialPropertiStationStates = createInitialPropertiStationStates;
exports.normalizePropertiStationStates = normalizePropertiStationStates;
exports.generatePropertiClientBrief = generatePropertiClientBrief;
exports.generateGedungSateArchiveTask = generateGedungSateArchiveTask;
exports.normalizePropertiClientBrief = normalizePropertiClientBrief;
exports.normalizePropertiTour = normalizePropertiTour;
exports.normalizeGedungSateArchive = normalizeGedungSateArchive;
exports.validatePropertiBriefAndPickFile = validatePropertiBriefAndPickFile;
exports.validatePropertiInspectPoint = validatePropertiInspectPoint;
exports.validatePropertiValuationAndClose = validatePropertiValuationAndClose;
exports.validateGedungSateArchive = validateGedungSateArchive;
const workSystem_json_1 = __importDefault(require("../config/workSystem.json"));
const CLIENT_NAMES = [
    'Kang Hendri',
    'Teh Risma',
    'Pak Bambang',
    'Bu Yulia',
    'Mas Yoga',
    'Neng Dewi',
];
const CHECKPOINT_LABELS = {
    dinding_atap: 'Cek Dinding, Plafon & Atap Bangunan',
    saluran_air: 'Cek Keran Kamar Mandi & Saluran Air',
    panel_listrik: 'Cek MCB, Meteran & Instalasi Listrik',
};
function createLocalRng(seed, salt = 0) {
    let state = (seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function isPropertiWorkplace(workplaceId) {
    return workplaceId === 'kantor_agen' || workplaceId === 'gedung_sate';
}
function getPropertiConfig() {
    return workSystem_json_1.default.administrasiProperti;
}
function getPropertiIndoorCoords(workplaceId) {
    const cfg = getPropertiConfig();
    return (cfg.stations[workplaceId] || cfg.stations.kantor_agen);
}
function createInitialPropertiStationStates() {
    return {
        briefsHandled: 0,
        toursCompleted: 0,
        dealsClosed: 0,
        archivesProcessed: 0,
        lastUpdatedAtMs: 0,
    };
}
function normalizePropertiStationStates(raw) {
    const base = createInitialPropertiStationStates();
    if (!raw || typeof raw !== 'object')
        return base;
    const r = raw;
    return {
        briefsHandled: typeof r.briefsHandled === 'number' ? Math.max(0, Math.round(r.briefsHandled)) : 0,
        toursCompleted: typeof r.toursCompleted === 'number' ? Math.max(0, Math.round(r.toursCompleted)) : 0,
        dealsClosed: typeof r.dealsClosed === 'number' ? Math.max(0, Math.round(r.dealsClosed)) : 0,
        archivesProcessed: typeof r.archivesProcessed === 'number' ? Math.max(0, Math.round(r.archivesProcessed)) : 0,
        lastUpdatedAtMs: typeof r.lastUpdatedAtMs === 'number' ? Math.max(0, Math.round(r.lastUpdatedAtMs)) : 0,
    };
}
function generatePropertiClientBrief(params) {
    const cfg = getPropertiConfig();
    const rank = Math.max(0, Math.floor(params.rankIndex));
    const eligibleProps = cfg.properties.filter((p) => Number(p.minRank ?? 0) <= rank);
    const safeProps = eligibleProps.length > 0 ? eligibleProps : cfg.properties.slice(0, 4);
    const rng = createLocalRng(params.seed, params.unitIndex * 41 + 29);
    const targetProp = safeProps[(params.unitIndex + Math.floor(rng() * safeProps.length)) % safeProps.length];
    const desiredListingKind = rank >= 1 && targetProp.defaultListingKind === 'sale' ? 'sale' : 'rent';
    const listedPrice = desiredListingKind === 'sale' ? Number(targetProp.baseValue) : Number(targetProp.baseRent);
    const budgetMaxRp = Math.round(listedPrice * 1.15);
    // Pilih maksimal 4 unit kandidat di rak arsip (selalu sertakan targetProp yang cocok)
    const others = safeProps.filter((p) => p.id !== targetProp.id);
    const candidates = [targetProp, ...others.slice(0, 3)];
    const shift = params.unitIndex % candidates.length;
    const rotated = [...candidates.slice(shift), ...candidates.slice(0, shift)];
    const clientName = CLIENT_NAMES[(params.unitIndex + Math.floor(rng() * CLIENT_NAMES.length)) % CLIENT_NAMES.length];
    const jenisLabel = desiredListingKind === 'sale' ? 'Beli / KPR' : 'Sewa Bulanan';
    return {
        unitIndex: params.unitIndex,
        unitKey: `kantor_agen_u${params.unitIndex}`,
        clientName,
        desiredType: targetProp.type,
        desiredListingKind,
        preferredAreaTag: targetProp.areaTag,
        budgetMaxRp,
        summaryText: `Cari ${targetProp.type.toUpperCase()} (${jenisLabel}) area ${targetProp.areaTag.replace(/_/g, ' ')}, budget maks Rp ${budgetMaxRp.toLocaleString('id-ID')}.`,
        candidatePropertyIds: rotated.map((p) => p.id),
    };
}
function generateGedungSateArchiveTask(params) {
    const cfg = getPropertiConfig();
    const rank = Math.max(0, Math.floor(params.rankIndex));
    const pool = cfg.gedungSateArchives.filter((a) => Number(a.minRank ?? 0) <= rank);
    const safePool = pool.length > 0 ? pool : cfg.gedungSateArchives.slice(0, 2);
    const rng = createLocalRng(params.seed, params.unitIndex * 37 + 61);
    const picked = safePool[(params.unitIndex + Math.floor(rng() * safePool.length)) % safePool.length];
    return {
        unitIndex: params.unitIndex,
        unitKey: `gedung_sate_u${params.unitIndex}`,
        archiveId: picked.id,
        docType: picked.docType,
        dossierCode: picked.dossierCode,
        applicantName: picked.applicantName,
        minRank: Number(picked.minRank ?? 0),
        isValid: Boolean(picked.isValid),
        defectSummary: picked.defectSummary,
        pickedFromRack: false,
    };
}
function normalizePropertiClientBrief(raw) {
    if (!raw || typeof raw !== 'object')
        return null;
    const r = raw;
    if (typeof r.unitKey !== 'string' || !Array.isArray(r.candidatePropertyIds))
        return null;
    return r;
}
function normalizePropertiTour(raw) {
    if (!raw || typeof raw !== 'object')
        return null;
    const r = raw;
    if (typeof r.unitKey !== 'string' || typeof r.pickedPropertyId !== 'string' || !Array.isArray(r.checkpoints)) {
        return null;
    }
    return r;
}
function normalizeGedungSateArchive(raw) {
    if (!raw || typeof raw !== 'object')
        return null;
    const r = raw;
    if (typeof r.unitKey !== 'string' || typeof r.dossierCode !== 'string')
        return null;
    return r;
}
function validatePropertiBriefAndPickFile(params) {
    const cfg = getPropertiConfig();
    const sub = (params.submissionRaw || {});
    const measuredMs = typeof sub.durationMs === 'number' ? sub.durationMs : params.elapsedSinceLastEventMs;
    if (measuredMs > 0 && measuredMs < Number(cfg.minBriefDurationMs ?? 1000)) {
        return {
            ok: false,
            reason: 'Pencarian berkas di rak arsip terlalu singkat.',
        };
    }
    if (params.workplaceId === 'gedung_sate') {
        if (!params.activeArchive) {
            return { ok: false, reason: 'Tidak ada berkas permohonan warga yang menunggu arsip.' };
        }
        if (params.activeArchive.pickedFromRack) {
            return {
                ok: false,
                reason: `Map arsip ${params.activeArchive.dossierCode} sudah diambil — bawa ke Meja Konsultasi.`,
            };
        }
        const nextArchive = {
            ...params.activeArchive,
            pickedFromRack: true,
        };
        return {
            ok: true,
            mode: 'gedung_sate_archive',
            archiveTask: nextArchive,
            unitKey: nextArchive.unitKey,
            carryingLabel: `Map ${nextArchive.dossierCode}`,
            summaryNote: `Map berkas ${nextArchive.dossierCode} (${nextArchive.applicantName}) diambil. Verifikasi di Meja Pelayanan.`,
        };
    }
    // Kantor Agen Properti
    if (params.activeTour) {
        return {
            ok: false,
            reason: `Selesaikan dulu survei & closing untuk unit "${params.activeTour.propertyName}" sebelum memilih berkas baru.`,
        };
    }
    if (!params.brief) {
        return { ok: false, reason: 'Belum ada brief kebutuhan klien aktif.' };
    }
    const pickedProp = cfg.properties.find((p) => p.id === sub.pickedPropertyId);
    if (!pickedProp) {
        return { ok: false, reason: 'Pilih berkas unit properti yang tersedia di Rak Arsip.' };
    }
    if (Number(pickedProp.minRank ?? 0) > params.rankIndex) {
        return { ok: false, reason: 'Jenis properti ini membutuhkan jenjang Konsultan/Broker lebih tinggi.' };
    }
    const listingKind = params.brief.desiredListingKind;
    const listedBaseRp = listingKind === 'sale' ? Number(pickedProp.baseValue) : Number(pickedProp.baseRent);
    const matchedCriteria = pickedProp.type === params.brief.desiredType && listedBaseRp <= params.brief.budgetMaxRp;
    const rng = createLocalRng(params.seed, params.brief.unitIndex * 73 + 19);
    const hasDefect = params.brief.unitIndex % 2 === 1 || rng() > 0.45;
    const defectPicked = hasDefect
        ? cfg.defectsPool[(params.brief.unitIndex + Math.floor(rng() * cfg.defectsPool.length)) % cfg.defectsPool.length]
        : null;
    const actualFairValueRp = defectPicked
        ? Math.round(listedBaseRp * (1 - Number(defectPicked.discountRate ?? 0.1)))
        : listedBaseRp;
    const checkpointIds = params.rankIndex >= 1
        ? ['dinding_atap', 'saluran_air', 'panel_listrik']
        : ['dinding_atap', 'saluran_air'];
    const checkpoints = checkpointIds.map((cpId) => {
        const isDefectHere = defectPicked?.checkpointId === cpId;
        return {
            id: cpId,
            label: CHECKPOINT_LABELS[cpId] || cpId,
            inspected: false,
            findingNote: isDefectHere
                ? `Temuan: ${defectPicked.label} (perlu penyesuaian harga -${Math.round(defectPicked.discountRate * 100)}%)`
                : 'Kondisi terawat baik & layak huni.',
        };
    });
    const requiresKprPlan = listingKind === 'sale' && params.rankIndex >= 1;
    const unexpectedChangeNote = requiresKprPlan
        ? 'Klien mendadak meminta simulasi cicilan KPR & laporan jujur kondisi bangunan!'
        : defectPicked
            ? 'Periksa teliti seluruh titik di lokasi — ada indikasi kerusakan minor tersembunyi.'
            : null;
    const tour = {
        unitIndex: params.brief.unitIndex,
        unitKey: params.brief.unitKey,
        clientName: params.brief.clientName,
        pickedPropertyId: pickedProp.id,
        propertyName: pickedProp.name,
        propertyType: pickedProp.type,
        listingKind,
        listedBaseRp,
        actualFairValueRp,
        matchedCriteria,
        propertyX: pickedProp.x,
        propertyZ: pickedProp.z,
        doorX: pickedProp.doorX,
        doorZ: pickedProp.doorZ,
        hiddenDefect: defectPicked,
        unexpectedChangeNote,
        requiresKprPlan,
        checkpoints,
        readyToClose: false,
    };
    return {
        ok: true,
        mode: 'agen_tour',
        tour,
        unitKey: params.brief.unitKey,
        carryingLabel: `Map ${pickedProp.name}`,
        summaryNote: `Kunci & map "${pickedProp.name}" dibawa! Ajak ${params.brief.clientName} survei fisik ke lokasi di Cicalengka.`,
    };
}
function validatePropertiInspectPoint(params) {
    const tour = params.tour;
    if (!tour) {
        return { ok: false, reason: 'Ambil map & kunci properti di Rak Arsip Kantor Agen terlebih dahulu.' };
    }
    const cfg = getPropertiConfig();
    if (params.priorCount > 0 && params.elapsedSinceLastEventMs < Number(cfg.minInspectionIntervalMs ?? 1200)) {
        return { ok: false, reason: 'Pemeriksaan titik kondisi properti terlalu cepat.' };
    }
    if (params.coords && typeof params.coords.x === 'number' && typeof params.coords.z === 'number') {
        const dist = Math.hypot(params.coords.x - tour.doorX, params.coords.z - tour.doorZ);
        const maxDist = Number(cfg.propertyVisitRadiusMeters ?? 11.5) + 8;
        if (dist > maxDist) {
            return {
                ok: false,
                reason: `Kunjungi halaman properti "${tour.propertyName}" di Cicalengka terlebih dahulu.`,
            };
        }
    }
    const sub = (params.submissionRaw || {});
    const idx = tour.checkpoints.findIndex((c) => c.id === sub.checkpointId && !c.inspected);
    if (idx < 0) {
        return { ok: false, reason: 'Titik survei properti tidak ditemukan atau sudah diperiksa.' };
    }
    const updatedCheckpoint = {
        ...tour.checkpoints[idx],
        inspected: true,
    };
    const nextCheckpoints = tour.checkpoints.map((c, i) => (i === idx ? updatedCheckpoint : c));
    const readyToClose = nextCheckpoints.every((c) => c.inspected);
    const nextTour = {
        ...tour,
        checkpoints: nextCheckpoints,
        readyToClose,
    };
    return {
        ok: true,
        nextTour,
        inspectedCheckpoint: updatedCheckpoint,
        qualityScore: 95,
        summaryNote: readyToClose
            ? `Survei "${tour.propertyName}" tuntas! Kembali ke Meja Konsultasi Kantor Agen untuk closing.`
            : `${updatedCheckpoint.label}: ${updatedCheckpoint.findingNote}`,
    };
}
function validatePropertiValuationAndClose(params) {
    const tour = params.tour;
    if (!tour) {
        return { ok: false, reason: 'Belum ada survei properti aktif yang siap di-closing.' };
    }
    if (!tour.readyToClose) {
        return {
            ok: false,
            reason: `Selesaikan seluruh titik survei fisik di "${tour.propertyName}" terlebih dahulu sebelum closing!`,
        };
    }
    const sub = (params.submissionRaw || {});
    const proposed = Math.max(0, Math.round(Number(sub.proposedValueRp || 0)));
    if (!Number.isFinite(proposed) || proposed <= 0) {
        return { ok: false, reason: 'Masukkan nominal taksiran harga properti yang valid.' };
    }
    const cfg = getPropertiConfig();
    const tolRatio = Number(cfg.valuationToleranceRatio ?? 0.15);
    const diffRatio = Math.abs(proposed - tour.actualFairValueRp) / Math.max(1, tour.actualFairValueRp);
    let qualityScore = 96;
    let isError = false;
    let incidentResolved = false;
    const issues = [];
    if (!tour.matchedCriteria) {
        qualityScore -= 18;
        issues.push('Unit kurang sesuai dengan kriteria awal klien');
    }
    if (tour.hiddenDefect) {
        if (!sub.disclosedDefect) {
            isError = true;
            qualityScore -= 30;
            issues.push(`Menyembunyikan kerusakan (${tour.hiddenDefect.label})`);
        }
        else {
            incidentResolved = true;
        }
    }
    if (diffRatio > tolRatio) {
        isError = true;
        qualityScore -= 32;
        issues.push(proposed > tour.actualFairValueRp
            ? `Mark-up terlalu tinggi (${Math.round(diffRatio * 100)}% di atas taksiran wajar Rp ${tour.actualFairValueRp.toLocaleString('id-ID')})`
            : `Taksiran terlalu rendah (${Math.round(diffRatio * 100)}% di bawah nilai wajar Rp ${tour.actualFairValueRp.toLocaleString('id-ID')})`);
    }
    if (tour.requiresKprPlan) {
        if (!sub.kprPlanSelected) {
            qualityScore -= 12;
            issues.push('Belum menyertakan simulasi cicilan KPR');
        }
        else {
            incidentResolved = true;
        }
    }
    const clampedQ = Math.max(35, Math.min(100, qualityScore));
    return {
        ok: true,
        qualityScore: clampedQ,
        isError,
        incidentResolved,
        summaryNote: isError
            ? `Closing ${tour.propertyName} bermasalah: ${issues.join(' · ')}.`
            : `AJB & Akad ${tour.propertyName} dengan ${tour.clientName} disepakati di Rp ${proposed.toLocaleString('id-ID')}!`,
    };
}
function validateGedungSateArchive(params) {
    const archive = params.archive;
    if (!archive) {
        return { ok: false, reason: 'Tidak ada berkas permohonan Gedung Sate yang aktif.' };
    }
    if (!archive.pickedFromRack) {
        return { ok: false, reason: 'Ambil map arsip berkas di Rak Arsip terlebih dahulu!' };
    }
    const cfg = getPropertiConfig();
    const sub = (params.submissionRaw || {});
    const dur = typeof sub.durationMs === 'number' ? sub.durationMs : params.elapsedSinceLastEventMs;
    if (dur > 0 && dur < Number(cfg.minBriefDurationMs ?? 1000)) {
        return { ok: false, reason: 'Pemeriksaan dokumen dinas terlalu singkat.' };
    }
    const enteredCode = typeof sub.dossierCodeInput === 'string' ? sub.dossierCodeInput.trim().toUpperCase() : '';
    const codeOk = enteredCode === archive.dossierCode.toUpperCase();
    const expectedDecision = archive.isValid ? 'approve' : 'revisi_berkas';
    const decisionOk = sub.decision === expectedDecision;
    if (!codeOk || !decisionOk) {
        return {
            ok: true,
            qualityScore: 46,
            isError: true,
            incidentResolved: false,
            summaryNote: !codeOk
                ? `Nomor registrasi berkas keliru (seharusnya ${archive.dossierCode}).`
                : `Keputusan tidak tepat untuk ${archive.dossierCode} (${archive.defectSummary}).`,
        };
    }
    return {
        ok: true,
        qualityScore: 97,
        isError: false,
        incidentResolved: !archive.isValid,
        summaryNote: archive.isValid
            ? `Berkas ${archive.dossierCode} (${archive.applicantName}) disahkan & diterbitkan resmi!`
            : `Berkas cacat syarat ${archive.dossierCode} dikembalikan untuk revisi!`,
    };
}
//# sourceMappingURL=administrasiPropertiRuntime.js.map