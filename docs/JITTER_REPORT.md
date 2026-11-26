# Laporan Audit & Investigasi Jitter Fisika Interior (`docs/JITTER_REPORT.md`)

**Status:** Langkah 4 Selesai (B3 Perbaikan Fisika Interior & B4 Uji Regresi Otomatis Terverifikasi)  
**Tanggal Pengukuran:** 2026-11-22  
**Engine Fisika:** `@dimforge/rapier3d-compat` + `@react-three/rapier` v2.2.0 (`gravity = [0, -18, 0]`, `timeStep = 1/60`, `interpolate = true`)

---

## 1. Bagian B1: Instrumentasi `?debug=physics`

Mode debug fisika diaktifkan melalui query parameter URL `?debug=physics` (atau `?debug=interaction,physics` / `?debug=all`) tanpa memengaruhi gameplay saat nonaktif.

### Komponen yang Ditambahkan
- **`client/src/world3d/physicsDebug.ts`**
  - `isPhysicsDebugEnabled()` — parser query `?debug=physics|all` (aman untuk SSR/Vitest).
  - `inspectRapierBodyContacts(world, body)` — membaca kontak collider aktual Rapier lewat `world.contactPairsWith` & `world.contactPair` tanpa alokasi array per frame (`isGrounded` aktif bila ada kontak normal vertikal `|ny| > 0.5`).
  - Perekam log **10 detik otomatis** saat masuk interior (`PHYSICS_RECORD_DURATION_MS = 10_000`), mengeluarkan `[PHYSICS_DEBUG_10S_REPORT]` ke Console browser serta menyediakan ekspor **JSON** & **CSV** (`triggerPhysicsLogDownload`) dan bridge `window.__CICALENGKA_PHYSICS_DEBUG__`.
  - Pencatat koreksi posisi (`recordPhysicsCorrectionEvent`): `boundary_clamp`, `jail_clamp`, `spawn_relocate`, dan `server_rejected_teleport` (dihubungkan di `client/src/firebase/api.ts`).
- **`client/src/world3d/PhysicsDebugVisuals3D.tsx`**
  - Mengambil telemetri per frame (`useFrame(..., 1)`): `rb.translation()`, `rb.linvel()`, posisi world mesh visual (`visualRef`), `playerPosRef`, `camera.position`, `camDeltaY`, `dt`/`rawDelta`, `isGrounded`, dan `contactCount`.
  - Menampilkan penanda silinder kapsul **titik spawn** (`radius 0.35 m`), cincin **radius sensor pintu keluar**, serta wireframe + alas lantai **footprint furnitur/prop** (oranye = memiliki collider, magenta = visual-only tanpa collider).
- **`client/src/ui/PhysicsDebugOverlay.tsx` & `client/src/world3d/GameCanvas.tsx`**
  - Overlay HUD kanan-atas menampilkan metrik live per frame, progres & ringkasan rekaman 10 detik, tombol unduh JSON/CSV/Console, serta daftar koreksi server/clamp.
  - Seluruh `<Physics>` pada `GameCanvas.tsx` (eksterior & 3 tipe interior) mengaktifkan `debug={debugPhysics}` (wireframe collider Rapier bawaan) saat `?debug=physics` aktif.

---

## 2. Bagian B2: Ringkasan Hasil Uji 9 Dugaan

