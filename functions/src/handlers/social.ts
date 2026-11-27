import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import socialConfigJson from '../config/social.json';
import { db, ENFORCE_APP_CHECK, FUNCTIONS_REGION, rtdb } from '../helpers/firebase';
import {
  buildDmThreadId,
  buildFriendPairId,
  computeUsernameCooldownRemainingMs,
  normalizeSocialPrivacy,
  normalizeUsername,
  sanitizeSocialMessage,
  type SocialConfig,
  type SocialPrivacySettings,
  validateGroupName,
  validateUsernameFormat,
} from '../helpers/social';

const socialConfig = socialConfigJson as SocialConfig;
const SAFE_UID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const SAFE_PAIR_ID_RE = /^[a-zA-Z0-9_-]{3,260}$/;
const SAFE_CLIENT_MSG_ID_RE = /^[a-zA-Z0-9_-]{4,64}$/;

export const claimUsername = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan untuk mengatur username.');
    }

    const uid = request.auth.uid;
    const body = request.data as { username?: unknown };
    const validated = validateUsernameFormat(body?.username, socialConfig);
    if (!validated.ok) {
      throw new HttpsError('invalid-argument', validated.error);
    }
    const newUsername = validated.username;
    const nowMs = Date.now();

    const charRef = db.collection('characters').doc(uid);
    const newUsernameRef = db.collection('usernames').doc(newUsername);

    const result = await db.runTransaction(async (tx) => {
      const [charSnap, newNameSnap] = await Promise.all([
        tx.get(charRef),
        tx.get(newUsernameRef),
      ]);

      if (!charSnap.exists) {
        throw new HttpsError('not-found', 'Buat karakter terlebih dahulu sebelum memilih username.');
      }

      const charData = charSnap.data()!;
      const currentUsername =
        typeof charData.username === 'string' ? charData.username.trim().toLowerCase() : '';

      if (currentUsername === newUsername) {
        return {
          ok: true,
          username: newUsername,
          unchanged: true,
          usernameUpdatedAtMs: Number(charData.usernameUpdatedAtMs || nowMs),
        };
      }

      if (currentUsername) {
        const remainingMs = computeUsernameCooldownRemainingMs(
          Number(charData.usernameUpdatedAtMs || 0),
          nowMs,
          socialConfig
        );
        if (remainingMs > 0) {
          const hoursLeft = Math.max(1, Math.ceil(remainingMs / 3_600_000));
          throw new HttpsError(
            'failed-precondition',
            `Username baru bisa diganti lagi dalam sekitar ${hoursLeft} jam.`
          );
        }
      }

      if (newNameSnap.exists && newNameSnap.data()?.uid !== uid) {
        throw new HttpsError('already-exists', `Username @${newUsername} sudah dipakai pemain lain.`);
      }

      if (currentUsername) {
        tx.delete(db.collection('usernames').doc(currentUsername));
      }

      tx.set(newUsernameRef, {
        username: newUsername,
        uid,
        characterName: String(charData.name || 'Warga'),
        searchable: normalizeSocialPrivacy(charData.socialPrivacy).searchable,
        updatedAtMs: nowMs,
      });

      tx.update(charRef, {
        username: newUsername,
        usernameUpdatedAtMs: nowMs,
        updatedAt: Timestamp.fromMillis(nowMs),
      });

      return {
        ok: true,
        username: newUsername,
        unchanged: false,
        usernameUpdatedAtMs: nowMs,
      };
    });

    return result;
  }
);

