# Indeks Desain Pekerjaan Nyata 3D (*Embodied Work*) — Cicalengka Life 3D

Dokumen di direktori `docs/jobs/` merinci desain **pekerjaan sungguhan di dunia 3D** (*Embodied Work*) yang telah selesai menggantikan modal mini-game lama untuk seluruh **16 pekerjaan resmi** dan pekerjaan bisnis warga (`workMode: "embodied"` pada `functions/src/config/jobs.json`).

---

## 1. Prinsip Arsitektur Bersama
1. **Lokasi & Alat Nyata**: Pemain berjalan/berkendara di dunia 3D, masuk ke interior atau area kerja, melakukan absen masuk (`clockIn`), mengambil/membawa objek fisik di tangan, dan mengoperasikan alat kerja yang menempel pada objeknya (layar kasir di meja kasir, timbangan di lapak, papan tulis di dinding, panel katup uap di mesin, radar di tangan polisi).
2. **Upah Berbasis Hasil Nyata (Anti-AFK)**:
   $$\text{Upah Shift} = \big(\text{Gaji Waktu Aktif} + \sum \text{Upah Satuan} + \text{Bonus Kualitas} - \text{Penalti Kesalahan}\big) \times \text{Pengali Rank} \times \text{Pengali Vitals/Lembur}$$
   - Diam di tempat kerja tanpa menghasilkan satuan selesai (`unitsDone === 0` atau melewati batas *idle* `idleTimeoutSec`) menghasilkan **Rp 0** untuk komponen waktu maupun satuan.
3. **Antrean Deterministik & Berbagi Ruangan**:
   - Semua pemain di tempat kerja yang sama memakai `seed = hash(workplaceId + gameDate + timeSlot)` sehingga urutan pelanggan/pesanan/paket/kasus identik di seluruh klien.
   - Dokumen `workplaces/{workplaceId}` menyimpan *pointer/claim ringan* (hanya diperbarui saat mengambil atau menyelesaikan satu unit kerja, bukan per frame) agar dua kasir atau dua buruh berbagi satu antrean tanpa melayani NPC atau unit yang sama secara ganda.
4. **Hemat Write & Server-Authoritative**:
   - Klien mengirim batch event kerja bermakna (`submitWorkEvents`) **hanya saat 1 satuan hasil selesai** (1 pelanggan, 1 paket terkirim, 1 unit kain, 1 sesi kelas, 1 kasus, 1 tur/closing properti).
   - Server memverifikasi jarak fisik pemain terhadap stasiun kerja, urutan aksi yang sah, durasi realistis antar-aksi (anti-bot), serta status `workSessions/{uid}`.

---

## 2. Daftar Dokumen Desain (7 Pekerjaan Inti)

| ID Pekerjaan | Dokumen Desain | Lokasi / Interior | Varian & Pekerjaan Turunan yang Menggunakan Runtime Sama |
|---|---|---|---|
| `kasir_minimarket` | [kasir_minimarket.md](./kasir_minimarket.md) *(Pilot)* | `minimarket` (`Cicalengka Mart`) | `kasir_dangdeur` (`ruko_dangdeur`), `barista_braga` (`koridor_braga`), `biz_*` ritel/warung (`kasir`) |
| `pedagang_pasar` | [pedagang_pasar.md](./pedagang_pasar.md) | `pasar` (`Pasar Sehat Cicalengka`) | `pemandu_wisata_nagreg` (`kios_oleh_oleh_nagreg`), `biz_*` (`jasa`/`bengkel` versi layanan lapak) |
| `kurir` | [kurir.md](./kurir.md) | `pos_kurir` + Peta Kota | Fondasi serah-terima fisik untuk `ojek_online`, `sopir_angkot`, dan `sopir_logistik` |
| `buruh_pabrik` | [buruh_pabrik.md](./buruh_pabrik.md) | `factory_rancaekek` (`PT Tekstil Rancaekek`) | `operator_gudang_rancaekek` (`gudang_ekspedisi_rancaekek`), `mekanik_nagreg` (`bengkel_nagreg`) |
| `guru_honorer` | [guru_honorer.md](./guru_honorer.md) | `school_bandung` (`SDN Harapan Bandung`) | `sekolah` (sesi ajar/balai kursus Cicalengka) |
| `polisi` | [polisi.md](./polisi.md) | `polsek` + Ruas Jalan Kota | Patroli gabungan & tugas piket Polsek |
| `agen_properti` | [agen_properti.md](./agen_properti.md) | `kantor_agen` + Lot Properti Kota | `staf_gedung_sate` (`gedung_sate` — fokus layanan arsip/perizinan tanpa tur lapangan) |

---

## 3. Peta Varian Ekspansi & Armada di `jobs.json`
Seluruh 9 pekerjaan tambahan di `jobs.json` akan bermigrasi menggunakan *runtime family* dari 7 pekerjaan inti di atas (ditandai lewat field `runtimeFamily` & `workplaceConfigId` di `jobs.json`):
- **Keluarga `kasir_toko`**: `kasir_minimarket`, `kasir_dangdeur` (rak & kasir ruko), `barista_braga` (mesin kopi/rak minuman + kasir kafe), serta `biz_*` toko/warung.
- **Keluarga `lapak_niaga`**: `pedagang_pasar`, `pemandu_wisata_nagreg` (sortir paket oleh-oleh/kopi Sunda + timbang kemasan + penjelasan harga wisata).
- **Keluarga `produksi_teknis`**: `buruh_pabrik`, `operator_gudang_rancaekek` (ambil peti -> cek manifest/kualitas -> angkut ke konveyor/palet muat), `mekanik_nagreg` (ambil perkakas/oli di `rak_perkakas` -> servis di `area_servis` -> uji rem/ban -> konter kasir).
- **Keluarga `administrasi_properti`**: `agen_properti`, `staf_gedung_sate` (verifikasi berkas di `rak_arsip_1`/`2` -> proses di `meja_pelayanan` & `meja_samsat_kpr` -> serahkan surat ke warga pemohon).
- **Keluarga `rute_armada`**: `kurir`, `ojek_online`, `sopir_angkot`, `sopir_logistik` — semuanya memakai sistem muat/bawa benda atau penumpang nyata ke kendaraan 3D lalu serah-terima di lokasi tujuan (menggantikan dialog pilihan ganda `routeInteractions`).
