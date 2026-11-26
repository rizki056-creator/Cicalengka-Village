# Panduan Sistem Cutscene 3D — Cicalengka Life 3D

Dokumen ini menjelaskan arsitektur, konfigurasi data-driven, serta alur putar cutscene pembuka dan kedatangan karakter di **Cicalengka Life 3D**.

---

## 1. Arsitektur Satu Dunia (Single-World Design)

Cutscene diputar **langsung di dalam komponen `<GameCanvas>` yang sama** dengan gameplay utama (memanfaatkan `CicalengkaWorld`, `DayNightCycle`, `NpcCrowd`, dan `NpcTraffic3D`) sehingga **tidak pernah ada dua instance dunia 3D** yang dirender bersamaan:

- **Mode Intro Pertama (`opening_cicalengka_v1`, ~52 detik / 5 adegan)**: Diputar hanya bagi akun baru yang belum memiliki karakter dan belum pernah menonton/melewati intro (`users/{uid}.intro.seen !== true`). Selama intro:
  - `<Physics paused={true}>` menjeda simulasi fisika Rapier demi performa optimal (NPC dan lalu lintas tetap hidup).
  - `<LocalPlayer>` disembunyikan sementara karena pemain belum membuat karakter; digantikan tokoh musafir ber-ransel (`traveler`) yang turun di peron stasiun.
  - Selesai/dilewati -> `recordUserIntroState` menyimpan status ke `users/{uid}.intro` -> transisi halus ke `<CharacterCreator />`.
- **Mode Kedatangan Peron (`arrival_platform_v1`, ~5.5 detik / 1 adegan)**: Tepat setelah pemain selesai membuat karakter baru di `<CharacterCreator />`, `<GameCanvas>` dunia utama langsung memutar kamera pembuka singkat di sekitar **karakter buatan pemain sendiri** di Stasiun Cicalengka sebelum menyerahkan kendali orang ketiga.
- **Pemain Lama (Legacy)**: Pemain yang sudah memiliki karakter (`characters/{uid}` ada) **tidak pernah dipaksa** menonton intro saat masuk kembali, namun dapat memutar ulang kapan saja lewat **Pengaturan -> Tonton Intro Cicalengka** menggunakan dunia 3D yang sedang aktif.

---

## 2. Konfigurasi JSON (`functions/src/config/cutscenes.json`)

Semua angka, durasi, keyframe kamera, teks subtitle (`id` & `en`), jam pencahayaan, aksi kereta/musafir, dan ambang batas FPS dikontrol melalui `functions/src/config/cutscenes.json`.

### Struktur Pengaturan Global (`settings`)

| Field | Fungsi |
| :--- | :--- |
| `skipUnlockDelaySec` | Jeda minimal (detik) sebelum tombol **Lewati Intro** terbuka (`2.0`). |
| `skipConfirmTimeoutSec` | Durasi konfirmasi aman 2 langkah ("Tekan lagi untuk lewati") agar tidak terlewat tidak sengaja (`3.0`). |
| `transitionFadeSec` | Durasi efek fade berwarna `#0F172A` antarsegmen (tanpa kilatan putih). |
| `lowFpsThreshold` | Ambang FPS rata-rata sebelum cutscene otomatis menurunkan grafis ke mode hemat (`22`). |
| `tapHintDelaySec` | Jeda munculnya petunjuk ketuk layar / tombol `Esc`. |

### Struktur Setiap Adegan (`beats[]`)

```json
{
  "id": "stasiun_kedatangan",
  "durationSec": 9.0,
  "fadeInSec": 0.35,
  "fadeOutSec": 0.35,
  "timeOfDayStartHour": 7.35,
  "timeOfDayEndHour": 7.85,
  "camera": {
    "snapOnEnter": true,
    "fovStart": 44,
    "fovEnd": 47,
    "easing": "easeInOutSine",
    "posKeyframes": [[10.5, 3.6, -45.5], [3.8, 2.3, -42.5]],
    "lookAtKeyframes": [[1.5, 1.5, -54.5], [0.0, 1.45, -48.0]]
  },
  "train": { "visible": true, "z": -61.5, "fromX": -8, "toX": 0, "easing": "easeOutCubic" },
  "traveler": {
    "visible": true,
    "fromPos": [3.5, 0.08, -51.8],
    "toPos": [0.0, 0.08, -46.8],
    "rotY": -0.58,
    "anim": "walk",
    "arriveStopFraction": 0.82
  },
  "warungSmoke": true,
  "subtitles": [
    {
      "startOffsetSec": 0.6,
      "endOffsetSec": 8.4,
      "id": "Bekalmu cuma satu...",
      "en": "You carry just one thing..."
    }
  ],
  "audioCues": [{ "atOffsetSec": 0.5, "cue": "door_chime" }]
}
```

### Easing Kamera & Aksi
- `linear`, `easeInOutSine`, `easeInOutCubic`, `easeOutQuad`, `easeOutCubic`, `easeInQuad`.
- `posKeyframes` & `lookAtKeyframes` dievaluasi menggunakan interpolasi **Catmull-Rom spline** (`sampleVec3Spline`) agar lintasan kamera antar-landmark selalu mulus.

### Audio Cues Bawaan (`CutsceneAudioController`)
Disintesis langsung via **Web Audio API** (tanpa ketergantungan file eksternal, mendukung tombol mute persisten di `localStorage` key `cicalengka_cutscene_audio_muted`):
- `rail_rumble` — irama sambungan rel kereta
- `train_horn` — klakson dua nada khas komuter
- `door_chime` — bel tiga nada pengumuman peron
- `town_ambience` — harmoni pelog pagi kota
- `evening_chime` — akor lembut senja Alun-Alun
- `title_chord` — akor penutup saat judul game tampil

---

## 3. Aksesibilitas & Ketahanan

- **`prefers-reduced-motion`**: Kamera menahan framing tengah tiap adegan tanpa gerakan sweeping cepat, serta asap dapur statis sambil tetap menjaga kelancaran narasi subtitle.
- **Refresh di tengah cutscene**: Status `users/{uid}.intro.seen` hanya ditulis saat cutscene selesai atau dilewati resmi, sehingga refresh di tengah jalan tidak menjebak akun pada layar hitam atau melewatkan pembuatan karakter.
- **Mode Offline / `localSimulation`**: Fallback `localStorage` (`cicalengka_intro_seen_${uid}`) mencegah pengulangan intro tanpa batas ketika Firestore tidak dapat dijangkau.

---

## 4. Menambahkan Cutscene Baru di Masa Depan

1. Tambahkan ID baru di `CutsceneId` (`client/src/world3d/cutscene/cutsceneTypes.ts`).
2. Tambahkan blok definisi lengkap (minimal 1 beat) di `functions/src/config/cutscenes.json`.
3. Validasi dengan menjalankan `npm test` (unit test memeriksa skema JSON, durasi positif, keyframe >= 1, serta konsistensi bilingual `id` dan `en`).