export const searchPlayers = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan untuk mencari pemain.');
    }

    const uid = request.auth.uid;
    const body = request.data as { query?: unknown };
    const rawText = typeof body?.query === 'string' ? body.query.trim().replace(/^@+/, '') : '';
    const rawLower = rawText.toLowerCase();
    const cleanQuery = normalizeUsername(rawText);
    const compactLen = rawLower.replace(/\s+/g, '').length;

    if (compactLen < 2 && cleanQuery.length < 2) {
      throw new HttpsError('invalid-argument', 'Ketik minimal 2 huruf/angka untuk mencari pemain.');
    }

    const maxResults = Number(socialConfig.maxSearchResults || 10);
    const limitCount = Math.min(25, maxResults * 2);

    const [prefixSnap, recentUsernamesSnap, charPrefixSnap, onlinePresenceSnap, myBlocksSnap] =
      await Promise.all([
        cleanQuery.length >= 2
          ? db
              .collection('usernames')
              .where('username', '>=', cleanQuery)
              .where('username', '<=', `${cleanQuery}\uf8ff`)
              .limit(limitCount)
              .get()
          : Promise.resolve(null),
        db.collection('usernames').limit(120).get(),
        rawLower.length >= 2
          ? db
              .collection('characters')
              .where('nameLower', '>=', rawLower)
              .where('nameLower', '<=', `${rawLower}\uf8ff`)
              .limit(limitCount)
              .get()
          : Promise.resolve(null),
        db.collection('world_presence').where('online', '==', true).limit(60).get(),
        db.collection('blocks').doc(uid).collection('blocked').get(),
      ]);

    const blockedByMe = new Set(myBlocksSnap.docs.map((d) => d.id));
    type ScoredCandidate = {
      uid: string;
      username: string;
      characterName: string;
      score: number;
    };
    const candidateMap = new Map<string, ScoredCandidate>();

    const upsertCandidate = (entry: {
      uid: string;
      username: string;
      characterName: string;
      searchable?: boolean;
    }) => {
      if (!entry.uid || entry.uid === uid || blockedByMe.has(entry.uid)) return;
      if (entry.searchable === false) return;

      const uname = entry.username.trim().toLowerCase();
      const cname = entry.characterName.trim() || 'Warga';
      const cnameLower = cname.toLowerCase();

      let score = 99;
      if (cleanQuery && uname === cleanQuery) {
        score = 0;
      } else if (cleanQuery && uname.startsWith(cleanQuery)) {
        score = 1;
      } else if (rawLower && cnameLower.startsWith(rawLower)) {
        score = 2;
      } else if (
        (cleanQuery && uname.includes(cleanQuery)) ||
        (rawLower && uname.includes(rawLower)) ||
        (rawLower && cnameLower.includes(rawLower))
      ) {
        score = 3;
      } else {
        return;
      }

      const prev = candidateMap.get(entry.uid);
      if (!prev) {
        candidateMap.set(entry.uid, {
          uid: entry.uid,
          username: uname,
          characterName: cname,
          score,
        });
      } else {
        candidateMap.set(entry.uid, {
          uid: entry.uid,
          username: prev.username || uname,
          characterName: prev.characterName !== 'Warga' ? prev.characterName : cname,
          score: Math.min(prev.score, score),
        });
      }
    };

    for (const docSnap of prefixSnap?.docs || []) {
      const d = docSnap.data();
      upsertCandidate({
        uid: String(d.uid || ''),
        username: String(d.username || docSnap.id || ''),
        characterName: String(d.characterName || 'Warga'),
        searchable: d.searchable !== false,
      });
    }

    for (const docSnap of recentUsernamesSnap.docs) {
      const d = docSnap.data();
      upsertCandidate({
        uid: String(d.uid || ''),
        username: String(d.username || docSnap.id || ''),
        characterName: String(d.characterName || 'Warga'),
        searchable: d.searchable !== false,
      });
    }

    for (const docSnap of charPrefixSnap?.docs || []) {
      const d = docSnap.data();
      const privacy = normalizeSocialPrivacy(d.socialPrivacy);
      upsertCandidate({
        uid: docSnap.id,
        username: typeof d.username === 'string' ? d.username : '',
        characterName: String(d.name || 'Warga'),
        searchable: privacy.searchable,
      });
    }

    for (const docSnap of onlinePresenceSnap.docs) {
      const d = docSnap.data();
      const targetUid = String(d.uid || docSnap.id || '');
      upsertCandidate({
        uid: targetUid,
        username: typeof d.username === 'string' ? d.username : '',
        characterName: String(d.name || 'Warga'),
        searchable: true,
      });
    }

    const sortedCandidates = Array.from(candidateMap.values())
      .sort((a, b) => a.score - b.score || a.characterName.localeCompare(b.characterName))
      .slice(0, maxResults);

    // Filter out targets that have blocked the caller or marked searchable=false on character doc
    const verifyResults = await Promise.all(
      sortedCandidates.map(async (c) => {
        const [theirBlockSnap, charSnap] = await Promise.all([
          db.collection('blocks').doc(c.uid).collection('blocked').doc(uid).get(),
          c.username
            ? Promise.resolve(null)
            : db.collection('characters').doc(c.uid).get(),
        ]);
        if (theirBlockSnap.exists) return null;
        if (charSnap?.exists) {
          const cd = charSnap.data()!;
          const privacy = normalizeSocialPrivacy(cd.socialPrivacy);
          if (!privacy.searchable) return null;
          return {
            uid: c.uid,
            username: typeof cd.username === 'string' ? cd.username.trim().toLowerCase() : c.username,
            characterName: String(cd.name || c.characterName || 'Warga'),
          };
        }
        return {
          uid: c.uid,
          username: c.username,
          characterName: c.characterName,
        };
      })
    );

    const results = verifyResults.filter((r): r is NonNullable<typeof r> => r !== null);

    return { ok: true, results };
  }
);

