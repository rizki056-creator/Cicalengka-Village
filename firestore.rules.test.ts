/**
 * Emulator Security Rules Test Suite (Firestore & RTDB) - Fase 1, Fase 2 & Fase 3
 * Jalankan dengan:
 *   firebase emulators:exec --only firestore,database "npx tsx firestore.rules.test.ts"
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

async function run() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let rulesUnitTesting: any;
  try {
    const pkg = '@firebase/rules-unit-testing';
    rulesUnitTesting = await import(/* @vite-ignore */ pkg);
  } catch {
    console.log('Install @firebase/rules-unit-testing untuk menjalankan test emulator:');
    console.log('npm i -D @firebase/rules-unit-testing');
    return;
  }

  const { initializeTestEnvironment, assertFails, assertSucceeds } = rulesUnitTesting;
  const testEnv = await initializeTestEnvironment({
    projectId: 'cicalengka-life-test',
    firestore: { rules: fs.readFileSync('firestore.rules', 'utf8') },
    database: { rules: fs.readFileSync('database.rules.json', 'utf8') },
  });

  try {
    const googleClaims = (email: string) => ({
      email,
      email_verified: true,
      firebase: { sign_in_provider: 'google.com' },
    });
    const alice = testEnv.authenticatedContext('alice_uid', googleClaims('alice@test.id'));
    const bob = testEnv.authenticatedContext('bob_uid', googleClaims('bob@test.id'));
    const charlie = testEnv.authenticatedContext('charlie_uid', googleClaims('charlie@test.id'));
    const legacyPassword = testEnv.authenticatedContext('legacy_pw_uid', {
      email: 'pw@test.id',
      firebase: { sign_in_provider: 'password' },
    });
    const aliceDb = alice.firestore();
    const bobDb = bob.firestore();
    const charlieDb = charlie.firestore();
    const legacyPasswordDb = legacyPassword.firestore();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await testEnv.withSecurityRulesDisabled(async (ctx: any) => {
      const db = ctx.firestore();
      await db.collection('characters').doc('alice_uid').set({
        uid: 'alice_uid',
        name: 'Teh Alice',
        money: 100000,
        health: 100,
        hygiene: 100,
        mood: 80,
      });
      await db.doc('characters/alice_uid/bills/rent_1').set({
        uid: 'alice_uid',
        status: 'unpaid',
        baseAmount: 75000,
      });
      await db.doc('characters/alice_uid/shift_secrets/shift_1').set({
        uid: 'alice_uid',
        answers: [12500],
      });
      await db.doc('characters/alice_uid/inventory/tv_led').set({
        uid: 'alice_uid',
        itemId: 'tv_led',
        category: 'furniture',
        name: 'TV LED',
        quantity: 1,
        updatedAtMs: Date.now(),
      });
      await db.collection('config').doc('jobs').set({ jobs: [] });
      await db.collection('config').doc('housing').set({ propertyTypes: {} });
      await db.collection('config').doc('interiors').set({ maxPlayersPerRoomInstance: 16, buildings: [] });
      await db.collection('config').doc('economy').set({ hygieneDecayPerHour: 3.5 });
      await db.collection('config').doc('chat').set({ rateLimitMs: 1500, maxMessageLength: 160 });
      await db.collection('config').doc('social').set({ usernameMinLength: 3, maxFriends: 50 });
      await db.collection('config').doc('workSystem').set({ timeSlotHours: 4, sessionRules: { minUnitsForAnyPay: 1 } });
      await db.collection('usernames').doc('alice.ccl').set({
        username: 'alice.ccl',
        uid: 'alice_uid',
        characterName: 'Teh Alice',
        updatedAtMs: Date.now(),
      });
      await db.doc('friends/alice_uid/list/bob_uid').set({
        friendUid: 'bob_uid',
        friendName: 'Bob',
        friendUsername: 'bob.ccl',
        sinceMs: Date.now(),
        updatedAtMs: Date.now(),
      });
      await db.collection('friend_requests').doc('alice_uid__bob_uid').set({
        id: 'alice_uid__bob_uid',
        uids: ['alice_uid', 'bob_uid'],
        fromUid: 'alice_uid',
        fromName: 'Teh Alice',
        fromUsername: 'alice.ccl',
        toUid: 'bob_uid',
        toName: 'Bob',
        toUsername: 'bob.ccl',
        status: 'pending',
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      });
      await db.doc('blocks/alice_uid/blocked/bob_uid').set({
        targetUid: 'bob_uid',
        targetName: 'Bob',
        createdAtMs: Date.now(),
      });
      await db.collection('chat_logs').doc('chat_global_1').set({
        senderUid: 'alice_uid',
        senderName: 'Teh Alice',
        message: 'Halo semua warga Cicalengka!',
        channel: 'global',
        createdAt: new Date(),
      });
      await db.collection('chat_reports').doc('alice_uid_bob_uid').set({
        reporterUid: 'alice_uid',
        targetUid: 'bob_uid',
        channel: 'global',
        reason: 'spam',
        createdAtMs: Date.now(),
      });
      await db.collection('shop_menu').doc('nasi_telur').set({
        id: 'nasi_telur',
        name: 'Nasi + Telur',
        price: 12000,
        available: true,
      });
      await db.collection('properties').doc('prop_rumah_1').set({
        id: 'prop_rumah_1',
        name: 'Rumah Alice',
        ownerId: 'alice_uid',
        furniture: [],
      });
      await db.doc('property_access/prop_rumah_1/members/bob_uid').set({
        uid: 'bob_uid',
        propertyId: 'prop_rumah_1',
        role: 'roommate',
        grantedAtMs: Date.now(),
      });
      await db.collection('property_listings').doc('list_1').set({
        id: 'list_1',
        propertyId: 'prop_rumah_1',
        ownerId: 'alice_uid',
        status: 'active',
        price: 150000,
      });
      await db.collection('offers').doc('offer_1').set({
        id: 'offer_1',
        propertyId: 'prop_rumah_1',
        buyerId: 'bob_uid',
        ownerId: 'alice_uid',
        amount: 140000,
        status: 'pending',
      });
      await db.collection('leases').doc('lease_1').set({
        id: 'lease_1',
        propertyId: 'prop_rumah_1',
        tenantId: 'bob_uid',
        ownerId: 'alice_uid',
        roommateIds: ['bob_uid'],
        pendingInviteUids: [],
        status: 'active',
      });
      // Phase 4 fixtures
      await db.collection('accounts').doc('alice_uid').set({
        uid: 'alice_uid',
        accountNumber: 'CLG-1001',
        balance: 250000,
        savings: 100000,
        lastInterestAtMs: Date.now(),
        creditScore: 70,
        createdAtMs: Date.now(),
      });
      await db.collection('loans').doc('loan_1').set({
        id: 'loan_1',
        borrowerId: 'alice_uid',
        principal: 150000,
        status: 'active',
      });
      await db.collection('businesses').doc('biz_1').set({
        id: 'biz_1',
        ownerId: 'alice_uid',
        type: 'warung',
        name: 'Warung Maju Alice',
        status: 'active',
        isOpen: true,
        cash: 120000,
      });
      await db.doc('businesses/biz_1/daily_reports/day_1').set({
        dayKey: 'day_1',
        businessId: 'biz_1',
        ownerId: 'alice_uid',
        revenue: 85000,
        netProfit: 24000,
        updatedAtMs: Date.now(),
      });
      await db.collection('market_listings').doc('ml_1').set({
        id: 'ml_1',
        sellerId: 'bob_uid',
        itemId: 'beras_5kg',
        qty: 3,
        price: 36000,
        status: 'active',
      });
      await db.collection('auctions').doc('auc_1').set({
        id: 'auc_1',
        sellerId: 'bob_uid',
        subjectType: 'item',
        startPrice: 40000,
        currentBid: 40000,
        status: 'active',
      });
      await db.collection('market_stats').doc('beras_5kg').set({
        itemId: 'beras_5kg',
        basePrice: 11500,
        currentPrice: 11500,
        supply: 100,
        demand: 100,
      });
      await db.doc('state/treasury').set({
        balance: 50000,
        totalTaxCollected: 50000,
        inflationIndex: 1.0,
        updatedAtMs: Date.now(),
      });

      // Phase 6 fixtures
      await db.collection('characters').doc('officer_uid').set({
        uid: 'officer_uid',
        name: 'Bripka Dedi',
        money: 150000,
        currentJob: { jobId: 'polisi', title: 'Polisi Patroli' },
      });
      await db.collection('crime_records').doc('crime_1').set({
        id: 'crime_1',
        characterId: 'bob_uid',
        offenseId: 'pencurian',
        severity: 2,
        atMs: Date.now(),
        status: 'wanted',
        fine: 25000,
        sentenceSec: 300,
      });
      await db.collection('sentences').doc('bob_uid').set({
        uid: 'bob_uid',
        startAtMs: Date.now(),
        endAtMs: Date.now() + 300000,
        reason: 'Pencurian',
        bailPaid: false,
        status: 'serving',
      });
      await db.collection('police_actions').doc('pa_1').set({
        id: 'pa_1',
        officerId: 'officer_uid',
        targetId: 'bob_uid',
        action: 'arrest',
        evidence: 'crime_1',
        atMs: Date.now(),
        reviewed: false,
      });
      await db.collection('security_installs').doc('prop_rumah_1').set({
        propertyId: 'prop_rumah_1',
        ownerId: 'alice_uid',
        modules: { alarm: true },
        monthlyCost: 25000,
        protectionScore: 30,
        updatedAtMs: Date.now(),
      });
      await db.collection('insurance').doc('ins_1').set({
        id: 'ins_1',
        ownerId: 'alice_uid',
        subjectType: 'property',
        subjectId: 'prop_rumah_1',
        planId: 'dasar',
        coverageAmount: 200000,
        premiumPerCycle: 12000,
        status: 'active',
        createdAtMs: Date.now(),
      });
      await db.collection('insurance_claims').doc('claim_1').set({
        id: 'claim_1',
        insuranceId: 'ins_1',
        ownerId: 'alice_uid',
        subjectType: 'property',
        subjectId: 'prop_rumah_1',
        claimedLoss: 50000,
        payoutAmount: 45000,
        status: 'approved',
        createdAtMs: Date.now(),
      });
      await db.collection('npc_state').doc('kang_asep').set({
        npcId: 'kang_asep',
        mood: 'ramah',
        updatedAtMs: Date.now(),
      });
      await db.collection('npc_memory').doc('kang_asep_alice_uid').set({
        id: 'kang_asep_alice_uid',
        npcId: 'kang_asep',
        uid: 'alice_uid',
        affinity: 65,
        summary: 'Sering beli nasi.',
        updatedAtMs: Date.now(),
        expiresAtMs: Date.now() + 86400000,
      });
      await db.collection('quests').doc('q_antar_1').set({
        id: 'q_antar_1',
        npcId: 'kang_asep',
        title: 'Antar Pesanan',
        type: 'deliver',
        active: true,
      });
      await db.doc('characters/alice_uid/quest_log/ql_1').set({
        id: 'ql_1',
        uid: 'alice_uid',
        questId: 'q_antar_1',
        npcId: 'kang_asep',
        status: 'active',
      });
      await db.collection('mortgages').doc('kpr_1').set({
        id: 'kpr_1',
        borrowerId: 'alice_uid',
        propertyId: 'prop_rumah_1',
        principal: 400000,
        remaining: 380000,
        status: 'active',
      });
      await db.collection('land_plots').doc('plot_1').set({
        id: 'plot_1',
        name: 'Kavling Perumahan A',
        price: 180000,
        zoning: 'residensial',
        permitStatus: 'none',
      });
      await db.collection('constructions').doc('con_active').set({
        id: 'con_active',
        ownerId: 'alice_uid',
        plotId: 'plot_1',
        status: 'active',
      });
      await db.collection('constructions').doc('con_done').set({
        id: 'con_done',
        ownerId: 'alice_uid',
        plotId: 'plot_1',
        status: 'completed',
      });
      await db.collection('renovations').doc('ren_1').set({
        id: 'ren_1',
        ownerId: 'alice_uid',
        propertyId: 'prop_rumah_1',
        status: 'active',
      });
      await db.collection('agent_clients').doc('ac_1').set({
        id: 'ac_1',
        agentId: 'alice_uid',
        clientName: 'Pak Budi',
        status: 'open',
      });
      await db.collection('dev_projects').doc('dev_1').set({
        id: 'dev_1',
        developerId: 'alice_uid',
        name: 'Cluster Cicalengka',
        status: 'building',
      });
      await db.collection('config').doc('dialogues').set({ affinityGainCooldownMs: 60000 });
      await db.doc('state/law_recap').set({
        dayKey: '2026-11-21',
        totalCrimesLast24h: 2,
        activeSentencesCount: 1,
        updatedAtMs: Date.now(),
      });
      await db.collection('crime_recaps').doc('2026-11-21').set({
        dayKey: '2026-11-21',
        totalCrimesLast24h: 2,
        activeSentencesCount: 1,
        updatedAtMs: Date.now(),
      });

      // Vehicle System fixtures
      await db.collection('config').doc('vehicles').set({ models: [] });
      await db.collection('config').doc('traffic').set({ trafficLights: [] });
      await db.collection('config').doc('dealer').set({ dealers: [] });
      await db.collection('vehicles').doc('veh_private').set({
        id: 'veh_private',
        ownerId: 'alice_uid',
        modelId: 'motor_bebek',
        category: 'motor',
        name: 'Siliwangi Supra 110',
        plateNumber: 'D 1234 CLG',
        color: '#B91C1C',
        condition: 95,
        odometerKm: 12,
        fuel: 4.0,
        registeredAtMs: Date.now(),
        stnkExpiresAtMs: Date.now() + 86400000,
        parkedPos: { x: 10, y: 0.5, z: -20, zone: 'cicalengka' },
        status: 'parked',
        isPublicActive: false,
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      });
      await db.collection('vehicles').doc('veh_public').set({
        id: 'veh_public',
        ownerId: 'bob_uid',
        driverId: 'bob_uid',
        modelId: 'mobil_sedan',
        category: 'mobil',
        name: 'Siliwangi Eksekutif 1.8',
        plateNumber: 'D 5678 BD',
        color: '#0F172A',
        condition: 98,
        odometerKm: 5,
        fuel: 40,
        registeredAtMs: Date.now(),
        stnkExpiresAtMs: Date.now() + 86400000,
        parkedPos: { x: 0, y: 0.5, z: 0, zone: 'cicalengka' },
        status: 'driving',
        isPublicActive: true,
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      });
      await db.doc('vehicles/veh_private/service_logs/log_1').set({
        id: 'log_1',
        vehicleId: 'veh_private',
        ownerId: 'alice_uid',
        serviceType: 'refuel',
        providerType: 'spbu',
        cost: 5400,
        createdAtMs: Date.now(),
      });
      await db.collection('vehicle_plates').doc('D1234CLG').set({
        plateKey: 'D1234CLG',
        plateNumber: 'D 1234 CLG',
        vehicleId: 'veh_private',
        ownerId: 'alice_uid',
        createdAtMs: Date.now(),
      });
      await db.collection('driver_licenses').doc('alice_uid').set({
        uid: 'alice_uid',
        simC: { active: true, licenseNumber: 'SIMC-001', issuedAtMs: Date.now(), expiresAtMs: Date.now() + 86400000 },
        simA: null,
        updatedAtMs: Date.now(),
      });
      await db.collection('vehicle_leases').doc('vlease_1').set({
        id: 'vlease_1',
        borrowerId: 'alice_uid',
        vehicleId: 'veh_private',
        modelId: 'motor_bebek',
        principal: 90000,
        rate: 0.12,
        installment: 25200,
        remaining: 75600,
        nextDueAtMs: Date.now() + 3600000,
        status: 'active',
        createdAtMs: Date.now(),
      });
      await db.collection('vehicle_listings').doc('vlist_active').set({
        id: 'vlist_active',
        vehicleId: 'veh_public',
        ownerId: 'bob_uid',
        modelId: 'mobil_sedan',
        vehicleName: 'Siliwangi Eksekutif 1.8',
        category: 'mobil',
        plateNumber: 'D 5678 BD',
        price: 700000,
        status: 'active',
        createdAtMs: Date.now(),
      });
      await db.collection('vehicle_listings').doc('vlist_cancelled').set({
        id: 'vlist_cancelled',
        vehicleId: 'veh_public',
        ownerId: 'bob_uid',
        modelId: 'mobil_sedan',
        vehicleName: 'Siliwangi Eksekutif 1.8',
        category: 'mobil',
        plateNumber: 'D 5678 BD',
        price: 700000,
        status: 'cancelled',
        createdAtMs: Date.now(),
      });
      await db.collection('vehicle_test_drives').doc('alice_uid').set({
        uid: 'alice_uid',
        dealerId: 'dealer_motor_baru',
        modelId: 'motor_sport',
        startedAtMs: Date.now(),
        expiresAtMs: Date.now() + 120000,
        status: 'active',
      });

      // Step 5: DM & Group Chat fixtures
      await db.collection('dm_threads').doc('alice_uid__bob_uid').set({
        id: 'alice_uid__bob_uid',
        memberUids: ['alice_uid', 'bob_uid'],
        memberMeta: {
          alice_uid: { name: 'Teh Alice', username: 'alice.ccl' },
          bob_uid: { name: 'Bob', username: 'bob.ccl' },
        },
        lastMessageText: 'Halo Bob!',
        lastSenderUid: 'alice_uid',
        lastMessageAtMs: Date.now(),
        unreadCounts: { alice_uid: 0, bob_uid: 1 },
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      });
      await db.doc('dm_threads/alice_uid__bob_uid/messages/dm_1').set({
        id: 'dm_1',
        threadId: 'alice_uid__bob_uid',
        senderUid: 'alice_uid',
        senderName: 'Teh Alice',
        text: 'Halo Bob!',
        createdAtMs: Date.now(),
      });
      await db.collection('groups').doc('grp_rt_1').set({
        id: 'grp_rt_1',
        name: 'Warga Cicalengka',
        ownerUid: 'alice_uid',
        memberCount: 2,
        lastMessageText: 'Selamat pagi',
        lastSenderUid: 'alice_uid',
        lastSenderName: 'Teh Alice',
        lastMessageAtMs: Date.now(),
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      });
      await db.doc('groups/grp_rt_1/group_members/alice_uid').set({
        groupId: 'grp_rt_1',
        groupName: 'Warga Cicalengka',
        ownerUid: 'alice_uid',
        memberCount: 2,
        uid: 'alice_uid',
        name: 'Teh Alice',
        role: 'owner',
        unreadCount: 0,
        lastMessageAtMs: Date.now(),
      });
      await db.doc('groups/grp_rt_1/group_members/bob_uid').set({
        groupId: 'grp_rt_1',
        groupName: 'Warga Cicalengka',
        ownerUid: 'alice_uid',
        memberCount: 2,
        uid: 'bob_uid',
        name: 'Bob',
        role: 'member',
        unreadCount: 1,
        lastMessageAtMs: Date.now(),
      });
      await db.doc('groups/grp_rt_1/messages/gmsg_1').set({
        id: 'gmsg_1',
        groupId: 'grp_rt_1',
        senderUid: 'alice_uid',
        senderName: 'Teh Alice',
        text: 'Selamat pagi',
        createdAtMs: Date.now(),
      });

      // Work System fixtures
      await db.collection('workSessions').doc('alice_uid').set({
        uid: 'alice_uid',
        sessionId: 'ws_alice_1',
        jobId: 'kasir_minimarket',
        jobTitle: 'Kasir Minimarket',
        runtimeFamily: 'kasir_toko',
        workplaceId: 'minimarket',
        zone: 'cicalengka',
        workMode: 'embodied',
        mode: 'active',
        status: 'working',
        startedAtMs: Date.now(),
        clockInAtMs: Date.now(),
        seed: 123456,
        slotKey: 'd1_s1',
        counters: { unitsDone: 0, qualitySum: 0, qualityCount: 0, errors: 0, incidentsResolved: 0, unitBreakdown: {} },
        wagePreview: { netPay: 0, isAfkZeroPay: true },
        version: 1,
        updatedAtMs: Date.now(),
      });
      await db.collection('workplaces').doc('minimarket').set({
        workplaceId: 'minimarket',
        zone: 'cicalengka',
        slotKey: 'd1_s1',
        seed: 123456,
        queueCursor: 0,
        claimedUnits: {},
        stationStates: {},
        activeWorkerUids: ['alice_uid'],
        version: 1,
        updatedAtMs: Date.now(),
      });
    });

    const officerDb = testEnv
      .authenticatedContext('officer_uid', googleClaims('officer@test.id'))
      .firestore();

    // 0. Google-Only Auth, Consent & Intro Validation Tests (users/{uid} & financial isolation)
    const compatApp = (await import('firebase/compat/app')).default;
    await import('firebase/compat/firestore');
    const serverTs = () => compatApp.firestore.FieldValue.serverTimestamp();

    await assertSucceeds(
      aliceDb.collection('users').doc('alice_uid').set({
        uid: 'alice_uid',
        email: 'alice@test.id',
        displayName: 'Teh Alice',
        provider: 'google.com',
        consent: {
          accepted: true,
          version: '2026-04-v1',
          minimumAgeConfirmed: 18,
          acceptedAt: serverTs(),
        },
        createdAt: serverTs(),
        lastLoginAt: serverTs(),
      })
    );
    await assertSucceeds(aliceDb.collection('users').doc('alice_uid').get());
    await assertFails(bobDb.collection('users').doc('alice_uid').get());
    await assertSucceeds(
      aliceDb.collection('users').doc('alice_uid').update({
        intro: {
          seen: true,
          version: '2026-04-v1',
          skipped: false,
          seenAtMs: Date.now(),
          updatedAt: serverTs(),
        },
        lastLoginAt: serverTs(),
      })
    );
    // Reject legacy password provider value, forged timestamp, shadow field, and non-Google tokens
    await assertFails(
      aliceDb.collection('users').doc('alice_uid').update({
        provider: 'password',
        lastLoginAt: serverTs(),
      })
    );
    await assertFails(
      aliceDb.collection('users').doc('alice_uid').update({
        intro: {
          seen: true,
          version: '2026-04-v1',
          skipped: false,
          seenAtMs: Date.now(),
          updatedAt: new Date(),
        },
        lastLoginAt: serverTs(),
      })
    );
    await assertFails(
      aliceDb.collection('users').doc('alice_uid').update({
        role: 'admin',
        lastLoginAt: serverTs(),
      })
    );
    await assertFails(
      legacyPasswordDb.collection('users').doc('legacy_pw_uid').set({
        uid: 'legacy_pw_uid',
        email: 'pw@test.id',
        provider: 'google.com',
        createdAt: serverTs(),
        lastLoginAt: serverTs(),
      })
    );
    await assertFails(legacyPasswordDb.collection('accounts').doc('legacy_pw_uid').get());
    await assertFails(legacyPasswordDb.collection('mortgages').where('borrowerId', '==', 'legacy_pw_uid').get());

    // 1. Dirty Dozen Phase 1, 2, 3 & 4: client cannot write protected docs
    await assertFails(aliceDb.collection('characters').doc('alice_uid').update({ money: 999999 }));
    await assertFails(aliceDb.collection('characters').doc('alice_uid').update({ currentHomeId: 'prop_rumah_1' }));
    await assertFails(aliceDb.collection('characters').doc('alice_uid').update({ health: 100 }));
    await assertFails(aliceDb.collection('character_stats').doc('alice_uid').set({ hunger: 100 }));
    await assertFails(aliceDb.doc('characters/alice_uid/bills/rent_1').update({ status: 'paid' }));
    await assertFails(
      aliceDb.doc('characters/alice_uid/transactions/tx_fake').set({ uid: 'alice_uid', amount: 500000 })
    );
    await assertFails(
      aliceDb.doc('characters/alice_uid/inventory/kursi_santai').set({ uid: 'alice_uid', itemId: 'kursi_santai', quantity: 99 })
    );
    await assertFails(
      aliceDb.doc('characters/alice_uid/shifts/shift_fake').set({ uid: 'alice_uid', score: 100, payEarned: 900000 })
    );
    await assertFails(aliceDb.doc('characters/alice_uid/shift_secrets/shift_1').get());
    await assertFails(aliceDb.collection('config').doc('housing').set({ hacked: true }));
    await assertFails(charlieDb.collection('properties').doc('prop_rumah_1').set({ ownerId: 'charlie_uid' }));
    await assertFails(charlieDb.collection('leases').doc('lease_fake').set({ tenantId: 'charlie_uid' }));
    await assertFails(charlieDb.collection('offers').doc('offer_fake').set({ buyerId: 'charlie_uid' }));
    await assertFails(
      charlieDb.doc('property_access/prop_rumah_1/members/charlie_uid').set({ uid: 'charlie_uid', role: 'owner' })
    );
    // Phase 4 writes denied
    await assertFails(aliceDb.collection('accounts').doc('alice_uid').update({ balance: 99999999 }));
    await assertFails(aliceDb.collection('loans').doc('loan_1').update({ remaining: 0, status: 'paid' }));
    await assertFails(aliceDb.collection('ledger').doc('led_fake').set({ from: 'system', to: 'alice_uid', amount: 999999 }));
    await assertFails(aliceDb.collection('businesses').doc('biz_1').update({ cash: 99999999 }));
    await assertFails(charlieDb.collection('market_listings').doc('ml_fake').set({ sellerId: 'charlie_uid', price: 1 }));
    await assertFails(charlieDb.collection('auctions').doc('auc_1').update({ currentBidderId: 'charlie_uid', currentBid: 1 }));
    await assertFails(charlieDb.doc('state/treasury').update({ balance: 0 }));

    // Phase 6 writes denied
    await assertFails(bobDb.collection('crime_records').doc('crime_1').update({ status: 'paid' }));
    await assertFails(bobDb.collection('sentences').doc('bob_uid').update({ status: 'released', bailPaid: true }));
    await assertFails(officerDb.collection('police_actions').doc('pa_fake').set({ officerId: 'officer_uid', action: 'arrest' }));
    await assertFails(aliceDb.collection('security_installs').doc('prop_rumah_1').update({ protectionScore: 100 }));
    await assertFails(aliceDb.collection('insurance').doc('ins_1').update({ coverageAmount: 99999999 }));
    await assertFails(aliceDb.collection('insurance_claims').doc('claim_fake').set({ ownerId: 'alice_uid', payoutAmount: 999999 }));
    await assertFails(aliceDb.collection('npc_state').doc('kang_asep').update({ mood: 'kaya' }));
    await assertFails(aliceDb.collection('npc_memory').doc('kang_asep_alice_uid').update({ affinity: 100 }));
    await assertFails(aliceDb.collection('quests').doc('q_antar_1').update({ rewardMoney: 999999 }));
    await assertFails(aliceDb.doc('characters/alice_uid/quest_log/ql_1').update({ status: 'completed' }));
    await assertFails(aliceDb.collection('mortgages').doc('kpr_1').update({ remaining: 0, status: 'paid' }));
    await assertFails(aliceDb.collection('land_plots').doc('plot_1').update({ ownerId: 'alice_uid', price: 1 }));
    await assertFails(aliceDb.collection('constructions').doc('con_active').update({ phase: 'selesai' }));
    await assertFails(aliceDb.collection('renovations').doc('ren_1').update({ status: 'completed' }));
    await assertFails(aliceDb.collection('agent_clients').doc('ac_1').update({ maxBudget: 999999999 }));
    await assertFails(aliceDb.collection('dev_projects').doc('dev_1').update({ totalRevenue: 999999999 }));
    await assertFails(aliceDb.collection('config').doc('dialogues').set({ hacked: true }));
    await assertFails(charlieDb.doc('state/law_recap').update({ totalCrimesLast24h: 0 }));
    await assertFails(charlieDb.collection('crime_recaps').doc('2026-11-21').update({ totalCrimesLast24h: 0 }));

    // Vehicle System client writes strictly denied
    await assertFails(aliceDb.collection('vehicles').doc('veh_private').update({ condition: 100, fuel: 99 }));
    await assertFails(aliceDb.collection('vehicles').doc('veh_hack').set({ ownerId: 'alice_uid', modelId: 'motor_sport' }));
    await assertFails(aliceDb.doc('vehicles/veh_private/service_logs/log_fake').set({ vehicleId: 'veh_private', ownerId: 'alice_uid' }));
    await assertFails(aliceDb.collection('vehicle_plates').doc('D1234CLG').get());
    await assertFails(aliceDb.collection('vehicle_plates').doc('D9999XX').set({ plateKey: 'D9999XX' }));
    await assertFails(aliceDb.collection('driver_licenses').doc('alice_uid').set({ uid: 'alice_uid' }));
    await assertFails(aliceDb.collection('vehicle_leases').doc('vlease_1').update({ remaining: 0, status: 'paid' }));
    await assertFails(bobDb.collection('vehicle_listings').doc('vlist_active').update({ price: 1 }));
    await assertFails(aliceDb.collection('vehicle_test_drives').doc('alice_uid').update({ expiresAtMs: 9999999999999 }));

    // 2. Owner, Housing & Phase 4 Read Isolation Verification
    await assertSucceeds(aliceDb.collection('characters').doc('alice_uid').get());
    await assertFails(bobDb.collection('characters').doc('alice_uid').get());
    await assertSucceeds(
      aliceDb.collection('characters/alice_uid/bills').where('uid', '==', 'alice_uid').get()
    );
    await assertSucceeds(
      aliceDb.collection('characters/alice_uid/inventory').where('uid', '==', 'alice_uid').get()
    );
    await assertFails(
      bobDb.collection('characters/alice_uid/inventory').where('uid', '==', 'alice_uid').get()
    );
    await assertSucceeds(aliceDb.collection('config').doc('housing').get());
    await assertSucceeds(aliceDb.collection('config').doc('bank').get());
    await assertSucceeds(aliceDb.collection('config').doc('law').get());
    await assertSucceeds(aliceDb.collection('config').doc('mortgage').get());
    await assertSucceeds(aliceDb.collection('config').doc('vehicles').get());
    await assertSucceeds(aliceDb.collection('config').doc('traffic').get());
    await assertSucceeds(aliceDb.collection('config').doc('dealer').get());

    // Property Interior Access: owner (Alice) & roommate (Bob) allowed; unauthorized Charlie denied!
    await assertSucceeds(aliceDb.collection('properties').doc('prop_rumah_1').get());
    await assertSucceeds(bobDb.collection('properties').doc('prop_rumah_1').get());
    await assertFails(charlieDb.collection('properties').doc('prop_rumah_1').get());
    await assertFails(charlieDb.collection('properties').get());

    // Active listing browsing allowed; participant-scoped offers/leases allowed; Charlie blocked
    await assertSucceeds(charlieDb.collection('property_listings').where('status', '==', 'active').get());
    await assertSucceeds(bobDb.collection('offers').where('buyerId', '==', 'bob_uid').get());
    await assertFails(charlieDb.collection('offers').doc('offer_1').get());
    await assertSucceeds(bobDb.collection('leases').where('tenantId', '==', 'bob_uid').get());
    await assertFails(charlieDb.collection('leases').doc('lease_1').get());

    // Phase 4 read checks: owner-only accounts/loans/daily_reports vs public active market/auctions/stats
    await assertSucceeds(aliceDb.collection('accounts').doc('alice_uid').get());
    await assertFails(bobDb.collection('accounts').doc('alice_uid').get());
    await assertSucceeds(aliceDb.collection('loans').doc('loan_1').get());
    await assertFails(bobDb.collection('loans').doc('loan_1').get());
    await assertSucceeds(aliceDb.doc('businesses/biz_1/daily_reports/day_1').get());
    await assertFails(bobDb.doc('businesses/biz_1/daily_reports/day_1').get());
    await assertSucceeds(charlieDb.collection('market_listings').where('status', '==', 'active').get());
    await assertSucceeds(charlieDb.collection('auctions').where('status', '==', 'active').get());
    await assertSucceeds(charlieDb.collection('market_stats').doc('beras_5kg').get());
    await assertSucceeds(charlieDb.doc('state/treasury').get());

    // Phase 6 read checks: law, police, security, insurance, NPC memory, quests, KPR, land, construction, AI privacy
    await assertSucceeds(bobDb.collection('crime_records').where('characterId', '==', 'bob_uid').get());
    await assertSucceeds(officerDb.collection('crime_records').get());
    await assertFails(charlieDb.collection('crime_records').doc('crime_1').get());
    await assertSucceeds(bobDb.collection('sentences').doc('bob_uid').get());
    await assertSucceeds(officerDb.collection('sentences').where('status', '==', 'serving').get());
    await assertFails(charlieDb.collection('sentences').doc('bob_uid').get());
    await assertSucceeds(bobDb.collection('police_actions').where('targetId', '==', 'bob_uid').get());
    await assertSucceeds(officerDb.collection('police_actions').get());
    await assertFails(charlieDb.collection('police_actions').doc('pa_1').get());

    await assertSucceeds(aliceDb.collection('security_installs').where('ownerId', '==', 'alice_uid').get());
    await assertFails(bobDb.collection('security_installs').doc('prop_rumah_1').get());
    await assertSucceeds(aliceDb.collection('insurance').where('ownerId', '==', 'alice_uid').get());
    await assertFails(bobDb.collection('insurance').doc('ins_1').get());
    await assertSucceeds(aliceDb.collection('insurance_claims').where('ownerId', '==', 'alice_uid').get());
    await assertFails(bobDb.collection('insurance_claims').doc('claim_1').get());

    await assertSucceeds(charlieDb.collection('npc_state').doc('kang_asep').get());
    await assertSucceeds(aliceDb.collection('npc_memory').doc('kang_asep_alice_uid').get());
    await assertFails(bobDb.collection('npc_memory').doc('kang_asep_alice_uid').get());
    await assertSucceeds(charlieDb.collection('quests').where('active', '==', true).get());
    await assertSucceeds(aliceDb.collection('characters/alice_uid/quest_log').where('uid', '==', 'alice_uid').get());
    await assertFails(bobDb.collection('characters/alice_uid/quest_log').where('uid', '==', 'alice_uid').get());

    await assertSucceeds(aliceDb.collection('mortgages').where('borrowerId', '==', 'alice_uid').get());
    await assertFails(bobDb.collection('mortgages').doc('kpr_1').get());
    await assertSucceeds(charlieDb.collection('land_plots').doc('plot_1').get());
    await assertSucceeds(charlieDb.collection('constructions').where('status', '==', 'active').get());
    await assertSucceeds(aliceDb.collection('constructions').where('ownerId', '==', 'alice_uid').get());
    await assertFails(charlieDb.collection('constructions').doc('con_done').get());
    await assertSucceeds(aliceDb.collection('renovations').where('ownerId', '==', 'alice_uid').get());
    await assertFails(bobDb.collection('renovations').doc('ren_1').get());
    await assertSucceeds(aliceDb.collection('agent_clients').where('agentId', '==', 'alice_uid').get());
    await assertFails(bobDb.collection('agent_clients').doc('ac_1').get());
    await assertSucceeds(aliceDb.collection('dev_projects').where('developerId', '==', 'alice_uid').get());
    await assertFails(bobDb.collection('dev_projects').doc('dev_1').get());

    await assertSucceeds(aliceDb.collection('config').doc('dialogues').get());
    await assertSucceeds(charlieDb.doc('state/law_recap').get());
    await assertSucceeds(charlieDb.collection('crime_recaps').doc('2026-11-21').get());
    await assertFails(charlieDb.collection('crime_recaps').get());

    // Vehicle System read checks
    await assertSucceeds(aliceDb.collection('vehicles').doc('veh_private').get());
    await assertFails(charlieDb.collection('vehicles').doc('veh_private').get());
    await assertSucceeds(charlieDb.collection('vehicles').doc('veh_public').get());
    await assertSucceeds(officerDb.collection('vehicles').doc('veh_private').get());
    await assertSucceeds(aliceDb.doc('vehicles/veh_private/service_logs/log_1').get());
    await assertFails(bobDb.doc('vehicles/veh_private/service_logs/log_1').get());
    await assertSucceeds(aliceDb.collection('driver_licenses').doc('alice_uid').get());
    await assertSucceeds(officerDb.collection('driver_licenses').doc('alice_uid').get());
    await assertFails(bobDb.collection('driver_licenses').doc('alice_uid').get());
    await assertFails(officerDb.collection('driver_licenses').get());
    await assertSucceeds(aliceDb.collection('vehicle_leases').doc('vlease_1').get());
    await assertFails(bobDb.collection('vehicle_leases').doc('vlease_1').get());
    await assertSucceeds(charlieDb.collection('vehicle_listings').where('status', '==', 'active').get());
    await assertFails(charlieDb.collection('vehicle_listings').doc('vlist_cancelled').get());
    await assertSucceeds(aliceDb.collection('vehicle_test_drives').doc('alice_uid').get());
    await assertFails(bobDb.collection('vehicle_test_drives').doc('alice_uid').get());

    await assertSucceeds(aliceDb.collection('config').doc('interiors').get());
    await assertSucceeds(aliceDb.collection('config').doc('economy').get());
    await assertSucceeds(aliceDb.collection('config').doc('chat').get());
    await assertSucceeds(aliceDb.collection('config').doc('social').get());
    await assertSucceeds(bobDb.collection('usernames').doc('alice.ccl').get());
    await assertFails(bobDb.collection('usernames').get());
    await assertFails(bobDb.collection('usernames').doc('alice.ccl').set({ uid: 'bob_uid' }));
    await assertSucceeds(aliceDb.collection('friends/alice_uid/list').get());
    await assertFails(charlieDb.collection('friends/alice_uid/list').get());
    await assertFails(aliceDb.doc('friends/alice_uid/list/charlie_uid').set({ friendUid: 'charlie_uid' }));
    await assertSucceeds(aliceDb.collection('friend_requests').doc('alice_uid__bob_uid').get());
    await assertSucceeds(bobDb.collection('friend_requests').where('toUid', '==', 'bob_uid').get());
    await assertFails(charlieDb.collection('friend_requests').doc('alice_uid__bob_uid').get());
    await assertFails(charlieDb.collection('friend_requests').doc('fake_req').set({ fromUid: 'charlie_uid' }));
    await assertSucceeds(aliceDb.doc('blocks/alice_uid/blocked/bob_uid').get());
    await assertFails(bobDb.doc('blocks/alice_uid/blocked/bob_uid').get());
    await assertFails(aliceDb.doc('blocks/alice_uid/blocked/charlie_uid').set({ targetUid: 'charlie_uid', createdAtMs: Date.now() }));
    await assertSucceeds(bobDb.collection('chat_logs').where('channel', '==', 'global').get());
    await assertSucceeds(bobDb.collection('chat_logs').doc('chat_global_1').get());
    await assertFails(bobDb.collection('chat_logs').get());
    await assertFails(
      bobDb.collection('chat_logs').doc('chat_fake').set({
        senderUid: 'bob_uid',
        channel: 'global',
        message: 'bypass',
      })
    );
    await assertFails(aliceDb.collection('chat_reports').doc('alice_uid_bob_uid').get());
    await assertFails(aliceDb.collection('chat_reports').doc('fake_rep').set({ reporterUid: 'alice_uid' }));
    await assertFails(aliceDb.collection('config').doc('interiors').set({ maxPlayersPerRoomInstance: 999 }));
    await assertFails(aliceDb.collection('characters').doc('alice_uid').update({ currentInteriorId: 'polsek' }));
    await assertFails(
      aliceDb.collection('characters').doc('alice_uid').update({
        currentJob: { jobId: 'polisi', consecutivePoorShifts: 0 },
      })
    );

    // Step 5: DM & Grup Obrolan isolation & client write denial
    await assertSucceeds(aliceDb.collection('dm_threads').doc('alice_uid__bob_uid').get());
    await assertSucceeds(bobDb.collection('dm_threads').where('memberUids', 'array-contains', 'bob_uid').get());
    await assertFails(charlieDb.collection('dm_threads').doc('alice_uid__bob_uid').get());
    await assertSucceeds(aliceDb.collection('dm_threads/alice_uid__bob_uid/messages').get());
    await assertFails(charlieDb.collection('dm_threads/alice_uid__bob_uid/messages').get());
    await assertFails(aliceDb.collection('dm_threads').doc('alice_uid__bob_uid').set({ id: 'hack' }));
    await assertFails(aliceDb.doc('dm_threads/alice_uid__bob_uid/messages/msg_fake').set({ text: 'hack' }));

    await assertSucceeds(aliceDb.collection('groups').doc('grp_rt_1').get());
    await assertFails(charlieDb.collection('groups').doc('grp_rt_1').get());
    await assertFails(aliceDb.collection('groups').get());
    await assertSucceeds(aliceDb.collectionGroup('group_members').where('uid', '==', 'alice_uid').get());
    await assertFails(charlieDb.collectionGroup('group_members').where('uid', '==', 'alice_uid').get());
    await assertSucceeds(bobDb.collection('groups/grp_rt_1/group_members').get());
    await assertFails(charlieDb.collection('groups/grp_rt_1/group_members').get());
    await assertSucceeds(bobDb.collection('groups/grp_rt_1/messages').get());
    await assertFails(charlieDb.collection('groups/grp_rt_1/messages').get());
    await assertFails(aliceDb.collection('groups').doc('grp_fake').set({ name: 'Hack' }));
    await assertFails(aliceDb.doc('groups/grp_rt_1/group_members/charlie_uid').set({ uid: 'charlie_uid' }));
    await assertFails(aliceDb.doc('groups/grp_rt_1/messages/gmsg_fake').set({ text: 'hack' }));

    // 3. RTDB Presence inTrain, inHomeId, inBusinessId, inInteriorId, isHomeless & Vehicle Telemetry Speed Validation
    const aliceRtdb = alice.database();
    const bobRtdb = bob.database();
    await assertSucceeds(
      aliceRtdb.ref('presence/alice_uid').set({
        online: true,
        lastSeen: Date.now(),
        inTrain: false,
        currentZone: 'cicalengka',
        inHomeId: 'prop_rumah_1',
        inBusinessId: 'biz_1',
        inInteriorId: 'kantor_agen',
        isHomeless: false,
        drivingVehicleId: 'veh_private',
      })
    );
    await assertFails(aliceRtdb.ref('localChat/msg1').set({ senderUid: 'alice_uid', message: 'bypass' }));

    // Interior room player sync rules (/interiors/{roomId}/players/{uid})
    await assertSucceeds(
      aliceRtdb.ref('interiors/kantor_agen/players/alice_uid').set({
        uid: 'alice_uid',
        name: 'Teh Alice',
        gender: 'perempuan',
        skinColor: '#e0ac69',
        hairColor: '#1e1b18',
        shirtColor: '#2563eb',
        pantsColor: '#1e293b',
        x: 0,
        y: 0.5,
        z: 2,
        rotY: 0,
        anim: 'walk',
        roomId: 'kantor_agen',
        updatedAt: Date.now(),
      })
    );
    // Reject cross-user write, out-of-bounds coord, invalid anim, or teleport > 6m
    await assertFails(
      bobRtdb.ref('interiors/kantor_agen/players/alice_uid').update({ x: 1, updatedAt: Date.now() })
    );
    await assertFails(
      aliceRtdb.ref('interiors/kantor_agen/players/alice_uid').update({ x: 60, updatedAt: Date.now() })
    );
    await assertFails(
      aliceRtdb.ref('interiors/kantor_agen/players/alice_uid').update({ anim: 'driving', updatedAt: Date.now() })
    );
    await assertFails(
      aliceRtdb.ref('interiors/kantor_agen/players/alice_uid').update({ x: 20, updatedAt: Date.now() + 100 })
    );

    // Seed /vehicles/veh_private as server Admin SDK would during mountVehicle
    const t0 = Date.now() - 500;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await testEnv.withSecurityRulesDisabled(async (ctx: any) => {
      await ctx.database().ref('vehicles/veh_private').set({
        vehicleId: 'veh_private',
        ownerId: 'alice_uid',
        driverId: 'alice_uid',
        modelId: 'motor_bebek',
        category: 'motor',
        color: '#B91C1C',
        plateNumber: 'D 1234 CLG',
        zone: 'cicalengka',
        x: 10,
        y: 0.5,
        z: -20,
        rotY: 0,
        vx: 0,
        vz: 0,
        speed: 0,
        steerAngle: 0,
        headlights: false,
        hornAtMs: 0,
        maxSpeed: 15,
        seatCapacity: 2,
        updatedAt: t0,
      });
    });

    // Valid telemetry within motor_bebek maxSpeed (15 m/s) over ~500ms (~7.5m step)
    await assertSucceeds(
      aliceRtdb.ref('vehicles/veh_private').update({
        x: 15,
        z: -18,
        vx: 10,
        vz: 4,
        speed: 10.8,
        steerAngle: 0.2,
        headlights: true,
        updatedAt: Date.now(),
      })
    );
    // Reject speed exceeding model maxSpeed (15 + 1.5 = 16.5 m/s)
    await assertFails(
      aliceRtdb.ref('vehicles/veh_private').update({
        speed: 28,
        vx: 28,
        updatedAt: Date.now() + 100,
      })
    );
    // Reject tampering server-pinned maxSpeed or driverId
    await assertFails(
      aliceRtdb.ref('vehicles/veh_private').update({
        maxSpeed: 30,
        updatedAt: Date.now() + 100,
      })
    );
    // Reject teleporting across map (> 32m)
    await assertFails(
      aliceRtdb.ref('vehicles/veh_private').update({
        x: -70,
        z: 70,
        updatedAt: Date.now() + 200,
      })
    );
    // Reject non-driver trying to move someone else's vehicle
    await assertFails(
      bobRtdb.ref('vehicles/veh_private').update({
        x: 16,
        updatedAt: Date.now() + 100,
      })
    );
    // Reject unprovisioned client-created RTDB vehicle node
    await assertFails(
      aliceRtdb.ref('vehicles/veh_forged').set({
        vehicleId: 'veh_forged',
        ownerId: 'alice_uid',
        driverId: 'alice_uid',
        modelId: 'motor_sport',
        category: 'motor',
        color: '#DC2626',
        plateNumber: 'D 9999 XX',
        zone: 'cicalengka',
        x: 0,
        y: 0.5,
        z: 0,
        rotY: 0,
        vx: 0,
        vz: 0,
        speed: 0,
        steerAngle: 0,
        headlights: false,
        hornAtMs: 0,
        maxSpeed: 24,
        seatCapacity: 2,
        updatedAt: Date.now(),
      })
    );

    // Step 5: RTDB Typing indicator rules
    const charlieRtdb = charlie.database();
    await assertSucceeds(
      aliceRtdb.ref('typing/dm_alice_uid__bob_uid/alice_uid').set({
        name: 'Teh Alice',
        atMs: Date.now(),
      })
    );
    await assertSucceeds(aliceRtdb.ref('typing/dm_alice_uid__bob_uid').get());
    await assertSucceeds(bobRtdb.ref('typing/dm_alice_uid__bob_uid').get());
    await assertFails(charlieRtdb.ref('typing/dm_alice_uid__bob_uid').get());
    await assertFails(
      bobRtdb.ref('typing/dm_alice_uid__bob_uid/alice_uid').set({
        name: 'Bob',
        atMs: Date.now(),
      })
    );

    // Step 8: /ojek_rides owner-read & client-write-denied rules
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await testEnv.withSecurityRulesDisabled(async (ctx: any) => {
      await ctx.firestore().collection('ojek_rides').doc('ojek_alice_1').set({
        id: 'ojek_alice_1',
        rideId: 'ojek_alice_1',
        uid: 'alice_uid',
        zone: 'cicalengka',
        driverName: 'Kang Dedi',
        status: 'approaching',
        fare: 6500,
        requestedAtMs: Date.now(),
        driverArrivesAtMs: Date.now() + 3000,
        updatedAtMs: Date.now(),
      });
    });
    await assertSucceeds(aliceDb.collection('ojek_rides').doc('ojek_alice_1').get());
    await assertFails(bobDb.collection('ojek_rides').doc('ojek_alice_1').get());
    await assertFails(
      aliceDb.collection('ojek_rides').doc('ojek_alice_forged').set({
        uid: 'alice_uid',
        status: 'completed',
      })
    );

    // Arena Minigame Multiplayer rules (/minigame_rooms & /characters/{uid}/minigame_claims)
    const nowMs = Date.now();
    const roomId = 'mg_futsal_cicalengka_test1';
    const baseBall = {
      x: -36,
      y: 0.22,
      z: 105,
      vx: 0,
      vy: 0,
      vz: 0,
      carrierUid: null,
      lastTouchUid: null,
      shotSeq: 0,
    };
    const aliceParticipant = {
      uid: 'alice_uid',
      name: 'Teh Alice',
      team: 'a',
      ready: true,
      joinedAtMs: nowMs,
      score: 0,
      lap: 1,
      checkpoint: 0,
      finishedAtMs: null,
    };
    await assertSucceeds(
      aliceDb.collection('minigame_rooms').doc(roomId).set({
        id: roomId,
        roomCode: 'K7M4P9',
        venueId: 'futsal_cicalengka',
        kind: 'futsal',
        zone: 'cicalengka',
        hostUid: 'alice_uid',
        hostName: 'Teh Alice',
        title: 'Futsal Cicalengka',
        status: 'lobby',
        mode: 'solo_practice',
        participantUids: ['alice_uid'],
        participants: { alice_uid: aliceParticipant },
        scoreA: 0,
        scoreB: 0,
        ball: baseBall,
        lastEventText: 'Menunggu pemain lain bergabung.',
        countdownEndsAtMs: null,
        matchEndsAtMs: null,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
        updatedByUid: 'alice_uid',
        updatedAt: serverTs(),
      })
    );
    await assertFails(
      aliceDb.collection('minigame_rooms').doc(`${roomId}_badcode`).set({
        id: `${roomId}_badcode`,
        roomCode: 'bad-code!',
        venueId: 'futsal_cicalengka',
        kind: 'futsal',
        zone: 'cicalengka',
        hostUid: 'alice_uid',
        hostName: 'Teh Alice',
        title: 'Futsal Cicalengka',
        status: 'lobby',
        mode: 'solo_practice',
        participantUids: ['alice_uid'],
        participants: { alice_uid: aliceParticipant },
        scoreA: 0,
        scoreB: 0,
        ball: baseBall,
        lastEventText: 'Menunggu pemain lain bergabung.',
        countdownEndsAtMs: null,
        matchEndsAtMs: null,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
        updatedByUid: 'alice_uid',
        updatedAt: serverTs(),
      })
    );
    await assertSucceeds(
      bobDb.collection('minigame_rooms').doc(roomId).update({
        mode: 'multiplayer',
        participantUids: ['alice_uid', 'bob_uid'],
        participants: {
          alice_uid: aliceParticipant,
          bob_uid: { ...aliceParticipant, uid: 'bob_uid', name: 'Bob', team: 'b' },
        },
        lastEventText: 'Bob bergabung ke pertandingan.',
        updatedAtMs: nowMs + 50,
        updatedByUid: 'bob_uid',
        updatedAt: serverTs(),
      })
    );
    await assertFails(
      aliceDb.collection('minigame_rooms').doc(roomId).update({
        roomCode: 'NEW999',
        updatedAtMs: nowMs + 60,
        updatedByUid: 'alice_uid',
        updatedAt: serverTs(),
      })
    );
    await assertFails(
      charlieDb.collection('minigame_rooms').doc(roomId).update({
        scoreA: 99,
        updatedAtMs: nowMs + 80,
        updatedByUid: 'charlie_uid',
        updatedAt: serverTs(),
      })
    );
    await assertSucceeds(
      aliceDb.collection('minigame_rooms').doc(roomId).update({
        status: 'countdown',
        countdownEndsAtMs: nowMs + 3600,
        matchEndsAtMs: nowMs + 123600,
        updatedAtMs: nowMs + 100,
        updatedByUid: 'alice_uid',
        updatedAt: serverTs(),
      })
    );
    await assertSucceeds(
      aliceDb.collection('minigame_rooms').doc(roomId).update({
        status: 'finished',
        scoreA: 2,
        lastEventText: 'Waktu habis!',
        updatedAtMs: nowMs + 200,
        updatedByUid: 'alice_uid',
        updatedAt: serverTs(),
      })
    );
    // Terminal state lock: score updates after finished must fail
    await assertFails(
      aliceDb.collection('minigame_rooms').doc(roomId).update({
        scoreA: 99,
        updatedAtMs: nowMs + 300,
        updatedByUid: 'alice_uid',
        updatedAt: serverTs(),
      })
    );
    // Client writes to minigame_claims must always fail
    await assertFails(
      aliceDb.doc(`characters/alice_uid/minigame_claims/${roomId}`).set({
        uid: 'alice_uid',
        roomId,
        moneyReward: 999999,
      })
    );

    // Work System rules: workSessions (owner get only, no list, no client write), workplaces (signed-in get only, no list, no client write), config/workSystem read-only
    await assertSucceeds(aliceDb.collection('workSessions').doc('alice_uid').get());
    await assertFails(bobDb.collection('workSessions').doc('alice_uid').get());
    await assertFails(aliceDb.collection('workSessions').get());
    await assertFails(
      aliceDb.collection('workSessions').doc('alice_uid').update({ status: 'claimed', drawerCash: 999999 })
    );
    await assertSucceeds(aliceDb.collection('workplaces').doc('minimarket').get());
    await assertSucceeds(bobDb.collection('workplaces').doc('minimarket').get());
    await assertFails(bobDb.collection('workplaces').get());
    await assertFails(
      aliceDb.collection('workplaces').doc('minimarket').update({ queueCursor: 99 })
    );
    await assertSucceeds(aliceDb.collection('config').doc('workSystem').get());
    await assertFails(aliceDb.collection('config').doc('workSystem').set({ hacked: true }));

    assert.ok(true);
    console.log('Semua pengujian Security Rules Fase 1–6 + Sistem Kendaraan + Sosial/HP + Ojek NPC + Minigame + Work System LULUS!');
  } finally {
    await testEnv.cleanup();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
