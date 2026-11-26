import workSystemJson from '../config/workSystem.json';

export type GuruDeskId =
  | 'meja_murid_1'
  | 'meja_murid_2'
  | 'meja_murid_3'
  | 'meja_murid_4'
  | 'meja_murid_5';

export type StudentDeskStatus =
  | 'listening'
  | 'doing_exercise'
  | 'raising_hand'
  | 'sleepy'
  | 'chatting'
  | 'ready_to_collect';

export interface GuruDeskOption {
  id: string;
  label: string;
  isCorrect: boolean;
}

export interface GuruDeskState {
  deskId: GuruDeskId;
  studentName: string;
  attendance: 'hadir' | 'izin';
  status: StudentDeskStatus;
  questionPrompt: string | null;
  options: GuruDeskOption[];
  assistedByUid: string | null;
  focusScore: number;
}

export interface GuruBoardPoint {
  id: string;
  prompt: string;
  answer: string;
}

export interface GuruHomeworkSheet {
  sheetId: string;
  studentName: string;
  subject: string;
  statement: string;
  isCorrectAnswer: boolean;
  reason: string;
}

export interface GuruClassSessionPrompt {
  lessonIndex: number;
  unitKey: string;
  subjectId: string;
  subject: string;
  topicTitle: string;
  boardPoints: GuruBoardPoint[];
  homeworkSheets: GuruHomeworkSheet[];
}

export interface GuruStationStates {
  lessonIndex: number;
  subject: string;
  topicTitle: string;
  chalkEmpty: boolean;
  boardDirty: boolean;
  boardWritten: boolean;
  boardWrittenAtMs: number;
  teachingAidUsed: boolean;
  desksAssistedInCycle: number;
  booksCollectedCount: number;
  principalInspectionActive: boolean;
  principalInspectionPassed: boolean;
  rowdyIncidentActive: boolean;
  desks: Record<GuruDeskId, GuruDeskState>;
}

export interface GuruBoardSubmission {
  matchedPointIds: string[];
  usedTeachingAid?: boolean;
  durationMs?: number;
}

export interface GuruAssistDeskSubmission {
  deskId: GuruDeskId;
  actionTaken: 'answer_option' | 'wake_up' | 'calm_rowdy' | 'collect_book';
  selectedOptionId?: string | null;
}