export const sendFriendRequest = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan untuk menambah teman.');
    }

    const uid = request.auth.uid;
    const body = request.data as { targetUid?: unknown; targetUsername?: unknown };
    let targetUid = typeof body?.targetUid === 'string' ? body.targetUid.trim() : '';
    const rawTargetUsername =
      typeof body?.targetUsername === 'string' ? normalizeUsername(body.targetUsername) : '';

    if (!targetUid && rawTargetUsername) {
      const unameSnap = await db.collection('usernames').doc(rawTargetUsername).get();
      if (!unameSnap.exists) {
        throw new HttpsError('not-found', `Pemain @${rawTargetUsername} tidak ditemukan.`);
      }
      targetUid = String(unameSnap.data()?.uid || '');
    }

    if (!SAFE_UID_RE.test(targetUid) || targetUid === uid) {
      throw new HttpsError('invalid-argument', 'Target teman tidak valid.');
    }

    const nowMs = Date.now();
    const pairId = buildFriendPairId(uid, targetUid);

    const myCharRef = db.collection('characters').doc(uid);
    const targetCharRef = db.collection('characters').doc(targetUid);
    const myBlockRef = db.collection('blocks').doc(uid).collection('blocked').doc(targetUid);
    const theirBlockRef = db.collection('blocks').doc(targetUid).collection('blocked').doc(uid);
    const myFriendRef = db.collection('friends').doc(uid).collection('list').doc(targetUid);
    const theirFriendRef = db.collection('friends').doc(targetUid).collection('list').doc(uid);
    const reqRef = db.collection('friend_requests').doc(pairId);

    const myFriendsCol = db.collection('friends').doc(uid).collection('list');
    const targetFriendsCol = db.collection('friends').doc(targetUid).collection('list');
    const pendingSentQuery = db
      .collection('friend_requests')
      .where('fromUid', '==', uid)
      .where('status', '==', 'pending')
      .limit(socialConfig.maxPendingFriendRequests + 1);

    const outcome = await db.runTransaction(async (tx) => {
      const [
        myCharSnap,
        targetCharSnap,
        myBlockSnap,
        theirBlockSnap,
        myFriendSnap,
        reqSnap,
        myFriendsSnap,
        targetFriendsSnap,
        pendingSentSnap,
      ] = await Promise.all([
        tx.get(myCharRef),
        tx.get(targetCharRef),
        tx.get(myBlockRef),
        tx.get(theirBlockRef),
        tx.get(myFriendRef),
        tx.get(reqRef),
        tx.get(myFriendsCol.limit(socialConfig.maxFriends + 1)),
        tx.get(targetFriendsCol.limit(socialConfig.maxFriends + 1)),
        tx.get(pendingSentQuery),
      ]);

      if (!myCharSnap.exists) {
        throw new HttpsError('not-found', 'Buat karakter terlebih dahulu.');
      }
      if (!targetCharSnap.exists) {
        throw new HttpsError('not-found', 'Pemain tujuan tidak ditemukan.');
      }
      if (myBlockSnap.exists || theirBlockSnap.exists) {
        throw new HttpsError(
          'failed-precondition',
          'Tidak dapat mengirim permintaan teman karena ada status blokir.'
        );
      }
      if (myFriendSnap.exists) {
        throw new HttpsError('already-exists', 'Pemain tersebut sudah ada di daftar teman Anda.');
      }
      if (myFriendsSnap.size >= socialConfig.maxFriends) {
        throw new HttpsError(
          'failed-precondition',
          `Daftar teman Anda sudah mencapai batas maksimal (${socialConfig.maxFriends}).`
        );
      }

      const myChar = myCharSnap.data()!;
      const targetChar = targetCharSnap.data()!;
      const myName = String(myChar.name || 'Warga');
      const myUsername = typeof myChar.username === 'string' ? myChar.username : '';
      const targetName = String(targetChar.name || 'Warga');
      const targetUsername = typeof targetChar.username === 'string' ? targetChar.username : '';

      const existingReq = reqSnap.exists ? reqSnap.data()! : null;
      if (existingReq && existingReq.status === 'pending') {
        if (existingReq.fromUid === uid) {
          throw new HttpsError(
            'already-exists',
            'Permintaan teman sudah dikirim dan masih menunggu konfirmasi.'
          );
        }
        // Reverse pending request exists from target -> auto-accept cleanly
        if (targetFriendsSnap.size >= socialConfig.maxFriends) {
          throw new HttpsError(
            'failed-precondition',
            'Daftar teman pemain tujuan sudah penuh.'
          );
        }

        tx.set(
          reqRef,
          {
            id: pairId,
            uids: uid < targetUid ? [uid, targetUid] : [targetUid, uid],
            fromUid: String(existingReq.fromUid),
            fromName: String(existingReq.fromName || targetName),
            fromUsername: String(existingReq.fromUsername || targetUsername),
            toUid: uid,
            toName: myName,
            toUsername: myUsername,
            status: 'accepted',
            createdAtMs: Number(existingReq.createdAtMs || nowMs),
            updatedAtMs: nowMs,
          },
          { merge: true }
        );
        tx.set(myFriendRef, {
          friendUid: targetUid,
          friendName: targetName,
          friendUsername: targetUsername,
          sinceMs: nowMs,
          updatedAtMs: nowMs,
        });
        tx.set(theirFriendRef, {
          friendUid: uid,
          friendName: myName,
          friendUsername: myUsername,
          sinceMs: nowMs,
          updatedAtMs: nowMs,
        });

        return { ok: true, requestId: pairId, status: 'accepted' as const, targetUid, targetName };
      }

      const targetPrivacy = normalizeSocialPrivacy(targetChar.socialPrivacy);
      if (targetPrivacy.allowFriendRequests === 'none') {
        throw new HttpsError(
          'failed-precondition',
          'Pemain tersebut sedang menonaktifkan permintaan teman baru.'
        );
      }

      if (pendingSentSnap.size >= socialConfig.maxPendingFriendRequests) {
        throw new HttpsError(
          'failed-precondition',
          `Terlalu banyak permintaan teman tertunda (maks ${socialConfig.maxPendingFriendRequests}).`
        );
      }

      if (
        existingReq &&
        nowMs - Number(existingReq.updatedAtMs || 0) < socialConfig.friendRequestCooldownMs
      ) {
        throw new HttpsError('resource-exhausted', 'Tunggu beberapa detik sebelum mengirim ulang.');
      }

      tx.set(reqRef, {
        id: pairId,
        uids: uid < targetUid ? [uid, targetUid] : [targetUid, uid],
        fromUid: uid,
        fromName: myName,
        fromUsername: myUsername,
        toUid: targetUid,
        toName: targetName,
        toUsername: targetUsername,
        status: 'pending',
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
      });

      return { ok: true, requestId: pairId, status: 'pending' as const, targetUid, targetName };
    });

    return outcome;
  }
);

