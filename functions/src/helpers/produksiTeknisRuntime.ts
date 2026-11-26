import workSystemJson from '../config/workSystem.json';

export type ProduksiMachineId = 'mesin_press_1' | 'mesin_press_2' | 'area_servis';
export type ProduksiMachineStatus = 'idle' | 'overheat' | 'jammed' | 'output_ready';

export interface ProduksiMachineState {
  status: ProduksiMachineStatus;
  temperature: number;
  materialId: string | null;
  materialName: string | null;
  outputName: string | null;
  batchUnitIndex: number | null;
  loadedByUid: string | null;
  loadedAtMs: number;
  cooledOverheat: boolean;
  clearedJam: boolean;
  hasMoldyPenalty: boolean;
}

export interface ProduksiStationStates {
  machines: Record<string, ProduksiMachineState>;
  conveyorQueueCount: number;
  exportPalletCount: number;
  rejectBinCount: number;
  rawMaterialMoldyActive: boolean;
  conveyorCalibrated: boolean;
  teamTargetUnits: number;
  apdEquipped: boolean;
}

export interface ProduksiBatchPrompt {
  unitKey: string;
  unitIndex: number;
  machineId: ProduksiMachineId;
  batchCode: string;
  materialId: string;
  materialName: string;
  outputName: string;
  incidentKind: 'none' | 'overheat' | 'jammed';
  isDefective: boolean;
  defectKind: 'clear_tear' | 'subtle_stain' | null;
  defectLabel: string;
  inspectionHint: string;
}

export interface ProduksiUnitSubmission {
  machineId: ProduksiMachineId;
  qcDecision: 'pass' | 'reject';
  durationMs?: number;
}