| No | Dugaan | Lokasi Kode Terkait | Hasil Pengukuran Empiris | Status |
|---|---|---|---|---|
| **1** | Spawn terlalu tinggi / offset kapsul tidak pas | `InteriorScene3D.tsx:401,407`<br>`BusinessInterior3D.tsx:345,351`<br>`EnclosedInteriorScene3D.tsx:108-110,411-419` | `spawn.y = 0.6` (+`0.05` offset kapsul = **0.65 m** di atas lantai); jatuh hingga **`-0.09419 m`**, tumbukan **`-4.6687 m/s`**, memantul **`+0.04293 m`**, berhenti di **`-0.05125 m`** (kaki tenggelam 5,1 cm). | **TERBUKTI (Penyebab Utama Jatuh Awal & Sink)** |
| **1+4 (Kritis)** | Loop *hard boundary clamp* di gedung publik tertutup | `EnclosedInteriorScene3D.tsx:217-231` | Kondisi `pos.y < 0.1` aktif terus karena dasar stabil kapsul ada di `-0.05125 m`. Dalam 3 detik (`180 frame @ 60Hz`): **`13` kali teleport paksa** (**4,33 Hz**), osilasi **`0.05066 m ↔ 0.59688 m`** (`rangeY = 0.54622 m`), `groundedFrames = 0`. | **TERBUKTI KRITIS (Penyebab Utama Loncat-Loncat Kontinu)** |
| **2** | Kamera membaca `rb.translation()` mentah vs mesh visual terinterpolasi | `InteriorScene3D.tsx:227-236`<br>`BusinessInterior3D.tsx:182-191`<br>`EnclosedInteriorScene3D.tsx:207,233-241`<br>`LocalPlayer.tsx:285,386-394`<br>`ThirdPersonCamera.tsx:392-452` | `<Physics>` default memakai `timeStep=1/60` & `interpolate=true`, namun kamera mengikuti `playerPosRef` yang di-lerp dari `rb.translation()` mentah. Pada `120 Hz`, **`>= 55` dari `120` frame** menjalankan `0` step fisika sehingga raw vs visual berbeda **`> 0.03 m`** di sumbu gerak. Di `EnclosedInteriorScene3D` juga terjadi bentrok `useFrame(..., 0)` dengan kamera. | **TERBUKTI (Getar Kamera di >60Hz / FPS Tidak Rata)** |
| **3** | `setLinvel` tiap render frame + `cleanVy` + `linearDamping` | `InteriorScene3D.tsx:223-225,405`<br>`BusinessInterior3D.tsx:178-180,349`<br>`EnclosedInteriorScene3D.tsx:203-205,416`<br>`LocalPlayer.tsx:361-363` | `setLinvel({ x, y: cleanVy, z }, true)` dipanggil di render `useFrame` (bukan fixed step), terus membangunkan body saat diam (sleeping mati) dan `linearDamping` (0.5/0.6) meredam akselerasi gravitasi selama jatuh. | **TERBUKTI PARSIAL (Memperparah Ketidaksinkronan Step)** |
| **4** | Sumbu Y interior tidak dikunci & hanya `enabledRotations` yang dikunci | `InteriorScene3D.tsx:403`<br>`BusinessInterior3D.tsx:347`<br>`EnclosedInteriorScene3D.tsx:414` | Lantai seluruh interior datar di `y = 0`, tetapi translasi Y bebas bergerak akibat gravitasi `-18`, tumbukan, serta clamp `y: 0.5`. (`CharacterLowPoly.tsx:247-251` hanya animasi visual `pelvisRef` `0.026 m`, bukan penyebab RB loncat). | **TERBUKTI (Memungkinkan Jatuh, Pantulan, & Loop Y)** |
| **5** | Koreksi server / mismatch koordinat jaringan | `functions/src/handlers/savePosition.ts:59-64`<br>`client/src/world3d/useMultiplayerSync.ts:672-710` | Server hanya menolak teleport eksterior (`rejectedTeleport`) tanpa memaksa `rb` lokal meloncat; `InteriorScene3D` & `BusinessInterior3D` tidak memanggil `onSyncTransform`. `EnclosedInteriorScene3D.tsx:346` hanya mengirim `pos.y` yang sudah berosilasi ke pemain lain. | **BUKAN PENYEBAB UTAMA LOKAL** |
| **6** | `<Physics key={...}>` dihancurkan & dibuat ulang saat masuk | `GameCanvas.tsx:339,367,385,408`<br>`react-three-rapier.esm.js:882` | Setiap transisi interior me-remount `<Physics>` baru. Saat stall mount/shader (simulasi `200 ms`), `Physics.step` bawaan melakukan `clamp(dt, 0, 0.5)` sehingga mengeksekusi **`12` langkah fisika sekaligus dalam 1 frame** (`y = 0.24631 m`, `vy = -3.3765 m/s` pada frame pertama aktif). | **TERBUKTI PARSIAL (Lonjakan Jatuh Frame Awal)** |
| **7** | Celah / tumpang-tindih collider dinding & lantai di sudut | `InteriorScene3D.tsx:294-300`<br>`BusinessInterior3D.tsx:282-287`<br>`InteriorColliderBuilder.ts:56-89` | Collider 4 dinding saling tumpang-tindih di sudut ruangan dan bersentuhan dengan lantai di `y = 0`. Uji jalan diagonal ke sudut saat sudah grounded hanya menghasilkan variasi Y **`< 0.01 m` (`~0.0012 m`)**. | **BUKAN PENYEBAB UTAMA (Tetap Perlu Dirapikan)** |
| **8** | Furnitur tanpa collider & spawn berada di zona pintu / dekat furnitur | `InteriorScene3D.tsx:394-396,401`<br>`BusinessInterior3D.tsx:345`<br>`templates.ts` (`18/18` template) | 1) Furnitur `InteriorScene3D` punya **0 collider**; spawn kos starter 5×5 berjarak `< 1.2 m` dari petak depan-kiri.<br>2) **18/18 template** `EnclosedInteriorScene3D` memiliki `spawn.y = 0.6` **dan** `dist(spawn, door) <= exitRadius`.<br>3) `BusinessInterior3D` spawn di `(-2.45, 0.6, 2.2)` berjarak **`1.421 m`** dari pintu keluar (`exitSensorRadius = 1.6 m`). | **TERBUKTI (Risiko Terjebak & Spawn di Atas Pintu)** |
| **9** | Lonjakan `delta` waktu (`dt` besar) & mismatch `clamp` | `InteriorScene3D.tsx:189`<br>`EnclosedInteriorScene3D.tsx:174`<br>`BusinessInterior3D.tsx:149`<br>`react-three-rapier.esm.js:882` | Skrip scene membatasi `dt <= 0.05 s`, tetapi accumulator `Physics.step` internal Rapier membatasi `dt <= 0.5 s` (hingga 30 sub-step berturut-turut saat lag spike, lalu 0 sub-step pada frame cepat), memperkuat perbedaan posisi fisik vs visual. | **TERBUKTI PARSIAL (Amplifikasi Jitter saat Lag)** |