export const respondFriendRequest = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan.');
    }

    const uid = request.auth.uid;
    const body = request.data as { requestId?: unknown; accept?: unknown };
    const requestId = typeof body?.requestId === 'string' ? body.requestId.trim() : '';
    const accept = Boolean(body?.accept);

    if (!SAFE_PAIR_ID_RE.test(requestId)) {
      throw new HttpsError('invalid-argument', 'ID permintaan teman tidak valid.');
    }

    const nowMs = Date.now();
    const reqRef = db.collection('friend_requests').doc(requestId);

    const outcome = await db.runTransaction(async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists) {
        throw new HttpsError('not-found', 'Permintaan teman tidak ditemukan.');
      }
      const reqData = reqSnap.data()!;
      const fromUid = String(reqData.fromUid || '');
      const toUid = String(reqData.toUid || '');

      if (uid !== fromUid && uid !== toUid) {
        throw new HttpsError('permission-denied', 'Anda bukan pihak dalam permintaan ini.');
      }
      if (reqData.status !== 'pending') {
        throw new HttpsError('failed-precondition', 'Permintaan teman sudah diproses sebelumnya.');
      }

      if (!accept) {
        const nextStatus = uid === fromUid ? 'cancelled' : 'rejected';
        tx.update(reqRef, {
          status: nextStatus,
          updatedAtMs: nowMs,
        });
        return { ok: true, requestId, status: nextStatus };
      }

      if (uid !== toUid) {
        throw new HttpsError('permission-denied', 'Hanya penerima permintaan yang dapat menyetujui.');
      }

      const myCharRef = db.collection('characters').doc(toUid);
      const fromCharRef = db.collection('characters').doc(fromUid);
      const myBlockRef = db.collection('blocks').doc(toUid).collection('blocked').doc(fromUid);
      const theirBlockRef = db.collection('blocks').doc(fromUid).collection('blocked').doc(toUid);
      const myFriendRef = db.collection('friends').doc(toUid).collection('list').doc(fromUid);
      const theirFriendRef = db.collection('friends').doc(fromUid).collection('list').doc(toUid);

      const [
        myCharSnap,
        fromCharSnap,
        myBlockSnap,
        theirBlockSnap,
        myFriendsSnap,
        theirFriendsSnap,
      ] = await Promise.all([
        tx.get(myCharRef),
        tx.get(fromCharRef),
        tx.get(myBlockRef),
        tx.get(theirBlockRef),
        tx.get(db.collection('friends').doc(toUid).collection('list').limit(socialConfig.maxFriends + 1)),
        tx.get(db.collection('friends').doc(fromUid).collection('list').limit(socialConfig.maxFriends + 1)),
      ]);

      if (!myCharSnap.exists || !fromCharSnap.exists) {
        throw new HttpsError('not-found', 'Karakter tidak ditemukan.');
      }
      if (myBlockSnap.exists || theirBlockSnap.exists) {
        throw new HttpsError('failed-precondition', 'Tidak dapat berteman karena ada status blokir.');
      }
      if (
        myFriendsSnap.size >= socialConfig.maxFriends ||
        theirFriendsSnap.size >= socialConfig.maxFriends
      ) {
        throw new HttpsError('failed-precondition', 'Salah satu daftar teman sudah penuh.');
      }

      const myChar = myCharSnap.data()!;
      const fromChar = fromCharSnap.data()!;

      tx.update(reqRef, {
        status: 'accepted',
        updatedAtMs: nowMs,
      });

      tx.set(myFriendRef, {
        friendUid: fromUid,
        friendName: String(fromChar.name || reqData.fromName || 'Warga'),
        friendUsername: typeof fromChar.username === 'string' ? fromChar.username : '',
        sinceMs: nowMs,
        updatedAtMs: nowMs,
      });

      tx.set(theirFriendRef, {
        friendUid: toUid,
        friendName: String(myChar.name || reqData.toName || 'Warga'),
        friendUsername: typeof myChar.username === 'string' ? myChar.username : '',
        sinceMs: nowMs,
        updatedAtMs: nowMs,
      });

      return { ok: true, requestId, status: 'accepted' as const, friendUid: fromUid };
    });

    return outcome;
  }
);

export const removeFriend = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan.');
    }

    const uid = request.auth.uid;
    const body = request.data as { friendUid?: unknown };
    const friendUid = typeof body?.friendUid === 'string' ? body.friendUid.trim() : '';

    if (!SAFE_UID_RE.test(friendUid) || friendUid === uid) {
      throw new HttpsError('invalid-argument', 'Target teman tidak valid.');
    }

    const pairId = buildFriendPairId(uid, friendUid);
    const myFriendRef = db.collection('friends').doc(uid).collection('list').doc(friendUid);
    const theirFriendRef = db.collection('friends').doc(friendUid).collection('list').doc(uid);
    const reqRef = db.collection('friend_requests').doc(pairId);

    await db.runTransaction(async (tx) => {
      const reqSnap = await tx.get(reqRef);
      tx.delete(myFriendRef);
      tx.delete(theirFriendRef);
      if (reqSnap.exists) {
        tx.delete(reqRef);
      }
    });

    return { ok: true, friendUid };
  }
);

interface SocialRateLimitRecord {
  lastAt?: number;
  recentClientIds?: Record<string, number>;
}

async function enforceSocialRateLimit(
  bucketKey: string,
  cooldownMs: number,
  nowMs: number,
  clientMsgId?: string
): Promise<{ deduped: boolean }> {
  const rateRef = rtdb.ref(`rateLimits/${bucketKey}`);
  let deduped = false;
  let rateLimited = false;

  await rateRef.transaction((rawCurrent: unknown) => {
    deduped = false;
    rateLimited = false;
    const cur = ((rawCurrent as SocialRateLimitRecord | null) || {}) as SocialRateLimitRecord;
    const existingRecent = cur.recentClientIds || {};
    if (clientMsgId && existingRecent[clientMsgId]) {
      deduped = true;
      return undefined;
    }
    const lastAt = Number(cur.lastAt || 0);
    if (lastAt > 0 && nowMs - lastAt < cooldownMs) {
      rateLimited = true;
      return undefined;
    }
    const prunedClientIds: Record<string, number> = {};
    for (const [cid, ts] of Object.entries(existingRecent)) {
      if (nowMs - Number(ts) < 120_000) {
        prunedClientIds[cid] = Number(ts);
      }
    }
    if (clientMsgId) {
      prunedClientIds[clientMsgId] = nowMs;
    }
    return {
      lastAt: nowMs,
      recentClientIds: prunedClientIds,
    };
  });

  if (rateLimited) {
    throw new HttpsError('resource-exhausted', 'Pesan terlalu cepat, tunggu sebentar.');
  }
  return { deduped };
}

