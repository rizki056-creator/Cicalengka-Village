import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  FolderOpen,
  SearchCheck,
  X,
} from 'lucide-react';
import {
  getPropertiConfig,
  normalizeGedungSateArchive,
  normalizePropertiClientBrief,
  normalizePropertiTour,
  type GedungSateArchiveSubmission,
  type PropertiBriefPickSubmission,
  type PropertiInspectPointSubmission,
  type PropertiValuationSubmission,
} from '../../../../functions/src/helpers/administrasiPropertiRuntime';
import type { WorkSessionDoc } from '../../types/game';

export type PropertiPanelMode = 'brief' | 'inspect' | 'close' | 'archive';

interface AdministrasiPropertiPanelProps {
  open: boolean;
  mode: PropertiPanelMode;
  openedAtMs: number;
  session: WorkSessionDoc | null;
  busy?: boolean;
  onSubmitPick: (submission: PropertiBriefPickSubmission) => Promise<void>;
  onSubmitInspect: (submission: PropertiInspectPointSubmission) => Promise<void>;
  onSubmitClose: (submission: PropertiValuationSubmission) => Promise<void>;
  onSubmitArchive: (submission: GedungSateArchiveSubmission) => Promise<void>;
  onClose: () => void;
}

function formatRp(n: number): string {
  return `Rp ${Math.max(0, Math.round(n)).toLocaleString('id-ID')}`;
}

