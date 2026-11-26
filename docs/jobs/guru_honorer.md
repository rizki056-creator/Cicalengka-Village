# Desain Pekerjaan Nyata 3D: `guru_honorer`

## 1. Identitas & Konfigurasi (`jobs.json` & `interiors.json`)
- **Job ID**: `guru_honorer`
- **Pemberi Kerja / Gedung**: `SDN Harapan Bandung` — `buildingId: "school_bandung"`, `templateId: "kelas"` (11m × 8.5m, zona `bandung`)
- **Syarat Masuk**: `komunikasi >= 12`, `hitung >= 10`
- **Tarif Dasar Config**: `basePay: 29000`, `energyCost: 20`, `hygieneCost: 6`, `skillGain: { komunikasi: 3, hitung: 2 }`
- **Jam Kerja & Istirahat**: Jam Sekolah Utama (`07:00–13:30 WIB`), Kelas Tambahan Siang (`13:30–16:30 WIB`). Jatah istirahat 1× di dekat `meja_guru` saat jam istirahat bel berbunyi.
- **Varian yang Memakai Runtime Sama**: `sekolah` (sesi mengajar di Balai Kursus & Sekolah Cicalengka).

---

## 2. Stasiun Kerja, Prop 3D, & Sensor Multi-Aksi (`kelas.json`)
| Stasiun / Prop ID | Posisi Template | Visual 3D & Alat Menempel | Aksi Kontekstual |
|---|---|---|---|
| **Meja Guru (`meja_guru`)** | `(1.8, -2.7)` | Buku daftar hadir, tumpukan LKS/buku tugas murid, stempel nilai, lonceng kelas | `Absen Masuk Mengajar`, `Ambil Tumpukan Buku Tugas`, `Koreksi Tugas di Meja Guru`, `Tutup Kelas & Slip` |
| **Papan Tulis (`papan_tulis`)** | `(0, -4.08)` | Papan tulis hijau dengan kapur & bagian materi yang bisa ditulis/dirapikan langsung di dinding kelas | `Tulis Materi Pelajaran`, `Jelaskan ke Kelas`, `Bersihkan Papan Tulis` |
| **Rak Buku (`rak_buku_kelas`)** | `(-4.5, -3.4)` | Rak modul ajar & alat peraga (globe/peta/kartu hitung) | `Ambil Modul & Alat Peraga` *(Carry System)* |
| **5 Meja Murid (`meja_murid_1..5`)** | Tersebar di tengah kelas (`z: -0.5` & `1.3`) | 5 murid duduk dengan ekspresi & status jelas (angkat tangan, mengantuk, bingung, menulis) + buku terbuka di meja | `Jawab Pertanyaan Murid`, `Tegur/Bangunkan Murid`, `Bagikan/Kumpulkan Buku Tugas` |

---

## 3. Alur Kerja Nyata di Dunia 3D (Core Loop)
Mengubah kuis 2D `GuruInteractiveGame` menjadi siklus mengajar kelas sungguhan dalam 3D:
1. **Persiapan Kelas (`clockIn`)**:
   - Pemain masuk ruang kelas `school_bandung`, berjalan ke `meja_guru` untuk absen masuk, lalu berjalan ke `rak_buku_kelas` mengambil modul ajar hari itu (mis. Matematika Dasar, Bahasa Sunda/Indonesia, IPS Priangan).
2. **Menulis Materi di Papan Tulis**:
   - Pemain berjalan ke depan `papan_tulis`, menaruh modul, dan menuliskan/melengkapi ringkasan materi di papan tulis yang menempel langsung di dinding (menghadap ke arah murid).
3. **Mengajar Aktif & Berkeliling Antar Meja Murid**:
   - Setelah materi ditulis, murid mulai mengerjakan latihan di mejanya masing-masing (`meja_murid_1..5`).
   - Pemain berjalan menyusuri lorong di antara bangku murid:
     - **Murid Angkat Tangan**: Membutuhkan penjelasan/bantuan soal — pemain mendekati mejanya dan memilih penjelasan yang tepat sesuai materi di papan tulis.
     - **Murid Mengantuk / Mengobrol**: Ikon tanda seru redup muncul; pemain mendekat untuk menegur dengan sopan atau memberi pertanyaan ringan agar fokus kelas pulih.
4. **Mengumpulkan & Mengoreksi Buku Tugas**:
   - Saat sesi latihan selesai, pemain berkeliling mengambil tumpukan buku dari meja murid (membawa tumpukan buku di tangan kembali ke `meja_guru`), lalu di `meja_guru` memberi stempel penilaian (`Sesuai / Perlu Revisi`) pada 3–4 lembar tugas nyata.
