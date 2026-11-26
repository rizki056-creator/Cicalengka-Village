# Konstitusi Ekonomi & Aturan Status Vital — Cicalengka Life 3D

Dokumen ini adalah aturan resmi ("konstitusi ekonomi") untuk seluruh angka konfigurasi, modul status vital terpusat, simulasi otomatis (`tools/economy-sim.ts`), dan penyeimbangan fitur Fase 1–6 di **Cicalengka Life 3D**.

Seluruh parameter numerik konstitusi ini disimpan secara terpusat di:
- **`functions/src/config/balance.json`** *(sumber kebenaran tunggal untuk target kehidupan, kurva antar-status, batas anti-farming, migrasi, dan konfigurasi sensor interaksi; juga disinkronkan ke dokumen Firestore `config/balance`)*.

---

## 1. Konvensi Skala Waktu Game

Seluruh sistem waktu mengacu pada `balance.json -> timeScale`:
- `gameDayDurationMs = 3.600.000 ms` (**1 hari game = 60 menit nyata**).
- `gameHoursPerDay = 24` (**1 jam game = 2,5 menit nyata = 150 detik nyata**).
- Profil harian baku untuk perhitungan kalibrasi:
  - **Jam bangun (`awakeGameHoursPerDay`)**: **16 jam game** (`40 menit nyata`).
  - **Jam tidur (`sleepGameHoursPerDay`)**: **8 jam game** (`20 menit nyata` di clock in-game via lompat waktu tidur personal 8 jam game tanpa mengubah jam global).

> **Aturan Satuan Laju Penurunan:**
> Semua perhitungan laju wajib konsisten antara unit **per jam game** dan **per hari game (24 jam game / 1 jam nyata)**. Tidak boleh ada perbedaan interpretasi antara `stats.ts` (server), `gameTime.ts` (client), `sleep.ts`, dan `economy.json`.

---

## 2. Prinsip Desain (8 Hukum Ekonomi)

Setiap perubahan di `economy.json`, `jobs.json`, `housing.json`, `products.json`, `vehicles.json`, `clinic.json`, `courses.json`, `quests.json`, maupun `createCharacter.ts` **WAJIB** lulus pemeriksaan otomatis oleh `npm run economy:check`:

1. **Pekerja Rajin Bisa Hidup Layak**
   - Gaji bersih dari kapasitas kerja harian realistis (`targetShiftsPerGameDay = 2..3` shift/hari game) harus mampu menutup **Biaya Hidup Dasar Harian (BHD)** dengan sisa tabungan bersih **`15%–35%`** (`minSavingsMarginRatio = 0.15`).
2. **Pemalas Tidak Bisa Kaya (Tetapi Tidak Mati Permanen)**
   - Pemain yang tidak bekerja akan kehabisan modal awal dalam beberapa hari game (`<= lazyPlayerBankruptcyMaxGameDays = 10` hari game).
   - Game tidak memiliki *permadeath*: pemain miskin selalu punya jalur pemulihan (bantuan awal kos murah `prop_kos_kampung_5` Rp 15.000, penampungan sosial, kerja gotong royong/quest, dan evakuasi pingsan aman).
3. **Keadilan Rasio Gaji per Energi Antar Pekerjaan**
   - Pekerjaan lebih berat dan lebih lama menghasilkan total bayaran lebih besar, tetapi selisih rasio gaji bersih per poin energi (`effectiveNetPay / energyCost`) antar seluruh profesi reguler dibatasi maksimal **`1.6x`** (`maxPayPerEnergyRatioSpread = 1.6`).
   - Pekerjaan fisik berat tidak boleh menjadi profesi dengan imbalan per energi terburuk. Pekerjaan berpersyaratan skill/SIM/kendaraan boleh mendapat premi terukur setelah dikurangi biaya operasional (BBM & aus kendaraan).
4. **Tidak Ada Pemulihan Gratis Tak Terbatas**
   - Semua pemulihan vital (makan, minum, tidur, mandi, hiburan, istirahat) memiliki biaya nyata (Rupiah, cooldown, batas harian, atau kepemilikan/sewa hunian).
   - Istirahat gratis (`rest`) dan mandi umum (`takeBath`) tidak boleh menjadi sumber energi/mood tak terbatas untuk spamming shift.
