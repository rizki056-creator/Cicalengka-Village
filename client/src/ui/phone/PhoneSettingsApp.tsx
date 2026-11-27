import React, { useEffect, useState } from 'react';
import {
  AtSign,
  BellOff,
  CloudRain,
  Eye,
  Film,
  Lock,
  LogOut,
  Monitor,
  Music,
  SlidersHorizontal,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import socialJson from '../../../../functions/src/config/social.json';
import { callUpdateSocialPrivacy } from '../../firebase/api';
import type {
  CharacterDoc,
  GraphicsQuality,
  PhoneNotificationCategory,
  SocialPrivacySettings,
  TextSizeMode,
} from '../../types/game';
import { WORLD_MUSIC_THEME_OPTIONS, type WorldMusicThemeMode } from '../../world3d/worldMusic';
import type { WeatherSetting } from '../SettingsModal';
import { NOTIFICATION_CATEGORY_LABELS } from './notificationsHelper';

interface PhoneSettingsAppProps {
  character: CharacterDoc;
  readOnly?: boolean;
  mutedCategories: PhoneNotificationCategory[];
  onToggleMuteCategory: (cat: PhoneNotificationCategory) => void;
  onOpenUsernameEditor: () => void;
  quality?: GraphicsQuality;
  weatherMode?: WeatherSetting;
  workHintsEnabled?: boolean;
  textSizeMode?: TextSizeMode;
  highContrastMode?: boolean;
  largeTouchControls?: boolean;
  musicEnabled?: boolean;
  musicVolume?: number;
  musicTheme?: WorldMusicThemeMode;
  onChangeQuality?: (q: GraphicsQuality) => void;
  onChangeWeatherMode?: (w: WeatherSetting) => void;
  onChangeWorkHints?: (enabled: boolean) => void;
  onChangeTextSize?: (mode: TextSizeMode) => void;
  onChangeHighContrast?: (enabled: boolean) => void;
  onChangeLargeTouch?: (enabled: boolean) => void;
  onChangeMusicEnabled?: (enabled: boolean) => void;
  onChangeMusicVolume?: (vol: number) => void;
  onChangeMusicTheme?: (theme: WorldMusicThemeMode) => void;
  onReplayIntro?: () => void;
  onLogout?: () => void;
  onClosePhone?: () => void;
  onNotify: (msg: string) => void;
}

const DEFAULT_PRIVACY: SocialPrivacySettings =
  socialJson.defaultPrivacy as SocialPrivacySettings;

const ALL_CATEGORIES = (socialJson.notificationCategories ||
  []) as PhoneNotificationCategory[];

const QUALITY_OPTIONS: { value: GraphicsQuality; label: string; desc: string }[] = [
  { value: 'low', label: 'Rendah', desc: 'Tanpa bayangan, hemat baterai (30+ FPS)' },
  { value: 'medium', label: 'Sedang', desc: 'Bayangan ringan, seimbang untuk HP & laptop' },
  { value: 'high', label: 'Tinggi', desc: 'Bayangan tajam & detail tinggi' },
];

const WEATHER_OPTIONS: { value: WeatherSetting; label: string }[] = [
  { value: 'auto', label: 'Otomatis' },
  { value: 'cerah', label: 'Cerah' },
  { value: 'gerimis', label: 'Gerimis' },
  { value: 'hujan_deras', label: 'Hujan Deras' },
];

export const PhoneSettingsApp: React.FC<PhoneSettingsAppProps> = ({
  character,
  readOnly = false,
  mutedCategories,
  onToggleMuteCategory,
  onOpenUsernameEditor,
  quality = 'medium',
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
  onClosePhone,
  onNotify,
}) => {
  const [sectionTab, setSectionTab] = useState<'game' | 'privacy'>('game');
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [privacy, setPrivacy] = useState<SocialPrivacySettings>(() => ({
    ...DEFAULT_PRIVACY,
    ...(character.socialPrivacy || {}),
  }));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPrivacy({
      ...DEFAULT_PRIVACY,
      ...(character.socialPrivacy || {}),
    });
  }, [character.socialPrivacy]);

  const applyPrivacyPatch = async (patch: Partial<SocialPrivacySettings>) => {
    if (readOnly) {
      onNotify('Tidak dapat mengubah setelan privasi saat berkendara.');
      return;
    }
    const optimistic = { ...privacy, ...patch };
    setPrivacy(optimistic);
    setSaving(true);
    try {
      const res = await callUpdateSocialPrivacy(optimistic);
      if (res?.socialPrivacy) {
        setPrivacy(res.socialPrivacy);
      }
      onNotify('Setelan privasi HP diperbarui.');
    } catch (err) {
      setPrivacy({
        ...DEFAULT_PRIVACY,
        ...(character.socialPrivacy || {}),
      });
      onNotify((err as Error).message || 'Gagal menyimpan privasi.');
    } finally {
      setSaving(false);
    }
  };

  const mutedSet = new Set(mutedCategories);

  return (
    <div className="flex h-full flex-col bg-[#121931] text-[#FFFDF8]">
      {/* Tab Switcher Setelan */}
      <div className="border-b border-white/10 bg-[#161E38] px-3 py-2 shrink-0">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#0D1326] p-1 border border-white/10">
          <button
            type="button"
            onClick={() => setSectionTab('game')}
            className={`min-h-[36px] rounded-lg px-2 text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
              sectionTab === 'game'
                ? 'bg-[#3BA9A4] text-[#0D1326]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Game &amp; Grafis</span>
          </button>
          <button
            type="button"
            onClick={() => setSectionTab('privacy')}
            className={`min-h-[36px] rounded-lg px-2 text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
              sectionTab === 'privacy'
                ? 'bg-[#3BA9A4] text-[#0D1326]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Privasi &amp; Notif</span>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {sectionTab === 'game' ? (
          <>
            {/* Kualitas Grafis 3D */}
            {onChangeQuality && (
              <section className="rounded-2xl border border-white/10 bg-[#19223E] p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#7ECBA1]">
                  <Monitor className="h-3.5 w-3.5" />
                  <span>Kualitas Grafis 3D</span>
                </div>
                <div className="space-y-1.5">
                  {QUALITY_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        onChangeQuality(opt.value);
                        onNotify(`Kualitas grafis diubah ke ${opt.label}.`);
                      }}
                      className={`w-full min-h-[44px] rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                        quality === opt.value
                          ? 'border-[#7ECBA1] bg-[#3BA9A4]/20 text-[#FFFDF8]'
                          : 'border-white/10 bg-[#121931] text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      <div className="text-xs font-bold">{opt.label}</div>
                      <div className="text-[11px] text-slate-400">{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Cuaca Visual */}
            {onChangeWeatherMode && (
              <section className="rounded-2xl border border-white/10 bg-[#19223E] p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#7BC4EB]">
                  <CloudRain className="h-3.5 w-3.5" />
                  <span>Atmosfer Cuaca Visual</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {WEATHER_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        onChangeWeatherMode(opt.value);
                        onNotify(`Atmosfer cuaca: ${opt.label}.`);
                      }}
                      className={`min-h-[40px] rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        weatherMode === opt.value
                          ? 'border-[#7BC4EB] bg-[#7BC4EB]/20 text-white'
                          : 'border-white/10 bg-[#121931] text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Alunan Musik Latar */}
            {(onChangeMusicEnabled || onChangeMusicVolume || onChangeMusicTheme) && (
              <section className="rounded-2xl border border-amber-400/25 bg-[#19223E] p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-200">
                    <Music className="h-3.5 w-3.5 text-amber-300" />
                    <span>Alunan Musik Latar</span>
                  </div>
                  {onChangeMusicEnabled && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={musicEnabled}
                      onClick={() => {
                        onChangeMusicEnabled(!musicEnabled);
                        onNotify(!musicEnabled ? 'Musik latar dinyalakan.' : 'Musik latar dimatikan.');
                      }}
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
                  <div className="rounded-xl border border-white/10 bg-[#121931] px-2.5 py-2 space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-300">
                      <span>Volume Alunan</span>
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
                      aria-label="Volume Alunan Musik"
                      className="w-full accent-amber-400 cursor-pointer disabled:opacity-45"
                    />
                  </div>
                )}

                {onChangeMusicTheme && (
                  <div className="space-y-1.5">
                    {WORLD_MUSIC_THEME_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          onChangeMusicTheme(opt.value);
                          onNotify(`Tema musik: ${opt.label}.`);
                        }}
                        className={`w-full min-h-[40px] rounded-xl border px-3 py-1.5 text-left transition-colors cursor-pointer ${
                          musicTheme === opt.value
                            ? 'border-amber-400 bg-amber-500/18 text-[#FFFDF8]'
                            : 'border-white/10 bg-[#121931] text-slate-300 hover:bg-white/5'
                        }`}
                      >
                        <div className="text-xs font-bold">{opt.label}</div>
                        <div className="text-[10.5px] text-slate-400">{opt.desc}</div>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Aksesibilitas & Panduan Kerja */}
            {(onChangeWorkHints || onChangeTextSize || onChangeHighContrast || onChangeLargeTouch) && (
              <section className="rounded-2xl border border-white/10 bg-[#19223E] p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#F7D166]">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Aksesibilitas &amp; Panduan Kerja</span>
                </div>
                <div className="space-y-1.5">
                  {onChangeWorkHints && (
                    <ToggleRow
                      label="Panduan Kerja (Sorotan & Petunjuk)"
                      hint="Tampilkan cincin lantai stasiun & spanduk arahan tugas kerja 3D."
                      checked={workHintsEnabled}
                      onToggle={() => onChangeWorkHints(!workHintsEnabled)}
                    />
                  )}
                  {onChangeTextSize && (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#121931] px-2.5 py-2">
                      <div>
                        <div className="text-xs font-semibold">Ukuran Teks</div>
                        <div className="text-[10px] text-slate-400">Perbesar teks antarmuka kerja & HUD.</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onChangeTextSize(textSizeMode === 'large' ? 'normal' : 'large')}
                        className="min-h-[30px] rounded-lg bg-[#3BA9A4]/25 border border-[#3BA9A4]/50 px-2.5 text-[10px] font-bold text-[#7ECBA1] cursor-pointer"
                      >
                        {textSizeMode === 'large' ? 'Besar' : 'Normal'}
                      </button>
                    </div>
                  )}
                  {onChangeHighContrast && (
                    <ToggleRow
                      label="Mode Kontras Tinggi"
                      hint="Perjelas batas tombol & dialog kerja untuk keterbacaan maksimal."
                      checked={highContrastMode}
                      onToggle={() => onChangeHighContrast(!highContrastMode)}
                    />
                  )}
                  {onChangeLargeTouch && (
                    <ToggleRow
                      label="Tombol Sentuh Besar (HP)"
                      hint="Perbesar tombol aksi & joystick sentuh untuk layar sentuh."
                      checked={largeTouchControls}
                      onToggle={() => onChangeLargeTouch(!largeTouchControls)}
                    />
                  )}
                </div>
              </section>
            )}

            {/* Panduan Kontrol */}
            <section className="rounded-2xl border border-white/10 bg-[#19223E] p-3 text-[11px] text-slate-300 space-y-1">
              <div className="text-xs font-bold text-white">Panduan Kontrol</div>
              <div>• HP: Joystick kiri untuk jalan, geser layar kanan putar kamera.</div>
              <div>• Desktop: WASD/Panah jalan, drag mouse kamera, scroll zoom.</div>
              <div>• Pintasan: P buka HP, M buka Menu Kota, C ganti sudut kamera.</div>
            </section>

            {/* Replay Intro */}
            {onReplayIntro && (
              <button
                type="button"
                onClick={() => {
                  onClosePhone?.();
                  onReplayIntro();
                }}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-2xl border border-amber-400/45 bg-amber-500/15 py-2.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
              >
                <Film className="h-4 w-4" />
                Tonton Intro Cicalengka
              </button>
            )}

            {/* Keluar Akun */}
            {onLogout && (
              <div className="space-y-1.5">
                {!confirmLogout ? (
                  <button
                    type="button"
                    onClick={() => setConfirmLogout(true)}
                    className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/15 py-2.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    Keluar Akun
                  </button>
                ) : (
                  <div className="rounded-2xl border border-rose-500/50 bg-rose-950/45 p-2.5 space-y-2">
                    <div className="text-center text-[11px] font-semibold text-rose-100">
                      Yakin ingin keluar dari akun Google ini?
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmLogout(false)}
                        className="min-h-[38px] rounded-xl bg-white/10 text-xs font-semibold text-slate-200 hover:bg-white/15 cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmLogout(false);
                          onLogout();
                        }}
                        className="min-h-[38px] rounded-xl bg-rose-600 text-xs font-bold text-white hover:bg-rose-500 cursor-pointer"
                      >
                        Ya, Keluar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          <>
            {/* Identitas @username */}
            <section className="rounded-2xl border border-white/15 bg-[#19223E] p-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="h-8 w-8 rounded-xl bg-[#3BA9A4]/20 border border-[#3BA9A4]/50 flex items-center justify-center shrink-0">
                  <AtSign className="h-4 w-4 text-[#7ECBA1]" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-slate-300">Identitas Sosial</div>
                  <div className="text-xs font-bold truncate">
                    {character.username ? `@${character.username}` : 'Belum punya @username'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenUsernameEditor}
                className="min-h-[36px] rounded-xl border border-white/20 bg-white/10 px-2.5 text-[11px] font-semibold hover:bg-white/20 cursor-pointer shrink-0"
              >
                Kelola
              </button>
            </section>

            {/* Privasi Pencarian & Pertemanan */}
            <section className="rounded-2xl border border-white/15 bg-[#19223E] p-3 space-y-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#7BC4EB]">
                <Lock className="h-3.5 w-3.5" />
                <span>Privasi &amp; Keamanan Sosial</span>
              </div>

              <ToggleRow
                label="Tampil di pencarian @username"
                hint="Warga lain dapat mencari akun Anda lewat nama pengguna."
                checked={privacy.searchable}
                disabled={saving || readOnly}
                onToggle={() => void applyPrivacyPatch({ searchable: !privacy.searchable })}
              />

              <ToggleRow
                label="Izinkan permintaan teman baru"
                hint="Jika dimatikan, pemain lain tidak bisa mengirim ajakan berteman."
                checked={privacy.allowFriendRequests === 'everyone'}
                disabled={saving || readOnly}
                onToggle={() =>
                  void applyPrivacyPatch({
                    allowFriendRequests:
                      privacy.allowFriendRequests === 'everyone' ? 'none' : 'everyone',
                  })
                }
              />

              <div className="rounded-xl border border-white/10 bg-[#121931] p-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold flex items-center gap-1.5">
                    <UserCheck className="h-3.5 w-3.5 text-[#7ECBA1]" />
                    Siapa yang bisa kirim DM
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={saving || readOnly}
                    onClick={() => void applyPrivacyPatch({ allowDmFrom: 'everyone' })}
                    className={`min-h-[34px] rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50 ${
                      privacy.allowDmFrom === 'everyone'
                        ? 'bg-[#3BA9A4] text-[#10172C]'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    Semua Warga
                  </button>
                  <button
                    type="button"
                    disabled={saving || readOnly}
                    onClick={() => void applyPrivacyPatch({ allowDmFrom: 'friends' })}
                    className={`min-h-[34px] rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50 ${
                      privacy.allowDmFrom === 'friends'
                        ? 'bg-[#3BA9A4] text-[#10172C]'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    Teman Saja
                  </button>
                </div>
              </div>

              <ToggleRow
                label="Tampilkan status Online di Kontak"
                hint="Menampilkan tanda online kepada teman Anda."
                checked={privacy.showOnlineStatus}
                disabled={saving || readOnly}
                onToggle={() => void applyPrivacyPatch({ showOnlineStatus: !privacy.showOnlineStatus })}
              />

              <ToggleRow
                label="Tampilkan zona/aktivitas saat online"
                hint="Menampilkan zona kota terkini di daftar teman."
                checked={privacy.showZoneActivity}
                disabled={saving || readOnly}
                onToggle={() => void applyPrivacyPatch({ showZoneActivity: !privacy.showZoneActivity })}
              />
            </section>

            {/* Preferensi Notifikasi */}
            <section className="rounded-2xl border border-white/15 bg-[#19223E] p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#F7D166]">
                <BellOff className="h-3.5 w-3.5" />
                <span>Notifikasi Aktif per Kategori</span>
              </div>
              <div className="space-y-1.5">
                {ALL_CATEGORIES.map((cat) => {
                  const enabled = !mutedSet.has(cat);
                  return (
                    <div
                      key={cat}
                      className="flex items-center justify-between rounded-xl bg-[#121931] px-2.5 py-2"
                    >
                      <span className="text-xs font-semibold">{NOTIFICATION_CATEGORY_LABELS[cat]}</span>
                      <button
                        type="button"
                        onClick={() => onToggleMuteCategory(cat)}
                        className={`min-h-[30px] rounded-lg px-2.5 text-[10px] font-bold cursor-pointer ${
                          enabled
                            ? 'bg-[#3BA9A4]/25 border border-[#3BA9A4]/50 text-[#7ECBA1]'
                            : 'bg-white/10 text-slate-400'
                        }`}
                      >
                        {enabled ? 'Aktif' : 'Dibisukan'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
};

const ToggleRow: React.FC<{
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
}> = ({ label, hint, checked, disabled, onToggle }) => (
  <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#121931] px-2.5 py-2">
    <div className="min-w-0">
      <div className="text-xs font-semibold flex items-center gap-1.5">
        <Eye className="h-3 w-3 text-slate-400 shrink-0" />
        <span className="truncate">{label}</span>
      </div>
      <div className="text-[10px] text-slate-400 leading-snug mt-0.5">{hint}</div>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={onToggle}
      className={`min-h-[30px] min-w-[56px] rounded-full px-2 text-[10px] font-bold transition-colors cursor-pointer disabled:opacity-50 shrink-0 ${
        checked ? 'bg-[#3BA9A4] text-[#10172C]' : 'bg-white/10 text-slate-300'
      }`}
    >
      {checked ? 'Aktif' : 'Mati'}
    </button>
  </div>
);

export default PhoneSettingsApp;