5. **Tutup Kelas**: Setelah menyelesaikan 1–2 sesi mata pelajaran, pemain menuju `meja_guru` untuk menandatangani agenda kelas & mengambil slip gaji.

---

## 4. NPC Terkait & Antrean Bersama Multipemain
- **Atasan / Rekan**: **Ibu Dewi (Kepala Sekolah)** sesekali masuk dekat pintu meninjau suasana kelas dan mencatat disiplin guru.
- **Mesin Status NPC Murid (5 Murid Deterministik per Slot Waktu)**:
  - `LISTENING` -> `DOING_EXERCISE` -> (`RAISING_HAND` | `SLEEPY` | `CHATTING`) -> `HANDING_IN_BOOK`.
- **Koordinasi Antarpemain**:
  - Kelas dibentuk dari `seed = hash("school_bandung:" + gameDate + ":" + timeSlot)`.
  - Jika ada 2 guru honorer di ruangan yang sama (guru utama & guru pendamping), satu guru bisa menuliskan materi & menjawab murid barisan kiri, sementara guru kedua membimbing barisan kanan serta membantu mengoreksi tumpukan LKS di `meja_guru` (klaim status murid & buku tersinkron di `workplaces/school_bandung`).

---

## 5. Progresi Jenjang
| Rank | Judul | Syarat | Tugas & Otoritas Baru |
|---|---|---|---|
| 0 | **Guru Bantu** (`1.0x`) | 0 dtk | Mengawasi 3 meja aktif, materi dasar (membaca/berhitung), koreksi lembar sederhana. |
| 1 | **Guru Tetap** (`1.25x`) | 360 dtk | Mengajar penuh 5 meja murid sekaligus, memakai **alat peraga dari rak** (+bonus pemahaman), serta menangani murid yang bermasalah tanpa membuat kelas gaduh. |
| 2 | **Wakil Kepala Sekolah** (`1.5x`) | 1000 dtk | Terbuka **evaluasi ujian akhir & bimbingan khusus murid tertinggal** + insentif kualitas kelas tinggi (+10% bila rata-rata fokus kelas >= 85%). |

---

## 6. Kejadian Tak Terduga & Kegagalan Wajar
- **Kejadian Tak Terduga**:
  1. *Kapur Habis / Papan Kotor*: Harus ambil kapur/penghapus di `meja_guru` sebelum bisa menulis materi baru.
  2. *Dua Murid Ribut di Barisan Belakang*: Menurunkan fokus seluruh kelas hingga guru menghampiri meja tersebut untuk melerai.
  3. *Kunjungan Kepala Sekolah*: Jika papan tulis sudah terisi materi & kelas tertib saat Ibu Dewi meninjau, dapat bonus penilaian mengajar.
- **Kegagalan Wajar**:
  - Terlambat merespons murid mengantuk/bertanya -> nilai pemahaman kelas berkurang (gaji bonus kualitas turun, tidak langsung memecat).
  - Salah koreksi buku murid (memberi label benar pada jawaban keliru) -> poin akurasi guru berkurang pada rekap shift.

---

## 7. Event Server, Anti-Cheat/AFK, & Formula Upah
- **Batch Event**: `teach_board_lesson`, `assist_student_desk` (`{ deskId, studentState, actionTaken, matchOk }`), `grade_student_books` (`{ gradedCount, correctGrades, classFocusAvg, durationMs }`).
- **Validasi Server**:
  - Cek urutan sah (tidak bisa mengoreksi buku sebelum menulis materi papan tulis & membimbing minimal 2 meja murid).
  - Cek pergerakan fisik pemain antar koordinat papan tulis, meja murid, dan meja guru (`>= 10s` per sesi ajar lengkap).
- **Formula Upah Config**:
  - `activeMinutePay`: **Rp 2.300 / menit aktif**
  - `unitPay.teachSession`: **Rp 6.500 / sesi pelajaran selesai (papan + bimbing meja)**
  - `unitPay.gradedBook`: **Rp 1.600 / buku murid dikoreksi tepat**
  - `qualityBonusMax`: **+Rp 4.000** (fokus kelas tinggi & 0 salah koreksi)
  - `errorPenalty`: **-Rp 1.200 / salah koreksi atau kelas gaduh tak ditangani**
  - Estimasi rata-rata shift (~3 menit): ~Rp 27.000 – Rp 33.500 (sejajar `basePay: 29.000`).

---

## 8. Kenyamanan Mobile
- Saat mendekati meja murid yang mengangkat tangan atau mengantuk, muncul maksimal 2–3 tombol respon pedagogis singkat (bukan mengetik teks panjang atau kuis cepat).
- Jalur di antara `meja_murid_1..5` memiliki ruang gerak cukup (`>= 1.0m`) agar avatar mudah berjalan dengan joystick sentuh.