---

## 3. Pembuktian Rinci per Dugaan

### Dugaan 1: Spawn Terlalu Tinggi / Offset Kapsul & Lantai Meleset
- **Geometri Kapsul Aktual**: `CapsuleCollider` memakai `args={[0.45, 0.35]}` (`halfHeight = 0.45 m`, `radius = 0.35 m`, tinggi total `1.60 m`) dengan `position={[0, 0.85, 0]}`.
- Dasar kapsul relatif terhadap `RigidBody` berada pada:
  $$\text{capsuleBottomLocalY} = 0.85 - (0.45 + 0.35) = +0.05\text{ m}$$
- Sementara itu, mesh karakter (`CharacterLowPoly.tsx`) menempatkan telapak kaki di `local y = 0.00 m`.
- **Akibatnya ada 2 bug geometri sekaligus**:
  1. Saat spawn `rb.y = 0.60 m` (atau `0.70 m` di sel Polsek), dasar kapsul melayang **`0.65 m`** (atau **`0.75 m`**) di atas lantai (`y = 0`).
  2. Saat jatuh dan menyentuh lantai (`capsuleBottomWorldY = 0`), pusat `RigidBody` berhenti pada **`rb.y = -0.05125 m`**, yang ikut menurunkan `AvatarMesh` hingga sepatu/kaki tenggelam **5,1 cm** menembus lantai!
- **Pengukuran Simulasi Rapier (`InteriorScene3D`, 60Hz, `gravity = -18`)**:
  - Frame 0: `rb.y = 0.60000 m`
  - Frame 16 (`0.267 s`): menyentuh titik terendah `minY = -0.09419 m`, kecepatan tumbukan puncak `impactVy = -4.6687 m/s`
  - Pantulan ke atas setelah tumbukan: **`+0.04293 m`** menuju posisi stabil `settledY = -0.05125 m`.
- **Rumus Perbaikan (untuk Langkah 4)**:
  - Agar dasar kapsul tepat `0.00 m` sejajar telapak kaki mesh, offset lokal `CapsuleCollider` harus **`position={[0, 0.80, 0]}`** (`halfHeight + radius = 0.45 + 0.35 = 0.80`), dan ketinggian spawn di lantai datar `y = 0` harus **`rb.y = 0.02 m`** (margin mikro aman di atas permukaan lantai), bukan `0.6 m`.

### Dugaan 1 + 4 (Temuan Paling Parah): Loop *Clamp* Vertikal di `EnclosedInteriorScene3D.tsx`
- Pada `EnclosedInteriorScene3D.tsx:217-231`, terdapat batas pengaman:
  ```ts
  if (clampedX !== pos.x || clampedZ !== pos.z || pos.y < 0.1 || pos.y > height - 0.5) {
    const clampedY = Math.min(height - 0.6, Math.max(0.5, pos.y));
    rb.setTranslation({ x: clampedX, y: clampedY, z: clampedZ }, true);
    rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
  }
  ```