export const sendDirectMessage = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan untuk mengirim pesan.');
    }

    const uid = request.auth.uid;
    const body = request.data as {
      targetUid?: unknown;
      text?: unknown;
      clientMsgId?: unknown;
    };
    const targetUid = typeof body?.targetUid === 'string' ? body.targetUid.trim() : '';
    if (!SAFE_UID_RE.test(targetUid) || targetUid === uid) {
      throw new HttpsError('invalid-argument', 'Penerima pesan tidak valid.');
    }

    const rawClientId = typeof body?.clientMsgId === 'string' ? body.clientMsgId.trim() : '';
    const clientMsgId = SAFE_CLIENT_MSG_ID_RE.test(rawClientId) ? rawClientId : undefined;

    let cleanText: string;
    try {
      cleanText = sanitizeSocialMessage(body?.text, socialConfig.dmMaxMessageLength);
    } catch (err) {
      throw new HttpsError('invalid-argument', (err as Error).message);
    }

    const nowMs = Date.now();
    const { deduped } = await enforceSocialRateLimit(
      `${uid}_dm`,
      socialConfig.dmCooldownMs,
      nowMs,
      clientMsgId
    );
    const threadId = buildDmThreadId(uid, targetUid);
    if (deduped) {
      return { ok: true, deduped: true, threadId, text: cleanText, clientMsgId };
    }

    const myCharRef = db.collection('characters').doc(uid);
    const targetCharRef = db.collection('characters').doc(targetUid);
    const myBlockRef = db.collection('blocks').doc(uid).collection('blocked').doc(targetUid);
    const theirBlockRef = db.collection('blocks').doc(targetUid).collection('blocked').doc(uid);
    const myFriendRef = db.collection('friends').doc(uid).collection('list').doc(targetUid);
    const threadRef = db.collection('dm_threads').doc(threadId);
    const msgRef = clientMsgId
      ? threadRef.collection('messages').doc(`dm_${uid}_${clientMsgId}`)
      : threadRef.collection('messages').doc();

    const result = await db.runTransaction(async (tx) => {
      const [myCharSnap, targetCharSnap, myBlockSnap, theirBlockSnap, myFriendSnap, threadSnap] =
        await Promise.all([
          tx.get(myCharRef),
          tx.get(targetCharRef),
          tx.get(myBlockRef),
          tx.get(theirBlockRef),
          tx.get(myFriendRef),
          tx.get(threadRef),
        ]);

      if (!myCharSnap.exists) {
        throw new HttpsError('not-found', 'Buat karakter terlebih dahulu sebelum berkirim pesan.');
      }
      if (!targetCharSnap.exists) {
        throw new HttpsError('not-found', 'Pemain tujuan tidak ditemukan.');
      }
      if (myBlockSnap.exists || theirBlockSnap.exists) {
        throw new HttpsError(
          'failed-precondition',
          'Tidak dapat mengirim pesan karena ada status blokir.'
        );
      }

      const myChar = myCharSnap.data()!;
      if (Number(myChar.chatMutedUntilMs || 0) > nowMs) {
        const waitSec = Math.max(1, Math.ceil((Number(myChar.chatMutedUntilMs) - nowMs) / 1000));
        throw new HttpsError(
          'failed-precondition',
          `Pesan Anda sedang dibisukan sementara (${waitSec} detik lagi).`
        );
      }

      const targetChar = targetCharSnap.data()!;
      const targetPrivacy = normalizeSocialPrivacy(targetChar.socialPrivacy);
      if (targetPrivacy.allowDmFrom === 'friends' && !myFriendSnap.exists) {
        throw new HttpsError(
          'failed-precondition',
          'Pemain ini hanya menerima pesan pribadi dari teman.'
        );
      }
      const myName = String(myChar.name || 'Warga');
      const myUsername = typeof myChar.username === 'string' ? myChar.username : '';
      const targetName = String(targetChar.name || 'Warga');
      const targetUsername = typeof targetChar.username === 'string' ? targetChar.username : '';

      const prevUnread = (threadSnap.exists ? threadSnap.data()?.unreadCounts : null) as
        | Record<string, number>
        | null;
      const nextUnread = {
        [uid]: 0,
        [targetUid]: Number(prevUnread?.[targetUid] || 0) + 1,
      };
      const memberUids = uid < targetUid ? [uid, targetUid] : [targetUid, uid];
      const preview = cleanText.slice(0, 160);
      const ttlMs = socialConfig.dmExpireDays * 24 * 60 * 60 * 1000;

      tx.set(
        threadRef,
        {
          id: threadId,
          memberUids,
          memberMeta: {
            [uid]: { name: myName, username: myUsername },
            [targetUid]: { name: targetName, username: targetUsername },
          },
          lastMessageText: preview,
          lastSenderUid: uid,
          lastMessageAtMs: nowMs,
          unreadCounts: nextUnread,
          createdAtMs: threadSnap.exists ? Number(threadSnap.data()?.createdAtMs || nowMs) : nowMs,
          updatedAtMs: nowMs,
        },
        { merge: true }
      );

      tx.set(msgRef, {
        id: msgRef.id,
        threadId,
        senderUid: uid,
        senderName: myName,
        senderUsername: myUsername,
        text: cleanText,
        ...(clientMsgId ? { clientMsgId } : {}),
        createdAtMs: nowMs,
        expireAt: Timestamp.fromMillis(nowMs + ttlMs),
      });

      return { ok: true, threadId, messageId: msgRef.id, text: cleanText, createdAtMs: nowMs };
    });

    return result;
  }
);

