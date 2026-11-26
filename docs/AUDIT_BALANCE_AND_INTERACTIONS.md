# Audit Tahap 1 — Keseimbangan Ekonomi, Status Vital, dan Sensor Interaksi

Dokumen ini merupakan hasil audit menyeluruh codebase **Cicalengka Life 3D** sebelum implementasi perbaikan **Bagian 1 (Aturan Keseimbangan Ekonomi & Status)** dan **Bagian 2 (Sistem Tombol Aksi Multi-Objek Berbasis Sentuhan)**.

---

## 1. Semua Sumber Penurunan & Pemulihan Status (`hunger`, `thirst`, `energy`, `hygiene`, `mood`, `health`)

### 1.1 Sumber Skala Waktu & Perhitungan Lazy Decay
- Konstanta hari game: `GAME_DAY_DURATION_MS = 3_600_000` (`functions/src/helpers/phase2.ts:44`, `client/src/firebase/gameTime.ts`).
  - **1 hari game = 1 jam nyata (60 menit nyata)**.
  - **1 jam game = 2,5 menit nyata (150 detik nyata)**.
- Fungsi lazy decay utama:
  - Server: `calculateLazyStats()` & `computeSurvivalStats()` (`functions/src/helpers/stats.ts:48–128`).
  - Client mirror: `computeClientLazyStats()` (`client/src/firebase/gameTime.ts:51–101`).
  - Client offline simulator fallback: `client/src/firebase/localSimulation.ts:2231–2255`.

> **TEMUAN KRITIS #1 — Ketidakcocokan Satuan Waktu ("Per Jam Nyata" vs "Per Jam Game"):**
> - Di `stats.ts:55` dan `gameTime.ts:63`, tertulis `elapsedHours = elapsedMs / 3_600_000` (**jam NYATA**). Karena 1 hari game = 1 jam nyata, angka `hungerDecayPerHour: 12`, `thirstDecayPerHour: 18`, `energyDecayPerHour: 10`, `hygieneDecayPerHour: 14`, `moodDecayPerHour: 8` saat ini sebenarnya berjalan **per 24 jam game (1 hari penuh)**, bukan per 1 jam game!
> - Jika angka `12 / 18 / 10` dibaca sebagai **per 1 jam GAME** (seperti analisis awal pada Temuan 1.1): selama 16 jam game bangun, lapar turun `192` (~4 porsi nasi telur Rp 48.000 atau 5,5 mie rebus Rp 55.000), haus turun `288` (~6,4 air mineral Rp 25.600 atau ~8,2 es teh Rp 41.000), total makan+minum ~**Rp 73.600–96.000/hari game**, ditambah sewa+listrik ~Rp 14.286/hari game → biaya hidup ~**Rp 88.000–110.000/hari game**, sementara gaji 1 shift hanya Rp 28.000–48.000 (butuh ~3 shift) dan tidur hanya memulihkan ~101 energi dibanding kehilangan 160 energi (defisit energi).
> - Sebaliknya, pada runtime `stats.ts` saat ini (`3_600_000` = 1 hari game), lapar hanya turun `8` poin selama 16 jam game (`0,5`/jam game), dan `sleep.ts:185` menghitung `equivalentRealHours = (8 * 3_600_000) / (24 * 3_600_000) = 0,333` jam nyata sehingga tidur 8 jam game hanya memangkas lapar `8` poin. Sementara itu, **1 shift kerja** (`jobs.json`) langsung memotong **`18–30` energi** & **`6–22` kebersihan** dalam **24–30 detik nyata**! Jadi terdapat jurang besar antara laju pasif dan biaya aktivitas aktif.

