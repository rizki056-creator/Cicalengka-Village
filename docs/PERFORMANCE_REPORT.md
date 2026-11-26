# Laporan Optimasi Performa 3D — Cicalengka Life (Bagian C)

Dokumen ini mencatat hasil audit bottleneck performa GPU/CPU/DOM/React pada mesin 3D Cicalengka dan seluruh optimasi terukur yang diterapkan agar gim ringan dan stabil di HP kelas menengah tanpa mengubah gaya visual (`/docs/STYLE_GUIDE.md`), logika gameplay Fase 1–6, Firebase/RTDB, maupun perbaikan Bagian A & B.

Seluruh parameter numerik tersentralisasi pada `client/src/world3d/performanceConfig.ts`.

---

## 1. Akar Masalah yang Ditemukan Saat Audit

1. **Cascade Re-render React Tiap 1 Detik (`App.tsx` -> `GameCanvas` -> Dunia 3D -> GLB Loader)**
   - Interval HUD `nowTick` (1 detik) memicu `App.tsx` me-render ulang `<GameCanvas>` bersama prop objek/callback inline (`businessSession`, `interiorSession`, `onPedestrianCollision`, `onDismountPassenger`, `Date.now() + serverOffsetMs`).
   - `AssetModelLoader` memakai `[assetId, overrideFootprint]` di `useEffect`, padahal ke-13 bangunan kota mengirim literal objek baru `overrideFootprint={{ width, depth, height }}` setiap render — memicu ulang probe GLB & traversal scene ~30 bangunan setiap detik.
2. **Beban Fragment Shader Berlebih (PointLight & Shadow Map)**
   - Di siang hari, hingga 5–11 `<pointLight>` tetap terpasang di scene (`intensity={0}`), sehingga shader PBR GPU mobile tetap mengkompilasi & mengevaluasi loop seluruh PointLight per piksel.
   - Bayangan `DirectionalLight` sebelumnya memakai frustum tetap lebar tanpa texel snapping dan resolusi sama besar antara `medium` & `high`.
3. **Draw Call Berulang & Alokasi Material Baru di Loop**
   - 36+ marka jalan putus-putus & zebra cross (`CicalengkaWorld.tsx`), 20 bola lampu pasar malam (`PasarMalam3D.tsx`), serta loop properti/ATM/kavling/polsek membuat ratusan material `meshStandardMaterial` terpisah dan draw call individual.
4. **Overdraw & Overlay DOM `<Html>` (`FloatingTag`) Berlebih**
   - Seluruh NPC & pemain lain memasang elemen DOM `<Html>` (`FloatingTag`) setiap saat tanpa batas jarak maupun batas jumlah aktif.
   - Tanda teks 3D (`<Text>`) di properti, bisnis, ATM, kavling, loket, dan sisi belakang papan tetap dirender meski berjarak jauh.
5. **Komputasi `useFrame` Tidak Di-throttle untuk Entitas Jauh / Kondisi Diam**
   - `WeatherEffects3D` tetap menjalankan loop partikel saat cuaca cerah.
   - `TrafficInfrastructure3D` menghitung fase 4 persimpangan setiap frame (60 Hz), `CharacterLowPoly` menjalankan animasi bernapas 60 Hz saat idle, dan `NpcCrowd` / `NpcTraffic3D` mengevaluasi pose penuh untuk aktor LOD jauh setiap frame.

---

## 2. Daftar Optimasi yang Diterapkan

### A. Konfigurasi Terpusat & Deteksi Perangkat (`performanceConfig.ts`, `App.tsx`, `GameCanvas.tsx`)
- Menambah `QUALITY_PRESETS` (`low`, `medium`, `high`) dan `PERFORMANCE_THRESHOLDS`.
- Menambah `detectDefaultGraphicsQuality()` + `detectIsSoftwareWebGL()` + penyimpanan `localStorage` (`cicalengka_graphics_quality`):
  - Perangkat mobile dengan `<= 4` core atau RAM `<= 3 GB` atau software rasterizer (SwiftShader/llvmpipe) otomatis memilih preset `'low'`.
  - HP kelas menengah (6–8 core, >= 4 GB RAM) otomatis memakai `'medium'`.
