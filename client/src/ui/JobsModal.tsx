import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Briefcase, Building2, Car, CheckCircle2, HelpCircle, MapPin, Search, ShieldCheck } from 'lucide-react';
import { evaluateJobNonVehicleEligibility } from '../../../functions/src/helpers/jobRules';
import { callApplyJob, callHireEmployee, callResignJob } from '../firebase/api';
import { formatRupiah } from '../firebase/gameTime';
import { getDefaultPhase2Config } from '../firebase/phase2ConfigCache';
import { evaluateVehicleJobEligibilityClient } from '../firebase/vehicleConfigCache';
import {
  computeLivingNeedsStatus,
  formatRemainingSeconds,
  previewCurrentJobVitals,
} from '../firebase/vitalsUiHelpers';
import type {
  BalanceConfig,
  BusinessDoc,
  BusinessJobPostDoc,
  CharacterDoc,
  ComputedStats,
  GameConfigDoc,
  JobConfigItem,
  PropertyDoc,
  SkillKey,
  VehicleDoc,
  ZoneId,
} from '../types/game';
import { getNearestValidDestination } from '../world3d/interactions/registry';
import { ModalShell } from './ModalShell';

const ZONE_LABELS: Record<ZoneId, string> = {
  cicalengka: 'Cicalengka',
  rancaekek: 'Rancaekek',
  bandung: 'Bandung',
  nagreg: 'Nagreg',
};

const FILTER_ZONES: ZoneId[] = ['bandung', 'rancaekek', 'cicalengka', 'nagreg'];

