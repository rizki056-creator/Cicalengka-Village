"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.chatWithNpc = exports.executeNpcAction = exports.getNpcOptions = exports.advanceNpcDialogue = exports.talkToNpc = void 0;
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const dialogueEngine_1 = require("../helpers/dialogueEngine");
const firebase_1 = require("../helpers/firebase");
const law_1 = require("../helpers/law");
const ledger_1 = require("../helpers/ledger");
const location_1 = require("../helpers/location");
const market_1 = require("../helpers/market");
const npcSchedule_1 = require("../helpers/npcSchedule");
const phase2_1 = require("../helpers/phase2");
function getTodayDateKey(nowMs) {
    const d = new Date(nowMs);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}
const dialoguesBundle = law_1.dialoguesConfig;
async function handleBranchingDialogueRequest(uid, data, nowMs) {
    const npcId = typeof data?.npcId === 'string' ? data.npcId.trim() : '';
    const requestedNodeId = typeof data?.nodeId === 'string' ? data.nodeId.trim() : undefined;
    const choiceId = typeof data?.choiceId === 'string' ? data.choiceId.trim() : undefined;
    if (!npcId)
        throw new https_1.HttpsError('invalid-argument', 'ID NPC diperlukan.');
    const npcLookup = (0, npcSchedule_1.getDeterministicNpcById)(npcId, nowMs);
    if (!npcLookup) {
        throw new https_1.HttpsError('not-found', 'Warga NPC tidak ditemukan.');
    }
    const { def: npcDef, pose: npcPose } = npcLookup;
    const charRef = firebase_1.db.collection('characters').doc(uid);
    const memId = `${npcId}_${uid}`;
    const memRef = firebase_1.db.collection('npc_memory').doc(memId);
    const questColRef = charRef.collection('quest_log');
    const [charSnap, memSnap, questSnap] = await Promise.all([
        charRef.get(),
        memRef.get(),
        questColRef.limit(30).get(),
    ]);
    if (!charSnap.exists)
        throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
    const charData = charSnap.data();
    const npcDialogBaseRadius = location_1.NPC_INTERACT_RADIUS_METERS + location_1.SENSOR_MARGIN_METERS + location_1.INTERACT_HYSTERESIS_METERS + 4.5;
    await (0, location_1.assertNearPoint)(firebase_1.rtdb, uid, charData, {
        x: npcPose.x,
        z: npcPose.z,
        zone: 'cicalengka',
        label: npcDef.name,
        baseRadiusMeters: npcDialogBaseRadius,
    }, `Dekati ${npcDef.name} terlebih dahulu untuk berbicara.`);
    if (npcPose.isSleeping) {
        throw new https_1.HttpsError('failed-precondition', `${npcDef.name} sedang beristirahat tidur. Kembali lagi nanti.`);
    }
    const clock = (0, law_1.getGameClockFromMs)(nowMs);
    const timeOfDay = (0, dialogueEngine_1.getDialogueTimeOfDay)(clock.gameHour);
    const weather = (0, dialogueEngine_1.getDeterministicWeather)(clock.daySeed, clock.gameHour);
    const questStatuses = {};
    for (const qDoc of questSnap.docs) {
        const qData = qDoc.data();
        const qId = String(qData.questId || '');
        const status = String(qData.status || '');
        if (!qId)
            continue;
        if (status === 'active') {
            questStatuses[qId] = 'active';
        }
        else if (status === 'completed' && !questStatuses[qId]) {
            questStatuses[qId] = 'completed';
        }
    }
    const prevMem = memSnap.exists ? memSnap.data() : {};
    const currentAffinity = Math.max(0, Math.min(100, Number(prevMem.affinity ?? 50)));
    const currentFlags = Array.isArray(prevMem.flags)
        ? prevMem.flags.map((f) => String(f)).slice(0, dialoguesBundle.maxFlagsPerNpcMemory || 24)
        : [];
    const prevSummary = String(prevMem.summary || '');
    const evalCtx = {
        npcId,
        npcName: npcDef.name,
        npcRole: npcDef.role,
        npcActivity: npcPose.activity,
        zoneTag: npcPose.zoneTag,
        playerName: String(charData.name || 'Warga'),
        playerJobId: charData.currentJob?.jobId ? String(charData.currentJob.jobId) : null,
        playerJobTitle: String(charData.currentJob?.title || 'Warga Umum'),
        playerReputation: Number(charData.reputation ?? 50),
        playerWantedLevel: Number(charData.wantedLevel ?? 0),
        playerMoney: Number(charData.money ?? 0),
        affinity: currentAffinity,
        flags: currentFlags,
        questStatuses,
        dayIndex: clock.dayIndex,
        timeOfDay,
        weather,
    };
    const tree = (0, dialogueEngine_1.resolveTreeForNpc)(npcId, npcDef.role, dialoguesBundle);
    if (!tree) {
        throw new https_1.HttpsError('internal', 'Konfigurasi pohon dialog NPC tidak tersedia.');
    }
    let nextAffinity = currentAffinity;
    let nextFlags = [...currentFlags];
    let nextSummary = prevSummary;
    let targetNodeId = requestedNodeId;
    let uiHint;
    let actionTrigger;
    let dialogueEnded = false;
    let chosenLabel = '';
    let affinityDeltaApplied = 0;
    if (choiceId) {
        const sourceNodeId = requestedNodeId && tree.nodes[requestedNodeId] ? requestedNodeId : tree.rootNodeId;
        const sourceNode = tree.nodes[sourceNodeId];
        if (!sourceNode) {
            throw new https_1.HttpsError('invalid-argument', 'Simpul dialog sumber tidak ditemukan.');
        }
        const selectedChoice = (sourceNode.choices || []).find((c) => c.id === choiceId);
        if (!selectedChoice) {
            throw new https_1.HttpsError('invalid-argument', 'Pilihan dialog tidak ditemukan.');
        }
        if (!(0, dialogueEngine_1.evaluateDialogueCondition)(selectedChoice.condition, evalCtx)) {
            throw new https_1.HttpsError('failed-precondition', 'Syarat untuk memilih opsi dialog tersebut belum terpenuhi.');
        }
        chosenLabel = selectedChoice.label;
        const fx = selectedChoice.effects;
        if (fx?.affinityDelta) {
            const maxDelta = Math.max(1, Number(dialoguesBundle.maxAffinityDeltaPerChoice || 4));
            const clampedDelta = Math.max(-maxDelta, Math.min(maxDelta, fx.affinityDelta));
            const cooldownMs = Math.max(0, Number(dialoguesBundle.affinityGainCooldownMs || 60_000));
            const lastGainMs = Number(prevMem.lastAffinityGainAtMs || 0);
            if (clampedDelta < 0 || nowMs - lastGainMs >= cooldownMs) {
                nextAffinity = Math.max(0, Math.min(100, currentAffinity + clampedDelta));
                affinityDeltaApplied = nextAffinity - currentAffinity;
            }
        }
        if (fx?.setFlags && fx.setFlags.length > 0) {
            const merged = new Set(nextFlags);
            for (const f of fx.setFlags) {
                if (f)
                    merged.add(String(f));
            }
            nextFlags = Array.from(merged).slice(-(dialoguesBundle.maxFlagsPerNpcMemory || 24));
        }
        if (fx?.clearFlags && fx.clearFlags.length > 0) {
            const clearSet = new Set(fx.clearFlags.map(String));
            nextFlags = nextFlags.filter((f) => !clearSet.has(f));
        }
        if (fx?.summaryNote) {
            const maxChars = Math.max(80, Number(dialoguesBundle.maxSummaryChars || 280));
            const combined = prevSummary ? `${prevSummary} | ${fx.summaryNote}` : fx.summaryNote;
            nextSummary = combined.slice(-maxChars);
        }
        uiHint = fx?.uiHint;
        actionTrigger = fx?.actionTrigger;
        if (selectedChoice.nextNodeId === null) {
            dialogueEnded = true;
            targetNodeId = undefined;
        }
        else {
            targetNodeId = selectedChoice.nextNodeId;
        }
        const retentionMs = Number(dialoguesBundle.memoryRetentionDays || 30) * 86_400_000;
        await firebase_1.db.runTransaction(async (tx) => {
            const freshMemSnap = await tx.get(memRef);
            const freshMem = freshMemSnap.exists ? freshMemSnap.data() : {};
            const lastGainMs = Number(freshMem.lastAffinityGainAtMs || 0);
            const cooldownMs = Math.max(0, Number(dialoguesBundle.affinityGainCooldownMs || 60_000));
            let txAffinity = Math.max(0, Math.min(100, Number(freshMem.affinity ?? 50)));
            if (affinityDeltaApplied > 0 && nowMs - lastGainMs >= cooldownMs) {
                txAffinity = Math.max(0, Math.min(100, txAffinity + affinityDeltaApplied));
            }
            else if (affinityDeltaApplied < 0) {
                txAffinity = Math.max(0, Math.min(100, txAffinity + affinityDeltaApplied));
            }
            nextAffinity = txAffinity;
            tx.set(memRef, {
                id: memId,
                npcId,
                uid,
                affinity: txAffinity,
                flags: nextFlags,
                summary: nextSummary,
                interactionCount: Number(freshMem.interactionCount || 0) + 1,
                lastActivity: npcPose.activity,
                lastMessageAtMs: nowMs,
                ...(affinityDeltaApplied > 0 ? { lastAffinityGainAtMs: nowMs } : {}),
                expiresAtMs: nowMs + retentionMs,
            }, { merge: true });
        });
    }
    else if (!memSnap.exists) {
        const retentionMs = Number(dialoguesBundle.memoryRetentionDays || 30) * 86_400_000;
        await memRef.set({
            id: memId,
            npcId,
            uid,
            affinity: currentAffinity,
            flags: currentFlags,
            summary: prevSummary,
            interactionCount: 1,
            lastActivity: npcPose.activity,
            lastMessageAtMs: nowMs,
            expiresAtMs: nowMs + retentionMs,
        }, { merge: true });
    }
    const updatedCtx = {
        ...evalCtx,
        affinity: nextAffinity,
        flags: nextFlags,
    };
    if (dialogueEnded) {
        return {
            ok: true,
            npcId,
            npcName: npcDef.name,
            npcRole: npcDef.role,
            activity: npcPose.activity,
            zoneTag: npcPose.zoneTag,
            treeId: tree.id,
            nodeId: null,
            reply: `Baik, ${evalCtx.playerName}. Sampai jumpa lagi di sekitar ${npcPose.zoneTag.replace(/_/g, ' ')}.`,
            choices: [],
            endDialogue: true,
            chosenLabel,
            uiHint,
            actionTrigger,
            affinity: nextAffinity,
            flags: nextFlags,
            summary: nextSummary,
            timeOfDay,
            weather,
        };
    }
    const rendered = (0, dialogueEngine_1.renderDialogueNode)(tree, targetNodeId, updatedCtx);
    return {
        ok: true,
        npcId,
        npcName: npcDef.name,
        npcRole: npcDef.role,
        activity: npcPose.activity,
        zoneTag: npcPose.zoneTag,
        treeId: rendered.treeId,
        nodeId: rendered.nodeId,
        reply: rendered.text,
        choices: rendered.choices,
        endDialogue: rendered.endDialogue,
        chosenLabel,
        uiHint,
        actionTrigger,
        affinity: nextAffinity,
        flags: nextFlags,
        summary: nextSummary,
        timeOfDay,
        weather,
    };
}
/**
 * 1. talkToNpc & advanceNpcDialogue: Sistem dialog NPC bercabang berbasis JSON skrip & memori NPC.
 */
