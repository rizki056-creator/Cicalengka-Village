# Status Aset 3D, UI & Optimasi Performa — Cicalengka Life 3D

Dokumen ini mencatat seluruh status implementasi aset hibrida (komponen prosedural R3F + dukungan `.glb` override otomatis), optimasi performa (`InstancedMesh`, LOD berbasis jarak, material palet bersama), dan preset kualitas grafis (`low`, `medium`, `high`).

---

## 1. Arsitektur Hybrid Prosedural + GLB Override

- **Manifest Tunggal**: `client/src/assets/manifest.json` (`41` entri lintas Batch 1–6) dengan tipe TypeScript di `client/src/assets/assetManifest.ts`.
- **Loader Terpusat**: `client/src/world3d/assets/AssetModelLoader.tsx` memeriksa `/public/models/{assetId}.glb` saat runtime, memvalidasi header biner `glTF` agar fallback HTML SPA tidak ter-parse, lalu melakukan normalisasi skala dan pivot `bottom-center` (`y = 0`) otomatis mengikuti `footprint` di manifest. Jika `.glb` tidak tersedia, renderer langsung memakai komponen prosedural R3F tanpa error 404.
- **Material Palet Bersama**: `client/src/world3d/assets/paletteMaterials.ts` menjaga draw-call tetap rendah dengan mendaur ulang instans `THREE.MeshStandardMaterial` untuk warna dinding, atap terakota, aspal, kayu, kaca siang/malam, dan aksen pencahayaan.
- **Galeri Inspeksi Visual**: Rute `/dev/asset-gallery` (`client/src/ui/AssetGalleryPage.tsx`) menampilkan viewport 3D interaktif (`OrbitControls` + `RoomEnvironment` + toggle Siang/Malam & kualitas grafis) berdampingan dengan gambar referensi sumber kebenaran di `/assets/aistudio/`.

---

## 2. Daftar Lengkap Aset Manifest (41 Entri, Batch 1–6)