### 1.2 Tabel Laju Penurunan Pasif Saat Ini
| Status | Config / Sumber | Laju Nominal Saat Ini | Kondisi Tambahan / Multiplier |
|---|---|---|---|
| `hunger` | `stats.ts:20` / `config/game` | `-12 / jam` | Selama tidur: `×2.0` (`housing.json`) |
| `thirst` | `stats.ts:21` / `config/game` | `-18 / jam` | Selama tidur: `×2.0` (`housing.json`) |
| `energy` | `stats.ts:22` / `config/game` | `-10 / jam` | Tunawisma: `×1.35` (`economy.json:29`) |
| `hygiene` | `economy.json:2` | `-14 / jam` | Tunawisma: `×1.45` (`economy.json:30`), Tidur: `×0.75` |
| `mood` | `economy.json:3–4` | `-8 / jam` (normal), `-16 / jam` (tidak nyaman) | Tidak nyaman bila `hunger<30 \|\| thirst<30 \|\| energy<25 \|\| hygiene<30 \|\| homeless`; Tunawisma: `×1.4` (`economy.json:31`), Tidur: `×0.75` |
| `health` | `economy.json:5–6` | `-18 / jam` (kritis), `-8 / jam` (kotor) | Kritis bila `hunger<=0 \|\| thirst<=0 \|\| energy<=0`; Kotor bila `hygiene<15`; Tunawisma: `×1.35` (`economy.json:32`) |

