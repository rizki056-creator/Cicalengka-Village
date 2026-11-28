import React from 'react';
import { CloudRain, Film, LogOut, Music, Settings, Volume2, VolumeX } from 'lucide-react';
import type { GraphicsQuality, TextSizeMode } from '../types/game';
import type { WeatherKind } from '../world3d/assets/WeatherEffects3D';
import { WORLD_MUSIC_THEME_OPTIONS, type WorldMusicThemeMode } from '../world3d/worldMusic';
import { ModalShell } from './ModalShell';
import { PWAInstallButton } from './pwa/PWAInstallButton';

export type WeatherSetting = 'auto' | WeatherKind;

interface SettingsModalProps {
  open: boolean;
  quality: GraphicsQuality;
  weatherMode?: WeatherSetting;
  workHintsEnabled?: boolean;
  textSizeMode?: TextSizeMode;
  highContrastMode?: boolean;
  largeTouchControls?: boolean;
  musicEnabled?: boolean;
  musicVolume?: number;
  musicTheme?: WorldMusicThemeMode;
  onChangeQuality: (q: GraphicsQuality) => void;
  onChangeWeatherMode?: (w: WeatherSetting) => void;
  onChangeWorkHints?: (enabled: boolean) => void;
  onChangeTextSize?: (mode: TextSizeMode) => void;
  onChangeHighContrast?: (enabled: boolean) => void;
  onChangeLargeTouch?: (enabled: boolean) => void;
  onChangeMusicEnabled?: (enabled: boolean) => void;
  onChangeMusicVolume?: (vol: number) => void;
  onChangeMusicTheme?: (theme: WorldMusicThemeMode) => void;
  onReplayIntro?: () => void;
  onLogout: () => void;
  onClose: () => void;
}

const QUALITY_OPTIONS: { value: GraphicsQuality; label: string; desc: string }[] = [
  { value: 'low', label: 'Rendah', desc: 'Tanpa bayangan, ideal untuk HP hemat baterai (30+ FPS)' },
  { value: 'medium', label: 'Sedang', desc: 'Bayangan ringan, seimbang untuk mayoritas HP & laptop' },
  { value: 'high', label: 'Tinggi', desc: 'Bayangan tajam & resolusi tinggi' },
];