exports.talkToNpc = (0, https_1.onCall)({
    region: firebase_1.FUNCTIONS_REGION,
    enforceAppCheck: firebase_1.ENFORCE_APP_CHECK,
}, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    await (0, law_1.ensurePhase6Configs)();
    return handleBranchingDialogueRequest(request.auth.uid, (request.data || {}), Date.now());
});
exports.advanceNpcDialogue = (0, https_1.onCall)({
    region: firebase_1.FUNCTIONS_REGION,
    enforceAppCheck: firebase_1.ENFORCE_APP_CHECK,
}, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    await (0, law_1.ensurePhase6Configs)();
    return handleBranchingDialogueRequest(request.auth.uid, (request.data || {}), Date.now());
});
/**
 * 2. getNpcOptions: Mengembalikan opsi aksi terstruktur, stok NPC, & quest relevan untuk NPC tersebut.
 */
exports.getNpcOptions = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    await (0, law_1.ensurePhase6Configs)();
    const uid = request.auth.uid;
    const body = request.data;
    const npcId = typeof body?.npcId === 'string' ? body.npcId.trim() : '';
    const nowMs = Date.now();
    if (!npcId)
        throw new https_1.HttpsError('invalid-argument', 'ID NPC diperlukan.');
    const npcLookup = (0, npcSchedule_1.getDeterministicNpcById)(npcId, nowMs);
    if (!npcLookup)
        throw new https_1.HttpsError('not-found', 'NPC tidak ditemukan.');
    const { def: npcDef, pose: npcPose } = npcLookup;
    const [memSnap, npcStateSnap, questLogsSnap] = await Promise.all([
        firebase_1.db.collection('npc_memory').doc(`${npcId}_${uid}`).get(),
        firebase_1.db.collection('npc_state').doc(npcId).get(),
        firebase_1.db.collection('characters').doc(uid).collection('quest_log').limit(20).get(),
    ]);
    const mem = memSnap.exists ? memSnap.data() : {};
    const npcState = npcStateSnap.exists ? npcStateSnap.data() : {};
    const activeLogs = questLogsSnap.docs
        .map((d) => d.data())
        .filter((q) => q.status === 'active');
    const dateKey = getTodayDateKey(nowMs);
    const completedTodayIds = new Set(questLogsSnap.docs
        .map((d) => d.data())
        .filter((q) => q.status === 'completed' && (q.dayKey === dateKey || q.dateKey === dateKey))
        .map((q) => String(q.questId)));
    const activeQuestIds = new Set(activeLogs.map((q) => String(q.questId)));
    const options = [
        { actionId: 'greet', label: 'Sapa Ramah (+Keakraban)', category: 'social' },
        { actionId: 'ask_rumor', label: 'Tanya Situasi & Kabar Pasar', category: 'social' },
    ];
    for (const q of law_1.questsConfig.quests) {
        if (!q.active)
            continue;
        if (activeQuestIds.has(q.id)) {
            if (q.npcId === npcId || q.objective.targetNpcId === npcId) {
                options.push({
                    actionId: 'complete_quest',
                    label: `Selesaikan Tugas: ${q.title}`,
                    category: 'quest',
                    questId: q.id,
                });
            }
        }
        else if (q.npcId === npcId && !completedTodayIds.has(q.id)) {
            options.push({
                actionId: 'accept_quest',
                label: `Ambil Tugas: ${q.title} (+Rp ${q.rewardMoney.toLocaleString('id-ID')})`,
                category: 'quest',
                questId: q.id,
            });
        }
    }
    if (['pedagang', 'pedagang_grosir', 'petani'].includes(npcDef.role)) {
        for (const itemId of npcDef.defaultInventory) {
            const meta = (0, market_1.getProductMeta)(itemId);
            if (meta) {
                options.push({
                    actionId: 'buy_npc_item',
                    label: `Beli ${meta.name} (Rp ${meta.suggestedRetail.toLocaleString('id-ID')})`,
                    category: 'trade',
                    itemId,
                    price: meta.suggestedRetail,
                });
            }
        }
    }
    if (npcDef.role.startsWith('polisi')) {
        options.push({
            actionId: 'open_law_panel',
            label: 'Buka Panel Hukum & Laporan Polisi',
            category: 'service',
            uiHint: 'law_panel',
        });
    }
    else if (npcDef.role === 'agen_properti') {
        options.push({
            actionId: 'open_agent_panel',
            label: 'Buka Bursa Kavling & Agen Properti',
            category: 'service',
            uiHint: 'agent_panel',
        });
    }
    else if (npcDef.role === 'pegawai_bank') {
        options.push({
            actionId: 'open_mortgage_panel',
            label: 'Ajukan / Cek Simulasi KPR Bank',
            category: 'service',
            uiHint: 'mortgage_panel',
        });
    }
    else if (npcDef.role === 'pejabat_desa') {
        options.push({
            actionId: 'open_land_panel',
            label: 'Urus IMB & Sertifikat Tanah Desa',
            category: 'service',
            uiHint: 'land_panel',
        });
    }
    else if (npcDef.role === 'kontraktor') {
        options.push({
            actionId: 'open_construction_panel',
            label: 'Konsultasi Bangun Rumah & Renovasi',
            category: 'service',
            uiHint: 'construction_panel',
        });
    }
    return {
        ok: true,
        npcId,
        name: npcDef.name,
        role: npcDef.role,
        personality: npcDef.personality,
        activity: npcPose.activity,
        zoneTag: npcPose.zoneTag,
        isSleeping: npcPose.isSleeping,
        affinity: Number(mem.affinity ?? 50),
        flags: Array.isArray(mem.flags) ? mem.flags.map(String) : [],
        summary: String(mem.summary || ''),
        mood: String(npcState.mood || 'ramah'),
        options,
    };
});
/**
 * 3. executeNpcAction: Eksekusi aksi terstruktur NPC dengan validasi server & transaksi atomik.
 */
