# Arsitektur Sistem Interior Tertutup Bangunan Publik — Cicalengka Life 3D

Dokumen ini menjelaskan desain teknis, struktur data-driven, isolasi visual, kontrol akses server-authoritative, serta daftar bangunan yang dapat dimasuki dan objek dekorasi luar pada game **Cicalengka Life 3D**.

---

## 1. Tujuan & Prinsip Desain Utama

1. **Isolasi Dunia Luar Total (Zero Exterior Leak)**:
   - Ketika pemain memasuki salah satu bangunan (`buildingInteriorSession`), properti hunian (`interiorState`), atau bisnis pemain (`businessSession`), seluruh scene dunia luar (`CicalengkaWorld`, `DestinationZoneWorld`, gedung lain, jalan raya, kereta, kendaraan, NPC luar, awan, matahari/bulan, dan lampu jalan) **di-unmount sepenuhnya** di `GameCanvas.tsx`.
   - Ruangan interior dibangun tertutup rapat: lantai penuh, atap/plafon penuh, 4 dinding perimeter tanpa celah sudut, dan `FakeWindowBackdrop` untuk jendela kaca palsu (gradien waktu game siang/sore/malam + siluet pohon internal).
   - `DayNightCycle` menerima prop `interiorMode`, menurunkan intensitas cahaya matahari dunia luar (`castShadow` internal minimal) dan mengganti `<color attach="background" />` serta `<fog />` dengan warna dinding/plafon gelap netral sesuai palet `STYLE_GUIDE.md`.
   - `ThirdPersonCamera` menerima `interiorBounds` dari `InteriorColliderBuilder` (`clampCameraToInteriorBounds`) sehingga kamera tidak pernah menembus dinding atau naik melewati atap (`near = 0.12`, jarak zoom `2.4–7.2m`, pitch `0.18–0.85 rad`).

2. **Satu Sumber Koordinat (Single Source of Truth)**:
   - Koordinat bangunan & pintu masuk (`door.x`, `door.z`) pada zona `cicalengka` dibaca langsung dari `layoutHelpers.findLotPlacement(locationId)` (`cicalengka.layout.json`) dengan fallback ke `functions/src/config/interactionLocations.json` untuk objek statis dan zona lain (`rancaekek`, `bandung`, `nagreg`).
   - Tidak ada koordinat bangunan yang disalin manual di registry.

3. **Validasi Server-Authoritative**:
   - Cloud Functions `enterBuilding` dan `exitBuilding` (`functions/src/handlers/interiors.ts`) memverifikasi status pemain (tidak sedang naik kereta, tidak sedang tidur, tidak mengemudi kendaraan), zona aktif, radius pintu masuk (`interactRadiusMeters + 2.5m`), aturan akses (jam buka Penampungan Sosial dari `housing.json`, pembatasan tahanan di `polsek`), serta menyimpan `lastOutsidePosition` dan `currentInteriorId` pada dokumen karakter.
   - Selama di dalam interior, posisi real-time disinkronkan ke RTDB terpisah `/interiors/{roomId}/players/{uid}` dan kehadiran dunia luar disaring agar pemain di dalam gedung tidak muncul berjalan di tengah jalan kota (`inInteriorId`).

---

## 2. Daftar 18 Template Interior Data-Driven

Seluruh template berada di `client/src/world3d/interiors/templates/*.json` dan terdaftar di `client/src/world3d/interiors/templates/index.ts`.