| Batch | ID Manifest | Nama Aset | Tipe | Komponen Prosedural | GLB Override Path | Budget Poligon | LOD (High / Med / Cull) |
|---:|---|---|---|---|---|---:|---|
| 1 | `world_kota_overview` | Peta & Diorama Kota Cicalengka | Dunia | `client/src/world3d/CicalengkaWorld.tsx` | — | 6000 | 90 / 160 / 240 m |
| 1 | `building_station` | Stasiun Kereta Kolonial Cicalengka | Bangunan | `BuildingStation.tsx` | `/models/building_station.glb` | 2200 | 55 / 110 / 200 m |
| 1 | `prop_rail_track` | Rel Kereta Ganda, Balas & Perlintasan | Prop | `PropRailTrack.tsx` | `/models/prop_rail_track.glb` | 800 | 60 / 120 / 210 m |
| 1 | `prop_jpo_bridge` | Jembatan Penyeberangan Orang (JPO) | Prop | `PropJpoBridge.tsx` | `/models/prop_jpo_bridge.glb` | 750 | 50 / 100 / 180 m |
| 1 | `prop_trees_environment` | Pohon Kampung, Beringin, Pisang, Palem & Sawah | Prop | `PropEnvironment.tsx` | `/models/prop_trees_environment.glb` | 380 | 45 / 95 / 170 m |
| 1 | `vehicle_train` | Kereta Komuter Cicalengka-Bandung | Kendaraan | `VehicleTrain.tsx` | `/models/vehicle_train.glb` | 1600 | 65 / 130 / 220 m |
| 1 | `atmosphere_day_night` | Siklus Siang, Sore, Malam & Pencahayaan 4 Waktu | Atmosfer | `DayNightCycle.tsx` | — | 100 | 100 / 180 / 240 m |
| 2 | `building_pasar` | Pasar Tradisional Cicalengka & Lapak | Bangunan | `BuildingPasar.tsx` | `/models/building_pasar.glb` | 1800 | 50 / 100 / 180 m |
| 2 | `building_warung` | Warung Makan Cicalengka | Bangunan | `BuildingWarung.tsx` | `/models/building_warung.glb` | 1300 | 45 / 95 / 165 m |
| 2 | `building_minimarket` | Minimarket Modern | Bangunan | `BuildingMinimarket.tsx` | `/models/building_minimarket.glb` | 1350 | 45 / 95 / 165 m |
| 2 | `building_kos` | Rumah Kos Pastel | Bangunan | `BuildingKos.tsx` | `/models/building_kos.glb` | 950 | 45 / 90 / 160 m |
| 2 | `building_kontrakan` | Deretan Kontrakan Asri | Bangunan | `BuildingKontrakan.tsx` | `/models/building_kontrakan.glb` | 1050 | 45 / 90 / 160 m |
| 2 | `building_rumah_kampung` | Rumah Kampung Tradisional | Bangunan | `BuildingRumahKampung.tsx` | `/models/building_rumah_kampung.glb` | 1150 | 45 / 90 / 160 m |
| 2 | `building_ruko` | Ruko Niaga & Layanan Komersial 2 Lantai | Bangunan | `BuildingRuko.tsx` | `/models/building_ruko.glb` | 1200 | 48 / 96 / 170 m |
| 3 | `building_clinic` | Puskesmas & Klinik Medika | Bangunan | `BuildingClinic.tsx` | `/models/building_clinic.glb` | 1400 | 48 / 96 / 170 m |
| 3 | `building_bank` | Bank Priangan Cicalengka & Bilik ATM | Bangunan | `BuildingBank.tsx` | `/models/building_bank.glb` | 1300 | 48 / 96 / 170 m |
| 3 | `building_polsek` | Polsek Cicalengka & Ruang Tahanan | Bangunan | `BuildingPolsek.tsx` | `/models/building_polsek.glb` | 1350 | 48 / 96 / 170 m |
| 3 | `building_kantor_desa` | Kantor Desa Cicalengka | Bangunan | `BuildingKantorDesa.tsx` | `/models/building_kantor_desa.glb` | 1500 | 48 / 96 / 170 m |
| 3 | `building_pabrik` | Pabrik Tekstil & Gudang Industri | Bangunan | `BuildingPabrik.tsx` | `/models/building_pabrik.glb` | 1900 | 55 / 115 / 200 m |
| 3 | `building_sekolah` | Sekolah Dasar & Lapangan Upacara | Bangunan | `BuildingSekolah.tsx` | `/models/building_sekolah.glb` | 1650 | 50 / 105 / 185 m |
| 3 | `building_masjid` | Masjid Agung Cicalengka | Bangunan | `BuildingMasjid.tsx` | `/models/building_masjid.glb` | 2100 | 60 / 120 / 210 m |
| 3 | `building_rumah_modern` | Rumah 2 Lantai Modern & Carport | Bangunan | `BuildingRumahModern.tsx` | `/models/building_rumah_modern.glb` | 1550 | 48 / 96 / 170 m |
| 3 | `building_construction` | Fase Konstruksi Rumah 4 Tahap & Kavling | Bangunan | `BuildingConstruction.tsx` | `/models/building_construction.glb` | 1100 | 45 / 90 / 160 m |
| 4 | `char_player_male` | Karakter Pemain Pria Low-Poly | Karakter | `CharacterLowPoly.tsx` | `/models/char_player_male.glb` | 1350 | 35 / 65 / 110 m |
| 4 | `char_player_female` | Karakter Pemain Wanita & Hijab Low-Poly | Karakter | `CharacterLowPoly.tsx` | `/models/char_player_female.glb` | 1400 | 35 / 65 / 110 m |
| 4 | `char_npc_lineup` | Variasi NPC Profesi Indonesia | Karakter | `CharacterNpcVariants.tsx` | `/models/char_npc_lineup.glb` | 1200 | 30 / 55 / 80 m |
| 5 | `vehicle_angkot` | Angkot Hijau Cicalengka | Kendaraan | `VehicleAngkot.tsx` | `/models/vehicle_angkot.glb` | 850 | 40 / 85 / 150 m |
| 5 | `vehicle_ojol` | Sepeda Motor Kurir / Ojol | Kendaraan | `VehicleOjol.tsx` | `/models/vehicle_ojol.glb` | 650 | 35 / 75 / 130 m |
| 5 | `vehicle_becak` | Becak Tradisional Berkanopi Belang | Kendaraan | `VehicleBecak.tsx` | `/models/vehicle_becak.glb` | 700 | 35 / 75 / 130 m |
| 5 | `vehicle_truck_box` | Truk Box & Truk Bak Distribusi | Kendaraan | `VehicleTruck.tsx` | `/models/vehicle_truck_box.glb` | 800 | 45 / 90 / 160 m |
| 5 | `vehicle_ambulance` | Ambulans Klinik / Puskesmas | Kendaraan | `VehicleAmbulance.tsx` | `/models/vehicle_ambulance.glb` | 850 | 42 / 85 / 150 m |
| 5 | `prop_furniture_set` | Set Furnitur Rumah Indonesia | Prop | `PropFurnitureSet.tsx` | `/models/prop_furniture_set.glb` | 400 | 20 / 35 / 60 m |
| 5 | `interior_kos` | Interior Kamar Kos & Kamar Mandi Dalam | Interior | `InteriorKos.tsx` | `/models/interior_kos.glb` | 1600 | 25 / 45 / 70 m |
| 5 | `interior_kontrakan` | Interior Rumah Kontrakan Multi-Ruang | Interior | `InteriorKontrakan.tsx` | `/models/interior_kontrakan.glb` | 1950 | 25 / 45 / 70 m |
| 5 | `interior_warung` | Interior Warung Makan & Etalase | Interior | `InteriorWarung.tsx` | `/models/interior_warung.glb` | 1800 | 25 / 45 / 70 m |
| 6 | `ui_hud_mockup` | Tata Letak HUD Utama Mobile/Desktop | Ikon & HUD | `GameHUD.tsx`, `MobileControls.tsx`, `ChatBox.tsx` | — | 0 | UI Overlay |
| 6 | `ui_status_icons` | Set Ikon Status Bertahan Hidup, Uang & Jam | Ikon & HUD | `GameIcons.tsx` | — | 0 | UI Overlay |
| 6 | `ui_action_icons` | Set Ikon Tombol Aksi Game | Ikon & HUD | `GameIcons.tsx`, `ActionButton.tsx` | — | 0 | UI Overlay |
| 6 | `ui_food_icons` | Set Ikon Makanan & Minuman Indonesia | Ikon & HUD | `GameIcons.tsx` | — | 0 | UI Overlay |
| 6 | `atmosphere_weather_rain_flood` | Cuaca Hujan Deras, Genangan Air & Banjir | Atmosfer | `WeatherEffects3D.tsx` | — | 600 | 60 / 120 / 200 m |
| 6 | `atmosphere_pasar_malam` | Suasana Pasar Malam & Lampu Hangat Alun-Alun | Atmosfer | `PasarMalam3D.tsx` | — | 700 | 45 / 95 / 165 m |