- `resolveEffectiveGraphicsProfile()` melindungi perangkat dengan Software WebGL agar DPR tetap `[0.65, 0.85]`, MSAA off, shadow off, dan PointLight off.

### B. Eliminasi Re-render 1 Detik & GLB Effect Churn
- `App.tsx`: mem-memoize `businessSessionProp`, `interiorSessionProp`, `mergedBubbles`, `handlePedestrianCollisionCb`, `handleDismountPassengerCb`, dan mengkuantisasi `serverNow` lewat `quantizeServerNowMs()` (step 10 detik) untuk elemen dunia non-realtime.
- `GameCanvas.tsx`, `CicalengkaWorld.tsx`, `DestinationZoneWorld.tsx`, `VehicleWorldBuildings3D.tsx`, `InstancedProps.tsx`, `PropertyBuildings3D.tsx`, `Phase4Buildings3D.tsx`, `Phase6Buildings3D.tsx`, `LandPlotsAndConstruction3D.tsx`, `DayNightCycle.tsx`, `NpcCrowd.tsx`, `RemotePlayers.tsx`, `NpcTraffic3D.tsx`, `FloatingTag.tsx`, `AssetModelLoader.tsx`, `CharacterLowPoly.tsx`, `WeatherEffects3D.tsx`, `PasarMalam3D.tsx`, `TrafficInfrastructure3D.tsx` seluruhnya dibungkus `React.memo`.
- `AssetModelLoader.tsx` mengganti dependensi `useEffect` menjadi nilai primitif `[assetId, fpWidth, fpDepth, fpHeight]` serta memakai staggered frame-skipping (`buildingLodSkipFrames = 6`) dan `buildingLodCullMultiplier`.

### C. Penghematan Shader Pencahayaan & Bayangan (`DayNightCycle.tsx`)
- **0 PointLight saat siang hari**: PointLight hanya di-mount saat `lampGlow > PERFORMANCE_THRESHOLDS.nightLightIntensityThreshold`.
- **Anggaran PointLight malam hari**:
  - `low` / Software WebGL: **0 PointLight** (diganti +`0.1` ambient boost malam agar tetap terbaca jelas).
  - `medium`: maksimal **2 PointLight** (1 lampu sekitar pemain + 1 lampu hub malam terdekat yang dipindah dinamis di `useFrame`), dan lampu teras bangunan (`enableNightPorchLights`) dimatikan.
  - `high`: hingga **6 PointLight** (lampu pemain + hub utama + teras bangunan).
- **Dynamic Shadow Frustum + Texel Snapping**: target `DirectionalLight` mengikuti koordinat pemain dan di-snap ke grid `shadowTexelSnapMeters` (2m di `medium`, 1m di `high`), dengan ukuran shadow map `512px` pada `medium` dan `1024px` pada `high`. Pada `droneMode`, frustum otomatis diperluas ke `droneShadowFrustumHalf`.

### D. Penggabungan Draw Call & Material Cache (`paletteMaterials.ts`, `CicalengkaWorld.tsx`, `PasarMalam3D.tsx`, dst.)
- `getCustomColorMaterial(hex, options)` kini mendukung cache material `emissive`, `transparent`, dan `opacity` sehingga loop properti, ATM, rambu, konstruksi, dan polsek tidak membuat instansi `MeshStandardMaterial` berulang.
- Marka jalan putus-putus & zebra cross di `CicalengkaWorld.tsx` digabung menjadi **2 `<instancedMesh>`** (sebelumnya 36+ mesh terpisah).
- 20 lampu gantung Pasar Malam di `PasarMalam3D.tsx` digabung menjadi **1 `<instancedMesh>`**.

### E. Culling Label 3D & DOM `<FloatingTag>` dengan Histeresis
- `performanceHelpers.tsx` (`DistanceVisibilityGroup`): melakukan frame-skipping terdistribusi (setiap 8 frame) dan mengatur `group.visible` langsung tanpa React re-render; otomatis tetap terlihat saat `droneMode` aktif.
- Papan teks sisi belakang (`showBackSigns`) dimatikan pada `low` & `medium`.
- `NpcCrowd.tsx` membatasi `<FloatingTag>` aktif hingga `maxFloatingTags` (4 di `low`, 6 di `medium`, 12 di `high`) dan `floatingTagRadiusMeters` dengan histeresis `floatingTagHysteresisMeters` (NPC yang sedang diajak bicara/alert/pusing tetap tampil).
- `RemotePlayers.tsx` menyembunyikan `<FloatingTag>` pemain lain di luar `floatingTagRadiusMeters` (tetap tampil jika sedang memiliki gelembung chat).