- Karena titik diam kapsul di lantai berada di **`rb.y = -0.05125 m`** (selalu `< 0.1 m`!), pemain **tidak akan pernah** bisa mencapai lantai:
  - Pemain jatuh dari `y = 0.50 m` selama ~13 frame (~0.217 s).
  - Tepat ketika melewati ambang `pos.y < 0.1` (`y ≈ 0.084 m`), sebelum atau tepat sekitar menyentuh lantai, skrip men-teleport pemain kembali ke **`y = 0.50 m`** dan mereset kecepatan ke `0`.
- **Pengukuran Simulasi 3 Detik (`bank`, 180 frame @ 60Hz)**:
  - Jumlah teleport paksa: **`13 kali`** dalam 3 detik (**`4,33 Hz`** — frame `15, 28, 41, 54, 67, ...`).
  - Rentang osilasi `rb.y`: **`0.05066 m` s/d `0.59688 m`** (`rangeY = 0.54622 m`).
  - `groundedFrames`: **`0 / 180`** (pemain terus melayang & jatuh berulang kali tanpa henti).

### Dugaan 2: Kamera & `playerPosRef` Mengikuti `rb.translation()` Mentah vs Interpolasi Visual
- Dalam `@react-three/rapier` (`react-three-rapier.esm.js:768-770, 919, 961`), `<Physics>` secara default menjalankan world fisika dengan fixed step `1/60` (`60 Hz`) lalu menginterpolasi posisi Three.js `RigidBody` (`AvatarMesh`) menggunakan `alpha = accumulator / (1/60)`.
- Namun seluruh skrip pemain (`InteriorScene3D.tsx:227-236`, `BusinessInterior3D.tsx:182-191`, `EnclosedInteriorScene3D.tsx:207,233-241`, `LocalPlayer.tsx:285,386-394`) membaca **`rb.translation()` mentah** (bukan `visualRef.getWorldPosition`), lalu men-lerp `playerPosRef` untuk dibaca `ThirdPersonCamera.tsx:392`.
- **Pengukuran Simulasi 120 Hz (`dt = 1/120`, `WALK_SPEED = 4.4 m/s`)**:
  - **`>= 55` dari `120` frame** mengeksekusi **0 langkah fisika** (posisi raw `rb.translation()` membeku 1 frame, sementara posisi visual diinterpolasi maju oleh Rapier).
  - Selisih posisi visual vs raw `rb.translation()` mencapai **`> 0.03 m`** per frame, menyebabkan target kamera tertinggal lalu melonjak maju di step berikutnya (*micro-stutter*).
- Selain itu, `EnclosedInteriorScene3D.tsx:171` memakai `useFrame(..., 0)` — prioritas yang sama dengan `ThirdPersonCamera.tsx:452`, sehingga urutan pembaruan `playerPosRef` sebelum kamera tidak terjamin.

### Dugaan 3: `setLinvel` Tiap Render Frame + `cleanVy` + `linearDamping`
- Keempat skrip pemain memanggil `rb.setLinvel({ x, y: cleanVy, z }, true)` pada setiap render frame dengan `wakeUp = true`.
- Pada 120 Hz, `setLinvel` dipanggil 2× per physics tick; saat FPS turun, `setLinvel` hanya dipanggil sekali sebelum beberapa physics sub-step berjalan.
- `linearDamping` (`0.6` / `0.5`) ikut meredam komponen vertikal selama jatuh bebas dan `wakeUp = true` mencegah body masuk mode *sleep* saat karakter diam.

### Dugaan 4: Sumbu Y Interior Tidak Dikunci & Animasi Karakter
- Semua interior memiliki lantai datar `y = 0`, namun `RigidBody` tidak mengunci translasi Y (`enabledTranslations` tidak diset `[true, false, true]`) atau tidak memakai controller kinematik planar.
- Pemeriksaan `CharacterLowPoly.tsx:247-251`: animasi berjalan menambahkan `bob = Math.abs(Math.sin(phase)) * 0.026 m` hanya pada grup visual `pelvisRef`; tidak menggerakkan `RigidBody` maupun `playerPosRef`. Masalah murni berasal dari fisika `RigidBody` + clamp.