5. **Penurunan Status Bertahap & Pingsan Non-Destruktif**
   - Setiap status memiliki ambang peringatan bertahap (**Kuning → Oranye → Merah**) sebelum penalti jatuh, menggunakan kurva kontinu (bukan sakelar mendadak).
   - Jika `health <= 0`, pemain pingsan (`applyFaintingOutcome`), dievakuasi ke Puskesmas/rumah dengan biaya maksimal Rp 25.000 (dibatasi saldo), dan bangkit dengan status minimum (`reviveStats`) yang tidak menguntungkan dibanding hidup normal (mencegah *exploit* sengaja pingsan saat saldo Rp 0).
6. **Anti-Farming & Batas Laju Pemasukan**
   - Setiap *faucet* uang memiliki batas laju eksplisit (`antiFarming` di `balance.json`):
     - `maxShiftsPerGameDay = 4` (batas produktif normal `softCapShiftsPerGameDay = 3`; shift ke-4 terkena *diminishing returns* `overtimePayMultiplierAfterSoftCap = 0.65`).
     - `shiftCooldownSec = 45` detik nyata antar shift, plus durasi minimal shift server-authoritative (`minJobShiftDurationSec >= 24` detik).
     - Quest dibatasi `maxCompletedQuestsPerGameDay = 4` dan `maxDailyQuestMoneyCap = Rp 75.000`.
     - Farmer/eksploit (spam shift minimum + rest gratis / beli-jual instan) tidak boleh lebih kaya daripada pekerja rajin yang mengikuti ritme hidup normal.
7. **Pengendalian Uang Beredar (*Faucet vs Sink*)**
   - Pemasukan utama (*faucets*: gaji, quest, bunga bank, komisi penegakan hukum, penjualan NPC bisnis) diimbangi *sinks* terukur (konsumsi pangan, sewa+utilitas, pajak PPh/PPN/PBB/balik nama, BBM/servis/STNK, klinik, kursus, denda).
8. **Daya Tahan Pemain Baru**
   - Modal awal (`Rp 100.000`) harus cukup untuk bertahan minimal **`3` hari game** (`minNewPlayerSurvivalGameDays = 3`) sambil mencari pekerjaan pertama dan mengeklaim opsi kos pemula.

---

## 3. Matriks Kebijakan Status Vital (Satu Pintu `vitals.ts`)

Seluruh mutasi status vital (server `functions/src/helpers/vitals.ts` maupun prediksi UI client) wajib memakai parameter dari `balance.json -> vitalsPolicy`:

### 3.1 Ambang Peringatan UI (`warningThresholds`)
| Status | Kuning (Waspada) | Oranye (Rawan / Mulai Penalti) | Merah (Kritis) |
|---|---|---|---|
| `hunger` (Lapar) | `< 45` | `< 30` | `< 15` |
| `thirst` (Haus) | `< 45` | `< 30` | `< 15` |
| `energy` (Energi) | `< 45` | `< 25` | `< 15` |
| `hygiene` (Kebersihan) | `< 45` | `< 30` | `< 15` |
| `mood` (Suasana Hati) | `< 45` | `< 25` | `< 15` |
| `health` (Kesehatan) | `< 55` | `< 35` | `< 20` |

### 3.2 Matriks Saling Pengaruh (Kurva Kontinu)
Misalkan $t(x, a, b) = \operatorname{clamp}\left(\frac{a - x}{a - b}, 0, 1\right)$ adalah faktor keparahan bertahap saat nilai status $x$ turun dari ambang awal $a$ ke batas $b$:

1. **Lapar & Haus → Kesehatan, Mood, Energi**
   - Saat `hunger < 35` atau `thirst < 35`, pengali penurunan mood naik bertahap dari `1.0×` hingga **`2.0×`** (`moodDecayCurveMaxMultiplier`) saat mendekati `0`.
   - Saat `hunger <= 0` atau `thirst <= 0`:
     - Energi turun lebih cepat **`1.5×`** (`starvationEnergyDecayMultiplier`).
     - Kesehatan turun **`2.0 / jam game`** (`starvationHealthDecayPerGameHour`), dikalikan `homelessHealthDecayMultiplier` jika tunawisma.
