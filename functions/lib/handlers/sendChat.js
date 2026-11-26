"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.scheduledChatCleanup = exports.reportChatMessage = exports.toggleBlockPlayer = exports.sendChat = void 0;
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const chat_json_1 = __importDefault(require("../config/chat.json"));
const firebase_1 = require("../helpers/firebase");
const profanity_1 = require("../helpers/profanity");
const social_1 = require("../helpers/social");
const SAFE_CLIENT_MSG_ID_RE = /^[a-zA-Z0-9_-]{4,64}$/;
const SAFE_UID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
exports.sendChat = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan untuk mengirim chat.');
    }
    const uid = request.auth.uid;
    const data = request.data;
    const channel = data?.channel === 'local' ? 'local' : 'global';
    const rawClientId = typeof data?.clientMsgId === 'string' ? data.clientMsgId.trim() : '';
    const clientMsgId = SAFE_CLIENT_MSG_ID_RE.test(rawClientId) ? rawClientId : undefined;
    const clientBusinessId = typeof data?.inBusinessId === 'string' && SAFE_UID_RE.test(data.inBusinessId.trim())
        ? data.inBusinessId.trim()
        : null;
    let cleanMessage;
    try {
        cleanMessage = (0, profanity_1.sanitizeAndFilterMessage)(data?.message);
    }
    catch (err) {
        throw new https_1.HttpsError('invalid-argument', err.message);
    }
    const nowMs = Date.now();
    const normMsg = (0, profanity_1.normalizeSpamComparison)(cleanMessage);
    // 1. Pembacaan paralel: karakter (+ posisi RTDB / Firestore world_presence bila channel lokal)
    const charPromise = firebase_1.db.collection('characters').doc(uid).get();
    const posPromise = channel === 'local' ? firebase_1.rtdb.ref(`players/${uid}`).get().catch(() => null) : Promise.resolve(null);
    const presencePromise = channel === 'local' ? firebase_1.rtdb.ref(`presence/${uid}`).get().catch(() => null) : Promise.resolve(null);
    const wpPromise = channel === 'local'
        ? firebase_1.db.collection('world_presence').doc(uid).get().catch(() => null)
        : Promise.resolve(null);
    const [charDoc, rtdbPlayerSnap, rtdbPresenceSnap, wpSnap] = await Promise.all([
        charPromise,
        posPromise,
        presencePromise,
        wpPromise,
    ]);
    if (!charDoc.exists) {
        throw new https_1.HttpsError('not-found', 'Buat karakter terlebih dahulu sebelum chat.');
    }
    const charData = charDoc.data();
    const senderName = String(charData.name || 'Warga');
    const mutedUntilMs = Number(charData.chatMutedUntilMs || 0);
    if (mutedUntilMs > nowMs) {
        const waitSec = Math.max(1, Math.ceil((mutedUntilMs - nowMs) / 1000));
        throw new https_1.HttpsError('failed-precondition', `Chat Anda sedang dibisukan sementara (${waitSec} detik lagi).`);
    }
    // 2. Atomic rate-limit + clientMsgId idempotency + anti-spam berulang di RTDB (fallback Firestore bila RTDB tidak aktif)
    const rateRef = firebase_1.rtdb.ref(`rateLimits/${uid}`);
    let deduped = false;
    let rateLimited = false;
    let spamBlocked = false;
    try {
        await rateRef.transaction((rawCurrent) => {
            deduped = false;
            rateLimited = false;
            spamBlocked = false;
            const cur = (rawCurrent || {});
            const existingRecent = cur.recentClientIds || {};
            if (clientMsgId && existingRecent[clientMsgId]) {
                deduped = true;
                return undefined;
            }
            const lastAt = Number(cur.lastChatAt || 0);
            if (lastAt > 0 && nowMs - lastAt < chat_json_1.default.rateLimitMs) {
                rateLimited = true;
                return undefined;
            }
            const sameMsg = normMsg.length > 0 &&
                cur.lastMsgNorm === normMsg &&
                nowMs - Number(cur.lastMsgAt || 0) < chat_json_1.default.duplicateWindowMs;
            const nextRepeatCount = sameMsg ? Number(cur.repeatCount || 1) + 1 : 1;
            if (nextRepeatCount > chat_json_1.default.spamRepeatLimit) {
                spamBlocked = true;
                return undefined;
            }
            const prunedClientIds = {};
            for (const [cid, ts] of Object.entries(existingRecent)) {
                if (nowMs - Number(ts) < 120_000) {
                    prunedClientIds[cid] = Number(ts);
                }
            }
            if (clientMsgId) {
                prunedClientIds[clientMsgId] = nowMs;
            }
            return {
                lastChatAt: nowMs,
                lastMsgNorm: normMsg,
                lastMsgAt: nowMs,
                repeatCount: nextRepeatCount,
                recentClientIds: prunedClientIds,
            };
        });
    }
    catch {
        // RTDB tidak aktif di environment Firestore-only — lakukan pemeriksaan ringan
        deduped = false;
        rateLimited = false;
        spamBlocked = false;
    }
    if (deduped) {
        return { ok: true, deduped: true, channel, message: cleanMessage, clientMsgId };
    }
    if (rateLimited) {
        throw new https_1.HttpsError('resource-exhausted', 'Chat terlalu cepat, tunggu sebentar.');
    }
    if (spamBlocked) {
        throw new https_1.HttpsError('resource-exhausted', 'Jangan mengirim pesan yang sama berulang kali (anti-spam).');
    }
    // 3. Penulisan pesan sesuai channel dengan TTL & isolasi ruangan
    if (channel === 'global') {
        const ttlMs = chat_json_1.default.globalLogTtlDays * 24 * 60 * 60 * 1000;
        const payload = {
            senderUid: uid,
            senderName,
            message: cleanMessage,
            channel: 'global',
            ...(clientMsgId ? { clientMsgId } : {}),
            createdAt: firestore_1.Timestamp.fromMillis(nowMs),
            expireAt: firestore_1.Timestamp.fromMillis(nowMs + ttlMs),
        };
        if (clientMsgId) {
            await firebase_1.db.collection('chat_logs').doc(`g_${uid}_${clientMsgId}`).set(payload);
        }
        else {
            await firebase_1.db.collection('chat_logs').add(payload);
        }
    }
    else {
        const wpData = wpSnap && wpSnap.exists ? wpSnap.data() : null;
        const playerPos = rtdbPlayerSnap && rtdbPlayerSnap.exists()
            ? rtdbPlayerSnap.val()
            : wpData && typeof wpData.x === 'number' && typeof wpData.z === 'number'
                ? { x: wpData.x, z: wpData.z }
                : charData.lastPosition;
        const presenceVal = rtdbPresenceSnap && rtdbPresenceSnap.exists()
            ? rtdbPresenceSnap.val()
            : wpData
                ? {
                    inInteriorId: wpData.inInteriorId ?? null,
                    inHomeId: wpData.inHomeId ?? null,
                    inBusinessId: wpData.inBusinessId ?? null,
                    currentZone: typeof wpData.zone === 'string' ? wpData.zone : undefined,
                }
                : null;
        const zone = String(presenceVal?.currentZone || charData.currentZone || 'cicalengka');
        const interiorId = typeof charData.currentInteriorId === 'string' && charData.currentInteriorId
            ? charData.currentInteriorId
            : presenceVal?.inInteriorId ?? null;
        const homeId = typeof charData.currentHomeId === 'string' && charData.currentHomeId && !interiorId
            ? charData.currentHomeId
            : presenceVal?.inHomeId ?? null;
        const businessId = !interiorId && !homeId ? presenceVal?.inBusinessId ?? clientBusinessId : null;
        try {
            await firebase_1.rtdb.ref('localChat').push({
                ...(clientMsgId ? { clientMsgId } : {}),
                senderUid: uid,
                senderName,
                message: cleanMessage,
                x: Number(playerPos?.x ?? 0),
                z: Number(playerPos?.z ?? -42),
                zone,
                interiorId: interiorId || null,
                homeId: homeId || null,
                businessId: businessId || null,
                createdAt: nowMs,
            });
        }
        catch {
            // Fallback Firestore world_presence sudah menyinkronkan localBubble dari klien
        }
    }
    return { ok: true, channel, message: cleanMessage, clientMsgId };
});
exports.toggleBlockPlayer = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    }
    const uid = request.auth.uid;
    const data = request.data;
    const targetUid = typeof data?.targetUid === 'string' ? data.targetUid.trim() : '';
    if (!SAFE_UID_RE.test(targetUid) || targetUid === uid) {
        throw new https_1.HttpsError('invalid-argument', 'Target pemain tidak valid.');
    }
    const block = data?.block !== false;
    const blockRef = firebase_1.db.collection('blocks').doc(uid).collection('blocked').doc(targetUid);
    const pairId = (0, social_1.buildFriendPairId)(uid, targetUid);
    const myFriendRef = firebase_1.db.collection('friends').doc(uid).collection('list').doc(targetUid);
    const theirFriendRef = firebase_1.db.collection('friends').doc(targetUid).collection('list').doc(uid);
    const reqRef = firebase_1.db.collection('friend_requests').doc(pairId);
    if (block) {
        const targetName = typeof data?.targetName === 'string' && data.targetName.trim()
            ? data.targetName.trim().slice(0, 32)
            : 'Warga';
        await firebase_1.db.runTransaction(async (tx) => {
            const reqSnap = await tx.get(reqRef);
            tx.set(blockRef, {
                targetUid,
                targetName,
                createdAtMs: Date.now(),
            });
            tx.delete(myFriendRef);
            tx.delete(theirFriendRef);
            if (reqSnap.exists) {
                tx.delete(reqRef);
            }
        });
    }
    else {
        await blockRef.delete();
    }
    return { ok: true, targetUid, blocked: block };
});
exports.reportChatMessage = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan untuk melaporkan pesan.');
    }
    const reporterUid = request.auth.uid;
    const data = request.data;
    const targetUid = typeof data?.targetUid === 'string' ? data.targetUid.trim() : '';
    if (!SAFE_UID_RE.test(targetUid) || targetUid === reporterUid) {
        throw new https_1.HttpsError('invalid-argument', 'Target laporan tidak valid.');
    }
    const reasonRaw = typeof data?.reason === 'string' ? data.reason.trim() : 'Spam / kata kasar';
    const reason = reasonRaw.slice(0, chat_json_1.default.maxReportReasonLength) || 'Spam / kata kasar';
    const excerpt = typeof data?.excerpt === 'string' ? data.excerpt.trim().slice(0, chat_json_1.default.maxMessageLength) : '';
    const messageId = typeof data?.messageId === 'string' && SAFE_UID_RE.test(data.messageId.trim())
        ? data.messageId.trim()
        : null;
    const channel = data?.channel === 'local' || data?.channel === 'dm' ? data.channel : 'global';
    const nowMs = Date.now();
    // Cegah laporan duplikat dari pelapor yang sama dalam 1 jam untuk target sama
    const reportKey = `${reporterUid}_${targetUid}`;
    const reportRef = firebase_1.db.collection('chat_reports').doc(reportKey);
    const recentSnap = await reportRef.get();
    if (recentSnap.exists && nowMs - Number(recentSnap.data()?.createdAtMs || 0) < 3_600_000) {
        throw new https_1.HttpsError('already-exists', 'Anda sudah melaporkan pemain ini baru-baru ini.');
    }
    await reportRef.set({
        reporterUid,
        targetUid,
        targetName: typeof data?.targetName === 'string' ? data.targetName.trim().slice(0, 32) : 'Warga',
        messageId,
        channel,
        excerpt,
        reason,
        createdAtMs: nowMs,
        expireAt: firestore_1.Timestamp.fromMillis(nowMs + 30 * 24 * 60 * 60 * 1000),
    });
    // Hitung total pelapor unik dalam 30 menit terakhir; bila mencapai ambang, auto-mute sementara
    const recentTargetReports = await firebase_1.db
        .collection('chat_reports')
        .where('targetUid', '==', targetUid)
        .where('createdAtMs', '>=', nowMs - 1_800_000)
        .limit(chat_json_1.default.autoMuteReportsThreshold + 1)
        .get();
    let autoMuted = false;
    if (recentTargetReports.size >= chat_json_1.default.autoMuteReportsThreshold) {
        await firebase_1.db
            .collection('characters')
            .doc(targetUid)
            .update({
            chatMutedUntilMs: nowMs + chat_json_1.default.autoMuteDurationMs,
            chatMuteReason: 'Laporan beruntun warga',
        })
            .catch(() => { });
        autoMuted = true;
    }
    return { ok: true, autoMuted };
});
exports.scheduledChatCleanup = (0, scheduler_1.onSchedule)({ region: firebase_1.FUNCTIONS_REGION, schedule: 'every 15 minutes' }, async () => {
    const cutoffMs = Date.now() - chat_json_1.default.localChatHistoryTtlMs;
    const oldSnap = await firebase_1.rtdb
        .ref('localChat')
        .orderByChild('createdAt')
        .endAt(cutoffMs)
        .limitToFirst(200)
        .get();
    if (!oldSnap.exists())
        return;
    const updates = {};
    oldSnap.forEach((child) => {
        if (child.key) {
            updates[child.key] = null;
        }
        return false;
    });
    if (Object.keys(updates).length > 0) {
        await firebase_1.rtdb.ref('localChat').update(updates);
    }
});
//# sourceMappingURL=sendChat.js.map