export interface GuruGradeBooksSubmission {
  grades: Array<{ sheetId: string; markedCorrect: boolean }>;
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

export function getGuruConfig() {
  return workSystemJson.guruKelas;
}

export function isGuruWorkplace(workplaceId: string): boolean {
  return workplaceId === 'school_bandung' || workplaceId === 'sekolah';
}

export function generateGuruClassSession(params: {
  workplaceId: string;
  seed: number;
  lessonIndex: number;
  rankIndex?: number;
}): GuruClassSessionPrompt {
  const cfg = getGuruConfig();
  const lessonIndex = Math.max(0, Math.floor(params.lessonIndex));
  const rng = createLocalRng(params.seed, lessonIndex * 31 + 701);
  const lessons = cfg.lessons;
  const chosenLesson = lessons[(lessonIndex + Math.floor(rng() * lessons.length)) % lessons.length] ?? lessons[0];

  const homeworkSheets: GuruHomeworkSheet[] = chosenLesson.homeworkSheets.map((hw, idx) => ({
    sheetId: `lks_${lessonIndex}_${idx}`,
    studentName: cfg.studentNames[(lessonIndex + idx) % cfg.studentNames.length] || `Murid ${idx + 1}`,
    subject: chosenLesson.subject,
    statement: hw.statement,
    isCorrectAnswer: hw.isCorrectAnswer,
    reason: hw.reason,
  }));

  return {
    lessonIndex,
    unitKey: `${params.workplaceId}_u${lessonIndex}`,
    subjectId: chosenLesson.id,
    subject: chosenLesson.subject,
    topicTitle: chosenLesson.topicTitle,
    boardPoints: chosenLesson.boardPoints,
    homeworkSheets,
  };
}

function createDeskMapForLesson(params: {
  seed: number;
  lessonIndex: number;
  rankIndex: number;
  afterBoardWritten: boolean;
}): Record<GuruDeskId, GuruDeskState> {
  const cfg = getGuruConfig();
  const deskIds = cfg.deskIds as GuruDeskId[];
  const activeCount =
    params.rankIndex >= 1
      ? Number(cfg.rank1ActiveDeskCount ?? 5)
      : Number(cfg.rank0ActiveDeskCount ?? 3);

  const rng = createLocalRng(params.seed, params.lessonIndex * 47 + 919);
  const lessons = cfg.lessons;
  const lesson = lessons[(params.lessonIndex + Math.floor(rng() * lessons.length)) % lessons.length] ?? lessons[0];

  const result = {} as Record<GuruDeskId, GuruDeskState>;
  for (let i = 0; i < deskIds.length; i++) {
    const deskId = deskIds[i];
    const studentName = cfg.studentNames[(params.lessonIndex + i) % cfg.studentNames.length] || `Murid ${i + 1}`;
    const hadir = i < activeCount;

    let status: StudentDeskStatus = 'listening';
    let questionPrompt: string | null = null;
    let options: GuruDeskOption[] = [];

    if (hadir && params.afterBoardWritten) {
      if (i === 0 || i === 2) {
        status = 'raising_hand';
        const q = lesson.deskQuestions[i % lesson.deskQuestions.length];
        questionPrompt = q.prompt;
        options = q.options;
      } else if (i === 1) {
        status = 'sleepy';
      } else if (i >= 3) {
        status = i === 4 ? 'chatting' : 'doing_exercise';
      }
    }

    result[deskId] = {
      deskId,
      studentName,
      attendance: hadir ? 'hadir' : 'izin',
      status,
      questionPrompt,
      options,
      assistedByUid: null,
      focusScore: hadir ? (status === 'sleepy' || status === 'chatting' ? 68 : 88) : 100,
    };
  }
  return result;
}

export function createInitialGuruStationStates(
  workplaceId = 'school_bandung',
  seed = 101,
  rankIndex = 0
): GuruStationStates {
  const session = generateGuruClassSession({
    workplaceId,
    seed,
    lessonIndex: 0,
    rankIndex,
  });
  return {
    lessonIndex: 0,
    subject: session.subject,
    topicTitle: session.topicTitle,
    chalkEmpty: false,
    boardDirty: false,
    boardWritten: false,
    boardWrittenAtMs: 0,
    teachingAidUsed: false,
    desksAssistedInCycle: 0,
    booksCollectedCount: 0,
    principalInspectionActive: false,
    principalInspectionPassed: false,
    rowdyIncidentActive: false,
    desks: createDeskMapForLesson({
      seed,
      lessonIndex: 0,
      rankIndex,
      afterBoardWritten: false,
    }),
  };
}

export function normalizeGuruStationStates(
  raw: unknown,
  workplaceId = 'school_bandung',
  seed = 101,
  rankIndex = 0
): GuruStationStates {
  const base = createInitialGuruStationStates(workplaceId, seed, rankIndex);
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  const desksRaw = (obj.desks && typeof obj.desks === 'object' ? obj.desks : {}) as Record<string, unknown>;
  const desks = {} as Record<GuruDeskId, GuruDeskState>;

  for (const deskId of Object.keys(base.desks) as GuruDeskId[]) {
    const r = desksRaw[deskId];
    if (!r || typeof r !== 'object') {
      desks[deskId] = base.desks[deskId];
      continue;
    }
    const dObj = r as Record<string, unknown>;
    const st = dObj.status;
    const validStatus: StudentDeskStatus =
      st === 'doing_exercise' ||
      st === 'raising_hand' ||
      st === 'sleepy' ||
      st === 'chatting' ||
      st === 'ready_to_collect'
        ? st
        : 'listening';
    desks[deskId] = {
      deskId,
      studentName:
        typeof dObj.studentName === 'string' && dObj.studentName.trim()
          ? dObj.studentName
          : base.desks[deskId].studentName,
      attendance: dObj.attendance === 'izin' ? 'izin' : 'hadir',
      status: validStatus,
      questionPrompt: typeof dObj.questionPrompt === 'string' ? dObj.questionPrompt : null,
      options: Array.isArray(dObj.options) ? (dObj.options as GuruDeskOption[]) : [],
      assistedByUid: typeof dObj.assistedByUid === 'string' ? dObj.assistedByUid : null,
      focusScore:
        typeof dObj.focusScore === 'number' && Number.isFinite(dObj.focusScore)
          ? Math.max(0, Math.min(100, Math.round(dObj.focusScore)))
          : 85,
    };
  }

  return {
    lessonIndex: typeof obj.lessonIndex === 'number' ? Math.max(0, Math.floor(obj.lessonIndex)) : 0,
    subject: typeof obj.subject === 'string' && obj.subject ? obj.subject : base.subject,
    topicTitle: typeof obj.topicTitle === 'string' && obj.topicTitle ? obj.topicTitle : base.topicTitle,
    chalkEmpty: Boolean(obj.chalkEmpty),
    boardDirty: Boolean(obj.boardDirty),
    boardWritten: Boolean(obj.boardWritten),
    boardWrittenAtMs: typeof obj.boardWrittenAtMs === 'number' ? obj.boardWrittenAtMs : 0,
    teachingAidUsed: Boolean(obj.teachingAidUsed),
    desksAssistedInCycle:
      typeof obj.desksAssistedInCycle === 'number' ? Math.max(0, Math.floor(obj.desksAssistedInCycle)) : 0,
    booksCollectedCount:
      typeof obj.booksCollectedCount === 'number' ? Math.max(0, Math.floor(obj.booksCollectedCount)) : 0,
    principalInspectionActive: Boolean(obj.principalInspectionActive),
    principalInspectionPassed: Boolean(obj.principalInspectionPassed),
    rowdyIncidentActive: Boolean(obj.rowdyIncidentActive),
    desks,
  };
}

export function computeAverageDeskFocus(stationStates: GuruStationStates): number {
  const active = Object.values(stationStates.desks).filter((d) => d.attendance === 'hadir');
  if (active.length === 0) return 100;
  const total = active.reduce((sum, d) => sum + d.focusScore, 0);
  return Math.round(total / active.length);
}

export function validateGuruTeachBoard(params: {
  workplaceId: string;
  seed: number;
  rankIndex: number;
  stationStates: GuruStationStates;
  submissionRaw: unknown;
  carryDurationMs?: number;
  elapsedSinceLastEventMs: number;
  nowMs: number;
}):
  | { ok: false; reason: string }
  | {
      ok: true;
      prompt: GuruClassSessionPrompt;
      nextStationStates: GuruStationStates;
      qualityScore: number;
      isError: boolean;
    } {
  const cfg = getGuruConfig();
  if (params.stationStates.chalkEmpty) {
    return { ok: false, reason: 'Kapur tulis habis! Isi kapur di meja guru terlebih dahulu.' };
  }
  if (params.stationStates.boardDirty) {
    return { ok: false, reason: 'Papan tulis masih kotor oleh coretan sesi lalu! Bersihkan dulu.' };
  }
  if (params.stationStates.boardWritten) {
    return { ok: false, reason: 'Materi sesi ini sudah tertulis di papan. Bimbing meja murid atau koreksi LKS.' };
  }

  const duration = Number(params.carryDurationMs ?? params.elapsedSinceLastEventMs);
  const minCarryMs = Number(cfg.minCarryDurationMs ?? 1200);
  if (duration < minCarryMs && params.elapsedSinceLastEventMs < minCarryMs) {
    return { ok: false, reason: 'Mengambil modul dari rak & menulis di papan tulis butuh jeda wajar.' };
  }

  const sub = (params.submissionRaw && typeof params.submissionRaw === 'object'
    ? params.submissionRaw
    : {}) as Partial<GuruBoardSubmission>;
  const prompt = generateGuruClassSession({
    workplaceId: params.workplaceId,
    seed: params.seed,
    lessonIndex: params.stationStates.lessonIndex,
    rankIndex: params.rankIndex,
  });

  const matchedIds = new Set(Array.isArray(sub.matchedPointIds) ? sub.matchedPointIds.map(String) : []);
  const matchedCount = prompt.boardPoints.filter((p) => matchedIds.has(p.id)).length;
  if (matchedCount === 0) {
    return { ok: false, reason: 'Lengkapi minimal pokok bahasan di papan tulis sebelum mengajar kelas.' };
  }

  const allMatched = matchedCount >= prompt.boardPoints.length;
  const aidBonus = params.rankIndex >= 1 && Boolean(sub.usedTeachingAid) ? 5 : 0;
  const quality = Math.min(100, (allMatched ? 95 : 75) + aidBonus);

  const nextDesks = createDeskMapForLesson({
    seed: params.seed,
    lessonIndex: params.stationStates.lessonIndex,
    rankIndex: params.rankIndex,
    afterBoardWritten: true,
  });

  const hasRowdy = Object.values(nextDesks).some(
    (d) => d.attendance === 'hadir' && d.status === 'chatting'
  );

  return {
    ok: true,
    prompt,
    nextStationStates: {
      ...params.stationStates,
      subject: prompt.subject,
      topicTitle: prompt.topicTitle,
      boardWritten: true,
      boardWrittenAtMs: params.nowMs,
      teachingAidUsed: Boolean(sub.usedTeachingAid),
      desksAssistedInCycle: 0,
      booksCollectedCount: 0,
      rowdyIncidentActive: hasRowdy,
      desks: nextDesks,
    },
    qualityScore: quality,
    isError: !allMatched,
  };
}

export function validateGuruAssistDesk(params: {
  stationId: string | null | undefined;
  stationStates: GuruStationStates;
  submissionRaw: unknown;
  uid: string;
}):
  | { ok: false; reason: string }
  | {
      ok: true;
      deskId: GuruDeskId;
      nextStationStates: GuruStationStates;
      qualityScore: number;
      isError: boolean;
      incidentResolved: boolean;
      summaryNote: string;
    } {
  if (!params.stationStates.boardWritten) {
    return { ok: false, reason: 'Tulis materi di papan tulis terlebih dahulu sebelum membimbing murid.' };
  }

  const sub = (params.submissionRaw && typeof params.submissionRaw === 'object'
    ? params.submissionRaw
    : {}) as Partial<GuruAssistDeskSubmission>;
  const deskId = (sub.deskId || params.stationId) as GuruDeskId;
  const desk = params.stationStates.desks[deskId];

  if (!desk) {
    return { ok: false, reason: 'Meja murid tidak valid.' };
  }
  if (desk.attendance === 'izin') {
    return { ok: false, reason: `Murid di ${deskId} sedang izin tidak masuk hari ini.` };
  }
  if (desk.status === 'ready_to_collect') {
    return { ok: false, reason: `${desk.studentName} sudah dibimbing & buku latihannya telah siap.` };
  }

  let quality = 96;
  let isError = false;
  let incidentResolved = false;
  let summaryNote = `${desk.studentName} berhasil dibimbing.`;

  if (desk.status === 'raising_hand') {
    const selected = desk.options.find((o) => o.id === sub.selectedOptionId);
    if (!selected) {
      return { ok: false, reason: 'Pilih penjelasan materi yang tepat untuk pertanyaan murid.' };
    }
    if (selected.isCorrect) {
      quality = 100;
      summaryNote = `${desk.studentName} paham penjelasanmu!`;
    } else {
      quality = 62;
      isError = true;
      summaryNote = `Penjelasan untuk ${desk.studentName} kurang tepat — murid masih agak bingung.`;
    }
  } else if (desk.status === 'sleepy' || desk.status === 'chatting') {
    incidentResolved = true;
    quality = 98;
    summaryNote =
      desk.status === 'sleepy'
        ? `${desk.studentName} kembali segar menyimak latihan.`
        : `Barisan belakang kembali tenang setelah ditegur sopan.`;
  }

  const updatedDesk: GuruDeskState = {
    ...desk,
    status: 'ready_to_collect',
    assistedByUid: params.uid,
    focusScore: isError ? Math.max(60, desk.focusScore - 8) : Math.min(100, desk.focusScore + 12),
  };

  const nextDesks: Record<GuruDeskId, GuruDeskState> = {
    ...params.stationStates.desks,
    [deskId]: updatedDesk,
  };
  const stillRowdy = Object.values(nextDesks).some(
    (d) => d.attendance === 'hadir' && d.status === 'chatting'
  );

  return {
    ok: true,
    deskId,
    nextStationStates: {
      ...params.stationStates,
      desksAssistedInCycle: params.stationStates.desksAssistedInCycle + 1,
      booksCollectedCount: params.stationStates.booksCollectedCount + 1,
      rowdyIncidentActive: stillRowdy,
      desks: nextDesks,
    },
    qualityScore: quality,
    isError,
    incidentResolved,
    summaryNote,
  };
}

export function validateGuruGradeBooks(params: {
  workplaceId: string;
  seed: number;
  rankIndex: number;
  stationStates: GuruStationStates;
  submissionRaw: unknown;
  nowMs: number;
}):
  | { ok: false; reason: string }
  | {
      ok: true;
      prompt: GuruClassSessionPrompt;
      nextStationStates: GuruStationStates;
      qualityScore: number;
      isError: boolean;
      errorCount: number;
      classFocusAvg: number;
      summaryNote: string;
    } {
  const cfg = getGuruConfig();
  if (!params.stationStates.boardWritten) {
    return { ok: false, reason: 'Tulis materi di papan tulis sebelum mengoreksi LKS murid.' };
  }
  const minDesks = Number(cfg.minDesksPerLesson ?? 2);
  if (params.stationStates.desksAssistedInCycle < minDesks) {
    return {
      ok: false,
      reason: `Bimbing minimal ${minDesks} meja murid di kelas terlebih dahulu sebelum mengoreksi buku.`,
    };
  }

  const sub = (params.submissionRaw && typeof params.submissionRaw === 'object'
    ? params.submissionRaw
    : {}) as Partial<GuruGradeBooksSubmission>;
  if (!Array.isArray(sub.grades) || sub.grades.length === 0) {
    return { ok: false, reason: 'Penilaian lembar kerja siswa (LKS) wajib dikirim.' };
  }

  const minCycleMs = Number(cfg.minLessonCycleMs ?? 10_000);
  const elapsedBoardMs =
    params.stationStates.boardWrittenAtMs > 0
      ? params.nowMs - params.stationStates.boardWrittenAtMs
      : 0;
  const reportedDurationMs = Number(sub.durationMs ?? 0);
  if (elapsedBoardMs < minCycleMs && reportedDurationMs < minCycleMs) {
    return {
      ok: false,
      reason: 'Satu siklus mengajar papan tulis -> meja murid -> koreksi LKS butuh waktu minimal 10 detik.',
    };
  }

  const prompt = generateGuruClassSession({
    workplaceId: params.workplaceId,
    seed: params.seed,
    lessonIndex: params.stationStates.lessonIndex,
    rankIndex: params.rankIndex,
  });

  const gradeMap = new Map(sub.grades.map((g) => [String(g.sheetId), Boolean(g.markedCorrect)]));
  let correctCount = 0;
  let errorCount = 0;

  for (const sheet of prompt.homeworkSheets) {
    if (!gradeMap.has(sheet.sheetId)) {
      errorCount += 1;
      continue;
    }
    if (gradeMap.get(sheet.sheetId) === sheet.isCorrectAnswer) {
      correctCount += 1;
    } else {
      errorCount += 1;
    }
  }

  const accuracyRatio =
    prompt.homeworkSheets.length > 0 ? correctCount / prompt.homeworkSheets.length : 1;
  const classFocusAvg = computeAverageDeskFocus(params.stationStates);

  let quality = Math.round(accuracyRatio * 75 + (classFocusAvg / 100) * 25);
  if (params.stationStates.rowdyIncidentActive) {
    quality -= 12;
    errorCount += 1;
  }
  if (params.stationStates.principalInspectionPassed) {
    quality += Number(cfg.principalFocusBonusQuality ?? 8);
  }
  const clampedQuality = Math.max(0, Math.min(100, quality));

  const nextLessonIdx = params.stationStates.lessonIndex + 1;
  const nextSession = generateGuruClassSession({
    workplaceId: params.workplaceId,
    seed: params.seed,
    lessonIndex: nextLessonIdx,
    rankIndex: params.rankIndex,
  });

  const nextStates: GuruStationStates = {
    lessonIndex: nextLessonIdx,
    subject: nextSession.subject,
    topicTitle: nextSession.topicTitle,
    chalkEmpty: nextLessonIdx % 2 === 1,
    boardDirty: true,
    boardWritten: false,
    boardWrittenAtMs: 0,
    teachingAidUsed: false,
    desksAssistedInCycle: 0,
    booksCollectedCount: 0,
    principalInspectionActive: nextLessonIdx >= 1,
    principalInspectionPassed: false,
    rowdyIncidentActive: false,
    desks: createDeskMapForLesson({
      seed: params.seed,
      lessonIndex: nextLessonIdx,
      rankIndex: params.rankIndex,
      afterBoardWritten: false,
    }),
  };

  return {
    ok: true,
    prompt,
    nextStationStates: nextStates,
    qualityScore: clampedQuality,
    isError: errorCount > 0,
    errorCount,
    classFocusAvg,
    summaryNote: `Koreksi LKS ${prompt.subject}: ${correctCount}/${prompt.homeworkSheets.length} akurat (Fokus kelas ${classFocusAvg}%).`,
  };
}

export function validateGuruIncident(params: {
  stationStates: GuruStationStates;
  incidentKind: string;
}):
  | { ok: false; reason: string }
  | {
      ok: true;
      nextStationStates: GuruStationStates;
      qualityScore: number;
      summaryNote: string;
    } {
  const kind = params.incidentKind;
  if (kind === 'refill_chalk') {
    if (!params.stationStates.chalkEmpty) {
      return { ok: false, reason: 'Stok kapur tulis di meja guru masih tersedia.' };
    }
    return {
      ok: true,
      nextStationStates: { ...params.stationStates, chalkEmpty: false },
      qualityScore: 95,
      summaryNote: 'Kapur tulis diisi ulang di kotak meja guru.',
    };
  }
  if (kind === 'clean_board') {
    if (!params.stationStates.boardDirty) {
      return { ok: false, reason: 'Papan tulis sudah bersih siap dipakai.' };
    }
    return {
      ok: true,
      nextStationStates: { ...params.stationStates, boardDirty: false },
      qualityScore: 95,
      summaryNote: 'Papan tulis dibersihkan dari coretan sesi sebelumnya.',
    };
  }
  if (kind === 'principal_inspection') {
    if (!params.stationStates.principalInspectionActive) {
      return { ok: false, reason: 'Kepala Sekolah belum menjadwalkan peninjauan saat ini.' };
    }
    if (!params.stationStates.boardWritten || params.stationStates.boardDirty || params.stationStates.rowdyIncidentActive) {
      return {
        ok: false,
        reason: 'Rapikan papan tulis, tulis materi, dan tenangkan kelas dulu sebelum laporan ke Kepala Sekolah.',
      };
    }
    return {
      ok: true,
      nextStationStates: {
        ...params.stationStates,
        principalInspectionActive: false,
        principalInspectionPassed: true,
      },
      qualityScore: 100,
      summaryNote: 'Ibu Kepala Sekolah memuji kerapihan papan & ketertiban kelas!',
    };
  }
  return { ok: false, reason: 'Jenis kejadian kelas tidak dikenal.' };
}