interface JobsModalProps {
  open: boolean;
  character: CharacterDoc;
  stats?: ComputedStats;
  gameConfig?: GameConfigDoc;
  balance?: BalanceConfig;
  jobs: JobConfigItem[];
  vehicles?: VehicleDoc[];
  serverNowMs?: number;
  businessJobPosts?: BusinessJobPostDoc[];
  businesses?: BusinessDoc[];
  properties?: PropertyDoc[];
  playerPos?: { x: number; z: number };
  highlightJobId?: string | null;
  onGuideToJob?: (jobId: string) => void;
  onStartTrainingShift?: (jobId: string) => Promise<void> | void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const JobsModal: React.FC<JobsModalProps> = ({
  open,
  character,
  stats,
  gameConfig,
  balance,
  jobs,
  vehicles = [],
  serverNowMs = Date.now(),
  businessJobPosts = [],
  businesses = [],
  properties = [],
  playerPos,
  highlightJobId,
  onGuideToJob,
  onStartTrainingShift,
  onClose,
  onNotify,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [zoneFilter, setZoneFilter] = useState<'all' | 'current' | ZoneId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showGuide, setShowGuide] = useState(!character.currentJob);

  useEffect(() => {
    if (open && highlightJobId) {
      setZoneFilter('all');
      setSearchQuery('');
    }
  }, [open, highlightJobId]);

  const currentZone = (character.currentZone || 'cicalengka') as ZoneId;
  const openPosts = businessJobPosts.filter((p) => p.status === 'open' && p.slotsOpen > 0);

  const jobCountsByZone = useMemo(() => {
    const counts: Record<ZoneId, number> = { cicalengka: 0, rancaekek: 0, bandung: 0, nagreg: 0 };
    for (const j of jobs) {
      const z = (j.zone || 'cicalengka') as ZoneId;
      if (z in counts) counts[z] += 1;
    }
    return counts;
  }, [jobs]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const activeZoneTarget: ZoneId | null =
    zoneFilter === 'all' ? null : zoneFilter === 'current' ? currentZone : zoneFilter;

  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      const jobZone = (job.zone || 'cicalengka') as ZoneId;
      if (activeZoneTarget && jobZone !== activeZoneTarget) return false;
      if (!normalizedQuery) return true;
      const haystack = `${job.title} ${job.employer} ${job.location.label} ${ZONE_LABELS[jobZone] || jobZone}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [jobs, activeZoneTarget, normalizedQuery]);

  const filteredOpenPosts = useMemo(() => {
    return openPosts.filter((post) => {
      const biz = businesses.find((b) => b.id === post.businessId);
      const prop = biz ? properties.find((p) => p.id === biz.propertyId) : undefined;
      const postZone = (prop?.zone || 'cicalengka') as ZoneId;
      if (activeZoneTarget && postZone !== activeZoneTarget) return false;
      if (!normalizedQuery) return true;
      const haystack = `${post.roleTitle} ${post.businessName} ${post.businessType} ${ZONE_LABELS[postZone] || postZone}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [openPosts, businesses, properties, activeZoneTarget, normalizedQuery]);

  if (!open) return null;

  const effectiveBalance = balance ?? getDefaultPhase2Config().balance;
  const effectiveStats: ComputedStats = stats ?? {
    hunger: 100,
    thirst: 100,
    energy: 100,
    health: character.health ?? 100,
    hygiene: character.hygiene ?? 100,
    mood: character.mood ?? 80,
    isCritical: false,
    didFaint: false,
  };
  const livingStatus = computeLivingNeedsStatus({
    character,
    stats: effectiveStats,
    serverNowMs,
    gameConfig,
    balance: effectiveBalance,
  });

  const skills = character.skills || { komunikasi: 0, fisik: 0, hitung: 0, teknis: 0 };
  const currentJob = character.currentJob;
  const currentJobDef = currentJob ? jobs.find((j) => j.id === currentJob.jobId) : undefined;
  const hasCompletedCurrentTutorial = Boolean(
    currentJob && character.completedJobTutorials?.includes(currentJob.jobId)
  );
  const hasAnyActiveShift = Boolean(character.activeWorkSession);
  const currentJobPreview = currentJob
    ? previewCurrentJobVitals({
        jobId: currentJob.jobId,
        energyCost:
          currentJobDef?.energyCost ?? effectiveBalance.vitalsPolicy.workGates.minEnergyToStartShiftFloor,
        stats: effectiveStats,
        livingStatus,
      })
    : null;
  const shiftQuota = livingStatus.antiFarming.shifts;

  const handleApply = async (job: JobConfigItem) => {
    setBusyId(job.id);
    try {
      await callApplyJob(job.id);
      onNotify(`Selamat! Kamu diterima sebagai ${job.title} di ${job.employer}.`);
    } catch (err) {
      onNotify((err as Error)?.message || 'Gagal melamar pekerjaan.');
    } finally {
      setBusyId(null);
    }
  };

  const handleApplyBizPost = async (post: BusinessJobPostDoc) => {
    setBusyId(post.id);
    try {
      await callHireEmployee({ postId: post.id });
      onNotify(`Diterima sebagai ${post.roleTitle} di ${post.businessName}!`);
    } catch (err) {
      onNotify((err as Error)?.message || 'Gagal melamar ke usaha pemain.');
    } finally {
      setBusyId(null);
    }
  };

  const handleStartTraining = async (jobId: string) => {
    if (!onStartTrainingShift) return;
    setBusyId('training_shift');
    try {
      await onStartTrainingShift(jobId);
      onClose();
    } catch (err) {
      onNotify((err as Error)?.message || 'Gagal memulai sesi latihan.');
    } finally {
      setBusyId(null);
    }
  };

  const handleResign = async () => {
    setBusyId('resign');
    try {
      await callResignJob();
      onNotify('Berhasil mengundurkan diri dari pekerjaan.');
    } catch (err) {
      onNotify((err as Error)?.message || 'Gagal mengundurkan diri.');
    } finally {
      setBusyId(null);
    }
  };

  const isAtJobLocation = (jobId: string): boolean => {
    if (!playerPos) return true;
    const lookup = getNearestValidDestination('jobs', playerPos, {
      character,
      jobs,
      businessJobPosts,
      businesses,
      properties,
      targetJobId: jobId,
    });
    return lookup.inRange;
  };

  const currentJobInRange = currentJob ? isAtJobLocation(currentJob.jobId) : false;

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Lowongan & Pekerjaan"
      subtitle={
        <>
          Zona sekarang:{' '}
          <span className="text-sky-300 font-semibold uppercase">{ZONE_LABELS[currentZone]}</span>
        </>
      }
      icon={<Briefcase className="h-4 w-4 sm:h-5 sm:w-5" />}
      iconBgClass="bg-amber-500/15 border-amber-400/35 text-amber-300"
      accentBorderClass="border-amber-500/35"
      maxWidthClass="sm:max-w-lg"
    >
      <div className="p-3.5 sm:p-4 space-y-3">
        {/* Panduan Fitur Pekerjaan & Skill Fisik */}
        <div className="rounded-2xl border border-sky-400/30 bg-sky-950/25 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-sky-200">
              <HelpCircle className="h-3.5 w-3.5 text-sky-300 shrink-0" />
              <span>Cara Kerja &amp; Naikkan Skill (Fisik, Hitung, dll.)</span>
            </div>
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className="rounded-lg bg-white/10 px-2 py-1 text-[10px] font-semibold text-sky-200 hover:bg-white/15 cursor-pointer"
            >
              {showGuide ? 'Sembunyikan' : 'Lihat Panduan'}
            </button>
          </div>
          {showGuide && (
            <ol className="mt-2 space-y-1 text-[11px] text-slate-200 leading-relaxed list-decimal pl-4">
              <li>
                <span className="font-semibold text-white">Cek Syarat Skill &amp; SIM:</span> Jika tertulis{' '}
                <span className="text-rose-300 font-semibold">fisik 0/6</span>, penuhi dulu skill tersebut (pekerjaan awal seperti <span className="text-emerald-300 font-semibold">Kasir Minimarket</span> bisa dilamar dengan skill 0).
              </li>
              <li>
                <span className="font-semibold text-white">Cara Dapat Skill Fisik:</span> Buka{' '}
                <span className="text-violet-300 font-semibold">HP → Menu Kota → Balai Kursus</span> lalu ke{' '}
                <span className="text-violet-300 font-semibold">Balai Kursus &amp; Sekolah Cicalengka</span> (barat Stasiun). Pilih{' '}
                <span className="text-amber-300 font-semibold">Pelatihan Logistik &amp; Stamina</span> (Rp 20.000, +8 s.d. +10 Fisik). Kerja sebagai <span className="text-sky-200">Kurir / Sopir Logistik / Buruh Pabrik</span> juga melatih skill Fisik per shift.
              </li>
              <li>
                <span className="font-semibold text-white">Lamar &amp; Mulai Shift:</span> Tekan{' '}
                <span className="text-amber-300 font-semibold">Arahkan</span> ke lokasi → tekan{' '}
                <span className="text-amber-300 font-semibold">Lamar</span> → masuk lokasi &amp; dekati{' '}
                <span className="text-emerald-300 font-semibold">Papan Absen Kerja 3D</span> (atau coba <span className="text-sky-200">Latihan Hari Pertama Rp 0</span>).
              </li>
            </ol>
          )}
        </div>

        {/* Status Pekerjaan Aktif */}
        {currentJob && (
          <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/30 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-emerald-300">
                  <span>Aktif: {currentJob.title} ({currentJob.rankTitle})</span>
                  {hasCompletedCurrentTutorial && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                      <ShieldCheck className="h-3 w-3" /> Lulus Orientasi
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-300 font-mono tabular-nums">
                  {currentJob.employer} · {currentJob.shiftsCompleted} shift ({currentJob.totalWorkSeconds}d kerja)
                </div>
                <div className="text-[11px] text-slate-300 font-mono tabular-nums">
                  Kuota hari ini: {shiftQuota.usedToday}/{shiftQuota.maxPerDay} shift · Jeda:{' '}
                  {formatRemainingSeconds(shiftQuota.cooldownRemainSec)}
                </div>
                {Number(currentJob.consecutivePoorShifts || 0) > 0 && (
                  <div className="mt-1 inline-flex items-center rounded bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                    Peringatan Kinerja: {currentJob.consecutivePoorShifts}/3 shift buruk berturut-turut
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {!currentJobInRange && onGuideToJob && !hasAnyActiveShift ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onGuideToJob(currentJob.jobId);
                    }}
                    className="min-h-[40px] rounded-xl border border-amber-400/60 bg-amber-500/20 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/30 cursor-pointer"
                  >
                    Arahkan ke Tempat Kerja
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busyId !== null || Boolean(character.activeWorkSession)}
                    onClick={() => {
                      onClose();
                      onNotify(
                        'Masuk ke tempat kerja dan gunakan Papan Absen 3D untuk memulai shift.'
                      );
                    }}
                    className="min-h-[40px] rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-3 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-50 cursor-pointer"
                  >
                    {character.activeWorkSession ? 'Shift 3D Aktif' : 'Absen Masuk (Papan Kerja 3D)'}
                  </button>
                )}
                {!hasAnyActiveShift && onStartTrainingShift && (
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => void handleStartTraining(currentJob.jobId)}
                    className="min-h-[40px] rounded-xl border border-sky-400/55 bg-sky-500/20 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-500/30 disabled:opacity-50 cursor-pointer"
                  >
                    {busyId === 'training_shift' ? '...' : 'Latihan Hari Pertama (Rp 0)'}
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyId !== null || hasAnyActiveShift}
                  onClick={() => void handleResign()}
                  className="min-h-[40px] rounded-xl border border-rose-500/50 bg-rose-950/60 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/60 disabled:opacity-50 cursor-pointer"
                >
                  Resign
                </button>
              </div>
            </div>

            {currentJobPreview && (
              <div className="border-t border-emerald-500/20 pt-2 text-[11px] space-y-1">
                {!currentJobPreview.startCheck.ok && (
                  <div className="flex items-start gap-1.5 text-rose-300 font-semibold">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>{currentJobPreview.startCheck.message}</span>
                  </div>
                )}
                {shiftQuota.isDailyLimitReached ? (
                  <div className="text-orange-300 font-semibold">
                    Batas maksimal {shiftQuota.maxPerDay} shift hari ini sudah tercapai. Istirahat atau tidur dulu.
                  </div>
                ) : (
                  (currentJobPreview.modifiers.totalPayMultiplier !== 1 ||
                    currentJobPreview.modifiers.lowHygieneReputationDelta < 0) && (
                    <div className="text-amber-200 font-mono tabular-nums">
                      Perkiraan pengali upah: {Math.round(currentJobPreview.modifiers.totalPayMultiplier * 100)}%
                      {currentJobPreview.modifiers.isOvertime
                        ? ` (Lembur ${Math.round(currentJobPreview.modifiers.overtimeMultiplier * 100)}%)`
                        : ''}
                      {currentJobPreview.modifiers.lowHygieneReputationDelta < 0
                        ? ' · Kebersihan rendah (-1 Reputasi)'
                        : ''}
                    </div>
                  )
                )}
              </div>
            )}
          </div>
        )}