2. **Energi Rendah (`energy < 25`) → Gaji, Gerak, Risiko Pingsan**
   - Untuk $t = t(\text{energy}, 25, 0)$:
     - Penalti gaji shift bertahap hingga **`-35%`** (`maxLowEnergyPayPenalty = 0.35`).
     - Perlambatan gerak 3D bertahap hingga **`-30%`** (`maxLowEnergySpeedPenalty = 0.30`).
     - Saat `energy <= 0`, kesehatan ikut tergerus laju kritis (mendorong tidur/makan sebelum pingsan).
3. **Kebersihan Rendah (`hygiene < 25` / `< 20`) → Mood, Kesehatan, Reputasi & Gaji**
   - Untuk $t = t(\text{hygiene}, 25, 0)$:
     - Penalti gaji/layanan bertahap hingga **`-15%`** (`maxLowHygienePayPenalty = 0.15`).
     - NPC & pelanggan bereaksi negatif; jika bekerja shift dalam kondisi `hygiene < 25`, reputasi turun **`-1`** (`lowHygieneRepDeltaOnShift`).
   - Saat `hygiene < 20` (`dirtyHealthThreshold`), kesehatan turun bertahap hingga **`0.9 / jam game`** (`dirtyHealthDecayPerGameHour`) saat mendekati `0`.
4. **Mood Rendah (`< 25`) & Tinggi (`> 75`) → Produktivitas**
   - Mood rendah ($t = t(\text{mood}, 25, 0)$): bonus performa hilang dan gaji shift berkurang bertahap hingga **`-15%`** (`maxLowMoodPayPenalty = 0.15`), serta tingkat kesulitan mini-game tidak diberi keringanan.
   - Mood tinggi ($u = \operatorname{clamp}((\text{mood} - 75) / 25, 0, 1)$): bonus produktivitas kecil terbatas hingga **`+8%`** (`maxHighMoodPayBonus = 0.08`).
5. **Kesehatan Rendah → Gerbang Kerja (*Work Gates*)**
   - `health < 35` (`heavyWorkMinHealth`): dilarang memulai shift pekerjaan berat (`buruh_pabrik`, `kurir`, `sopir_logistik`, `polisi`); wajib berobat atau beristirahat.
   - `health < 20` (`anyWorkMinHealth`): dilarang memulai shift kerja apa pun; wajib berobat ke Puskesmas/Klinik atau tidur memulihkan diri.
6. **Batas Pemulihan Mood Harian (`dailyMoodCaps`)**
   - Sumber pemulihan mood dibatasi per hari game agar tidak bisa dieksploitasi:
     - Makan/minum: `+4`/aksi, maks **`+12/hari`**.
     - Mandi: `+8`/aksi, maks **`+12/hari`**.
     - Tidur di rumah/kos: `+18`/aksi, maks **`+24/hari`**.
     - Istirahat: `+4`/aksi, maks **`+8/hari`**.
     - Sosial/Masjid: `+6`/aksi, maks **`+12/hari`**.
     - Hiburan rumah (TV/kursi): `+8`/aksi, maks **`+14/hari`**.
7. **Aturan Tidur Personal (Lompat 8 Jam Game)**
   - Tidur memajukan kondisi tubuh sebesar **`8 jam game`** per pemain tanpa menggeser jam global dunia.
   - Energi pulih sesuai kualitas lokasi: **Rumah/Kos > Penampungan > Emperan**.
   - Penurunan lapar, haus, kebersihan, dan mood selama 8 jam tidur dihitung **tepat satu kali** menggunakan `sleepDecayMultipliers` — dilarang menghitung ulang lewat sistem *lazy* untuk rentang tidur yang sudah diselesaikan.

---

## 4. Rumus Penyetelan Angka & Target Kalibrasi

### 4.1 Rumus Biaya Hidup Dasar Harian (BHD)
$$\text{BHD} = C_{\text{makan}} + C_{\text{minum}} + \frac{R_{\text{kos\_murah}} + U_{\text{listrik}} + U_{\text{air}}}{D_{\text{siklus}}} + C_{\text{kebersihan}}$$

