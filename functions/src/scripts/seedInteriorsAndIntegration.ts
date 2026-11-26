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
import { Timestamp } from 'firebase-admin/firestore';
import balanceConfig from '../config/balance.json';
import businessConfig from '../config/business.json';
import clinicConfig from '../config/clinic.json';
import coursesConfig from '../config/courses.json';
import economyConfig from '../config/economy.json';
import housingConfig from '../config/housing.json';
import interiorsConfig from '../config/interiors.json';
import jobsConfig from '../config/jobs.json';
import lawConfig from '../config/law.json';
import npcsConfig from '../config/npcs.json';
import trainScheduleConfig from '../config/trainSchedule.json';
import workSystemConfig from '../config/workSystem.json';
import { db } from '../helpers/firebase';

export async function seedInteriorsAndIntegrationData() {
  const nowMs = Date.now();

  const configEntries: Array<[string, Record<string, unknown>]> = [
    ['interiors', interiorsConfig as unknown as Record<string, unknown>],
    ['economy', economyConfig as unknown as Record<string, unknown>],
    ['jobs', jobsConfig as unknown as Record<string, unknown>],
    ['housing', housingConfig as unknown as Record<string, unknown>],
    ['clinic', clinicConfig as unknown as Record<string, unknown>],
    ['courses', coursesConfig as unknown as Record<string, unknown>],
    ['trainSchedule', trainScheduleConfig as unknown as Record<string, unknown>],
    ['business', businessConfig as unknown as Record<string, unknown>],
    ['law', lawConfig as unknown as Record<string, unknown>],
    ['npcs', npcsConfig as unknown as Record<string, unknown>],
    ['balance', balanceConfig as unknown as Record<string, unknown>],
    ['workSystem', workSystemConfig as unknown as Record<string, unknown>],
  ];

  for (const [docId, payload] of configEntries) {
    await db
      .collection('config')
      .doc(docId)
      .set({ ...payload, updatedAtMs: nowMs }, { merge: true });
  }

  const charsSnap = await db.collection('characters').get();
  let migratedChars = 0;

  for (const charDoc of charsSnap.docs) {
    const data = charDoc.data();
    const updates: Record<string, unknown> = {};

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
      const cj = data.currentJob as Record<string, unknown>;
      if (typeof cj.consecutivePoorShifts !== 'number') {
        updates['currentJob.consecutivePoorShifts'] = 0;
      }
      if (typeof cj.lastShiftAtMs !== 'number') {
        updates['currentJob.lastShiftAtMs'] = Number(cj.hiredAtMs || nowMs);
      }
    }

    if (Object.keys(updates).length > 0) {
      updates.updatedAt = Timestamp.fromMillis(nowMs);
      await charDoc.ref.update(updates);
      migratedChars += 1;
    }
  }

  console.log(
    `Seed Interior & Integrasi selesai: ${configEntries.length} dokumen config disinkronkan, ${migratedChars} karakter lama diperbarui.`
  );
}

if (require.main === module) {
  seedInteriorsAndIntegrationData()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed Interior & Integrasi gagal:', err);
      process.exit(1);
    });
}