### 1.3 Semua Sumber Mutasi Status (Aktif & Pasif) di Server & Client
| Fitur / Handler | Lokasi Kode | Efek pada Status | Biaya / Cooldown / Syarat | Masalah / Celah yang Ditemukan |
|---|---|---|---|---|
| **Makan/Minum Warung** (`buyFood`) | `functions/src/handlers/buyFood.ts` + `createCharacter.ts` (`menu_items`) | `nasi_telur`: +45 lapar, +5 energi; `mie_rebus`: +35 lapar, +10 haus, +5 energi; `es_teh`: +35 haus, +5 energi; `air_mineral`: +45 haus, +10 energi; Semua: **`+8 mood` (hardcoded!)** | Rp 4.000–12.000; dekat lot `warung` | Tidak mengirim `isHomeless` ke `calculateLazyStats`; `+8` mood hardcoded di kode, bukan di config. |
| **Makan dari Inventori** (`eatFromInventory`) | `functions/src/handlers/ownership.ts` | Memulihkan status item × `(1 + foodBonus)` (kulkas/kompor hingga +30%) + **`+10 mood` (hardcoded!)** | Harus punya item di inventori | Memakai `DEFAULT_DECAY_RATES` hardcoded (mengabaikan `config/game`), tidak memakai satu modul `vitals`. |
| **Istirahat Kontrakan** (`rest`) | `functions/src/handlers/rest.ts` | **`+40 energy` (hardcoded!)** + bonus mini-game (0..15), **`+10 mood` (hardcoded!)** + bonus | **Rp 0 (GRATIS!)**, cooldown 30 detik, bisa di `kontrakan_1..5` | **Eksploitasi energi tak terbatas gratis** tanpa perlu sewa kos atau tidur; tidak kirim `isHomeless` ke `calculateLazyStats`. |
| **Mandi MCK / Kontrakan** (`takeBath`) | `functions/src/handlers/wellness.ts:18–156` | `+55 hygiene` (`economy.json:9`) + bonus, `+12 mood` (`economy.json:10`) + bonus | **Rp 0 (GRATIS!)**, cooldown 20 detik | **Gratis total** di MCK Umum & Kontrakan tanpa biaya air/kebersihan dan cooldown sangat pendek. |
| **Mandi di Rumah Sendiri** (`batheAtHome`) | `functions/src/handlers/ownership.ts` | **`+70 hygiene`**, **`+18 mood`** (hardcoded di `ownership.ts` / config) | Rp 0, cooldown 15 detik, cek akses hunian | Tidak terpusat di satu modul status. |
| **Tidur (`startSleep`, `wakeFromSleep`, `syncState`)** | `functions/src/helpers/sleep.ts` + `ownership.ts` + `syncState.ts` | **Rumah/Kos**: `+75 × (1.35 + bonus)` = `+101..148 energy`, `+18 health`, `+22 + furnitureBonus mood`. **Penampungan**: `+52 energy`, `-2 mood`, `-5 hygiene`. **Emperan**: `+32 energy`, `-10 mood`, `-14 hygiene`. | Penampungan Rp 2.000 (buka 19:00–07:00), maks `2×` tidur/hari game, cooldown `120s`, butuh `energy < 70` atau jam 21:00–05:00 | Menggunakan `equivalentRealHours` yang hanya memotong ~8 lapar saat tidur; tarif tetap perlu diseimbangkan bersama laju jaga. |
| **Klinik (`visitClinic`, `claimClinic`)** | `functions/src/handlers/wellness.ts:158–352`, `clinic.json` | Puskesmas: `+35 / +65 / +100 health`, `+5 / +10 / +18 mood`; Swasta: `+45 / +75 / +100 health`, `+10 / +18 / +25 mood` (+ bonus praktik) | Rp 10.000–75.000 + tunggu 10–40 detik | `claimClinic` **tidak memanggil `calculateLazyStats`** sebelum memulihkan `health` dan `mood`. |
| **Pingsan (`applyFaintingOutcome`)** | `functions/src/helpers/phase2.ts:108–181`, `clinic.json` | Saat `health <= 0`: reset ke `hunger 35`, `thirst 35`, `energy 40`, `health 45`, `hygiene >= 20`, `mood >= 25` | Denda maks Rp 25.000 (`maxFee`), respawn ke Puskesmas/rumah | Sudah cukup aman mencegah dead-lock, tetapi tidak ada batas/denda khusus jika pemain sengaja pingsan saat uang Rp 0 untuk isi lapar/haus/energi gratis! |
| **Shift Kerja (`endShift`)** | `functions/src/handlers/jobs.ts`, `jobs.json` | Mengurangi `energyCost` (`16–30`, atau **`12` hardcoded** utk bisnis warga `biz_*`) & `hygieneCost` (`6–22`, atau **`6` hardcoded** utk `biz_*`); `score >= 70 ? +4 : -6` mood | Harus aktif di lokasi kerja | Tidak kirim `isHomeless`; angka bisnis warga & mood delta hardcoded; **tidak ada batas shift harian / cooldown antar shift**. |
| **Kerja Tahanan (`prisonWork`)** | `functions/src/handlers/law.ts:1098` | **`-8 energy` (hardcoded!)** langsung di `statsRef` | Cooldown 45 detik, saat berstatus tahanan | Tidak memanggil `calculateLazyStats`, tidak menulis `lastCalculatedAt` / `mood` / `hunger`. |
| **Bayar Tagihan (`payBill`)** | `functions/src/handlers/bills.ts` | **`+5 mood` (hardcoded!)** | Bayar tagihan sewa/listrik/air | Tidak memanggil `calculateLazyStats` sebelum menaikkan mood. |
| **Ibadah Masjid (`masjid_pray`)** | `client/src/App.tsx:2057–2062` | **Tidak ada mutasi server!** Hanya bubble chat & toast client | Gratis | Belum memberi dampak mood/energi/stamina atau dicatat server. |

---

## 2. Semua Sumber Uang (Faucets) & Pengeluaran Uang (Sinks)