### Dugaan 5: Server Sync / Network Rubber-Banding
- `functions/src/handlers/savePosition.ts:59-64` mengembalikan `{ ok: false, rejectedTeleport: true, lastPosition }` jika perpindahan eksterior melebihi batas kecepatan, namun tidak melakukan snap otomatis selama pemain berada di interior.
- `InteriorScene3D` dan `BusinessInterior3D` tidak memanggil `onSyncTransform`.
- `EnclosedInteriorScene3D.tsx:346` memanggil `onSyncTransform(clampedX, pos.y, clampedZ, ...)` yang hanya mengirim ke `interiors/{roomId}/players/{uid}` / `world_presence` — efeknya hanya membuat `y` pemain tampak ikut loncat di layar pemain lain, bukan penyebab getar di klien sendiri.

### Dugaan 6: `<Physics key={...}>` Dihancurkan & Dibuat Ulang Saat Masuk
- `GameCanvas.tsx:339,367,385,408` memakai `key` berbeda per interior dan zona, menghancurkan seluruh instance `Rapier.World` setiap berpindah ruangan.
- Pada frame pertama setelah mount, jika terjadi stall kompilasi shader/aset (simulasi `200 ms`), `Physics.step` (`react-three-rapier.esm.js:882`) melakukan `MathUtils.clamp(dt, 0, 0.5)` dan langsung mengeksekusi **`12` sub-step sekaligus dalam 1 render frame** (`postStallY = 0.24631 m`, `vy = -3.3765 m/s` pada contoh simulasi 200 ms).

### Dugaan 7: Celah / Tumpang-Tindih Collider Lantai & Dinding
- Pada `InteriorScene3D.tsx:294-300`, `BusinessInterior3D.tsx:282-287`, dan `InteriorColliderBuilder.ts:56-89`, 4 dinding dan lantai bertemu tepat di `y = 0` dan saling berpotongan di 4 sudut.
- Simulasi berjalan diagonal menabrak sudut saat sudah grounded (`y = -0.05`) menunjukkan variasi Y **`< 0.01 m` (`~0.0012 m`)**. Jadi tidak menjadi penyebab utama loncat-loncat, namun tumpang-tindih sudut tetap layak dibersihkan pada Langkah 4.

### Dugaan 8: Furnitur & Titik Spawn vs Zona Pintu
- **`InteriorScene3D.tsx`**: furnitur (`FurnitureModel3D`) saat ini **tidak memiliki collider fisik** (hanya visual) sehingga pemain dapat menembus ranjang/lemari; titik spawn `exitPos.x + 0.9, exitPos.z - 0.9` pada kos starter 5×5 berada `< 1.2 m` dari petak grid depan-kiri.
- **`EnclosedInteriorScene3D.tsx`**: audit otomatis terhadap **18/18 template** (`templates.ts`) membuktikan seluruh 18 template memiliki `spawn.y = 0.6` dan jarak `spawn` ke `door` berada **di dalam `exitRadius`** (`18/18`).
- **`BusinessInterior3D.tsx`**: spawn `(-2.45, 0.6, 2.2)` berjarak **`1.421 m`** dari `exitSpot` (`(-3.55, 3.1)`), masih **di dalam radius sensor pintu keluar `1.6 m`**. (Collider meja kasir, etalase, dan meja produksi aman karena berada di sisi kanan & belakang).

### Dugaan 9: Lonjakan `dt` / Frame Rate Tidak Stabil
- Kode scene memakai `dt = Math.min(delta, 0.05)`, tetapi `Physics.step` Rapier memakai `MathUtils.clamp(dt, 0, 0.5)`.
- Saat frame lag (`dt = 100–500 ms`), accumulator Rapier menembakkan banyak physics step dalam 1 frame sementara lerp kamera scene dibatasi `0.05 s`, lalu pada frame cepat (`>60Hz`) terjadi frame `0 step`, menciptakan ketidakcocokan beruntun antara posisi fisik, posisi visual, dan posisi kamera.

---

## 4. Rencana Perbaikan Terverifikasi (Untuk Dieksekusi di Langkah 4 Setelah Konfirmasi)

1. **Perbaiki Geometri Kapsul & Spawn (`Dugaan 1 & 8`)**:
   - Ubah offset `CapsuleCollider` interior menjadi `position={[0, 0.80, 0]}` (dengan `args={[0.45, 0.35]}`, sehingga dasar kapsul tepat `0.00 m` sejajar telapak kaki avatar).
   - Taruh spawn interior datar di **`y = 0.02 m`** (bukan `0.6` / `0.7`) dengan offset jarak aman **di luar** `exitRadius` pintu keluar dan bebas dari collider prop/furnitur pada seluruh rumah, bisnis, dan 18 template bangunan.