        {/* Filter Kota & Pencarian Lowongan */}
        <div className="space-y-2 border-b border-white/10 pb-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari pekerjaan, lokasi, atau kota..."
              className="w-full min-h-[40px] rounded-xl border border-white/10 bg-[#0D1326] py-2 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={() => setZoneFilter('all')}
              className={`min-h-[34px] whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer shrink-0 ${
                zoneFilter === 'all'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-white/10 text-slate-300 hover:bg-white/15'
              }`}
            >
              Semua ({jobs.length})
            </button>
            <button
              type="button"
              onClick={() => setZoneFilter('current')}
              className={`min-h-[34px] whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer shrink-0 ${
                zoneFilter === 'current'
                  ? 'bg-sky-400 text-slate-950'
                  : 'bg-white/10 text-slate-300 hover:bg-white/15'
              }`}
            >
              Kota Ini ({ZONE_LABELS[currentZone]})
            </button>
            {FILTER_ZONES.map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoneFilter(z)}
                className={`min-h-[34px] whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer shrink-0 ${
                  zoneFilter === z
                    ? 'bg-emerald-400 text-slate-950'
                    : 'bg-white/10 text-slate-300 hover:bg-white/15'
                }`}
              >
                {ZONE_LABELS[z]} ({jobCountsByZone[z]})
              </button>
            ))}
          </div>
        </div>

        {/* Daftar Lowongan */}
        <div className="space-y-2.5">
          {filteredJobs.length === 0 && filteredOpenPosts.length === 0 && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-center text-xs text-slate-400">
              Tidak ada lowongan yang cocok dengan filter kota atau kata kunci ini.
            </div>
          )}
          {filteredJobs.map((job) => {
            const isCurrent = currentJob?.jobId === job.id;
            const isHighlighted = highlightJobId === job.id;
            const nonVehElig = evaluateJobNonVehicleEligibility(job, character, serverNowMs);
            const vehElig = evaluateVehicleJobEligibilityClient(
              job,
              vehicles,
              character,
              serverNowMs
            );
            const meetsVehicle = !vehElig.requiresVehicle || !vehElig.errorReason;
            const canApply = nonVehElig.eligible && meetsVehicle;

            return (
              <div
                key={job.id}
                className={`rounded-xl border p-3 transition ${
                  isHighlighted
                    ? 'border-amber-400 bg-slate-950'
                    : isCurrent
                      ? 'border-emerald-500/60 bg-slate-950'
                      : 'border-slate-800 bg-slate-950/80'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold text-white">{job.title}</span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-sky-300 uppercase">
                        {job.zone}
                      </span>
                      {job.workMode === 'embodied' && (
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                          Kerja 3D
                        </span>
                      )}
                      {job.vehicleReq && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                          <Car className="h-2.5 w-2.5" /> Kendaraan
                        </span>
                      )}
                      {isCurrent && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-400">
                          <CheckCircle2 className="h-3 w-3" /> Pekerjaanmu
                        </span>
                      )}
                      {character.completedJobTutorials?.includes(job.id) && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                          <ShieldCheck className="h-3 w-3" /> Lulus Orientasi
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                      <MapPin className="h-3 w-3 text-amber-400 shrink-0" />
                      {job.location.label}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px]">
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-300 font-semibold">
                        Gaji dasar {formatRupiah(job.basePay)}
                      </span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                        -{job.energyCost} Energi · -{job.hygieneCost} Bersih
                      </span>
                      {(() => {
                        const isHeavy = livingStatus.workGates.heavyJobIds.includes(job.id);
                        const minHealth = isHeavy
                          ? livingStatus.workGates.heavyWorkMinHealth
                          : livingStatus.workGates.anyWorkMinHealth;
                        const meetsHealth = effectiveStats.health >= minHealth;
                        return (
                          <span
                            className={`rounded px-1.5 py-0.5 font-medium ${
                              meetsHealth
                                ? 'bg-slate-800 text-slate-300'
                                : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            Min. Sehat {minHealth}%{isHeavy ? ' (Berat)' : ''}
                          </span>
                        );
                      })()}
                      {(Object.keys(job.requiredSkills) as SkillKey[])
                        .filter((k) => job.requiredSkills[k] > 0)
                        .map((k) => {
                          const ok = (skills[k] || 0) >= job.requiredSkills[k];
                          return (
                            <span
                              key={k}
                              className={`rounded px-1.5 py-0.5 ${
                                ok
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-rose-500/15 text-rose-300'
                              }`}
                            >
                              {k} {skills[k] || 0}/{job.requiredSkills[k]}
                            </span>
                          );
                        })}
                      {typeof job.minReputation === 'number' && (
                        <span
                          className={`rounded px-1.5 py-0.5 font-medium ${
                            nonVehElig.meetsReputation
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          Reputasi {Math.round(nonVehElig.currentReputation)}/{job.minReputation}
                        </span>
                      )}
                      {job.requiresCleanRecord && (
                        <span
                          className={`rounded px-1.5 py-0.5 font-medium ${
                            nonVehElig.meetsCleanRecord
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          Catatan Kriminal: {nonVehElig.meetsCleanRecord ? 'Bersih' : 'Tercatat'}
                        </span>
                      )}
                      {nonVehElig.isPoliceSuspended && (
                        <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-semibold text-rose-300">
                          Skorsing Propam Aktif
                        </span>
                      )}
                    </div>

                    {(job.vehicleReq || job.vehicleBonusHint) && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                        {job.vehicleReq ? (
                          <>
                            <span
                              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium ${
                                vehElig.hasValidSim
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-rose-500/15 text-rose-300'
                              }`}
                            >
                              <ShieldCheck className="h-3 w-3" />
                              SIM {job.vehicleReq.requiredSim} {vehElig.hasValidSim ? 'Aktif' : 'Belum Punya'}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 font-medium ${
                                vehElig.operationalVehicles.length > 0
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-rose-500/15 text-rose-300'
                              }`}
                            >
                              {vehElig.preferredVehicle
                                ? `Unit: ${vehElig.preferredVehicle.name}`
                                : job.id === 'sopir_angkot'
                                  ? 'Butuh Angkot'
                                  : job.id === 'sopir_logistik'
                                    ? 'Butuh Pickup/Truk'
                                    : 'Butuh Motor'}
                            </span>
                            {vehElig.bonusLabel ? (
                              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-300 font-semibold">
                                {vehElig.bonusLabel}
                              </span>
                            ) : job.vehicleReq.bonusLabel ? (
                              <span className="text-slate-400">{job.vehicleReq.bonusLabel}</span>
                            ) : null}
                          </>
                        ) : (
                          <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-sky-300">
                            {vehElig.bonusLabel || job.vehicleBonusHint}
                          </span>
                        )}
                      </div>
                    )}
                    {!nonVehElig.meetsSkills && (
                      <div className="mt-1.5 text-[10px] text-violet-300">
                        Skill kurang — tingkatkan lewat Balai Kursus (HP → Menu Kota → Balai Kursus).
                      </div>
                    )}
                  </div>

                  {!isCurrent && (
                    !isAtJobLocation(job.id) && onGuideToJob && !currentJob && canApply ? (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onGuideToJob(job.id);
                        }}
                        className="shrink-0 rounded-xl border border-amber-400/60 bg-amber-500/20 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/30"
                      >
                        Arahkan
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(currentJob) || !canApply || busyId !== null}
                        onClick={() => void handleApply(job)}
                        title={nonVehElig.reason || vehElig.errorReason || undefined}
                        className="shrink-0 rounded-xl bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500"
                      >
                        {busyId === job.id ? '...' : currentJob ? 'Terikat' : 'Lamar'}
                      </button>
                    )
                  )}
                </div>
              </div>
            );
          })}

          {filteredOpenPosts.length > 0 && (
            <div className="pt-2 border-t border-slate-800 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-sky-300">
                <Building2 className="h-3.5 w-3.5" />
                Lowongan Usaha Pemain ({filteredOpenPosts.length})
              </div>
              {filteredOpenPosts.map((post) => {
                const isOwnBiz = post.ownerId === character.uid;
                const isCurrent = currentJob?.jobId === `biz_${post.businessId}`;
                return (
                  <div
                    key={post.id}
                    className={`rounded-xl border p-3 ${
                      isCurrent ? 'border-emerald-500/60 bg-slate-950' : 'border-sky-500/30 bg-slate-950/80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-white">{post.roleTitle}</span>
                          <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-300 uppercase">
                            {post.businessType}
                          </span>
                          {isCurrent && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-400">
                              <CheckCircle2 className="h-3 w-3" /> Pekerjaanmu
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">{post.businessName}</p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px]">
                          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-300 font-semibold">
                            Upah {formatRupiah(post.wagePerShift)} / shift
                          </span>
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                            Slot tersisa: {post.slotsOpen}
                          </span>
                        </div>
                      </div>

                      {!isCurrent && (
                        !isAtJobLocation(`biz_${post.businessId}`) && onGuideToJob && !isOwnBiz && !currentJob ? (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onGuideToJob(`biz_${post.businessId}`);
                            }}
                            className="shrink-0 rounded-xl border border-sky-400/60 bg-sky-500/20 px-3 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/30"
                          >
                            Arahkan
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isOwnBiz || Boolean(currentJob) || busyId !== null}
                            onClick={() => void handleApplyBizPost(post)}
                            className="shrink-0 rounded-xl bg-sky-400 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-sky-300 disabled:bg-slate-800 disabled:text-slate-500"
                          >
                            {busyId === post.id
                              ? '...'
                              : isOwnBiz
                                ? 'Usahamu'
                                : currentJob
                                  ? 'Terikat'
                                  : 'Lamar'}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </ModalShell>
  );
};