function createLocalRng(seed: number, salt = 0): () => number {
  let state = (seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getProduksiConfig() {
  return workSystemJson.produksiTeknis;
}

export function isProduksiWorkplace(workplaceId: string): boolean {
  return (
    workplaceId === 'factory_rancaekek' ||
    workplaceId === 'gudang_ekspedisi_rancaekek' ||
    workplaceId === 'bengkel_nagreg'
  );
}

export function getProduksiVariantConfig(workplaceId: string) {
  const cfg = getProduksiConfig();
  if (workplaceId === 'gudang_ekspedisi_rancaekek') return cfg.gudang_ekspedisi_rancaekek;
  if (workplaceId === 'bengkel_nagreg') return cfg.bengkel_nagreg;
  return cfg.factory_rancaekek;
}

export function getMachineIdsForWorkplace(workplaceId: string, rankIndex = 0): ProduksiMachineId[] {
  if (workplaceId === 'bengkel_nagreg') {
    return ['area_servis'];
  }
  return rankIndex >= 1 ? ['mesin_press_1', 'mesin_press_2'] : ['mesin_press_1'];
}

function createDefaultMachineState(): ProduksiMachineState {
  return {
    status: 'idle',
    temperature: 44,
    materialId: null,
    materialName: null,
    outputName: null,
    batchUnitIndex: null,
    loadedByUid: null,
    loadedAtMs: 0,
    cooledOverheat: false,
    clearedJam: false,
    hasMoldyPenalty: false,
  };
}

export function createInitialProduksiStationStates(workplaceId = 'factory_rancaekek'): ProduksiStationStates {
  const cfg = getProduksiConfig();
  const machineKeys =
    workplaceId === 'bengkel_nagreg'
      ? ['area_servis']
      : ['mesin_press_1', 'mesin_press_2'];
  const machines: Record<string, ProduksiMachineState> = {};
  for (const key of machineKeys) {
    machines[key] = createDefaultMachineState();
  }
  return {
    machines,
    conveyorQueueCount: 0,
    exportPalletCount: 0,
    rejectBinCount: 0,
    rawMaterialMoldyActive: false,
    conveyorCalibrated: false,
    teamTargetUnits: Number(cfg.teamTargetUnits ?? 4),
    apdEquipped: true,
  };
}

function normalizeMachineState(raw: unknown): ProduksiMachineState {
  const def = createDefaultMachineState();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Record<string, unknown>;
  const st = obj.status;
  const validStatus: ProduksiMachineStatus =
    st === 'overheat' || st === 'jammed' || st === 'output_ready' ? st : 'idle';
  return {
    status: validStatus,
    temperature:
      typeof obj.temperature === 'number' && Number.isFinite(obj.temperature)
        ? Math.max(30, Math.min(100, Math.round(obj.temperature)))
        : def.temperature,
    materialId: typeof obj.materialId === 'string' ? obj.materialId : null,
    materialName: typeof obj.materialName === 'string' ? obj.materialName : null,
    outputName: typeof obj.outputName === 'string' ? obj.outputName : null,
    batchUnitIndex: typeof obj.batchUnitIndex === 'number' ? Math.floor(obj.batchUnitIndex) : null,
    loadedByUid: typeof obj.loadedByUid === 'string' ? obj.loadedByUid : null,
    loadedAtMs: typeof obj.loadedAtMs === 'number' ? obj.loadedAtMs : 0,
    cooledOverheat: Boolean(obj.cooledOverheat),
    clearedJam: Boolean(obj.clearedJam),
    hasMoldyPenalty: Boolean(obj.hasMoldyPenalty),
  };
}

export function normalizeProduksiStationStates(
  raw: unknown,
  workplaceId = 'factory_rancaekek'
): ProduksiStationStates {
  const base = createInitialProduksiStationStates(workplaceId);
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  const rawMachines = (obj.machines && typeof obj.machines === 'object' ? obj.machines : {}) as Record<
    string,
    unknown
  >;
  const machines: Record<string, ProduksiMachineState> = {};
  for (const key of Object.keys(base.machines)) {
    machines[key] = normalizeMachineState(rawMachines[key]);
  }
  return {
    machines,
    conveyorQueueCount:
      typeof obj.conveyorQueueCount === 'number' ? Math.max(0, Math.floor(obj.conveyorQueueCount)) : 0,
    exportPalletCount:
      typeof obj.exportPalletCount === 'number' ? Math.max(0, Math.floor(obj.exportPalletCount)) : 0,
    rejectBinCount:
      typeof obj.rejectBinCount === 'number' ? Math.max(0, Math.floor(obj.rejectBinCount)) : 0,
    rawMaterialMoldyActive: Boolean(obj.rawMaterialMoldyActive),
    conveyorCalibrated: Boolean(obj.conveyorCalibrated),
    teamTargetUnits:
      typeof obj.teamTargetUnits === 'number' ? Math.max(1, Math.floor(obj.teamTargetUnits)) : base.teamTargetUnits,
    apdEquipped: typeof obj.apdEquipped === 'boolean' ? obj.apdEquipped : true,
  };
}

export function generateProduksiBatch(params: {
  workplaceId: string;
  seed: number;
  unitIndex: number;
  rankIndex?: number;
  machineId?: ProduksiMachineId;
}): ProduksiBatchPrompt {
  const unitIndex = Math.max(0, Math.floor(params.unitIndex));
  const rankIndex = Math.max(0, Math.floor(params.rankIndex ?? 0));
  const variant = getProduksiVariantConfig(params.workplaceId);
  const machineId: ProduksiMachineId =
    params.machineId ??
    (params.workplaceId === 'bengkel_nagreg'
      ? 'area_servis'
      : unitIndex % 2 === 1 && rankIndex >= 1
        ? 'mesin_press_2'
        : 'mesin_press_1');

  const rng = createLocalRng(params.seed, unitIndex * 23 + 411);
  const materials = variant.materials;
  const mat = materials[Math.floor(rng() * materials.length)] ?? materials[0];

  const incRoll = rng();
  let incidentKind: 'none' | 'overheat' | 'jammed' = 'none';
  if (incRoll < 0.36) {
    incidentKind = 'overheat';
  } else if (incRoll < 0.66 && (rankIndex >= 1 || params.workplaceId === 'bengkel_nagreg')) {
    incidentKind = 'jammed';
  }

  const defRoll = rng();
  const isDefective = defRoll < 0.38;
  let defectKind: 'clear_tear' | 'subtle_stain' | null = null;
  let defectLabel = 'Lolos Standar Mutu · Serat & Ukuran Presisi';
  let inspectionHint =
    params.workplaceId === 'bengkel_nagreg'
      ? 'Selang rapi, rem pakem, tekanan ban ideal.'
      : params.workplaceId === 'gudang_ekspedisi_rancaekek'
        ? 'Segel utuh, label lot & berat sesuai manifes.'
        : 'Anyaman rapat, warna seragam, tidak ada sobekan.';

  if (isDefective) {
    const canSubtle = rankIndex >= 2 && rng() < 0.5;
    if (canSubtle) {
      defectKind = 'subtle_stain';
      const list = variant.subtleDefects;
      defectLabel = list[Math.floor(rng() * list.length)] || 'Cacat Halus';
      inspectionHint = `Temuan QC Lanjut (Rank 3): ${defectLabel}. Tarik ke bak reject!`;
    } else {
      defectKind = 'clear_tear';
      const list = variant.clearDefects;
      defectLabel = list[Math.floor(rng() * list.length)] || 'Cacat Jelas';
      inspectionHint = `Temuan Sensor Lampu: ${defectLabel}. Jangan loloskan ke ekspor!`;
    }
  }

  const prefix =
    params.workplaceId === 'bengkel_nagreg'
      ? 'SRV'
      : params.workplaceId === 'gudang_ekspedisi_rancaekek'
        ? 'KLI'
        : 'LOT';

  return {
    unitKey: `${params.workplaceId}_u${unitIndex}`,
    unitIndex,
    machineId,
    batchCode: `${prefix}-${100 + unitIndex}`,
    materialId: mat.id,
    materialName: mat.name,
    outputName: mat.outputName,
    incidentKind,
    isDefective,
    defectKind,
    defectLabel,
    inspectionHint,
  };
}

export function validateProduksiLoadMachine(params: {
  workplaceId: string;
  seed: number;
  unitIndex: number;
  rankIndex: number;
  stationId: string | null | undefined;
  stationStates: ProduksiStationStates;
  uid: string;
  carryDurationMs?: number;
  elapsedSinceLastEventMs: number;
  nowMs: number;
}):
  | { ok: false; reason: string }
  | {
      ok: true;
      machineId: ProduksiMachineId;
      batch: ProduksiBatchPrompt;
      nextStationStates: ProduksiStationStates;
      qualityScore: number;
      hadMoldyError: boolean;
    } {
  const cfg = getProduksiConfig();
  const machineId = (params.stationId || (params.workplaceId === 'bengkel_nagreg' ? 'area_servis' : 'mesin_press_1')) as ProduksiMachineId;
  const allowedMachines = getMachineIdsForWorkplace(params.workplaceId, params.rankIndex);

  if (!allowedMachines.includes(machineId)) {
    if (machineId === 'mesin_press_2' && params.rankIndex < 1) {
      return {
        ok: false,
        reason: 'Mesin Tenun / Jalur #2 terbuka mulai jenjang Operator Mesin (Rank 2).',
      };
    }
    return { ok: false, reason: 'Mesin atau bay servis tidak ditemukan di tempat kerja ini.' };
  }

  const duration = Number(params.carryDurationMs ?? params.elapsedSinceLastEventMs);
  const minCarryMs = Number(cfg.minCarryDurationMs ?? 1400);
  if (duration < minCarryMs && params.elapsedSinceLastEventMs < minCarryMs) {
    return {
      ok: false,
      reason: 'Membawa bahan baku / oli dari rak ke mesin butuh waktu jalan yang wajar.',
    };
  }

  const curMachine = params.stationStates.machines[machineId];
  if (!curMachine || curMachine.status !== 'idle') {
    return {
      ok: false,
      reason: 'Mesin ini masih terisi batch aktif! Tangani/inspeksi dulu sebelum muat bahan baru.',
    };
  }

  const batch = generateProduksiBatch({
    workplaceId: params.workplaceId,
    seed: params.seed,
    unitIndex: params.unitIndex,
    rankIndex: params.rankIndex,
    machineId,
  });

  const hadMoldyError = params.stationStates.rawMaterialMoldyActive;
  const nextStatus: ProduksiMachineStatus =
    batch.incidentKind === 'overheat'
      ? 'overheat'
      : batch.incidentKind === 'jammed'
        ? 'jammed'
        : 'output_ready';

  const nextTemp =
    nextStatus === 'overheat' ? 88 : nextStatus === 'jammed' ? 62 : 52;

  const nextMachine: ProduksiMachineState = {
    status: nextStatus,
    temperature: nextTemp,
    materialId: batch.materialId,
    materialName: batch.materialName,
    outputName: batch.outputName,
    batchUnitIndex: batch.unitIndex,
    loadedByUid: params.uid,
    loadedAtMs: params.nowMs,
    cooledOverheat: false,
    clearedJam: false,
    hasMoldyPenalty: hadMoldyError,
  };

  const nextStates: ProduksiStationStates = {
    ...params.stationStates,
    machines: {
      ...params.stationStates.machines,
      [machineId]: nextMachine,
    },
    conveyorQueueCount: params.stationStates.conveyorQueueCount + 1,
    rawMaterialMoldyActive: false,
  };

  return {
    ok: true,
    machineId,
    batch,
    nextStationStates: nextStates,
    qualityScore: hadMoldyError ? 68 : 96,
    hadMoldyError,
  };
}

export function validateProduksiMaintenanceFix(params: {
  workplaceId: string;
  stationId: string | null | undefined;
  stationStates: ProduksiStationStates;
  actionKind?: string;
}):
  | { ok: false; reason: string }
  | {
      ok: true;
      machineId: ProduksiMachineId;
      fixedKind: 'cool_steam' | 'clear_jam';
      nextStationStates: ProduksiStationStates;
      qualityScore: number;
    } {
  const cfg = getProduksiConfig();
  const machineId = (params.stationId || (params.workplaceId === 'bengkel_nagreg' ? 'area_servis' : 'mesin_press_1')) as ProduksiMachineId;
  const machine = params.stationStates.machines[machineId];

  if (!machine || machine.status === 'idle') {
    return { ok: false, reason: 'Mesin ini sedang kosong / belum dimuat bahan.' };
  }
  if (machine.status === 'output_ready') {
    return { ok: false, reason: 'Mesin sudah aman & siap dibawa ke meja inspeksi/QC.' };
  }

  const fixedKind: 'cool_steam' | 'clear_jam' =
    machine.status === 'overheat' ? 'cool_steam' : 'clear_jam';

  const nextMachine: ProduksiMachineState = {
    ...machine,
    status: 'output_ready',
    temperature: Number(cfg.safeCoolingTemp ?? 44),
    cooledOverheat: fixedKind === 'cool_steam' ? true : machine.cooledOverheat,
    clearedJam: fixedKind === 'clear_jam' ? true : machine.clearedJam,
  };

  return {
    ok: true,
    machineId,
    fixedKind,
    nextStationStates: {
      ...params.stationStates,
      machines: {
        ...params.stationStates.machines,
        [machineId]: nextMachine,
      },
    },
    qualityScore: 98,
  };
}

export function validateProduksiCompleteUnit(params: {
  workplaceId: string;
  seed: number;
  rankIndex: number;
  stationStates: ProduksiStationStates;
  submissionRaw: unknown;
  priorUnitCount: number;
  elapsedSinceLastEventMs: number;
  nowMs: number;
}):
  | { ok: false; reason: string }
  | {
      ok: true;
      machineId: ProduksiMachineId;
      batch: ProduksiBatchPrompt;
      nextStationStates: ProduksiStationStates;
      qualityScore: number;
      isError: boolean;
      summaryNote: string;
    } {
  const cfg = getProduksiConfig();
  const sub = (params.submissionRaw && typeof params.submissionRaw === 'object'
    ? params.submissionRaw
    : {}) as Partial<ProduksiUnitSubmission>;

  const fallbackMachine: ProduksiMachineId =
    params.workplaceId === 'bengkel_nagreg'
      ? 'area_servis'
      : params.stationStates.machines.mesin_press_2?.status &&
          params.stationStates.machines.mesin_press_2.status !== 'idle'
        ? 'mesin_press_2'
        : 'mesin_press_1';

  const machineId = (sub.machineId || fallbackMachine) as ProduksiMachineId;
  const machine = params.stationStates.machines[machineId];

  if (!machine || machine.status === 'idle' || machine.batchUnitIndex === null) {
    return {
      ok: false,
      reason: 'Belum ada gulungan/unit selesai di mesin. Ambil bahan & muat ke mesin terlebih dahulu.',
    };
  }

  const qcDecision = sub.qcDecision;
  if (qcDecision !== 'pass' && qcDecision !== 'reject') {
    return { ok: false, reason: 'Keputusan inspeksi QC (Lolos / Tarik Cacat) wajib dipilih.' };
  }

  const minCycleMs =
    params.workplaceId === 'bengkel_nagreg'
      ? Number(cfg.minServiceDurationMs ?? 6000)
      : Number(cfg.minCycleDurationMs ?? 6000);
  const sinceLoadedMs = machine.loadedAtMs > 0 ? params.nowMs - machine.loadedAtMs : 0;
  const reportedDurationMs = Number(sub.durationMs ?? 0);

  if (
    sinceLoadedMs < minCycleMs &&
    reportedDurationMs < minCycleMs &&
    (params.priorUnitCount === 0 || params.elapsedSinceLastEventMs < minCycleMs)
  ) {
    return {
      ok: false,
      reason: 'Proses pengerjaan mesin & inspeksi QC butuh waktu minimal 6 detik per unit.',
    };
  }

  const batch = generateProduksiBatch({
    workplaceId: params.workplaceId,
    seed: params.seed,
    unitIndex: machine.batchUnitIndex,
    rankIndex: params.rankIndex,
    machineId,
  });

  const effectiveDefective = batch.isDefective || machine.hasMoldyPenalty;
  let quality = 100;
  let errorCount = 0;

  if (machine.status === 'overheat' || machine.status === 'jammed') {
    // Auto-cooldown / mesin macet dipaksa selesai -> penalti perawatan
    quality -= 25;
    errorCount += 1;
  }

  if (machine.hasMoldyPenalty) {
    quality -= 18;
    errorCount += 1;
  }

  const qcMatched = (qcDecision === 'reject') === effectiveDefective;
  if (!qcMatched) {
    quality -= effectiveDefective ? 35 : 22;
    errorCount += 1;
  }

  if (params.stationStates.conveyorCalibrated && params.rankIndex >= 2) {
    quality += Number(cfg.conveyorCalibrationBonusQuality ?? 6);
  }

  const clampedQuality = Math.max(0, Math.min(100, Math.round(quality)));
  const addedExport = qcDecision === 'pass' ? 1 : 0;
  const addedReject = qcDecision === 'reject' ? 1 : 0;
  const nextMoldyActive = batch.unitIndex % 4 === 2;

  const nextStates: ProduksiStationStates = {
    ...params.stationStates,
    machines: {
      ...params.stationStates.machines,
      [machineId]: createDefaultMachineState(),
    },
    conveyorQueueCount: Math.max(0, params.stationStates.conveyorQueueCount - 1),
    exportPalletCount: params.stationStates.exportPalletCount + addedExport,
    rejectBinCount: params.stationStates.rejectBinCount + addedReject,
    rawMaterialMoldyActive: nextMoldyActive,
  };

  return {
    ok: true,
    machineId,
    batch,
    nextStationStates: nextStates,
    qualityScore: clampedQuality,
    isError: errorCount > 0,
    summaryNote: qcMatched
      ? `${batch.outputName} (${batch.batchCode}) selesai diperiksa (${qcDecision === 'pass' ? 'Masuk Ekspor' : 'Tarik Reject'}).`
      : `QC ${batch.batchCode} kurang tepat (${effectiveDefective ? 'seharusnya ditarik cacat' : 'sebenarnya layak lolos'}).`,
  };
}