exports.executeNpcAction = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    await (0, law_1.ensurePhase6Configs)();
    const uid = request.auth.uid;
    const body = request.data;
    const npcId = typeof body?.npcId === 'string' ? body.npcId.trim() : '';
    const actionId = typeof body?.actionId === 'string' ? body.actionId.trim() : '';
    const nowMs = Date.now();
    if (!npcId || !actionId) {
        throw new https_1.HttpsError('invalid-argument', 'ID NPC dan ID aksi diperlukan.');
    }
    const npcLookup = (0, npcSchedule_1.getDeterministicNpcById)(npcId, nowMs);
    if (!npcLookup)
        throw new https_1.HttpsError('not-found', 'NPC tidak ditemukan.');
    const { def: npcDef, pose: npcPose } = npcLookup;
    const uiMap = {
        open_law_panel: { uiHint: 'law_panel', message: 'Membuka layanan hukum Polsek Cicalengka.' },
        open_agent_panel: { uiHint: 'agent_panel', message: 'Membuka bursa kavling & agen properti.' },
        open_mortgage_panel: { uiHint: 'mortgage_panel', message: 'Membuka simulasi & pengajuan KPR Bank.' },
        open_land_panel: { uiHint: 'land_panel', message: 'Membuka layanan kavling & perizinan IMB.' },
        open_construction_panel: { uiHint: 'construction_panel', message: 'Membuka jadwal pembangunan & renovasi.' },
    };
    if (uiMap[actionId]) {
        return { ok: true, actionId, ...uiMap[actionId] };
    }
    const charRef = firebase_1.db.collection('characters').doc(uid);
    const memId = `${npcId}_${uid}`;
    const memRef = firebase_1.db.collection('npc_memory').doc(memId);
    if (actionId === 'ask_rumor') {
        const [treasurySnap, recentCrimesSnap] = await Promise.all([
            firebase_1.db.collection('state').doc('treasury').get(),
            firebase_1.db.collection('crime_records').orderBy('atMs', 'desc').limit(5).get(),
        ]);
        const eventLabel = String(treasurySnap.data()?.activeEventLabel || 'Ekonomi Cicalengka Stabil');
        const crimeCount = recentCrimesSnap.size;
        const message = `${npcDef.name}: "Info warga hari ini: ${eventLabel}. Tercatat ${crimeCount} laporan keamanan terbaru di wilayah sekitar."`;
        return { ok: true, actionId, message };
    }
    if (actionId === 'greet') {
        const charPreSnap = await charRef.get();
        if (!charPreSnap.exists)
            throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
        await (0, location_1.assertNearPoint)(firebase_1.rtdb, uid, charPreSnap.data(), {
            x: npcPose.x,
            z: npcPose.z,
            zone: 'cicalengka',
            label: npcDef.name,
            baseRadiusMeters: location_1.NPC_INTERACT_RADIUS_METERS + location_1.SENSOR_MARGIN_METERS + location_1.INTERACT_HYSTERESIS_METERS + 3.0,
        }, `Terlalu jauh dari ${npcDef.name}.`);
        return firebase_1.db.runTransaction(async (tx) => {
            const [charSnap, memSnap] = await Promise.all([tx.get(charRef), tx.get(memRef)]);
            if (!charSnap.exists)
                throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
            const prevMem = memSnap.exists ? memSnap.data() : {};
            const lastGreetMs = Number(prevMem.lastGreetAtMs || 0);
            if (nowMs - lastGreetMs < 60_000) {
                return {
                    ok: true,
                    actionId,
                    affinity: Number(prevMem.affinity ?? 50),
                    message: `${npcDef.name} tersenyum menyapa balik. (Tunggu sebentar sebelum menyapa lagi)`,
                };
            }
            const nextAffinity = Math.min(100, Number(prevMem.affinity ?? 50) + 2);
            const retentionMs = Number(dialoguesBundle.memoryRetentionDays || 30) * 86_400_000;
            tx.set(memRef, {
                id: memId,
                npcId,
                uid,
                affinity: nextAffinity,
                lastGreetAtMs: nowMs,
                lastMessageAtMs: nowMs,
                expiresAtMs: nowMs + retentionMs,
            }, { merge: true });
            return {
                ok: true,
                actionId,
                affinity: nextAffinity,
                message: `Anda menyapa ${npcDef.name}. Keakraban meningkat menjadi ${nextAffinity}/100.`,
            };
        });
    }
    if (actionId === 'buy_npc_item') {
        const itemId = typeof body?.itemId === 'string' ? body.itemId.trim() : '';
        if (!itemId || !npcDef.defaultInventory.includes(itemId)) {
            throw new https_1.HttpsError('invalid-argument', 'Barang tersebut tidak dijual oleh NPC ini.');
        }
        const meta = (0, market_1.getProductMeta)(itemId);
        if (!meta) {
            throw new https_1.HttpsError('not-found', 'Data harga item tidak ditemukan di katalog.');
        }
        const charPreSnap = await charRef.get();
        if (!charPreSnap.exists)
            throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
        await (0, location_1.assertNearPoint)(firebase_1.rtdb, uid, charPreSnap.data(), {
            x: npcPose.x,
            z: npcPose.z,
            zone: 'cicalengka',
            label: npcDef.name,
            baseRadiusMeters: location_1.NPC_INTERACT_RADIUS_METERS + location_1.SENSOR_MARGIN_METERS + location_1.INTERACT_HYSTERESIS_METERS + 3.0,
        }, `Dekati ${npcDef.name} terlebih dahulu untuk membeli.`);
        const invRef = charRef.collection('inventory').doc(itemId);
        return firebase_1.db.runTransaction(async (tx) => {
            const [charSnap, invSnap] = await Promise.all([tx.get(charRef), tx.get(invRef)]);
            if (!charSnap.exists)
                throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
            const charData = charSnap.data();
            const rep = Number(charData.reputation ?? 50);
            const priceMult = rep < 30 ? 1.15 : 1.0;
            const unitPrice = Math.round(meta.suggestedRetail * priceMult);
            const money = Number(charData.money || 0);
            if (money < unitPrice) {
                throw new https_1.HttpsError('failed-precondition', `Uang tunai tidak cukup (butuh Rp ${unitPrice.toLocaleString('id-ID')}).`);
            }
            const nextMoney = money - unitPrice;
            const prevQty = invSnap.exists
                ? Number(invSnap.data()?.quantity ?? invSnap.data()?.qty ?? 0)
                : 0;
            tx.update(charRef, { money: nextMoney, updatedAt: firestore_1.Timestamp.fromMillis(nowMs) });
            tx.set(invRef, {
                uid,
                id: itemId,
                itemId,
                name: meta.name,
                category: meta.category,
                quantity: prevQty + 1,
                updatedAtMs: nowMs,
            }, { merge: true });
            (0, ledger_1.appendLedger)(tx, firebase_1.db, {
                from: uid,
                to: npcId,
                amount: unitPrice,
                reason: `buy_npc_${itemId}`,
                refId: npcId,
                nowMs,
            });
            (0, phase2_1.appendTransaction)(tx, firebase_1.db, uid, {
                type: 'expense',
                category: 'belanja_warga',
                amount: unitPrice,
                balanceAfter: nextMoney,
                description: `Beli ${meta.name} dari ${npcDef.name}`,
                nowMs,
            });
            return {
                ok: true,
                actionId,
                itemId,
                itemName: meta.name,
                pricePaid: unitPrice,
                money: nextMoney,
                message: `Berhasil membeli 1 ${meta.name} seharga Rp ${unitPrice.toLocaleString('id-ID')}.`,
            };
        });
    }
    throw new https_1.HttpsError('invalid-argument', 'Aksi NPC tidak dikenali.');
});
/**
 * 4. chatWithNpc: Percakapan bebas (ketik pesan) ke NPC Cicalengka dengan memori & konteks cuaca/waktu.
 */
