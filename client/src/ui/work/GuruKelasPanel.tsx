import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  HelpCircle,
  Sparkles,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  generateGuruClassSession,
  getGuruConfig,
  normalizeGuruStationStates,
  type GuruAssistDeskSubmission,
  type GuruBoardSubmission,
  type GuruDeskId,
  type GuruGradeBooksSubmission,
} from '../../../../functions/src/helpers/guruKelasRuntime';
import type { WorkplaceDoc, WorkSessionDoc } from '../../types/game';

export type GuruPanelMode = 'board' | 'desk' | 'grading';

interface GuruKelasPanelProps {
  open: boolean;
  mode: GuruPanelMode;
  deskId: GuruDeskId | null;
  openedAtMs: number;
  rankIndex: number;
  workplace: WorkplaceDoc | null;
  session: WorkSessionDoc | null;
  busy?: boolean;
  onSubmitBoard: (submission: GuruBoardSubmission) => Promise<void>;
  onSubmitDesk: (submission: GuruAssistDeskSubmission) => Promise<void>;
  onSubmitGrading: (submission: GuruGradeBooksSubmission) => Promise<void>;
  onClose: () => void;
}

export const GuruKelasPanel: React.FC<GuruKelasPanelProps> = ({
  open,
  mode,
  deskId,
  openedAtMs,
  rankIndex,
  workplace,
  session,
  busy = false,
  onSubmitBoard,
  onSubmitDesk,
  onSubmitGrading,
  onClose,
}) => {
  const cfg = getGuruConfig();
  const [matchedPointIds, setMatchedPointIds] = useState<string[]>([]);
  const [usedTeachingAid, setUsedTeachingAid] = useState<boolean>(false);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [gradeChoices, setGradeChoices] = useState<Record<string, boolean>>({});
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());

  const guruState = useMemo(() => {
    if (!open || !session) return null;
    return normalizeGuruStationStates(
      workplace?.stationStates?.[session.workplaceId],
      session.workplaceId,
      workplace?.seed ?? session.seed,
      rankIndex
    );
  }, [open, rankIndex, session, workplace?.seed, workplace?.stationStates]);

  const classPrompt = useMemo(() => {
    if (!open || !session || !guruState) return null;
    return generateGuruClassSession({
      workplaceId: session.workplaceId,
      seed: workplace?.seed ?? session.seed,
      lessonIndex: guruState.lessonIndex,
      rankIndex,
    });
  }, [guruState, open, rankIndex, session, workplace?.seed]);

  useEffect(() => {
    if (!open) return;
    setNowTickMs(Date.now());
    const timer = window.setInterval(() => setNowTickMs(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [open]);

  useEffect(() => {
    if (!open || !classPrompt) return;
    setMatchedPointIds([]);
    setUsedTeachingAid(rankIndex >= 1);
    setSelectedOptionId(null);
    const initialGrades: Record<string, boolean> = {};
    for (const sh of classPrompt.homeworkSheets) {
      initialGrades[sh.sheetId] = true;
    }
    setGradeChoices(initialGrades);
  }, [classPrompt?.unitKey, deskId, mode, open, rankIndex]);

  if (!open || !session || !guruState || !classPrompt) return null;

  const activeDesk = deskId ? guruState.desks[deskId] : null;
  const minLessonCycleMs = Number(cfg.minLessonCycleMs ?? 10_000);
  const boardElapsedMs =
    guruState.boardWrittenAtMs > 0 ? Math.max(0, nowTickMs - guruState.boardWrittenAtMs) : minLessonCycleMs;
  const gradingRemainingSec = Math.max(0, Math.ceil((minLessonCycleMs - boardElapsedMs) / 1000));

  const titleText =
    mode === 'board'
      ? `Papan Tulis · ${classPrompt.subject}`
      : mode === 'desk'
        ? `Bimbing ${activeDesk?.studentName || 'Murid'}`
        : `Koreksi LKS · ${classPrompt.subject}`;

  const togglePoint = (id: string) => {
    setMatchedPointIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <div
      role="dialog"
      aria-label={titleText}
      className="pointer-events-auto fixed z-30 right-2.5 bottom-3 sm:right-4 sm:bottom-4 w-[min(445px,calc(100vw-20px))] max-h-[85vh] overflow-y-auto overscroll-contain rounded-2xl border border-[#F5EFE0]/25 bg-[#141C33]/95 backdrop-blur-md text-[#FFFDF8] shadow-2xl"
    >
      {/* Header */}
      <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-white/10 bg-[#141C33]/98 px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-emerald-400/35 bg-emerald-500/15 text-emerald-300">
            {mode === 'board' ? (
              <BookOpen className="h-4 w-4" />
            ) : mode === 'desk' ? (
              <GraduationCap className="h-4 w-4" />
            ) : (
              <ClipboardCheck className="h-4 w-4" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-sm font-bold">{titleText}</span>
              <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                Sesi #{guruState.lessonIndex + 1}
              </span>
            </div>
            <div className="text-[10.5px] text-slate-300 truncate">{classPrompt.topicTitle}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel kelas"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-300 hover:bg-white/15 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="p-3.5 space-y-3 text-xs">
        {/* MODE 1: PAPAN TULIS */}
        {mode === 'board' && (
          <>
            <div className="rounded-xl border-4 border-[#926239] bg-[#163829] p-3 space-y-2 shadow-inner">
              <div className="flex items-center justify-between text-[11px] text-emerald-200/90 font-semibold">
                <span>Papan Tulis Hijau</span>
                <span>
                  {matchedPointIds.length}/{classPrompt.boardPoints.length} pokok bahasan ditulis
                </span>
              </div>
              <div className="space-y-1.5">
                {classPrompt.boardPoints.map((pt) => {
                  const written = matchedPointIds.includes(pt.id);
                  return (
                    <button
                      key={pt.id}
                      type="button"
                      onClick={() => togglePoint(pt.id)}
                      className={`w-full min-h-[48px] rounded-xl border px-3 py-2 text-left transition cursor-pointer flex items-center justify-between gap-2 ${
                        written
                          ? 'border-amber-300/70 bg-emerald-900/70 text-[#FEF08A]'
                          : 'border-white/15 bg-black/20 text-slate-200 hover:bg-black/30'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] opacity-85">{pt.prompt}</div>
                        <div className="text-xs font-bold">
                          {written ? `✓ ${pt.answer}` : 'Ketuk untuk tulis ringkasan di papan'}
                        </div>
                      </div>
                      <CheckCircle2
                        className={`h-4 w-4 shrink-0 ${
                          written ? 'text-amber-300' : 'text-white/25'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {rankIndex >= 1 && (
              <button
                type="button"
                onClick={() => setUsedTeachingAid((v) => !v)}
                className={`w-full min-h-[44px] rounded-xl border px-3 py-2 text-left text-[11px] font-semibold transition cursor-pointer flex items-center justify-between ${
                  usedTeachingAid
                    ? 'border-sky-400/60 bg-sky-950/40 text-sky-200'
                    : 'border-white/15 bg-white/5 text-slate-300'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-sky-300" />
                  Gunakan Alat Peraga Kelas (Fitur Rank 2+)
                </span>
                <span className="font-bold">{usedTeachingAid ? 'Aktif (+5% Mutu)' : 'Opsional'}</span>
              </button>
            )}

            <button
              type="button"
              disabled={busy || matchedPointIds.length === 0}
              onClick={() =>
                onSubmitBoard({
                  matchedPointIds,
                  usedTeachingAid: rankIndex >= 1 ? usedTeachingAid : false,
                  durationMs: Math.max(0, Date.now() - openedAtMs),
                })
              }
              className="w-full min-h-[48px] rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
            >
              {busy
                ? 'Menyimpan...'
                : matchedPointIds.length === 0
                  ? 'Tulis Minimal 1 Pokok Bahasan di Atas'
                  : 'Selesai Menulis Papan & Mulai Bimbing Kelas'}
            </button>
          </>
        )}

        {/* MODE 2: BIMBING BANGKU MURID */}
        {mode === 'desk' && activeDesk && (
          <>
            <div className="rounded-xl border border-white/10 bg-[#0D1326]/90 p-2.5 flex items-center justify-between">
              <div>
                <div className="font-bold text-white">{activeDesk.studentName}</div>
                <div className="text-[10.5px] text-slate-400">
                  Fokus Belajar: <span className="text-amber-300 font-bold">{activeDesk.focusScore}%</span>
                </div>
              </div>
              <span className="rounded-lg bg-white/10 px-2 py-1 text-[10.5px] font-bold text-slate-200">
                {activeDesk.status === 'raising_hand'
                  ? 'Angkat Tangan'
                  : activeDesk.status === 'sleepy'
                    ? 'Mengantuk'
                    : activeDesk.status === 'chatting'
                      ? 'Mengobrol'
                      : 'Latihan LKS'}
              </span>
            </div>

            {activeDesk.status === 'raising_hand' && (
              <div className="space-y-2">
                <div className="rounded-xl border border-amber-400/35 bg-amber-950/30 p-2.5 flex items-start gap-2">
                  <HelpCircle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
                  <p className="text-xs font-semibold text-amber-100 leading-relaxed">
                    "{activeDesk.questionPrompt}"
                  </p>
                </div>

                <div className="space-y-1.5">
                  {activeDesk.options.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setSelectedOptionId(opt.id);
                        void onSubmitDesk({
                          deskId: activeDesk.deskId,
                          actionTaken: 'answer_option',
                          selectedOptionId: opt.id,
                        });
                      }}
                      className={`w-full min-h-[48px] rounded-xl border px-3 py-2 text-left text-xs font-semibold transition cursor-pointer ${
                        selectedOptionId === opt.id
                          ? 'border-emerald-400 bg-emerald-500/20 text-white'
                          : 'border-white/15 bg-[#0D1326]/90 text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeDesk.status === 'sleepy' && (
              <div className="space-y-2.5">
                <p className="rounded-xl border border-sky-400/35 bg-sky-950/30 p-3 text-[11.5px] text-sky-100">
                  {activeDesk.studentName} terlihat terkantuk-kantuk di bangkunya. Ajak berdiri sejenak dan semangati agar fokus kembali!
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    onSubmitDesk({
                      deskId: activeDesk.deskId,
                      actionTaken: 'wake_up',
                    })
                  }
                  className="w-full min-h-[48px] rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Membimbing...' : `Bangunkan & Semangati ${activeDesk.studentName}`}
                </button>
              </div>
            )}

            {activeDesk.status === 'chatting' && (
              <div className="space-y-2.5">
                <p className="rounded-xl border border-rose-400/35 bg-rose-950/30 p-3 text-[11.5px] text-rose-100">
                  {activeDesk.studentName} asyik mengobrol di barisan belakang dan mengganggu konsentrasi teman sebelahnya.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    onSubmitDesk({
                      deskId: activeDesk.deskId,
                      actionTaken: 'calm_rowdy',
                    })
                  }
                  className="w-full min-h-[48px] rounded-xl bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Menenangkan...' : 'Tegur Sopan & Kembalikan Fokus Kelas'}
                </button>
              </div>
            )}

            {(activeDesk.status === 'doing_exercise' || activeDesk.status === 'listening') && (
              <div className="space-y-2.5">
                <p className="rounded-xl border border-emerald-400/30 bg-emerald-950/25 p-3 text-[11.5px] text-emerald-100">
                  Periksa catatan latihan {activeDesk.studentName} dan kumpulkan buku LKS-nya ke meja guru.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    onSubmitDesk({
                      deskId: activeDesk.deskId,
                      actionTaken: 'collect_book',
                    })
                  }
                  className="w-full min-h-[48px] rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <UserCheck className="h-4 w-4" />
                  {busy ? 'Menyimpan...' : `Paraf Latihan & Siapkan LKS ${activeDesk.studentName}`}
                </button>
              </div>
            )}
          </>
        )}

        {/* MODE 3: KOREKSI LKS DI MEJA GURU */}
        {mode === 'grading' && (
          <>
            <div className="rounded-xl border border-white/10 bg-[#0D1326]/90 p-2.5 flex items-center justify-between text-[11px]">
              <span className="text-slate-300">Tumpukan LKS Terkumpul</span>
              <span className="font-bold text-[#F7D166]">
                {classPrompt.homeworkSheets.length} Lembar Murid
              </span>
            </div>

            <div className="space-y-2">
              {classPrompt.homeworkSheets.map((sheet) => {
                const chosen = gradeChoices[sheet.sheetId] ?? true;
                return (
                  <div
                    key={sheet.sheetId}
                    className="rounded-xl border border-white/10 bg-[#0D1326]/90 p-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">{sheet.studentName}</span>
                      <span className="text-[10px] text-slate-400">{sheet.subject}</span>
                    </div>
                    <p className="text-[11.5px] text-slate-200 font-medium">{sheet.statement}</p>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setGradeChoices((prev) => ({ ...prev, [sheet.sheetId]: true }))
                        }
                        className={`min-h-[44px] rounded-xl border px-2.5 py-1.5 text-[11px] font-bold cursor-pointer flex items-center justify-center gap-1 transition ${
                          chosen
                            ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                            : 'border-white/15 bg-white/5 text-slate-300'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Jawaban Benar
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setGradeChoices((prev) => ({ ...prev, [sheet.sheetId]: false }))
                        }
                        className={`min-h-[44px] rounded-xl border px-2.5 py-1.5 text-[11px] font-bold cursor-pointer flex items-center justify-center gap-1 transition ${
                          !chosen
                            ? 'border-rose-400 bg-rose-500 text-white'
                            : 'border-white/15 bg-white/5 text-slate-300'
                        }`}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Perlu Koreksi
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {gradingRemainingSec > 0 && (
              <div className="rounded-lg border border-sky-400/30 bg-sky-950/30 px-3 py-1.5 text-center text-[11px] text-sky-200 font-semibold">
                Menunggu murid merampungkan catatan latihan... ({gradingRemainingSec}d)
              </div>
            )}

            <button
              type="button"
              disabled={busy || gradingRemainingSec > 0}
              onClick={() =>
                onSubmitGrading({
                  grades: classPrompt.homeworkSheets.map((sh) => ({
                    sheetId: sh.sheetId,
                    markedCorrect: Boolean(gradeChoices[sh.sheetId]),
                  })),
                  durationMs: Math.max(0, Date.now() - Math.min(openedAtMs, guruState.boardWrittenAtMs || openedAtMs)),
                })
              }
              className="w-full min-h-[48px] rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Menilai LKS...' : 'Simpan Nilai & Selesaikan Sesi Pelajaran'}
            </button>
          </>
        )}
      </div>
    </div>
  );
};