### 2.1 Sumber Uang Masuk (Faucets)
1. **Modal Awal Karakter** (`createCharacter.ts`): **Rp 100.000** tunai.
2. **Kerja Shift Reguler (`jobs.json`, `jobs.ts`)** — 10 profesi, potongan PPh 3% (`tax.json`), bonus rank hingga `1.45×–1.50×`, bonus kendaraan `+15%..+35%`:
   - `kasir_minimarket`: `basePay` Rp 28.000 | `25s` | `18` energi | **1.556 Rp/energi**
   - `pedagang_pasar`: `basePay` Rp 32.000 | `28s` | `22` energi | **1.455 Rp/energi**
   - `agen_properti`: `basePay` Rp 36.000 | `26s` | `16` energi | **2.250 Rp/energi**
   - `kurir`: `basePay` Rp 38.000 | `24s` | `26` energi | **1.462 Rp/energi** (+15%..+30% motor/box)
   - `buruh_pabrik`: `basePay` Rp 44.000 | `30s` | `30` energi | **1.467 Rp/energi** (paling melelahkan, rasio justru terendah!)
   - `ojek_online`: `basePay` Rp 46.000 | `24s` | `18` energi | **2.556 Rp/energi** (butuh SIM C + Motor)
   - `polisi`: `basePay` Rp 46.000 | `28s` | `22` energi | **2.091 Rp/energi**
   - `guru_honorer`: `basePay` Rp 48.000 | `30s` | `20` energi | **2.400 Rp/energi**
   - `sopir_angkot`: `basePay` Rp 58.000 | `28s` | `18` energi | **3.222 Rp/energi** (butuh SIM A + Angkot)
   - `sopir_logistik`: `basePay` Rp 68.000 | `30s` | `22` energi | **3.091 Rp/energi** (butuh SIM A + Pickup/Truk)
   > **Celah Kritis:** Tidak ada batas jumlah shift per hari game maupun cooldown antar shift, sehingga pemain aktif + `rest` gratis bisa mencetak uang puluhan/ratusan ribu per 10 menit nyata.
3. **Kerja Bisnis Warga (`jobs.ts`, `biz_*`)**: gaji sesuai post lowongan bisnis.
4. **Quest Harian (`quests.json`, `quests.ts`)**: Rp 14.000–20.000/quest, dibatasi `maxCompletedQuestsPerDay: 4` dan `maxDailyQuestMoneyCap: Rp 75.000`.
5. **Bunga Tabungan Bank (`bank.json`, `bank.ts`)**: `0.4%` (`0.004`) per hari game (claim maks akumulasi 30 hari).
6. **Penjualan Bisnis Warga (`business.ts`), Marketplace P2P (`marketplace.ts`), Balai Lelang (`auctions.ts`), Sewa/Jual Properti (`leases.ts`, `properties.ts`), Jual/Tukar-Tambah Kendaraan (`vehicles.ts`)**.
7. **Insentif Polisi & Penegakan Hukum (`law.json`, `law.ts`)**: reward tangkap pelaku Rp 18.000 + komisi tilang/denda 20%.
8. **Kriminalitas (`law.json`, `law.ts`)**: copet, curi toko/kendaraan, vandalisme (`rewardMin..rewardMax`), berisiko denda & penjara.
9. **Kerja Sosial Tahanan (`law.ts:1094`)**: **Rp 3.500** per `45s` (`-90s` masa tahanan, `-8` energi).

### 2.2 Pengeluaran Uang / Penyerap Likuiditas (Sinks)
1. **Konsumsi Harian (`buyFood.ts`, `createCharacter.ts`)**:
   - `air_mineral` Rp 4.000 (+45 haus, +10 energi), `es_teh` Rp 5.000 (+35 haus, +5 energi), `mie_rebus` Rp 10.000 (+35 lapar, +10 haus, +5 energi), `nasi_telur` Rp 12.000 (+45 lapar, +5 energi).
   - Produk NPC/Grosir/Toko (`products.json`).
2. **Hunian, Sewa, Utilitas & Pajak Properti (`housing.json`, `economy.json`, `bills.ts`)**:
   - Siklus tagihan `billCycleMs = 25.200.000 ms` (7 hari game), masa tenggang `billGraceMs = 7.200.000 ms` (2 hari game).
   - `prop_kos_kampung_5` (Kos starter): sewa awal Rp 15.000, lalu Rp 25.000/siklus; kos lain Rp 28.000–40.000/siklus; kontrakan/rumah Rp 75.000–520.000/siklus.
   - Utilitas (`housing.json` vs `economy.json` **duplikat!**): `electricityBase` Rp 15.000 (sedangkan `economy.json:15` menulis `electricityBillAmount: 25.000`!), `waterBase` Rp 9.000, `internetBase` Rp 12.000, `acSurcharge` Rp 5.000.
   - Pajak properti `0.4%` (`0.004`/siklus), pajak jual `2.5%`, pajak sewa `5%`, PPh gaji `3%`, PPN bisnis `2%`, PPh profit bisnis `8%`, pajak marketplace `4%`, biaya lelang `5%`.
   - Penampungan: Rp 2.000/malam.