2. **Stabilkan Gerakan & Kunci Sumbu Y Interior (`Dugaan 1+4, 3, 4`)**:
   - Hapus loop teleport `pos.y < 0.1 -> y = 0.5` di `EnclosedInteriorScene3D.tsx`; pisahkan clamp X/Z murni dari pengaman fall-through (`pos.y < -1.0 -> y = 0.02`).
   - Kunci translasi Y pada interior datar (`enabledTranslations={[true, false, true]}` atau gunakan kontrol planar terkalibrasi + nolkan gaya/kecepatan vertikal sisa) agar tidak ada jatuh/pantulan/sink kaki sama sekali (`rangeRbY ≈ 0`, `vy = 0`).
   - Tambahkan collider pada furnitur `InteriorScene3D` agar tidak tembus dan aman terhadap titik spawn.
3. **Sinkronkan Kamera dengan Posisi Terinterpolasi & Step Fisika (`Dugaan 2, 6, 9`)**:
   - Pastikan `playerPosRef` disinkronkan dari posisi visual yang konsisten setelah Rapier/sebelum `ThirdPersonCamera` (`useFrame` priority terurut jelas), serta batasi `maxCcdSubsteps` / proteksi frame awal mount (`first-frame delta guard`) supaya tidak terjadi burst 12–30 sub-step pasca transisi interior.
4. **Uji Regresi (`B4`)**:
   - Tambah uji otomatis Vitest untuk memastikan 0 jitter (`rangeY < 0.01 m`, 0 clamp teleport, kaki sejajar lantai `|settledY| < 0.03 m`, 0 spawn di zona pintu keluar, dan 0 frame-drop jitter pada simulasi 90/120Hz & spike 200ms).

---

## 5. Ringkasan Implementasi Langkah 4 (B3 & B4)

- **Konfigurasi terpusat (`physicsConfig.ts`) & helper (`interiorPhysicsHelpers.ts`)**:
  - `PLAYER_CAPSULE_CONFIG`: `halfHeight = 0.45`, `radius = 0.35`, `colliderOffsetY = 0.80` (dasar kapsul sejajar telapak kaki di `0.00 m`), `interiorFloorSpawnY = 0.001 m`, `friction = 0`, `restitution = 0`, serta `CoefficientCombineRule.Min` agar kapsul meluncur mulus tanpa nyangkut lantai maupun sudut dinding.
  - `INTERIOR_PHYSICS_CONFIG`: urutan prioritas frame deterministik (`physicsUpdatePriority = -2`, `playerVisualPriority = -1`, `cameraPriority = 0`, `debugVisualsPriority = 1`), `fixedTimeStepSec = 1/60`, `maxCcdSubsteps = 1`, `mountSettlingSteps = 2`, serta dimensi collider ruangan & furnitur.
- **Perbaikan seluruh scene (`InteriorScene3D`, `BusinessInterior3D`, `EnclosedInteriorScene3D`, `LocalPlayer`, `GameCanvas`, `InteriorColliderBuilder`, `18 template JSON`, `useMultiplayerSync`)**:
  - Seluruh interior datar mengunci sumbu vertikal (`enabledTranslations={[true, false, true]}`), menghapus loop teleport `pos.y < 0.1` pada gedung publik tertutup, dan memindahkan kendali kecepatan ke `useBeforePhysicsStep`.
  - Kamera mengikuti posisi visual terinterpolasi Rapier (`syncPlayerCameraTargetFromVisual` pada priority `-1`) sehingga menghilangkan stutter pada refresh rate `90/120 Hz`.
  - Furnitur rumah/kos memiliki collider terkalibrasi (inset `0.08 m`) agar tidak tembus sekaligus tetap berada di dalam margin sensor interaksi, serta seluruh titik spawn (rumah, bisnis, dan 18 template bangunan) ditempatkan bebas halangan di luar radius aktif pintu keluar.
  - Uji regresi **B4 (`physicsJitterProbe.test.ts`)** memverifikasi `rangeY < 0.001 m`, `0` teleport clamp, `180/180` frame grounded, jangkauan sensor furnitur, `18/18` template JSON aman, dan selisih sinkronisasi kamera `120 Hz` `< 1e-6 m`.