export const createGroup = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan untuk membuat grup.');
    }

    const uid = request.auth.uid;
    const body = request.data as { name?: unknown; memberUids?: unknown };
    const validatedName = validateGroupName(body?.name, socialConfig);
    if (!validatedName.ok) {
      throw new HttpsError('invalid-argument', validatedName.error);
    }

    const rawInvites = Array.isArray(body?.memberUids) ? body.memberUids : [];
    const inviteUids = Array.from(
      new Set(
        rawInvites
          .filter((x): x is string => typeof x === 'string')
          .map((x) => x.trim())
          .filter((x) => SAFE_UID_RE.test(x) && x !== uid)
      )
    );

    if (inviteUids.length + 1 > socialConfig.maxGroupMembers) {
      throw new HttpsError(
        'invalid-argument',
        `Maksimal ${socialConfig.maxGroupMembers} anggota per grup.`
      );
    }

    const [myCharSnap, myGroupsSnap] = await Promise.all([
      db.collection('characters').doc(uid).get(),
      db
        .collectionGroup('group_members')
        .where('uid', '==', uid)
        .limit(socialConfig.maxGroupsPerPlayer + 1)
        .get(),
    ]);

    if (!myCharSnap.exists) {
      throw new HttpsError('not-found', 'Buat karakter terlebih dahulu.');
    }
    if (myGroupsSnap.size >= socialConfig.maxGroupsPerPlayer) {
      throw new HttpsError(
        'failed-precondition',
        `Anda sudah mencapai batas maksimal ${socialConfig.maxGroupsPerPlayer} grup.`
      );
    }

    // Validasi bahwa seluruh anggota awal adalah teman dan tidak diblokir
    const inviteChecks = await Promise.all(
      inviteUids.map(async (mUid) => {
        const [friendSnap, myBlock, theirBlock, mChar, mGroups] = await Promise.all([
          db.collection('friends').doc(uid).collection('list').doc(mUid).get(),
          db.collection('blocks').doc(uid).collection('blocked').doc(mUid).get(),
          db.collection('blocks').doc(mUid).collection('blocked').doc(uid).get(),
          db.collection('characters').doc(mUid).get(),
          db
            .collectionGroup('group_members')
            .where('uid', '==', mUid)
            .limit(socialConfig.maxGroupsPerPlayer + 1)
            .get(),
        ]);
        if (!friendSnap.exists || !mChar.exists) {
          throw new HttpsError(
            'failed-precondition',
            'Hanya teman yang dapat langsung ditambahkan ke grup baru.'
          );
        }
        if (myBlock.exists || theirBlock.exists) {
          throw new HttpsError('failed-precondition', 'Tidak dapat mengundang pemain yang diblokir.');
        }
        if (mGroups.size >= socialConfig.maxGroupsPerPlayer) {
          throw new HttpsError(
            'failed-precondition',
            `${String(mChar.data()?.name || 'Warga')} sudah mencapai batas grup.`
          );
        }
        return {
          uid: mUid,
          name: String(mChar.data()?.name || 'Warga'),
          username: typeof mChar.data()?.username === 'string' ? mChar.data()!.username : '',
        };
      })
    );

    const nowMs = Date.now();
    const myChar = myCharSnap.data()!;
    const myName = String(myChar.name || 'Warga');
    const myUsername = typeof myChar.username === 'string' ? myChar.username : '';

    const groupRef = db.collection('groups').doc();
    const groupId = groupRef.id;
    const initMsgRef = groupRef.collection('messages').doc();
    const initText = `Grup "${validatedName.name}" dibuat oleh ${myName}.`;
    const memberCount = 1 + inviteChecks.length;
    const ttlMs = socialConfig.dmExpireDays * 24 * 60 * 60 * 1000;

    const batch = db.batch();
    batch.set(groupRef, {
      id: groupId,
      name: validatedName.name,
      ownerUid: uid,
      memberCount,
      lastMessageText: initText,
      lastSenderUid: uid,
      lastSenderName: myName,
      lastMessageAtMs: nowMs,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    });

    batch.set(groupRef.collection('group_members').doc(uid), {
      groupId,
      groupName: validatedName.name,
      ownerUid: uid,
      memberCount,
      uid,
      name: myName,
      username: myUsername,
      role: 'owner',
      joinedAtMs: nowMs,
      unreadCount: 0,
      lastReadAtMs: nowMs,
      lastMessageText: initText,
      lastSenderUid: uid,
      lastSenderName: myName,
      lastMessageAtMs: nowMs,
    });

    for (const m of inviteChecks) {
      batch.set(groupRef.collection('group_members').doc(m.uid), {
        groupId,
        groupName: validatedName.name,
        ownerUid: uid,
        memberCount,
        uid: m.uid,
        name: m.name,
        username: m.username,
        role: 'member',
        joinedAtMs: nowMs,
        unreadCount: 1,
        lastReadAtMs: 0,
        lastMessageText: initText,
        lastSenderUid: uid,
        lastSenderName: myName,
        lastMessageAtMs: nowMs,
      });
    }

    batch.set(initMsgRef, {
      id: initMsgRef.id,
      groupId,
      senderUid: uid,
      senderName: myName,
      senderUsername: myUsername,
      text: initText,
      isSystem: true,
      createdAtMs: nowMs,
      expireAt: Timestamp.fromMillis(nowMs + ttlMs),
    });

    await batch.commit();
    return { ok: true, groupId, name: validatedName.name, memberCount };
  }
);