export const AdministrasiPropertiPanel: React.FC<AdministrasiPropertiPanelProps> = ({
  open,
  mode,
  openedAtMs,
  session,
  busy = false,
  onSubmitPick,
  onSubmitInspect,
  onSubmitClose,
  onSubmitArchive,
  onClose,
}) => {
  const cfg = getPropertiConfig();
  const brief = normalizePropertiClientBrief(session?.state?.propertiClientBrief);
  const tour = normalizePropertiTour(session?.state?.propertiTour);
  const archive = normalizeGedungSateArchive(session?.state?.gedungSateArchive);

  const candidateProperties = useMemo(() => {
    if (!brief) return cfg.properties.slice(0, 4);
    const list = brief.candidatePropertyIds
      .map((id) => cfg.properties.find((p) => p.id === id))
      .filter((p): p is (typeof cfg.properties)[number] => Boolean(p));
    return list.length > 0 ? list : cfg.properties.slice(0, 4);
  }, [brief, cfg.properties]);

  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('');
  const [proposedValueRp, setProposedValueRp] = useState<number>(0);
  const [disclosedDefect, setDisclosedDefect] = useState<boolean>(false);
  const [kprPlanSelected, setKprPlanSelected] = useState<boolean>(false);
  const [dossierCodeInput, setDossierCodeInput] = useState<string>('');

  useEffect(() => {
    if (!open) return;
    if (mode === 'brief') {
      setSelectedPropertyId(candidateProperties[0]?.id || '');
    } else if (mode === 'close' && tour) {
      setProposedValueRp(tour.actualFairValueRp || tour.listedBaseRp);
      setDisclosedDefect(Boolean(tour.hiddenDefect));
      setKprPlanSelected(Boolean(tour.requiresKprPlan));
    } else if (mode === 'archive' && archive) {
      setDossierCodeInput(archive.dossierCode);
    }
  }, [open, mode, tour?.pickedPropertyId, archive?.dossierCode]);

  if (!open || !session) return null;

  const doneCount = tour ? tour.checkpoints.filter((c) => c.inspected).length : 0;
  const totalCount = tour ? tour.checkpoints.length : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm">
      <div className="w-full max-w-lg max-h-[88vh] flex flex-col overflow-hidden rounded-2xl border border-[#F5EFE0]/25 bg-[#141C33] text-[#FFFDF8] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#1B2542] px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            {mode === 'brief' ? (
              <FolderOpen className="h-5 w-5 text-[#F7D166] shrink-0" />
            ) : mode === 'inspect' ? (
              <SearchCheck className="h-5 w-5 text-teal-400 shrink-0" />
            ) : mode === 'close' ? (
              <Building2 className="h-5 w-5 text-emerald-400 shrink-0" />
            ) : (
              <FileCheck2 className="h-5 w-5 text-[#F7D166] shrink-0" />
            )}
            <div className="min-w-0">
              <div className="truncate text-sm font-bold">
                {mode === 'brief'
                  ? 'Rak Arsip & Kebutuhan Klien Properti'
                  : mode === 'inspect'
                    ? `Survei Fisik: ${tour?.propertyName || 'Unit Properti'}`
                    : mode === 'close'
                      ? 'Meja Konsultasi & Akad AJB Properti'
                      : 'Verifikasi Berkas Administrasi Gedung Sate'}
              </div>
              <div className="truncate text-[11px] text-slate-300">
                Unit Selesai: {session.counters.unitsDone} · Kualitas {session.wagePreview.qualityScore}%
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-4 py-3 space-y-3 text-xs">
          {mode === 'brief' && (
            <>
              {!brief ? (
                <div className="rounded-xl border border-white/15 bg-white/5 p-3 text-slate-300">
                  Belum ada brief permintaan klien saat ini.
                </div>
              ) : (
                <>
                  <div className="rounded-xl border border-teal-400/35 bg-teal-500/10 p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-teal-200">
                        Klien: {brief.clientName}
                      </span>
                      <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase text-[#F7D166]">
                        {brief.desiredListingKind === 'sale' ? 'Beli / KPR' : 'Sewa'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-100 leading-relaxed">
                      {brief.summaryText}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-slate-300">
                      Pilih Map Berkas Unit Properti untuk Survei Lapangan
                    </div>
                    {candidateProperties.map((prop) => {
                      const active = selectedPropertyId === prop.id;
                      const price =
                        brief.desiredListingKind === 'sale' ? prop.baseValue : prop.baseRent;
                      const matches =
                        prop.type === brief.desiredType && price <= brief.budgetMaxRp;
                      return (
                        <button
                          key={prop.id}
                          type="button"
                          onClick={() => setSelectedPropertyId(prop.id)}
                          disabled={busy}
                          className={`w-full rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                            active
                              ? 'border-[#F7D166] bg-[#F7D166]/15 text-white'
                              : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold">{prop.name}</span>
                            <span className="font-mono text-[11px] font-bold text-[#F7D166]">
                              {formatRp(price)}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center justify-between text-[10.5px] text-slate-300">
                            <span>
                              Tipe: {prop.type.toUpperCase()} · Area: {prop.areaTag.replace(/_/g, ' ')}
                            </span>
                            <span className={matches ? 'text-emerald-300 font-semibold' : 'text-slate-400'}>
                              {matches ? 'Cocok Kriteria' : 'Opsi Alternatif'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )}

          {mode === 'inspect' && tour && (
            <>
              <div className="rounded-xl border border-teal-400/35 bg-teal-500/10 p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-teal-200">{tour.propertyName}</span>
                  <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[11px] text-[#F7D166]">
                    {doneCount}/{totalCount} Titik
                  </span>
                </div>
                <div className="text-[11px] text-slate-200">
                  Klien Pendamping: <span className="font-semibold">{tour.clientName}</span> · Nilai Daftar{' '}
                  <span className="font-mono font-bold">{formatRp(tour.listedBaseRp)}</span>
                </div>
                {tour.unexpectedChangeNote && (
                  <div className="flex items-start gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1.5 text-[11px] text-amber-100">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-300 shrink-0 mt-0.5" />
                    <span>{tour.unexpectedChangeNote}</span>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                {tour.checkpoints.map((cp) => (
                  <div
                    key={cp.id}
                    className={`rounded-xl border p-3 ${
                      cp.inspected
                        ? 'border-emerald-400/40 bg-emerald-500/10'
                        : 'border-white/15 bg-white/5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-bold text-white">{cp.label}</div>
                      {cp.inspected ? (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          Sudah Dicek
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onSubmitInspect({ checkpointId: cp.id })}
                          className="rounded-lg bg-teal-600 hover:bg-teal-500 px-3 py-1.5 text-[11px] font-bold text-white shadow cursor-pointer disabled:opacity-60"
                        >
                          Periksa Titik
                        </button>
                      )}
                    </div>
                    {cp.inspected && (
                      <div className="mt-1.5 text-[11px] text-amber-100">{cp.findingNote}</div>
                    )}
                  </div>
                ))}
              </div>

              {tour.readyToClose && (
                <div className="rounded-xl border border-emerald-400/50 bg-emerald-500/15 p-3 text-[11px] font-semibold text-emerald-100">
                  Seluruh titik survei selesai diperiksa! Kembali ke Meja Konsultasi di dalam Kantor Agen untuk mengajukan taksiran & closing AJB.
                </div>
              )}
            </>
          )}

          {mode === 'close' && tour && (
            <>
              <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-emerald-200">{tour.propertyName}</span>
                  <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[11px] text-[#F7D166]">
                    Dasar: {formatRp(tour.listedBaseRp)}
                  </span>
                </div>
                <div className="text-[11px] text-slate-200">
                  Klien: {tour.clientName} · Toleransi Wajar ±{Math.round(Number(cfg.valuationToleranceRatio ?? 0.15) * 100)}%
                </div>
                {tour.hiddenDefect && (
                  <div className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1.5 text-[11px] text-amber-100">
                    Temuan Survei: <span className="font-bold">{tour.hiddenDefect.label}</span> (diskon wajar -{Math.round(tour.hiddenDefect.discountRate * 100)}% → Rp{' '}
                    {tour.actualFairValueRp.toLocaleString('id-ID')})
                  </div>
                )}
              </div>

              <div className="space-y-2 rounded-xl border border-white/15 bg-white/5 p-3">
                <label className="block text-[11px] font-bold text-slate-200">
                  Ajukan Nilai Taksiran {tour.listingKind === 'sale' ? 'Jual / AJB' : 'Sewa'} (Rp)
                </label>
                <input
                  type="number"
                  min={1000}
                  step={1000}
                  value={proposedValueRp}
                  onChange={(e) => setProposedValueRp(Math.max(0, Number(e.target.value) || 0))}
                  disabled={busy}
                  className="w-full rounded-xl border border-white/20 bg-slate-900 px-3 py-2 font-mono text-sm font-bold text-[#F7D166] outline-none focus:border-[#F7D166]"
                />
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setProposedValueRp(tour.actualFairValueRp)}
                    className="rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-[10.5px] font-bold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
                  >
                    Taksiran Wajar ({formatRp(tour.actualFairValueRp)})
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setProposedValueRp(tour.listedBaseRp)}
                    className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-[10.5px] font-semibold text-slate-200 hover:bg-white/20 cursor-pointer"
                  >
                    Harga Katalog ({formatRp(tour.listedBaseRp)})
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label className="flex items-start gap-2.5 rounded-xl border border-white/15 bg-white/5 p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={disclosedDefect}
                    onChange={(e) => setDisclosedDefect(e.target.checked)}
                    disabled={busy}
                    className="mt-0.5 h-4 w-4 accent-emerald-500"
                  />
                  <div>
                    <div className="font-bold text-white">
                      Laporkan Hasil Survei & Kondisi Bangunan Secara Jujur
                    </div>
                    <div className="text-[10.5px] text-slate-300">
                      Menyembunyikan kerusakan temuan lapangan akan memicu komplain & penalti komisi.
                    </div>
                  </div>
                </label>

                {tour.requiresKprPlan && (
                  <label className="flex items-start gap-2.5 rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={kprPlanSelected}
                      onChange={(e) => setKprPlanSelected(e.target.checked)}
                      disabled={busy}
                      className="mt-0.5 h-4 w-4 accent-amber-400"
                    />
                    <div>
                      <div className="font-bold text-amber-100">
                        Lampirkan Simulasi Cicilan KPR Resmi (Permintaan Klien)
                      </div>
                      <div className="text-[10.5px] text-amber-200/80">
                        Wajib untuk transaksi beli jenjang Konsultan ke atas.
                      </div>
                    </div>
                  </label>
                )}
              </div>
            </>
          )}

          {mode === 'archive' && (
            <>
              {!archive ? (
                <div className="rounded-xl border border-white/15 bg-white/5 p-3 text-slate-300">
                  Tidak ada berkas Gedung Sate yang siap diverifikasi.
                </div>
              ) : (
                <>
                  <div className="rounded-xl border border-[#F7D166]/35 bg-[#F7D166]/10 p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#F7D166]">{archive.docType}</span>
                      <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                        {archive.dossierCode}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-200">
                      Pemohon: <span className="font-semibold">{archive.applicantName}</span>
                    </div>
                    <div className="rounded-lg border border-white/10 bg-slate-900/60 px-2.5 py-2 text-[11px] text-slate-100">
                      Hasil Pemeriksaan Lapangan: {archive.defectSummary}
                    </div>
                  </div>

                  <div className="space-y-1.5 rounded-xl border border-white/15 bg-white/5 p-3">
                    <label className="block text-[11px] font-bold text-slate-200">
                      Konfirmasi Kode Registrasi Berkas
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={dossierCodeInput}
                        onChange={(e) => setDossierCodeInput(e.target.value.toUpperCase())}
                        disabled={busy}
                        className="flex-1 rounded-xl border border-white/20 bg-slate-900 px-3 py-2 font-mono text-xs font-bold text-white outline-none focus:border-[#F7D166]"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setDossierCodeInput(archive.dossierCode)}
                        className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-[11px] font-bold text-[#F7D166] hover:bg-white/20 cursor-pointer"
                      >
                        Sesuai Map
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busy || !dossierCodeInput.trim()}
                      onClick={() =>
                        onSubmitArchive({
                          dossierCodeInput,
                          decision: 'approve',
                          durationMs: Math.max(
                            Number(cfg.minBriefDurationMs ?? 1000),
                            Date.now() - openedAtMs
                          ),
                        })
                      }
                      className="flex items-center justify-center gap-1.5 rounded-xl bg-[#2D7A4E] hover:bg-[#35905C] px-3 py-2.5 font-bold text-white shadow cursor-pointer disabled:opacity-60"
                    >
                      <ClipboardCheck className="h-4 w-4 shrink-0" />
                      <span>Sahkan & Terbitkan</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy || !dossierCodeInput.trim()}
                      onClick={() =>
                        onSubmitArchive({
                          dossierCodeInput,
                          decision: 'revisi_berkas',
                          durationMs: Math.max(
                            Number(cfg.minBriefDurationMs ?? 1000),
                            Date.now() - openedAtMs
                          ),
                        })
                      }
                      className="flex items-center justify-center gap-1.5 rounded-xl bg-[#C95534] hover:bg-[#DC6340] px-3 py-2.5 font-bold text-white shadow cursor-pointer disabled:opacity-60"
                    >
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>Kembalikan (Revisi)</span>
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-white/10 bg-[#1B2542] px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 px-4 py-2 text-xs font-bold text-slate-200 cursor-pointer"
          >
            Tutup
          </button>

          {mode === 'brief' && brief && (
            <button
              type="button"
              disabled={busy || !selectedPropertyId}
              onClick={() =>
                onSubmitPick({
                  pickedPropertyId: selectedPropertyId,
                  durationMs: Math.max(
                    Number(cfg.minBriefDurationMs ?? 1000),
                    Date.now() - openedAtMs
                  ),
                })
              }
              className="rounded-xl bg-[#2D7A4E] hover:bg-[#35905C] px-4 py-2 text-xs font-bold text-white shadow cursor-pointer disabled:opacity-60"
            >
              {busy ? 'Menyiapkan...' : 'Ambil Kunci & Mulai Survei'}
            </button>
          )}

          {mode === 'close' && tour && (
            <button
              type="button"
              disabled={busy || proposedValueRp <= 0}
              onClick={() =>
                onSubmitClose({
                  proposedValueRp,
                  disclosedDefect,
                  kprPlanSelected,
                })
              }
              className="rounded-xl bg-[#2D7A4E] hover:bg-[#35905C] px-4 py-2 text-xs font-bold text-white shadow cursor-pointer disabled:opacity-60"
            >
              {busy ? 'Memproses AJB...' : 'Selesaikan Akad & Closing'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