exports.chatWithNpc = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    await (0, law_1.ensurePhase6Configs)();
    const uid = request.auth.uid;
    const body = request.data;
    const npcId = typeof body?.npcId === 'string' ? body.npcId.trim() : '';
    const message = typeof body?.message === 'string' ? body.message.trim().slice(0, 200) : '';
    const nowMs = Date.now();
    if (!npcId)
        throw new https_1.HttpsError('invalid-argument', 'ID NPC diperlukan.');
    if (!message)
        throw new https_1.HttpsError('invalid-argument', 'Pesan tidak boleh kosong.');
    const npcLookup = (0, npcSchedule_1.getDeterministicNpcById)(npcId, nowMs);
    if (!npcLookup)
        throw new https_1.HttpsError('not-found', 'Warga NPC tidak ditemukan.');
    const { def: npcDef, pose: npcPose } = npcLookup;
    if (npcPose.isSleeping) {
        throw new https_1.HttpsError('failed-precondition', `${npcDef.name} sedang beristirahat tidur. Kembali lagi nanti.`);
    }
    const charRef = firebase_1.db.collection('characters').doc(uid);
    const memId = `${npcId}_${uid}`;
    const memRef = firebase_1.db.collection('npc_memory').doc(memId);
    const [charSnap, memSnap, questSnap] = await Promise.all([
        charRef.get(),
        memRef.get(),
        charRef.collection('quest_log').limit(20).get(),
    ]);
    if (!charSnap.exists)
        throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
    const charData = charSnap.data();
    await (0, location_1.assertNearPoint)(firebase_1.rtdb, uid, charData, {
        x: npcPose.x,
        z: npcPose.z,
        zone: 'cicalengka',
        label: npcDef.name,
        baseRadiusMeters: location_1.NPC_INTERACT_RADIUS_METERS + location_1.SENSOR_MARGIN_METERS + location_1.INTERACT_HYSTERESIS_METERS + 4.5,
    }, `Dekati ${npcDef.name} terlebih dahulu untuk mengobrol.`);
    const clock = (0, law_1.getGameClockFromMs)(nowMs);
    const timeOfDay = (0, dialogueEngine_1.getDialogueTimeOfDay)(clock.gameHour);
    const weather = (0, dialogueEngine_1.getDeterministicWeather)(clock.daySeed, clock.gameHour);
    const questStatuses = {};
    for (const qDoc of questSnap.docs) {
        const qData = qDoc.data();
        const qId = String(qData.questId || '');
        const status = String(qData.status || '');
        if (!qId)
            continue;
        if (status === 'active')
            questStatuses[qId] = 'active';
        else if (status === 'completed' && !questStatuses[qId])
            questStatuses[qId] = 'completed';
    }
    const prevMem = memSnap.exists ? memSnap.data() : {};
    const currentAffinity = Math.max(0, Math.min(100, Number(prevMem.affinity ?? 50)));
    const currentFlags = Array.isArray(prevMem.flags) ? prevMem.flags.map(String) : [];
    const evalCtx = {
        npcId,
        npcName: npcDef.name,
        npcRole: npcDef.role,
        npcActivity: npcPose.activity,
        zoneTag: npcPose.zoneTag,
        playerName: String(charData.name || 'Warga'),
        playerJobId: charData.currentJob?.jobId ? String(charData.currentJob.jobId) : null,
        playerJobTitle: String(charData.currentJob?.title || 'Warga Umum'),
        playerReputation: Number(charData.reputation ?? 50),
        playerWantedLevel: Number(charData.wantedLevel ?? 0),
        playerMoney: Number(charData.money ?? 0),
        affinity: currentAffinity,
        flags: currentFlags,
        questStatuses,
        dayIndex: clock.dayIndex,
        timeOfDay,
        weather,
    };
    const generated = (0, dialogueEngine_1.generateNpcFreeChatReply)(evalCtx, message);
    const lastGainMs = Number(prevMem.lastAffinityGainAtMs || 0);
    const cooldownMs = Math.max(0, Number(dialoguesBundle.affinityGainCooldownMs || 60_000));
    const canGainAffinity = nowMs - lastGainMs >= cooldownMs;
    const nextAffinity = canGainAffinity
        ? Math.min(100, currentAffinity + generated.affinityDelta)
        : currentAffinity;
    const maxChars = Math.max(80, Number(dialoguesBundle.maxSummaryChars || 280));
    const prevSummary = String(prevMem.summary || '');
    const nextSummary = (prevSummary ? `${prevSummary} | ${generated.summaryNote}` : generated.summaryNote).slice(-maxChars);
    const retentionMs = Number(dialoguesBundle.memoryRetentionDays || 30) * 86_400_000;
    await memRef.set({
        id: memId,
        npcId,
        uid,
        affinity: nextAffinity,
        summary: nextSummary,
        interactionCount: Number(prevMem.interactionCount || 0) + 1,
        lastActivity: npcPose.activity,
        lastMessageAtMs: nowMs,
        ...(canGainAffinity && nextAffinity > currentAffinity ? { lastAffinityGainAtMs: nowMs } : {}),
        expiresAtMs: nowMs + retentionMs,
    }, { merge: true });
    return {
        ok: true,
        npcId,
        npcName: npcDef.name,
        npcRole: npcDef.role,
        reply: generated.reply,
        affinity: nextAffinity,
        summary: nextSummary,
        timeOfDay,
        weather,
    };
});
//# sourceMappingURL=npcDialog.js.map