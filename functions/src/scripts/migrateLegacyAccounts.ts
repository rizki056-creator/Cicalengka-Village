import { getAuth } from 'firebase-admin/auth';
import { Timestamp } from 'firebase-admin/firestore';
import { db } from '../helpers/firebase';

interface AuditSummary {
  totalUsers: number;
  googleUsers: number;
  passwordUsers: number;
  passwordUsersWithCharacter: number;
  linkableByVerifiedEmail: number;
  legacyIntrosBackfilled: number;
}

/**
 * Skrip audit & migrasi aman akun lama ke skema Google-Only + intro.seen.
 * Mode bawaan adalah DRY-RUN (tidak mengubah data). Tambahkan `--apply` untuk menulis perubahan.
 *
 * Cara pakai:
 *   npx --prefix functions tsx functions/src/scripts/migrateLegacyAccounts.ts
 *   npx --prefix functions tsx functions/src/scripts/migrateLegacyAccounts.ts --apply
 */
async function main() {
  const apply = process.argv.includes('--apply');
  const introVersion = '2026-04-v1';
  const auth = getAuth();

  const summary: AuditSummary = {
    totalUsers: 0,
    googleUsers: 0,
    passwordUsers: 0,
    passwordUsersWithCharacter: 0,
    linkableByVerifiedEmail: 0,
    legacyIntrosBackfilled: 0,
  };

  const usersSnap = await db.collection('users').get();
  const now = Timestamp.now();
  const nowMs = now.toMillis();

  for (const userDoc of usersSnap.docs) {
    summary.totalUsers += 1;
    const data = userDoc.data() || {};
    const uid = userDoc.id;
    const provider = String(data.provider || 'password');

    if (provider === 'google.com') {
      summary.googleUsers += 1;
    } else if (provider === 'password') {
      summary.passwordUsers += 1;
    }

    const charSnap = await db.collection('characters').doc(uid).get();
    const hasCharacter = charSnap.exists;

    if (provider === 'password' && hasCharacter) {
      summary.passwordUsersWithCharacter += 1;
      try {
        const authUser = await auth.getUser(uid);
        const hasGoogleLinked = authUser.providerData.some((p) => p.providerId === 'google.com');
        if (!hasGoogleLinked && authUser.emailVerified && authUser.email) {
          summary.linkableByVerifiedEmail += 1;
        }
      } catch {
        // Lewati jika akun tidak ditemukan di Auth atau skrip dijalankan tanpa akses Auth Admin
      }
    }

    const existingIntro = data.intro as { seen?: boolean } | undefined;
    if (hasCharacter && !existingIntro?.seen) {
      summary.legacyIntrosBackfilled += 1;
      if (apply) {
        await userDoc.ref.update({
          intro: {
            seen: true,
            version: introVersion,
            skipped: false,
            seenAtMs: nowMs,
            updatedAt: now,
          },
          lastLoginAt: data.lastLoginAt || now,
        });
      }
    }
  }

  console.log(
    JSON.stringify(
      {
        mode: apply ? 'APPLY' : 'DRY_RUN',
        introVersion,
        summary,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error('Gagal menjalankan audit/migrasi akun:', err);
  process.exit(1);
});