export const manageGroupMember = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan.');
    }

    const uid = request.auth.uid;
    const body = request.data as {
      groupId?: unknown;
      action?: unknown;
      targetUid?: unknown;
    };
    const groupId = typeof body?.groupId === 'string' ? body.groupId.trim() : '';
    const action = body?.action === 'add' || body?.action === 'remove' ? body.action : 'leave';
    const targetUid = typeof body?.targetUid === 'string' ? body.targetUid.trim() : '';

    if (!SAFE_UID_RE.test(groupId)) {
      throw new HttpsError('invalid-argument', 'ID grup tidak valid.');
    }
    if (action !== 'leave' && (!SAFE_UID_RE.test(targetUid) || targetUid === uid)) {
      throw new HttpsError('invalid-argument', 'Target anggota tidak valid.');
    }

    const groupRef = db.collection('groups').doc(groupId);
    const membersCol = groupRef.collection('group_members');
    const nowMs = Date.now();

    const outcome = await db.runTransaction(async (tx) => {
      const [groupSnap, allMembersSnap] = await Promise.all([
        tx.get(groupRef),
        tx.get(membersCol.limit(socialConfig.maxGroupMembers + 2)),
      ]);
      if (!groupSnap.exists) {
        throw new HttpsError('not-found', 'Grup tidak ditemukan.');
      }
      const groupData = groupSnap.data()!;
      const callerMember = allMembersSnap.docs.find((d) => d.id === uid);
      if (!callerMember) {
        throw new HttpsError('permission-denied', 'Anda bukan anggota grup ini.');
      }

      if (action === 'leave') {
        const remaining = allMembersSnap.docs.filter((d) => d.id !== uid);
        tx.delete(membersCol.doc(uid));
        if (remaining.length === 0) {
          tx.delete(groupRef);
          return { ok: true, groupId, action, disbanded: true };
        }
        const nextOwnerUid =
          groupData.ownerUid === uid ? String(remaining[0].data().uid) : String(groupData.ownerUid);
        const nextCount = remaining.length;
        tx.update(groupRef, {
          ownerUid: nextOwnerUid,
          memberCount: nextCount,
          updatedAtMs: nowMs,
        });
        for (const docSnap of remaining) {
          tx.update(docSnap.ref, {
            ownerUid: nextOwnerUid,
            memberCount: nextCount,
            role: docSnap.id === nextOwnerUid ? 'owner' : 'member',
          });
        }
        return { ok: true, groupId, action, disbanded: false, memberCount: nextCount };
      }

      if (action === 'add') {
        if (allMembersSnap.size >= socialConfig.maxGroupMembers) {
          throw new HttpsError(
            'failed-precondition',
            `Grup sudah penuh (maks ${socialConfig.maxGroupMembers} anggota).`
          );
        }
        if (allMembersSnap.docs.some((d) => d.id === targetUid)) {
          throw new HttpsError('already-exists', 'Pemain sudah tergabung di grup ini.');
        }

        const [friendSnap, myBlock, theirBlock, targetCharSnap, targetGroupsSnap] = await Promise.all([
          tx.get(db.collection('friends').doc(uid).collection('list').doc(targetUid)),
          tx.get(db.collection('blocks').doc(uid).collection('blocked').doc(targetUid)),
          tx.get(db.collection('blocks').doc(targetUid).collection('blocked').doc(uid)),
          tx.get(db.collection('characters').doc(targetUid)),
          tx.get(
            db
              .collectionGroup('group_members')
              .where('uid', '==', targetUid)
              .limit(socialConfig.maxGroupsPerPlayer + 1)
          ),
        ]);

        if (!friendSnap.exists || !targetCharSnap.exists) {
          throw new HttpsError('failed-precondition', 'Hanya teman Anda yang bisa ditambahkan ke grup.');
        }
        if (myBlock.exists || theirBlock.exists) {
          throw new HttpsError('failed-precondition', 'Tidak dapat menambah pemain yang diblokir.');
        }
        if (targetGroupsSnap.size >= socialConfig.maxGroupsPerPlayer) {
          throw new HttpsError('failed-precondition', 'Pemain tujuan sudah mencapai batas jumlah grup.');
        }

        const targetChar = targetCharSnap.data()!;
        const nextCount = allMembersSnap.size + 1;
        tx.update(groupRef, { memberCount: nextCount, updatedAtMs: nowMs });
        for (const docSnap of allMembersSnap.docs) {
          tx.update(docSnap.ref, { memberCount: nextCount });
        }
        tx.set(membersCol.doc(targetUid), {
          groupId,
          groupName: String(groupData.name || 'Grup Warga'),
          ownerUid: String(groupData.ownerUid),
          memberCount: nextCount,
          uid: targetUid,
          name: String(targetChar.name || 'Warga'),
          username: typeof targetChar.username === 'string' ? targetChar.username : '',
          role: 'member',
          joinedAtMs: nowMs,
          unreadCount: 0,
          lastReadAtMs: nowMs,
          lastMessageText: String(groupData.lastMessageText || ''),
          lastSenderUid: String(groupData.lastSenderUid || uid),
          lastSenderName: String(groupData.lastSenderName || ''),
          lastMessageAtMs: Number(groupData.lastMessageAtMs || nowMs),
        });
        return { ok: true, groupId, action, targetUid, memberCount: nextCount };
      }

      // action === 'remove'
      if (String(groupData.ownerUid) !== uid) {
        throw new HttpsError('permission-denied', 'Hanya pembuat grup yang dapat mengeluarkan anggota.');
      }
      const targetDoc = allMembersSnap.docs.find((d) => d.id === targetUid);
      if (!targetDoc) {
        throw new HttpsError('not-found', 'Anggota tidak ditemukan di grup ini.');
      }
      const remaining = allMembersSnap.docs.filter((d) => d.id !== targetUid);
      const nextCount = remaining.length;
      tx.delete(membersCol.doc(targetUid));
      tx.update(groupRef, { memberCount: nextCount, updatedAtMs: nowMs });
      for (const docSnap of remaining) {
        tx.update(docSnap.ref, { memberCount: nextCount });
      }
      return { ok: true, groupId, action, targetUid, memberCount: nextCount };
    });

    return outcome;
  }
);