3. **Kesehatan & Pingsan (`clinic.json`)**: Puskesmas Rp 10.000–35.000; Klinik Swasta Rp 28.000–75.000; Pingsan maks Rp 25.000.
4. **Pendidikan & Transportasi (`courses.json`, `trainSchedule.json`)**: Kursus Rp 20.000–30.000; Tiket kereta Rp 5.000–8.000.
5. **Kendaraan, BBM, Servis & Samsat (`vehicles.json`)**: SIM C Rp 18.000, SIM A Rp 32.000, Motor Bebek mulai Rp 120.000, BBM Rp 1.200/unit, administrasi STNK Rp 8.000, perbaikan Rp 850/poin, ganti oli Rp 12.000, tilang Rp 25.000–45.000.
6. **Perbankan (`bank.json`)**: buka rekening Rp 5.000, admin transfer Rp 1.500 + 0.5%, bunga KPR/pinjaman 6–12%, denda telat 15%.
7. **Bisnis, Tanah, Konstruksi, Furnitur, Keamanan & Asuransi, Denda/Jaminan Hukum**: izin usaha Rp 25.000–120.000, modal Rp 40.000–350.000, furnitur Rp 35.000–185.000, keamanan Rp 35.000–120.000, asuransi Rp 12.000–28.000, denda/jaminan hukum.

---

## 3. Semua Tempat Kode yang Menghitung / Memutuskan Target Interaksi

Saat ini logika target interaksi tersebar di **9 tempat** dan hanya mampu memilih **1 target tunggal** (`NearbyInteractTarget`), dengan rantai `if / else if` jarak 2D ke pusat bangunan/titik:

1. **`client/src/world3d/LocalPlayer.tsx` (baris 355–543)**:
   - Rantai `if / else if` kaku: `isJailed` → `ATM_LOCATIONS` (`<= 4.0m`) → `nearbyNpc` (`<= NPC_INTERACT_RADIUS_METERS`) → koordinat **hardcoded** `(-24.2, 8.6)` Samsat (`<= 4.1m`) → `spbu_cicalengka` (`<= 9.5m`) → `pos_kurir` (`<= 6.2m`) → koordinat **hardcoded** `(8, -40)` CikOjek (`<= 4.4m`) → koordinat **hardcoded** `(4, -44.2)` Halte Angkot (`<= 4.0m`) → `EMPERAN_SPOTS` (`<= 5.2m`) → `nearestProp` (`max(w,d)/2 + 4.8`) → `nearestPlot` (`max(w,d)/2 + 4.5`) → `findNearbyEnterableBuilding` (`BUILDING_DOOR_PROMPT_RADIUS = 3.2m`), plus auto-enter `BUILDING_ENTRANCE_RING_RADIUS = 1.65m` (baris 546–560).
   - **Masalah:** Radius besar (`+4.8m` dari pusat properti atau `9.5m` di SPBU) menyebabkan tombol muncul **sebelum menyentuh objek** atau **menembus dinding**. Urutan `if/else if` juga membuat objek di urutan bawah tertutup total meski pemain tepat berada di depannya (misal ATM atau NPC di dekat pintu bangunan memblokir pintu masuk!).
2. **`client/src/world3d/InteriorScene3D.tsx` (baris 237–262)**:
   - Rantai `if / else if` tunggal untuk interior hunian: `exitPos` (`<= 2.1m`) → `bathPos` (`<= 2.2m`) → `beds` (`<= 2.2m`) → `kitchens` (`<= 2.1m`). Tidak memperhitungkan dinding penyekat kamar mandi/kamar tidur.