const WEATHER_OPTIONS: { value: WeatherSetting; label: string }[] = [
  { value: 'auto', label: 'Otomatis' },
  { value: 'cerah', label: 'Cerah' },
  { value: 'gerimis', label: 'Gerimis' },
  { value: 'hujan_deras', label: 'Hujan Deras' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  quality,
  weatherMode = 'auto',
  workHintsEnabled = true,
  textSizeMode = 'normal',
  highContrastMode = false,
  largeTouchControls = false,
  musicEnabled = true,
  musicVolume = 0.55,
  musicTheme = 'auto',
  onChangeQuality,
  onChangeWeatherMode,
  onChangeWorkHints,
  onChangeTextSize,
  onChangeHighContrast,
  onChangeLargeTouch,
  onChangeMusicEnabled,
  onChangeMusicVolume,
  onChangeMusicTheme,
  onReplayIntro,
  onLogout,
  onClose,
}) => {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Pengaturan Cepat"
      subtitle="Grafis 3D, cuaca, panduan kontrol & akun"
      icon={<Settings className="h-5 w-5" />}
      iconBgClass="bg-slate-500/15 border-white/15 text-slate-200"
      maxWidthClass="sm:max-w-sm"
    >
      <div className="p-3.5 sm:p-4 space-y-4">
        <div>
          <div className="text-xs font-semibold text-slate-300 mb-2">Kualitas Grafis 3D</div>
          <div className="space-y-2">
            {QUALITY_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeQuality(opt.value)}
                className={`min-h-[44px] w-full rounded-xl border p-2.5 text-left transition cursor-pointer ${
                  quality === opt.value
                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200'
                    : 'border-white/10 bg-[#10172B] text-slate-300 hover:border-white/25'
                }`}
              >
                <div className="text-xs font-bold">{opt.label}</div>
                <div className="text-[11px] text-slate-400">{opt.desc}</div>
              </button>
            ))}
          </div>
        </div>

        {onChangeWeatherMode && (
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-2">
              <CloudRain className="h-3.5 w-3.5 text-sky-400" />
              <span>Atmosfer Cuaca Visual</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {WEATHER_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChangeWeatherMode(opt.value)}
                  className={`min-h-[42px] rounded-xl border px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                    weatherMode === opt.value
                      ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                      : 'border-white/10 bg-[#10172B] text-slate-300 hover:border-white/25'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {(onChangeMusicEnabled || onChangeMusicVolume || onChangeMusicTheme) && (
          <div className="space-y-2 rounded-xl border border-amber-400/25 bg-[#10172B] p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-200">
                <Music className="h-3.5 w-3.5 text-amber-300" />
                <span>Alunan Musik Latar</span>
              </div>
              {onChangeMusicEnabled && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={musicEnabled}
                  onClick={() => onChangeMusicEnabled(!musicEnabled)}
                  className={`min-h-[30px] flex items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold transition cursor-pointer ${
                    musicEnabled
                      ? 'bg-amber-500/20 border border-amber-400/50 text-amber-200'
                      : 'bg-white/10 border border-white/10 text-slate-400'
                  }`}
                >
                  {musicEnabled ? (
                    <Volume2 className="h-3.5 w-3.5" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" />
                  )}
                  <span>{musicEnabled ? 'Aktif' : 'Mati'}</span>
                </button>
              )}
            </div>

            {onChangeMusicVolume && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-300">
                  <span>Volume Musik</span>
                  <span className="font-mono font-bold text-amber-200 tabular-nums">
                    {Math.round(musicVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(musicVolume * 100)}
                  disabled={!musicEnabled}
                  onChange={(e) => onChangeMusicVolume(Number(e.target.value) / 100)}
                  aria-label="Volume Musik Latar"
                  className="w-full accent-amber-400 cursor-pointer disabled:opacity-45"
                />
              </div>
            )}

            {onChangeMusicTheme && (
              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                {WORLD_MUSIC_THEME_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChangeMusicTheme(opt.value)}
                    title={opt.desc}
                    className={`min-h-[36px] rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                      musicTheme === opt.value
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-white/10 bg-[#141C33] text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {(onChangeWorkHints || onChangeTextSize || onChangeHighContrast || onChangeLargeTouch) && (
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-300">
              Aksesibilitas &amp; Panduan Kerja
            </div>
            <div className="space-y-1.5">
              {onChangeWorkHints && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={workHintsEnabled}
                  onClick={() => onChangeWorkHints(!workHintsEnabled)}
                  className="min-h-[40px] w-full flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#10172B] px-3 py-2 text-left text-xs cursor-pointer"
                >
                  <span className="font-semibold text-slate-200">
                    Panduan Kerja (Sorotan &amp; Petunjuk)
                  </span>
                  <span
                    className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                      workHintsEnabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-slate-400'
                    }`}
                  >
                    {workHintsEnabled ? 'Aktif' : 'Mati'}
                  </span>
                </button>
              )}
              {onChangeTextSize && (
                <button
                  type="button"
                  onClick={() => onChangeTextSize(textSizeMode === 'large' ? 'normal' : 'large')}
                  className="min-h-[40px] w-full flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#10172B] px-3 py-2 text-left text-xs cursor-pointer"
                >
                  <span className="font-semibold text-slate-200">Ukuran Teks</span>
                  <span className="rounded-lg bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                    {textSizeMode === 'large' ? 'Besar' : 'Normal'}
                  </span>
                </button>
              )}
              {onChangeHighContrast && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={highContrastMode}
                  onClick={() => onChangeHighContrast(!highContrastMode)}
                  className="min-h-[40px] w-full flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#10172B] px-3 py-2 text-left text-xs cursor-pointer"
                >
                  <span className="font-semibold text-slate-200">Mode Kontras Tinggi</span>
                  <span
                    className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                      highContrastMode ? 'bg-amber-500/20 text-amber-300' : 'bg-white/10 text-slate-400'
                    }`}
                  >
                    {highContrastMode ? 'Aktif' : 'Mati'}
                  </span>
                </button>
              )}
              {onChangeLargeTouch && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={largeTouchControls}
                  onClick={() => onChangeLargeTouch(!largeTouchControls)}
                  className="min-h-[40px] w-full flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#10172B] px-3 py-2 text-left text-xs cursor-pointer"
                >
                  <span className="font-semibold text-slate-200">Tombol Sentuh Besar (HP)</span>
                  <span
                    className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                      largeTouchControls ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-slate-400'
                    }`}
                  >
                    {largeTouchControls ? 'Aktif' : 'Mati'}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}

        <div className="rounded-xl bg-[#10172B] border border-white/10 p-3 text-[11px] text-slate-300 space-y-1">
          <div className="font-semibold text-white">Panduan Kontrol:</div>
          <div>• Desktop: WASD/Panah jalan, drag mouse putar kamera, scroll zoom.</div>
          <div>• HP: Joystick kiri jalan, geser layar kanan putar kamera.</div>
        </div>

        <div className="space-y-2">
          <PWAInstallButton variant="settings" showGuideFallback />

          {onReplayIntro && (
            <button
              type="button"
              onClick={onReplayIntro}
              className="min-h-[42px] w-full flex items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 py-2.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
            >
              <Film className="h-4 w-4" />
              Tonton Intro Cicalengka
            </button>
          )}

          <button
            type="button"
            onClick={onLogout}
            className="min-h-[42px] w-full flex items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 py-2.5 text-xs font-bold text-rose-300 hover:bg-rose-500/25 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            Keluar Akun
          </button>
        </div>
      </div>
    </ModalShell>
  );
};