Dengan komponen terambil langsung dari file konfigurasi:
- $C_{\text{makan}}$: biaya termurah namun realistis untuk menutup penurunan lapar 1 hari game (kombinasi menu `nasi_telur` / `mie_rebus` sesuai `targetMealsPerGameDay = 2..3`).
- $C_{\text{minum}}$: biaya menutup penurunan haus 1 hari game (`air_mineral` / `es_teh` sesuai `targetDrinksPerGameDay = 3..4`).
- $R_{\text{kos\_murah}}$: sewa per siklus (`billCycleGameDays = 7`) dari kos termurah (`prop_kos_kampung_5` di `initialProperties.json`).
- $U_{\text{listrik}} + U_{\text{air}}$: biaya utilitas dasar per siklus dari `housing.json`.
- $C_{\text{kebersihan}}$: biaya mandi harian (`1× publicBathFee` jika mandi di MCK umum atau tercakup utilitas air di kos).

### 4.2 Rumus Kapasitas Kerja Harian
$$\text{AnggaranEnergiHarian} = E_{\text{tidur\_kos}} - E_{\text{penurunan\_bangun\_16j}}$$
$$\text{KapasitasShift} = \min\left(\text{softCapShiftsPerGameDay},\ \left\lfloor \frac{\text{AnggaranEnergiHarian}}{\text{energyCost}_{\text{rata2}}} \right\rfloor\right)$$

Syarat wajib untuk setiap pekerjaan $j$:
$$\text{KapasitasShift}(j) \times \text{GajiBersih}(j) \ge \text{BHD} \times (1 + \text{minSavingsMarginRatio})$$

Untuk pekerjaan entry-level (tanpa skill/SIM), pendapatan harian tidak boleh melampaui `BHD × maxEntryIncomeToBhdRatio (1.65)` agar progresi menuju kendaraan dan bisnis tetap bermakna.

### 4.3 Target Waktu Balik Modal (*Payback Period*)
Dihitung dari tabungan bersih harian rata-rata pekerja rajin ($\text{GajiHarianBersih} - \text{BHD}$):
- **Sewa Kos Murah (`prop_kos_kampung_5`)**: **`0,5 – 2` hari game kerja**.
- **Motor Pemula + SIM C (`motor_tua` / `motor_bebek` + biaya SIM C)**: **`7 – 10` hari game kerja**.
- **Usaha Kecil (`lapak_pasar` atau `warung`: izin + modal awal + sewa ruko/lapak)**: **`14 – 28` hari game kerja**.

---

## 5. Kebijakan Migrasi Pemain Lama (`migration`)

Saat perubahan laju penurunan atau batas baru diaktifkan:
1. Pembaruan laju **tidak pernah** menghapus saldo, properti, kendaraan, skill, atau inventori pemain lama.
2. Perhitungan *lazy decay* saat pemain lama login kembali dibatasi maksimal **`clampOfflineElapsedMaxRealHours = 24` jam nyata** (mencegah lonjakan penalti bertumpuk akibat perubahan satuan/laju).
3. Jika `protectLegacyPlayersFromRetroactiveFaint = true`, pemain yang terakhir aktif sebelum `effectivePolicyVersion` baru akan dievaluasi dengan perlindungan satu kali agar tidak langsung pingsan saat baru masuk akibat penyesuaian config.

---

## 6. Kebijakan Konfigurasi Sensor Interaksi (`interaction`)

Seluruh angka sistem tombol aksi multi-objek juga dikendalikan melalui `balance.json -> interaction`:
- `sensorMarginMeters = 0.4` m margin kontak fisik di tepi objek/pintu/loket.
- `verticalOverlapMarginMeters = 0.5` m syarat irisan sumbu Y (mencegah pemicuan dari lantai berbeda atau bawah JPO).
- `exitHysteresisSec = 0.25` detik dan `exitHysteresisMeters = 0.3` m agar tombol tidak berkedip di tepi sensor.
- `maxVisibleButtons = 3` tombol tampil sekaligus (selebihnya masuk tombol *"Lainnya (+k)"*), dengan ikatan tombol `["E", "F", "R"]` untuk desktop.
- `requireLineOfSight = true` dan `defaultFacingAngleDeg = 115°` untuk objek searah (ATM, loket, pintu).
- `serverDistanceToleranceMeters = 2.2` m agar validasi server (`location.ts`) selaras dengan tepi sensor tanpa *false negative* latensi.