3. **`client/src/world3d/BusinessInterior3D.tsx` (baris 171–218)**:
   - Rantai `if / else if` tunggal untuk interior bisnis: `exitSpot` (`<= 2.1m`) → `cashierSpot` (`<= 2.4m`) → `craftSpot` (`<= 2.3m`) → `shelfSpot` (`<= 2.4m`).
4. **`client/src/world3d/interiors/EnclosedInteriorScene3D.tsx` (baris 206–251)**:
   - Hanya memilih 1 `template.interactables` terdekat (`dist <= item.radius` sekitar `2.0–3.2m`) atau fallback `door` (`exitRadius`), tanpa memunculkan aksi lain bila beberapa loket/rak berdekatan dan tanpa uji raycast dinding/sekat dalam ruangan.
5. **`client/src/world3d/vehicles/ParkedVehicles3D.tsx` (baris 59–99)**:
   - Loop jarak 2D (`BOARD_RADIUS_METERS = 3.8m`) terpisah yang memanggil `onNearbyVehicleChange` dengan maksimal 1 kendaraan milik pemain.
6. **`client/src/world3d/vehicles/RemoteVehicles3D.tsx` (baris 347–401)**:
   - Loop jarak 2D (`PASSENGER_BOARD_RADIUS_METERS`) terpisah untuk kendaraan pemain lain yang punya kursi kosong, memanggil `onNearbyPassengerTargetChange`.
7. **`client/src/world3d/NpcCrowd.tsx` (baris 210–253) & `client/src/firebase/npcDeterminism.ts`**:
   - Memilih hanya 1 `nearestTalkableNpc` di Cicalengka setiap 0,35 detik (tidak mendukung 2 NPC yang berdiri berdampingan sekaligus; NPC zona tujuan di Rancaekek/Bandung/Nagreg bahkan belum terdaftar sebagai sensor interaktif).
8. **`client/src/App.tsx` (baris 2348–2366, 2720–2755, 3416–3453)**:
   - Melakukan override prioritas hardcoded (`nearbyVehicle` > `nearbyPassengerVehicle` > `nearbyTarget`), plus boolean jarak terpisah (`nearBank`, `nearAtm`, `nearKantorDesa`, `nearMortgageDesk`), dan hanya menampung 1 `nearbyTarget`.
9. **`client/src/ui/ActionButton.tsx`**:
   - Hanya merender **1 tombol utama** (+ 1 tombol tambahan hardcoded khusus `target.type === 'kontrakan'` untuk mandi). Belum mendukung daftar multi-aksi (maks N=3 + *"Lainnya (+k)"*), tombol keyboard `E`/`F`/`R` atau `1–3`, keterangan sub-label objek, ataupun status terkunci (misal jam tutup / butuh peran).
10. **Catatan Sinkronisasi dengan `client/src/world3d/interactions/registry.ts` & Validasi Server (`location.ts`)**:
   - `registry.ts` masih memakai `INTERACT_RADIUS_METERS = 9.5m` untuk gate modal/rute. Pada sistem baru, radius sensor sentuhan berada di client (`~0.8–1.8m` dari collider/ekstensi objek), sedangkan server tetap memvalidasi toleransi yang aman agar tidak false-negative karena latensi RTDB.

---

## 4. Daftar Lengkap Objek yang Harus Memiliki Sensor Interaksi

Total objek di dunia game yang wajib dimigrasi ke sistem `InteractionSensor`:

### 4.1 Dunia Luar — Zona Cicalengka (`cicalengka.layout.json`: 71 Lot + 2 Spot Kustom)