export const sendGroupMessage = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan untuk mengirim pesan grup.');
    }

    const uid = request.auth.uid;
    const body = request.data as {
      groupId?: unknown;
      text?: unknown;
      clientMsgId?: unknown;
    };
    const groupId = typeof body?.groupId === 'string' ? body.groupId.trim() : '';
    if (!SAFE_UID_RE.test(groupId)) {
      throw new HttpsError('invalid-argument', 'ID grup tidak valid.');
    }

    const rawClientId = typeof body?.clientMsgId === 'string' ? body.clientMsgId.trim() : '';
    const clientMsgId = SAFE_CLIENT_MSG_ID_RE.test(rawClientId) ? rawClientId : undefined;

    let cleanText: string;
    try {
      cleanText = sanitizeSocialMessage(body?.text, socialConfig.groupMaxMessageLength);
    } catch (err) {
      throw new HttpsError('invalid-argument', (err as Error).message);
    }

    const nowMs = Date.now();
    const { deduped } = await enforceSocialRateLimit(
      `${uid}_grp`,
      socialConfig.groupCooldownMs,
      nowMs,
      clientMsgId
    );
    if (deduped) {
      return { ok: true, deduped: true, groupId, text: cleanText, clientMsgId };
    }

    const groupRef = db.collection('groups').doc(groupId);
    const membersCol = groupRef.collection('group_members');
    const myCharRef = db.collection('characters').doc(uid);
    const msgRef = clientMsgId
      ? groupRef.collection('messages').doc(`grp_${uid}_${clientMsgId}`)
      : groupRef.collection('messages').doc();

    const result = await db.runTransaction(async (tx) => {
      const [myCharSnap, groupSnap, membersSnap] = await Promise.all([
        tx.get(myCharRef),
        tx.get(groupRef),
        tx.get(membersCol.limit(socialConfig.maxGroupMembers + 2)),
      ]);

      if (!myCharSnap.exists) {
        throw new HttpsError('not-found', 'Karakter belum dibuat.');
      }
      if (!groupSnap.exists) {
        throw new HttpsError('not-found', 'Grup tidak ditemukan.');
      }
      if (!membersSnap.docs.some((d) => d.id === uid)) {
        throw new HttpsError('permission-denied', 'Anda bukan anggota grup ini.');
      }

      const myChar = myCharSnap.data()!;
      if (Number(myChar.chatMutedUntilMs || 0) > nowMs) {
        const waitSec = Math.max(1, Math.ceil((Number(myChar.chatMutedUntilMs) - nowMs) / 1000));
        throw new HttpsError(
          'failed-precondition',
          `Pesan Anda sedang dibisukan sementara (${waitSec} detik lagi).`
        );
      }

      const myName = String(myChar.name || 'Warga');
      const myUsername = typeof myChar.username === 'string' ? myChar.username : '';
      const preview = cleanText.slice(0, 160);
      const ttlMs = socialConfig.dmExpireDays * 24 * 60 * 60 * 1000;

      tx.update(groupRef, {
        lastMessageText: preview,
        lastSenderUid: uid,
        lastSenderName: myName,
        lastMessageAtMs: nowMs,
        updatedAtMs: nowMs,
      });

      for (const mDoc of membersSnap.docs) {
        const isSelf = mDoc.id === uid;
        tx.update(mDoc.ref, {
          lastMessageText: preview,
          lastSenderUid: uid,
          lastSenderName: myName,
          lastMessageAtMs: nowMs,
          ...(isSelf ? { unreadCount: 0, lastReadAtMs: nowMs } : { unreadCount: FieldValue.increment(1) }),
        });
      }

      tx.set(msgRef, {
        id: msgRef.id,
        groupId,
        senderUid: uid,
        senderName: myName,
        senderUsername: myUsername,
        text: cleanText,
        ...(clientMsgId ? { clientMsgId } : {}),
        createdAtMs: nowMs,
        expireAt: Timestamp.fromMillis(nowMs + ttlMs),
      });

      return { ok: true, groupId, messageId: msgRef.id, text: cleanText, createdAtMs: nowMs };
    });

    return result;
  }
);

export const markChatRead = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan.');
    }

    const uid = request.auth.uid;
    const body = request.data as { kind?: unknown; targetId?: unknown };
    const kind = body?.kind === 'group' ? 'group' : 'dm';
    const targetId = typeof body?.targetId === 'string' ? body.targetId.trim() : '';

    if (!SAFE_PAIR_ID_RE.test(targetId)) {
      throw new HttpsError('invalid-argument', 'ID percakapan tidak valid.');
    }

    const nowMs = Date.now();
    if (kind === 'dm') {
      const threadRef = db.collection('dm_threads').doc(targetId);
      const snap = await threadRef.get();
      if (!snap.exists) return { ok: true, kind, targetId };
      const members = Array.isArray(snap.data()?.memberUids) ? (snap.data()!.memberUids as string[]) : [];
      if (!members.includes(uid)) {
        throw new HttpsError('permission-denied', 'Bukan peserta percakapan ini.');
      }
      await threadRef.update({ [`unreadCounts.${uid}`]: 0 });
      return { ok: true, kind, targetId };
    }

    const memberRef = db.collection('groups').doc(targetId).collection('group_members').doc(uid);
    const memberSnap = await memberRef.get();
    if (!memberSnap.exists) return { ok: true, kind, targetId };
    await memberRef.update({ unreadCount: 0, lastReadAtMs: nowMs });
    return { ok: true, kind, targetId };
  }
);

export const updateSocialPrivacy = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan untuk mengubah privasi HP.');
    }

    const uid = request.auth.uid;
    const nowMs = Date.now();
    await enforceSocialRateLimit(`${uid}_privacy`, socialConfig.privacyUpdateCooldownMs, nowMs);

    const charRef = db.collection('characters').doc(uid);
    const outcome = await db.runTransaction(async (tx) => {
      const charSnap = await tx.get(charRef);
      if (!charSnap.exists) {
        throw new HttpsError('not-found', 'Karakter belum dibuat.');
      }
      const charData = charSnap.data()!;
      const currentPrivacy = normalizeSocialPrivacy(charData.socialPrivacy);
      const nextPrivacy: SocialPrivacySettings = normalizeSocialPrivacy(
        request.data,
        currentPrivacy
      );

      tx.update(charRef, {
        socialPrivacy: nextPrivacy,
        updatedAt: Timestamp.fromMillis(nowMs),
      });

      const currentUsername =
        typeof charData.username === 'string' ? charData.username.trim().toLowerCase() : '';
      if (currentUsername) {
        const unameRef = db.collection('usernames').doc(currentUsername);
        const unameSnap = await tx.get(unameRef);
        if (unameSnap.exists && unameSnap.data()?.uid === uid) {
          tx.update(unameRef, {
            searchable: nextPrivacy.searchable,
            updatedAtMs: nowMs,
          });
        }
      }

      return { ok: true, socialPrivacy: nextPrivacy };
    });

    return outcome;
  }
);
