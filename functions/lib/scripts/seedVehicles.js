"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.seedVehicleSystemData = seedVehicleSystemData;
/**
 * Skrip Seed Sistem Kendaraan (Idempoten & Non-Destruktif):
 * Menyinkronkan dokumen konfigurasi kendaraan (`config/vehicles`, `config/traffic`, `config/dealer`),
 * memperbarui `config/jobs` (termasuk Sopir Angkot & Ojek Online) dan `config/business`
 * (termasuk jenis usaha Bengkel & Dealer), serta menjalankan migrasi data Fase 6 -> Sistem Kendaraan.
 *
 * Jalankan:
 *   npx tsx functions/src/scripts/seedVehicles.ts
 */
const business_json_1 = __importDefault(require("../config/business.json"));
const dealer_json_1 = __importDefault(require("../config/dealer.json"));
const jobs_json_1 = __importDefault(require("../config/jobs.json"));
const law_json_1 = __importDefault(require("../config/law.json"));
const tax_json_1 = __importDefault(require("../config/tax.json"));
const traffic_json_1 = __importDefault(require("../config/traffic.json"));
const vehicles_json_1 = __importDefault(require("../config/vehicles.json"));
const firebase_1 = require("../helpers/firebase");
const migrateV6ToVehicles_1 = require("./migrateV6ToVehicles");
async function seedVehicleSystemData() {
    const nowMs = Date.now();
    const configEntries = [
        ['vehicles', vehicles_json_1.default],
        ['traffic', traffic_json_1.default],
        ['dealer', dealer_json_1.default],
        ['jobs', jobs_json_1.default],
        ['business', business_json_1.default],
        ['law', law_json_1.default],
        ['tax', tax_json_1.default],
    ];
    for (const [docId, payload] of configEntries) {
        await firebase_1.db
            .collection('config')
            .doc(docId)
            .set({ ...payload, updatedAtMs: nowMs }, { merge: true });
    }
    await (0, migrateV6ToVehicles_1.migratePhase6ToVehicles)();
    console.log(`Seed Sistem Kendaraan selesai: ${configEntries.length} dokumen config tersinkron dan migrasi Fase 6 -> Kendaraan tuntas.`);
}
if (require.main === module) {
    seedVehicleSystemData()
        .then(() => process.exit(0))
        .catch((err) => {
        console.error('Seed Sistem Kendaraan gagal:', err);
        process.exit(1);
    });
}
//# sourceMappingURL=seedVehicles.js.map