**A. Bangunan Publik Berinterior (28 Lot — Aksi: Masuk Bangunan + Aksi Pintu/Cepat jika relevan):**
1. **Transportasi & Publik:** `stasiun` (Stasiun Cicalengka), `loket_tiket` (Loket Tiket Stasiun), `masjid_reserved` (Masjid Agung Cicalengka), `penampungan` (Balai Penampungan Sosial), `bath_mck` (MCK Umum Alun-Alun).
2. **Kesehatan & Pendidikan:** `puskesmas` (Puskesmas Cicalengka), `klinik_swasta` (Klinik Sehat Pratama), `sekolah` (Balai Kursus & Sekolah Cicalengka).
3. **Pemerintahan, Hukum & Keuangan:** `bank` (Bank Priangan Cicalengka), `kantor_desa` (Kantor Desa Cicalengka), `polsek` (Polsek Cicalengka), `kantor_agen` (Kantor Agen Properti), `balai_lelang` (Balai Lelang Kota).
4. **Perdagangan & Industri:** `warung` (Warung Nasi Teh Neng), `toko_mebel` (Toko Mebel Jaya), `minimarket` (Minimarket Cicalengka), `pasar` (Pasar Baru Cicalengka), `pasar_grosir` (Pasar Grosir Induk), `pabrik_reserved` (Area Industri Cicalengka).
5. **Otomotif:** `dealer_motor_baru` (Dealer Motor Baru), `lapak_motor_bekas` (Lapak Motor Bekas), `showroom_mobil_baru` (Showroom Mobil Baru), `showroom_mobil_bekas` (Showroom Mobil Bekas), `bengkel_umum` (Bengkel Resmi Priangan).
6. **Kontrakan Publik Awal (5 Lot — multi-aksi: Masuk Interior / Istirahat / Mandi jika penyewa sah):** `kontrakan_1`, `kontrakan_2`, `kontrakan_3`, `kontrakan_4`, `kontrakan_5`.

**B. Properti Hunian & Bisnis Dinamis (21 Lot `prop_*` + properti hasil bangun kavling):**
- Apartemen/Kos/Rumah/Kontrakan/Ruko/Lapak Pasar (`prop_apt_raya_1`, `prop_apt_timur_2`, `prop_kos_stasiun_1..3`, `prop_kos_pasar_1`, `prop_kos_kampung_5`, `prop_lapak_pasar_1..3`, `prop_ruko_pasar_1..2`, `prop_rumah_griya_1..4`, `prop_kontrakan_kampung_1..5`).
- Multi-aksi kontekstual pada pintu: `Masuk Properti`, `Survei / Beli / Sewa`, atau jika ada bisnis aktif: `Masuk & Kelola Toko` / `Belanja Toko` / `Mulai Shift Bisnis`.

**C. Kavling Tanah & Proyek Konstruksi (7 Lot `plot_*`):**
- `plot_stasiun_1`, `plot_kampung_1..3`, `plot_pasar_1`, `plot_perumahan_1..3`.
- Aksi: `Info / Beli Kavling`, `Ajukan IMB / Bangun`, atau `Pantau / Klaim Proyek Konstruksi`.

**D. Objek Interaksi Eksterior-Saja & Titik Layanan Khusus (11 Titik):**
- **3 ATM Berdiri Sendiri:** `atm_stasiun`, `atm_alun`, `atm_pasar` (Aksi: Setor/Tarik/Transfer ATM).
- **2 Titik Kerja Transportasi / Kurir:** `pos_kurir` (Mulai Shift / Info Kurir), `pangkalan_ojek` `(8, -40)` (Mulai Shift / Info CikOjek), `terminal_angkot` `(4, -44.2)` (Mulai Trayek / Info Angkot).
- **2 Tempat Istirahat Emperan:** `emperan_stasiun`, `emperan_pasar` (Aksi: Tidur Darurat Emperan).
- **1 SPBU & Cas EV:** `spbu_cicalengka` (Aksi: Isi BBM / Cas EV).
- **1 Loket Samsat & SIM (sebelumnya hardcoded `(-24.2, 8.6)`):** `samsat_sim` (Aksi: Pajak STNK / Balik Nama / Ujian SIM C & A).
- *(Catatan: 6 lot murni dekoratif tanpa sensor: `prop_jpo_bridge`, `menara_bts`, `menara_air`, `sawah_timur`, `empang`, `balai_kota_reserved` — kecuali jika nanti difungsikan).*