| No | `templateId` | Deskripsi Tata Ruang & Props |
|---|---|---|
| 1 | `stasiun_hall` | Aula stasiun, meja loket tiket, papan jadwal kereta, bangku tunggu, mesin cetak tiket, area akses peron internal. |
| 2 | `klinik` | Meja resepsionis/pendaftaran, ruang periksa berpartisi, ranjang pasien, lemari obat, kursi tunggu. |
| 3 | `bank` | Meja teller bersekat kaca, mesin antrean, loket konsultasi KPR/pinjaman, ruang tunggu nasabah, mesin ATM internal, brankas dekoratif. |
| 4 | `kantor_pemerintah` | Ruang pelayanan terpadu, loket berkas/IMB/izin usaha/Samsat/agen properti, lemari arsip, kursi tunggu warga, bendera & papan pengumuman. |
| 5 | `kantor_polisi_dengan_sel` | Ruang piket polisi, meja laporan, papan buronan, serta zona sel tahanan berjeruji besi (`cellZone`) dengan kasur sel & toilet kecil. |
| 6 | `kelas` | Ruang kelas/balai kursus dengan papan tulis hijau, meja guru, deretan bangku & meja belajar, rak buku. |
| 7 | `penampungan` | Balai penampungan warga dengan deretan dipan/ranjang tidur berjajar, meja pengurus piket, loker penyimpanan sederhana. |
| 8 | `mck` | Ruang bilas & MCK umum dengan bilik kamar mandi bersekat, bak air/ember, keran wudhu/cuci, lantai keramik basah. |
| 9 | `masjid` | Ruang shalat utama berkarpet sajadah hijau, mihrab & mimbar, rak mukena/Al-Qur'an, tiang penyangga, area tempat duduk samping. |
| 10 | `toko_kecil` | Ruang toko/warung/toko mebel dengan etalase/display barang, meja kasir, rak stok belakang, area duduk/tunggu. |
| 11 | `minimarket` | Lorong rak snack & minuman sejajar, lemari pendingin (chiller), meja kasir depan lengkap mesin POS, area gudang kecil. |
| 12 | `pasar_lorong` | Lorong pasar/grosir/balai lelang dengan kios lapak berjejer kiri-kanan, meja timbangan, karung/peti barang, meja transaksi utama. |
| 13 | `showroom` | Ruang pamer dealer/showroom kendaraan berlantai mengkilap dengan podium display unit, meja sales & brosur kredit, ruang tunggu. |
| 14 | `bengkel` | Lantai servis kendaraan dengan area lift/pit servis, rak ban & oli, meja mekanik penuh perkakas, loket pembayaran servis. |
| 15 | `hunian_kos` | Template hunian kamar kos (terhubung ke sistem dekorasi `InteriorScene3D` & `InteriorKos` yang kini memiliki dinding depan penuh, plafon, dan `FakeWindowBackdrop`). |
| 16 | `hunian_kontrakan` | Template hunian kontrakan 1–5 (terhubung ke `InteriorKontrakan` dengan plafon tertutup & `FakeWindowBackdrop`, serta dapat dimasuki lewat sistem `enterBuilding`). |
| 17 | `hunian_rumah` | Template rumah tinggal/klaster (terhubung ke `InteriorScene3D` & `InteriorWarung`/`InteriorScene3D` berplafon tertutup). |
| 18 | `pabrik` | Lantai produksi industri dengan lini meja perakitan/konveyor, tumpukan palet & peti bahan, lemari kontrol mesin, kantor mandor shift. |

---

## 3. Daftar 34 Bangunan Publik & Hunian yang Dapat Dimasuki

Semua entri berasal dari `functions/src/config/interiors.json` dan dipetakan di `client/src/world3d/interiors/registry.ts`:

| Zone | ID Bangunan | Nama | Template | Aturan Akses |
|---|---|---|---|---|
| `cicalengka` | `stasiun` | Stasiun Cicalengka | `stasiun_hall` | `public` |
| `cicalengka` | `loket_tiket` | Loket & Ruang Tunggu Stasiun | `stasiun_hall` | `public` |
| `rancaekek` | `station_rancaekek` | Stasiun Rancaekek | `stasiun_hall` | `public` |
| `bandung` | `station_bandung` | Stasiun Bandung | `stasiun_hall` | `public` |
| `nagreg` | `station_nagreg` | Stasiun Nagreg | `stasiun_hall` | `public` |
| `cicalengka` | `puskesmas` | Puskesmas Cicalengka | `klinik` | `public` |
| `cicalengka` | `klinik_swasta` | Klinik Sehat Pratama | `klinik` | `public` |
| `cicalengka` | `bank` | Bank Priangan Cicalengka | `bank` | `public` |
| `cicalengka` | `kantor_desa` | Kantor Desa & Loket Samsat Cicalengka | `kantor_pemerintah` | `public` |
| `cicalengka` | `kantor_agen` | Kantor Agen Properti & KPR | `kantor_pemerintah` | `public` |
| `cicalengka` | `polsek` | Polsek Cicalengka | `kantor_polisi_dengan_sel` | `police_cell_restricted` |
| `cicalengka` | `sekolah` | Balai Kursus & Sekolah Cicalengka | `kelas` | `public` |
| `bandung` | `school_bandung` | SDN Harapan Bandung | `kelas` | `public` |
| `cicalengka` | `penampungan` | Balai Penampungan Warga | `penampungan` | `scheduled` (`19:00–07:00`) |
| `cicalengka` | `bath_mck` | MCK Umum Alun-Alun | `mck` | `public` |
| `cicalengka` | `warung` | Warung Nasi Teh Neng | `toko_kecil` | `public` |
| `cicalengka` | `toko_mebel` | Toko Mebel Jaya | `toko_kecil` | `public` |
| `cicalengka` | `minimarket` | Minimarket Cicalengka | `minimarket` | `public` |
| `cicalengka` | `pasar` | Pasar Baru Cicalengka | `pasar_lorong` | `public` |
| `cicalengka` | `pasar_grosir` | Pasar Grosir Induk | `pasar_lorong` | `public` |
| `cicalengka` | `balai_lelang` | Balai Lelang Kota | `pasar_lorong` | `public` |
| `cicalengka` | `dealer_motor_baru` | Dealer Motor Siliwangi Baru | `showroom` | `public` |
| `cicalengka` | `lapak_motor_bekas` | Lapak Motor Bekas Kang Ujang | `showroom` | `public` |
| `cicalengka` | `showroom_mobil_baru` | Showroom Mobil Priangan Baru | `showroom` | `public` |
| `cicalengka` | `showroom_mobil_bekas` | Showroom Mobil Bekas Jaya | `showroom` | `public` |
| `cicalengka` | `bengkel_umum` | Bengkel Resmi Priangan | `bengkel` | `public` |
| `cicalengka` | `kontrakan_1` | Kontrakan Pak Ujang | `hunian_kontrakan` | `public` |
| `cicalengka` | `kontrakan_2` | Kontrakan Teh Ani | `hunian_kontrakan` | `public` |
| `cicalengka` | `kontrakan_3` | Kontrakan Babakan 3 | `hunian_kontrakan` | `public` |
| `cicalengka` | `kontrakan_4` | Kontrakan Mang Dedi | `hunian_kontrakan` | `public` |
| `cicalengka` | `kontrakan_5` | Kontrakan Bu Haji | `hunian_kontrakan` | `public` |
| `cicalengka` | `pabrik_reserved` | Pabrik Tekstil Cicalengka Utara | `pabrik` | `public` |
| `rancaekek` | `factory_rancaekek` | PT Tekstil Rancaekek | `pabrik` | `public` |
| `cicalengka` | `masjid_reserved` | Masjid Agung Cicalengka | `masjid` | `public` |