---

## 3. Optimasi Instancing, LOD & Preset Kualitas Grafis

- **`InstancedMesh` Aktif**:
  - `PropEnvironment.tsx`: Pohon kampung, beringin, kelapa, pisang, dan petak sawah mengikuti `treeDensity`.
  - `PropRailTrack.tsx`: Bantalan rel kayu dan tiang lintasan ganda.
  - `DayNightCycle.tsx`: Lampu jalan & bohlam malam.
  - `PasarMalam3D.tsx`: Deretan bohlam gantung pasar malam.
  - `NpcTraffic3D.tsx`: Pool `InstancedSimpleMotorTraffic` (`MAX_INSTANCED_MOTORS = 40`) untuk sepeda motor jarak menengah/jauh (tanpa melewatkan evaluasi tabrakan bila dekat pemain <= 22m).
- **Preset Kualitas (`client/src/world3d/performanceConfig.ts`)**:
  - `low` (Rendah): DPR `[0.75, 1.0]`, bayangan mati (`shadowMapSize: 256`), `0` PointLight malam aktif, jarak cull bangunan `0.65×`, maksimal `4` FloatingTag.
  - `medium` (Sedang): DPR `[1.0, 1.25]`, bayangan `512×512`, maks `2` PointLight malam aktif, jarak cull bangunan `0.85×`, maksimal `6` FloatingTag.
  - `high` (Tinggi): DPR `[1.0, 2.0]`, bayangan penuh `1024×1024`, maks `6` PointLight malam aktif, jarak cull bangunan `1.0×`, maksimal `12` FloatingTag.