### 4.2 Dunia Luar — Zona Tujuan (`DestinationZoneWorld.tsx`)
1. **Zona Rancaekek:** `station_rancaekek` (Masuk Stasiun Rancaekek / Tiket Kembali), `factory_rancaekek` (Masuk PT Tekstil Rancaekek / Shift Buruh Pabrik), NPC `Mandor Pabrik`.
2. **Zona Bandung:** `station_bandung` (Masuk Stasiun Bandung / Tiket Kembali), `school_bandung` (Masuk SDN Harapan Bandung / Shift Guru Honorer), NPC `Kepala Sekolah`.
3. **Zona Nagreg:** `station_nagreg` (Masuk Stasiun Nagreg / Tiket Kembali), NPC `Penjaga Gazebo`.

### 4.3 Aktor & Kendaraan Dinamis
1. **Seluruh NPC Deterministik (`NpcCrowd.tsx`):** `Bicara` / `Info & Quest` / `Dagang NPC` (masing-masing NPC punya sensor kapsul sendiri sehingga beberapa NPC berdekatan muncul bersamaan di panel aksi).
2. **Kendaraan Terparkir (`ParkedVehicles3D.tsx`):** `Naik Kendaraan` / `Buka Bagasi & Status` (sensor mengelilingi bounding box kendaraan nyata).
3. **Kendaraan Berpenumpang (`RemoteVehicles3D.tsx`):** `Numpang sebagai Penumpang` (jika ada kursi kosong).

### 4.4 Interior Tertutup (19 Template JSON + Hunian & Bisnis Dinamis)
1. **Interior Hunian (`InteriorScene3D.tsx` + template `hunian_kos`, `hunian_kontrakan`, `hunian_rumah`):**
   - Pintu Keluar (`Keluar Bangunan`), Tempat Tidur (`Tidur`), Kamar Mandi (`Mandi`), Dapur/Kulkas (`Masak / Makan Inventori`), Kursi/TV (`Relaksasi`).
2. **Interior Bisnis Warga (`BusinessInterior3D.tsx`):**
   - Pintu Keluar (`Keluar Toko`), Meja Kasir (`Kelola Bisnis` / `Bayar di Kasir` / `Mulai Shift`), Meja Produksi (`Buat Produk`), Rak Etalase (`Ambil/Beli Produk`).
3. **16 Template Bangunan Publik (`EnclosedInteriorScene3D.tsx`):**
   - `bank`: `teller_bank`, `meja_kpr_desk`, `atm_internal` + Pintu Keluar.
   - `bengkel`: `konter_bengkel` + Pintu Keluar.
   - `kantor_pemerintah`: `loket_utama`, `loket_kedua` + Pintu Keluar.
   - `kantor_polisi_dengan_sel`: `meja_piket_interaksi`, `panel_tahanan` + Pintu Keluar.
   - `kelas`: `meja_kursus` + Pintu Keluar.
   - `klinik`: `resepsionis` + Pintu Keluar.
   - `masjid`: `area_ibadah` + Pintu Keluar.
   - `mck`: `bilik_mandi` + Pintu Keluar.
   - `minimarket`: `meja_shift_kasir`, `rak_belanja_minimarket` + Pintu Keluar.
   - `pabrik`: `lini_produksi` + Pintu Keluar.
   - `pasar_lorong`: `loket_perdagangan` + Pintu Keluar.
   - `penampungan`: `tidur_penampungan` + Pintu Keluar.
   - `showroom`: `konter_dealer` + Pintu Keluar.
   - `stasiun_hall`: `loket_tiket` + Pintu Keluar.
   - `toko_kecil`: `konter_toko` + Pintu Keluar.