### F. Throttling `useFrame`
- `WeatherEffects3D.tsx`: langsung `return` di awal `useFrame` saat cerah (`!isRaining && floodOpacity <= 0.001`), plus skala jumlah garis hujan (`rainStreakMultiplier`) dan riak air (`rippleCount`).
- `TrafficInfrastructure3D.tsx`: evaluasi logika lampu merah di-throttle ke **5 Hz** (`trafficLightEvalIntervalSec = 0.2s`).
- `CharacterLowPoly.tsx`: animasi idle di-throttle ke **20 Hz** (`idleAnimTickIntervalSec = 0.05s`) tanpa mengurangi kehalusan berjalan/berkendara (tetap 60 Hz).
- `NpcCrowd.tsx`: NPC tier `'mid'` mengevaluasi pose tiap `npcMidLodTickIntervalSec` (`0.12s` low / `0.08s` medium / `0.04s` high).
- `NpcTraffic3D.tsx`: membagikan `daySeedRef` dari scan 0.4s induk dan men-throttle kendaraan `'simple'` LOD tiap `trafficSimpleLodTickIntervalSec` (`0.12s` low / `0.08s` medium / `0.04s` high).
- `Train3D.tsx`: mengevaluasi jadwal kereta saat fase `away` pada 5 Hz (`trafficLightEvalIntervalSec`), mem-memoize komponen, serta menyembunyikan papan jadwal `<Text>` di luar `labelCullRadiusMeters` (kecuali mode drone).
- `BuildingEntranceRings.tsx` & `BuildingSignboard.tsx`: dibungkus `React.memo`, dengan animasi denyut cincin pintu masuk di-throttle ke 20 Hz (`idleAnimTickIntervalSec`).

---

## 3. Tabel Anggaran Kualitas (`QUALITY_PRESETS`)

| Parameter | Low (Hemat / Mobile Entry) | Medium (Default HP Menengah) | High (Desktop / Flagship) |
| :--- | :---: | :---: | :---: |
| `dpr` | `[0.75, 1.0]` | `[1.0, 1.25]` | `[1.0, 2.0]` |
| `antialias` | `false` | `true` | `true` |
| `shadowsEnabled` | `false` | `true` | `true` |
| `shadowMapSize` | `256` | `512` | `1024` |
| `shadowFrustumHalf` | `24 m` | `28 m` | `48 m` |
| `detailShadowsEnabled` | `false` | `false` | `true` |
| `maxActivePointLights` (malam) | `0` (+ambient `0.1`) | `2` | `6` |
| `enableNightPorchLights` | `false` | `false` | `true` |
| `buildingLodCullMultiplier` | `0.65x` | `0.85x` | `1.0x` |
| `labelCullRadiusMeters` | `38 m` | `54 m` | `88 m` |
| `floatingTagRadiusMeters` | `18 m` | `26 m` | `48 m` |
| `maxFloatingTags` | `4` | `6` | `12` |
| `npcMidLodTickIntervalSec` | `0.12 s` | `0.08 s` | `0.04 s` |
| `trafficSimpleLodTickIntervalSec` | `0.12 s` | `0.08 s` | `0.04 s` |
| `rainStreakMultiplier` / `rippleCount` | `0.55x` / `6` | `0.9x` / `10` | `1.2x` / `12` |
| `showFloatingClouds` / `showCctvLabels` / `showBackSigns` | `false` / `false` / `false` | `true` / `true` / `false` | `true` / `true` / `true` |

---

## 4. Verifikasi Otomatis

- Unit test: `client/src/world3d/__tests__/performanceConfig.test.ts` memverifikasi urutan anggaran antar-preset, deteksi perangkat/software WebGL, fallback profile aman, dan kuantisasi timestamp.
- Validasi layout & build: dijalankan bersama seluruh test suite (`npm test`, `npm run layout:validate`, `compile_applet`, dan `lint_applet`).