Catatan: Properti milik/sewa pemain (`kos`, `rumah`, `ruko`, `kontrakan`) tetap menggunakan `InteriorScene3D` berbasis grid furnitur (`DecorationGrid3D` & `FurnitureModels3D`), dan bisnis ruko milik pemain tetap menggunakan `BusinessInterior3D`. Keduanya juga sudah ditingkatkan agar memiliki dinding penuh, plafon tertutup, `FakeWindowBackdrop`, dan batas kamera tertutup.

---

## 4. Objek Dekorasi & Layanan Luar Saja (`exteriorOnlyObjects`)

Objek berikut sengaja **tetap berada di dunia luar** dan tidak memerlukan ruang interior terpisah karena fungsi gameplay-nya menempel langsung pada jalan raya, kendaraan, atau fasilitas terbuka:

| ID | Nama | Alasan Desain |
|---|---|---|
| `pos_kurir` | Pos Kurir Cicalengka | Loket dispatch & muat paket outdoor langsung ke motor/pickup kurir tanpa perlu ruang tertutup terpisah. |
| `atm_stasiun` | ATM Stasiun Cicalengka | Anjungan tunai mandiri berdiri sendiri di trotoar stasiun untuk akses cepat. |
| `atm_alun` | ATM Alun-Alun Cicalengka | Anjungan tunai mandiri berdiri sendiri di tepi alun-alun. |
| `atm_pasar` | ATM Pasar Cicalengka | Anjungan tunai mandiri berdiri sendiri di area depan pasar. |
| `pangkalan_ojek` | Pangkalan CikOjek Stasiun | Pangkalan tunggu terbuka di pinggir jalan stasiun. |
| `terminal_angkot` | Terminal & Halte Stasiun | Halte pemberhentian terbuka untuk naik-turun angkutan. |
| `emperan_stasiun` | Emperan Teras Stasiun | Bangku emperan terbuka di teras luar stasiun. |
| `emperan_pasar` | Teras Emperan Pasar | Area emperan terbuka di depan ruko pasar. |
| `spbu_cicalengka` | SPBU & Stasiun Cas Cicalengka | Kanopi pengisian BBM & stasiun pengisian EV terbuka agar kendaraan dapat langsung masuk area pompa. |

---

## 5. Sinkronisasi Lokasi Modal & Proteksi Anti-Cheat

- Ketika pemain berada di dalam bangunan (`buildingInteriorSession`), `playerPosRef.current` menyimpan koordinat lokal ruangan `[−W/2..W/2, −D/2..D/2]`.
- Agar modal yang memvalidasi jarak dunia nyata (`TrainModal`, `BankModal`, `JobsModal`, `ClinicModal`, `FurnitureShopModal`, `VehicleDealerModal`, `LawJusticeModal`, `PoliceModal`, `LandConstructionModal`, `AgentDeveloperModal`, `MortgageSecurityModal`) tetap sinkron dengan server:
  - **Sisi Klien (`App.tsx`)**: Menghitung `effectiveWorldPos` menggunakan `buildingInteriorSession.building.entrance` selama di dalam interior, serta memperluas `useLocationGate` melalui `BUILDING_ALLOWED_MENUS` dan `isMenuAllowedInsideBuilding`.
  - **Sisi Server (`functions/src/handlers/*`)**: `getPlayerWorldPos` membaca RTDB `/players/{uid}` atau `charData.lastPosition` yang tetap tertahan di pintu masuk luar bangunan selama pemain berada di interior (karena `syncTransform` interior hanya menulis ke `/interiors/{roomId}/players/{uid}`).
- **Instancing Kapasitas Ruangan**: Jika sebuah bangunan penuh (`maxCapacity`, default `16`), backend secara otomatis mengalokasikan instance ruangan berikutnya (`<buildingId>__i2`, `__i3`, dst.) melalui `parseBaseBuildingId`.
- **Tahanan Polsek**: Pemain dengan `sentence.active === true` dipaksa muncul di zona sel `kantor_polisi_dengan_sel` (`cellZone`), tidak bisa memasuki bangunan lain, dan dilarang keluar dari `polsek` sampai masa tahanan selesai atau jaminan dibayar.
