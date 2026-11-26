import React, { useMemo, useState } from 'react';
import {
  Bike,
  CheckCircle2,
  Clock,
  CloudRain,
  MapPin,
  Navigation,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  computeOjekFare,
  computeOjekRoadRoute,
  findNearestPangkalan,
} from '../../../../functions/src/helpers/ojek';
import {
  callBoardOjek,
  callCancelOjek,
  callRequestOjek,
} from '../../firebase/api';
import { formatRupiah, type GameClockInfo } from '../../firebase/gameTime';
import { getTrafficConfig } from '../../firebase/vehicleConfigCache';
import type { CharacterDoc } from '../../types/game';

interface OjekAppProps {
  character: CharacterDoc;
  playerPos: { x: number; z: number };
  clock: GameClockInfo;
  weather: string;
  serverNowMs: number;
  initialPangkalanId?: string | null;
  readOnly?: boolean;
  onClosePhone?: () => void;
  onNotify: (msg: string) => void;
}

export const OjekApp: React.FC<OjekAppProps> = ({
  character,
  playerPos,
  clock,
  weather,
  serverNowMs,
  initialPangkalanId = null,
  readOnly = false,
  onClosePhone,
  onNotify,
}) => {
  const ojekCfg = useMemo(() => getTrafficConfig().ojek, []);
  const destinations = useMemo(() => ojekCfg?.destinations ?? [], [ojekCfg]);
  const pangkalans = useMemo(() => ojekCfg?.pangkalans ?? [], [ojekCfg]);

  const [selectedDestId, setSelectedDestId] = useState<string>(
    () => destinations[1]?.id ?? destinations[0]?.id ?? 'alun_alun'
  );
  const [selectedPangkalanId, setSelectedPangkalanId] = useState<string | null>(initialPangkalanId);
  const [busy, setBusy] = useState(false);

  const inCicalengka = (character.currentZone || 'cicalengka') === 'cicalengka';
  const activeRide = character.activeOjekRide ?? null;

  const activePangkalan = useMemo(
    () => (selectedPangkalanId ? pangkalans.find((p) => p.id === selectedPangkalanId) ?? null : null),
    [pangkalans, selectedPangkalanId]
  );

  const nearestPangkalanInfo = useMemo(
    () => findNearestPangkalan(playerPos.x, playerPos.z, ojekCfg),
    [playerPos.x, playerPos.z, ojekCfg]
  );

  const nearSelectedPangkalan = useMemo(() => {
    if (!activePangkalan) return false;
    const radius = (ojekCfg?.pangkalanPickupRadiusMeters ?? 6) + 2.5;
    return Math.hypot(playerPos.x - activePangkalan.spotX, playerPos.z - activePangkalan.spotZ) <= radius;
  }, [activePangkalan, ojekCfg?.pangkalanPickupRadiusMeters, playerPos.x, playerPos.z]);

  const pickupOrigin = useMemo(() => {
    if (activePangkalan && nearSelectedPangkalan) {
      return { x: activePangkalan.x, z: activePangkalan.z };
    }
    return { x: playerPos.x, z: playerPos.z };
  }, [activePangkalan, nearSelectedPangkalan, playerPos.x, playerPos.z]);

  const selectedQuote = useMemo(() => {
    const dest = destinations.find((d) => d.id === selectedDestId);
    if (!dest) return null;
    const route = computeOjekRoadRoute(pickupOrigin.x, pickupOrigin.z, dest.x, dest.z, 0.25);
    const fareInfo = computeOjekFare(route.distanceMeters, clock.hour, weather, ojekCfg);
    return { dest, route, fareInfo };
  }, [destinations, selectedDestId, pickupOrigin.x, pickupOrigin.z, clock.hour, weather, ojekCfg]);

  const handleOrder = async () => {
    if (readOnly || !selectedQuote || busy || !inCicalengka) return;
    setBusy(true);
    try {
      const pangkalanToSend = nearSelectedPangkalan && activePangkalan ? activePangkalan.id : undefined;
      await callRequestOjek({
        destinationId: selectedQuote.dest.id,
        pangkalanId: pangkalanToSend,
      });
      onNotify(
        `Ojek dipesan menuju ${selectedQuote.dest.label}! Pengemudi segera menuju titik jemput.`
      );
    } catch (err) {
      onNotify((err as Error)?.message || 'Gagal memesan CikOjek.');
    } finally {
      setBusy(false);
    }
  };

  const handleBoard = async () => {
    if (!activeRide || busy) return;
    setBusy(true);
    try {
      await callBoardOjek(activeRide.rideId);
      onNotify(
        `Berangkat bersama ${activeRide.driverName} menuju ${activeRide.destination.label}.`
      );
      onClosePhone?.();
    } catch (err) {
      onNotify((err as Error)?.message || 'Belum bisa naik ojek saat ini.');
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    if (!activeRide || busy) return;
    setBusy(true);
    try {
      await callCancelOjek();
      onNotify(
        activeRide.status === 'riding'
          ? 'Anda turun dari ojek di pinggir jalan.'
          : 'Pesanan ojek dibatalkan.'
      );
    } catch (err) {
      onNotify((err as Error)?.message || 'Gagal membatalkan perjalanan ojek.');
    } finally {
      setBusy(false);
    }
  };

  if (!inCicalengka) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-5 text-center space-y-3">
        <div className="h-12 w-12 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center">
          <ShieldAlert className="h-6 w-6 text-amber-300" />
        </div>
        <div className="text-sm font-bold text-[#FFFDF8]">CikOjek Hanya Tersedia di Cicalengka</div>
        <p className="text-xs text-slate-300 leading-relaxed">
          Anda sedang berada di luar wilayah Kecamatan Cicalengka. Naik KRD kembali ke Stasiun Cicalengka untuk memesan ojek lokal.
        </p>
      </div>
    );
  }

  if (activeRide) {
    const isApproaching = activeRide.status === 'approaching';
    const approachRemSec = Math.max(
      0,
      Math.ceil((activeRide.driverArrivesAtMs - serverNowMs) / 1000)
    );
    const rideStart = activeRide.boardedAtMs ?? activeRide.requestedAtMs;
    const arrivesAtMs = Number(activeRide.arrivesAtMs ?? rideStart + 1000);
    const rideDur = Math.max(1000, arrivesAtMs - rideStart);
    const rideProgressPct = isApproaching
      ? 0
      : Math.max(0, Math.min(100, Math.round(((serverNowMs - rideStart) / rideDur) * 100)));
    const rideEtaSec = Math.max(0, Math.ceil((arrivesAtMs - serverNowMs) / 1000));
    const driverArrived = serverNowMs >= activeRide.driverArrivesAtMs - 500;

    return (
      <div className="h-full overflow-y-auto p-3.5 space-y-3">
        <div className="rounded-2xl border border-emerald-400/40 bg-gradient-to-br from-[#13352D] to-[#161E38] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="h-10 w-10 rounded-xl bg-[#16A34A] flex items-center justify-center text-white shadow">
                <Bike className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  {isApproaching ? 'Menjemput Penumpang' : 'Dalam Perjalanan'}
                </div>
                <div className="text-sm font-extrabold text-[#FFFDF8]">
                  {activeRide.driverName}
                </div>
              </div>
            </div>
            <span className="rounded-lg bg-black/35 border border-white/15 px-2 py-1 font-mono text-[11px] font-bold text-[#F7D166]">
              {activeRide.plateNumber}
            </span>
          </div>

          <div className="rounded-xl bg-[#0F162B]/80 border border-white/10 p-3 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Tujuan</span>
              <span className="font-bold text-[#FFFDF8]">{activeRide.destination.label}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Jarak Rute</span>
              <span className="font-mono text-slate-200">{activeRide.distanceMeters} m</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Tarif</span>
              <span className="font-mono font-bold text-[#F7D166]">
                {formatRupiah(activeRide.fare)} {isApproaching ? '(bayar saat naik)' : '(lunas)'}
              </span>
            </div>
          </div>

          {isApproaching ? (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2 text-xs text-slate-200">
                <Clock className="h-4 w-4 text-emerald-300 shrink-0" />
                {driverArrived ? (
                  <span className="font-semibold text-emerald-300">
                    Pengemudi sudah tiba di titik jemput!
                  </span>
                ) : (
                  <span>Pengemudi tiba dalam {approachRemSec} detik...</span>
                )}
              </div>

              <button
                type="button"
                disabled={busy || !driverArrived}
                onClick={() => void handleBoard()}
                className="w-full min-h-[42px] rounded-xl bg-[#16A34A] px-3 py-2 text-xs font-extrabold text-white hover:bg-[#15803D] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 className="h-4 w-4" />
                {busy
                  ? 'Memproses...'
                  : driverArrived
                    ? `Naik Ojek (${formatRupiah(activeRide.fare)})`
                    : `Tunggu Pengemudi (${approachRemSec}d)`}
              </button>

              {onClosePhone && (
                <button
                  type="button"
                  onClick={onClosePhone}
                  className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
                >
                  Lihat Penjemputan di Dunia 3D
                </button>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCancel()}
                className="w-full rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5"
              >
                <XCircle className="h-3.5 w-3.5" />
                Batalkan Pesanan
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
                  <span>Progres Perjalanan</span>
                  <span className="font-mono font-bold text-emerald-300">
                    {rideProgressPct}% · ETA {rideEtaSec}d
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-900 overflow-hidden border border-white/10">
                  <div
                    className="h-full bg-gradient-to-r from-[#16A34A] to-[#7ECBA1] transition-all duration-500"
                    style={{ width: `${rideProgressPct}%` }}
                  />
                </div>
              </div>

              <div className="rounded-xl bg-[#0F162B]/70 px-3 py-2 text-[11px] text-slate-300">
                Tip: Tekan tombol <span className="font-bold text-[#F7D166]">C</span> di keyboard atau tombol Kamera di HUD untuk ganti sudut pandang selama perjalanan.
              </div>

              {onClosePhone && (
                <button
                  type="button"
                  onClick={onClosePhone}
                  className="w-full rounded-xl bg-emerald-600/80 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-600 cursor-pointer"
                >
                  Tutup HP & Nikmati Perjalanan
                </button>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCancel()}
                className="w-full rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Proses...' : 'Turun di Jalan Sekarang'}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const enoughMoney = selectedQuote ? character.money >= selectedQuote.fareInfo.fare : false;

  return (
    <div className="h-full overflow-y-auto p-3.5 space-y-3">
      {/* Info Lokasi Jemput */}
      <div className="rounded-2xl border border-white/10 bg-[#17203B] p-3 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-[#7ECBA1] flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5" />
            Titik Jemput
          </span>
          <span className="font-mono text-[11px] text-slate-300">
            ({Math.round(pickupOrigin.x)}, {Math.round(pickupOrigin.z)})
          </span>
        </div>
        <div className="text-[11px] text-slate-300">
          {nearSelectedPangkalan && activePangkalan
            ? `Naik langsung dari ${activePangkalan.label}.`
            : nearestPangkalanInfo && nearestPangkalanInfo.distanceMeters <= 12
              ? `Dekat ${nearestPangkalanInfo.pangkalan.label} (${Math.round(nearestPangkalanInfo.distanceMeters)}m).`
              : 'Ojek NPC akan menjemput di tepi jalan terdekat dari lokasi Anda.'}
        </div>
        {selectedPangkalanId && !nearSelectedPangkalan && (
          <button
            type="button"
            onClick={() => setSelectedPangkalanId(null)}
            className="text-[10px] font-semibold text-[#F7D166] underline cursor-pointer"
          >
            Gunakan lokasi saya sekarang
          </button>
        )}
      </div>

      {/* Daftar Tujuan Cicalengka */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
          Pilih Tujuan di Cicalengka
        </div>
        <div className="space-y-1.5 max-h-[250px] overflow-y-auto pr-0.5">
          {destinations.map((dest) => {
            const r = computeOjekRoadRoute(pickupOrigin.x, pickupOrigin.z, dest.x, dest.z, 0.25);
            const q = computeOjekFare(r.distanceMeters, clock.hour, weather, ojekCfg);
            const active = dest.id === selectedDestId;
            return (
              <button
                key={dest.id}
                type="button"
                onClick={() => setSelectedDestId(dest.id)}
                className={`w-full rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                  active
                    ? 'border-emerald-400 bg-emerald-500/20'
                    : 'border-white/10 bg-[#161E38] hover:bg-[#1C2747]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#FFFDF8] truncate">{dest.label}</div>
                  <div className="text-[10px] text-slate-400">
                    {dest.category} · {q.distanceMeters} m jalan
                  </div>
                </div>
                <div className="font-mono text-xs font-extrabold text-[#F7D166] shrink-0">
                  {formatRupiah(q.fare)}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Ringkasan Tarif & Tombol Pesan */}
      {selectedQuote && (
        <div className="rounded-2xl border border-[#F2B84B]/35 bg-[#161E38] p-3.5 space-y-2.5">
          <div className="flex flex-wrap gap-1.5">
            {selectedQuote.fareInfo.isRushHour && (
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 border border-amber-400/40 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                <Sparkles className="h-3 w-3" />
                Jam Sibuk (+{Math.round((selectedQuote.fareInfo.rushMultiplier - 1) * 100)}%)
              </span>
            )}
            {selectedQuote.fareInfo.weatherKey !== 'cerah' && (
              <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/20 border border-sky-400/40 px-2 py-0.5 text-[10px] font-bold text-sky-200">
                <CloudRain className="h-3 w-3" />
                Cuaca {selectedQuote.fareInfo.weatherKey === 'hujan_deras' ? 'Hujan Deras' : 'Gerimis'} (+
                {Math.round((selectedQuote.fareInfo.weatherMultiplier - 1) * 100)}%)
              </span>
            )}
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300">Estimasi Tarif Rute</span>
            <span className="font-mono text-sm font-extrabold text-[#F7D166]">
              {formatRupiah(selectedQuote.fareInfo.fare)}
            </span>
          </div>

          {!enoughMoney && (
            <div className="text-[11px] font-semibold text-rose-300">
              Uang tunai belum cukup (butuh {formatRupiah(selectedQuote.fareInfo.fare)}).
            </div>
          )}

          <button
            type="button"
            disabled={readOnly || busy || !enoughMoney}
            onClick={() => void handleOrder()}
            className="w-full min-h-[42px] rounded-xl bg-[#16A34A] px-3 py-2 text-xs font-extrabold text-white hover:bg-[#15803D] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5 shadow-lg"
          >
            <Navigation className="h-4 w-4" />
            {busy ? 'Memanggil Pengojek...' : `Pesan CikOjek (${formatRupiah(selectedQuote.fareInfo.fare)})`}
          </button>
        </div>
      )}
    </div>
  );
};

export default OjekApp;
