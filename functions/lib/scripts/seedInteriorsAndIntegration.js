"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.seedInteriorsAndIntegrationData = seedInteriorsAndIntegrationData;
/**
 * Skrip Seed & Migrasi Non-Destruktif Sistem Interior & Integrasi Pekerjaan/Event (Idempoten).
 * Menyinkronkan dokumen konfigurasi Firestore terbaru (`config/interiors`, `config/economy`,
 * `config/jobs`, `config/housing`, `config/clinic`, `config/courses`, `config/trainSchedule`,
 * `config/business`, `config/law`, `config/npcs`) serta menormalisasi field default
 * (`currentInteriorId`, `currentJob.consecutivePoorShifts`) pada karakter lama tanpa menghapus progres.
 *
 * Jalankan secara lokal (Emulator) atau terhadap Firestore target:
 *   npx tsx functions/src/scripts/seedInteriorsAndIntegration.ts
 */
const firestore_1 = require("firebase-admin/firestore");
const balance_json_1 = __importDefault(require("../config/balance.json"));
const business_json_1 = __importDefault(require("../config/business.json"));
const clinic_json_1 = __importDefault(require("../config/clinic.json"));
const courses_json_1 = __importDefault(require("../config/courses.json"));
const economy_json_1 = __importDefault(require("../config/economy.json"));
const housing_json_1 = __importDefault(require("../config/housing.json"));
const interiors_json_1 = __importDefault(require("../config/interiors.json"));
const jobs_json_1 = __importDefault(require("../config/jobs.json"));
const law_json_1 = __importDefault(require("../config/law.json"));
const npcs_json_1 = __importDefault(require("../config/npcs.json"));
const trainSchedule_json_1 = __importDefault(require("../config/trainSchedule.json"));
const workSystem_json_1 = __importDefault(require("../config/workSystem.json"));
const firebase_1 = require("../helpers/firebase");
async function seedInteriorsAndIntegrationData() {
    const nowMs = Date.now();
    const configEntries = [
        ['interiors', interiors_json_1.default],
        ['economy', economy_json_1.default],
        ['jobs', jobs_json_1.default],
        ['housing', housing_json_1.default],
        ['clinic', clinic_json_1.default],
        ['courses', courses_json_1.default],
        ['trainSchedule', trainSchedule_json_1.default],
        ['business', business_json_1.default],
        ['law', law_json_1.default],
        ['npcs', npcs_json_1.default],
        ['balance', balance_json_1.default],
        ['workSystem', workSystem_json_1.default],
    ];
    for (const [docId, payload] of configEntries) {
        await firebase_1.db
            .collection('config')
            .doc(docId)
            .set({ ...payload, updatedAtMs: nowMs }, { merge: true });
    }
    const charsSnap = await firebase_1.db.collection('characters').get();
    let migratedChars = 0;
    for (const charDoc of charsSnap.docs) {
        const data = charDoc.data();
        const updates = {};
        if (data.currentInteriorId === undefined) {
            updates.currentInteriorId = null;
        }
        if (data.activeWorkSession === undefined) {
            updates.activeWorkSession = null;
        }
        if (!Array.isArray(data.completedJobTutorials)) {
            updates.completedJobTutorials = [];
        }
        if (data.currentJob && typeof data.currentJob === 'object') {
            const cj = data.currentJob;
            if (typeof cj.consecutivePoorShifts !== 'number') {
                updates['currentJob.consecutivePoorShifts'] = 0;
            }
            if (typeof cj.lastShiftAtMs !== 'number') {
                updates['currentJob.lastShiftAtMs'] = Number(cj.hiredAtMs || nowMs);
            }
        }
        if (Object.keys(updates).length > 0) {
            updates.updatedAt = firestore_1.Timestamp.fromMillis(nowMs);
            await charDoc.ref.update(updates);
            migratedChars += 1;
        }
    }
    console.log(`Seed Interior & Integrasi selesai: ${configEntries.length} dokumen config disinkronkan, ${migratedChars} karakter lama diperbarui.`);
}
if (require.main === module) {
    seedInteriorsAndIntegrationData()
        .then(() => process.exit(0))
        .catch((err) => {
        console.error('Seed Interior & Integrasi gagal:', err);
        process.exit(1);
    });
}
//# sourceMappingURL=seedInteriorsAndIntegration.js.map