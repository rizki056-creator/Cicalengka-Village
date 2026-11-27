import React, { useState } from 'react';
import { GraduationCap } from 'lucide-react';
import type { CourseDrillPrompt } from '../../../functions/src/helpers/miniGames';
import { callClaimCourse, callEnrollCourse } from '../firebase/api';
import { formatRupiah } from '../firebase/gameTime';
import type { CharacterDoc, CourseConfigItem } from '../types/game';
import { CourseDrillGame } from './minigames/CourseDrillGame';
import { ModalShell } from './ModalShell';

interface CourseModalProps {
  open: boolean;
  character: CharacterDoc;
  courses: CourseConfigItem[];
  serverNowMs: number;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const CourseModal: React.FC<CourseModalProps> = ({
  open,
  character,
  courses,
  serverNowMs,
  onClose,
  onNotify,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!open) return null;

  const active = character.activeCourse;
  const remainSec = active ? Math.max(0, Math.ceil((active.completesAtMs - serverNowMs) / 1000)) : 0;

  const handleEnroll = async (course: CourseConfigItem) => {
    setBusyId(course.id);
    try {
      await callEnrollCourse(course.id);
      onNotify(`Mendaftar ${course.title}! Selesaikan dalam ${course.durationSec} detik.`);
    } catch (err) {
      onNotify((err as Error)?.message || 'Gagal mendaftar kursus.');
    } finally {
      setBusyId(null);
    }
  };

  const handleClaim = async (submission: Record<string, unknown>) => {
    setBusyId('claim');
    try {
      const res = await callClaimCourse(submission);
      const bonusMsg =
        (res.bonusSkill ?? 0) > 0
          ? ` (+${res.bonusSkill} bonus penguasaan!)`
          : '';
      onNotify(`Sertifikat kursus diklaim! Skill bertambah +${res.earnedGain ?? active?.skillGain ?? 8}${bonusMsg}`);
    } catch (err) {
      onNotify((err as Error)?.message || 'Kursus belum selesai.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={
        character.currentZone === 'bandung'
          ? 'Balai Diklat & Kursus Bandung'
          : 'Balai Kursus Cicalengka'
      }
      subtitle="Tingkatkan skill untuk membuka pekerjaan gaji tinggi"
      icon={<GraduationCap className="h-4 w-4 sm:h-5 sm:w-5" />}
      iconBgClass="bg-violet-500/15 border-violet-400/35 text-violet-300"
      accentBorderClass="border-violet-500/35"
      maxWidthClass="sm:max-w-md"
    >
      <div className="p-3.5 sm:p-4 space-y-3">
        <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-white/10 bg-[#0D1326]/90 p-2 text-center">
          {([
            ['fisik', 'Fisik'],
            ['komunikasi', 'Komunikasi'],
            ['hitung', 'Hitung'],
            ['teknis', 'Teknis'],
          ] as const).map(([key, label]) => (
            <div key={key} className="rounded-lg bg-white/5 px-1.5 py-1">
              <div className="text-[10px] text-slate-400">{label}</div>
              <div className="text-xs font-bold text-violet-300 font-mono tabular-nums">
                {character.skills?.[key] ?? 0}
              </div>
            </div>
          ))}
        </div>

        {active && (
          <CourseDrillGame
            title={active.title}
            skillKey={active.skillKey}
            skillGain={active.skillGain}
            remainSec={remainSec}
            busy={busyId === 'claim'}
            prompt={(active.drillPrompt as CourseDrillPrompt | undefined) ?? null}
            onClaim={(submission) => void handleClaim(submission)}
          />
        )}

        <div className="space-y-2.5">
          {courses.map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0D1326]/85 p-3 hover:border-violet-400/30 transition-colors"
            >
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-white">{c.title}</div>
                <p className="text-[11px] text-slate-400 leading-snug mt-0.5">{c.description}</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px]">
                  <span className="rounded-md bg-violet-500/20 px-1.5 py-0.5 text-violet-300 font-semibold uppercase tabular-nums">
                    +{c.skillGain} {c.skillKey} (+2 bonus drill)
                  </span>
                  <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-slate-300 font-mono tabular-nums">
                    Durasi {c.durationSec}s
                  </span>
                </div>
              </div>
              <button
                type="button"
                disabled={Boolean(active) || character.money < c.cost || busyId !== null}
                onClick={() => void handleEnroll(c)}
                className="min-h-[42px] shrink-0 rounded-xl bg-violet-500 px-3.5 py-2 text-xs font-bold text-white hover:bg-violet-400 active:scale-95 disabled:bg-slate-800 disabled:text-slate-500 font-mono tabular-nums cursor-pointer"
              >
                {busyId === c.id ? '...' : formatRupiah(c.cost)}
              </button>
            </div>
          ))}
        </div>
      </div>
    </ModalShell>
  );
};
