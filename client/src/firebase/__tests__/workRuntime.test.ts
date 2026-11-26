import { beforeEach, describe, expect, it } from 'vitest';
import jobsJson from '../../../../functions/src/config/jobs.json';
import workSystemJson from '../../../../functions/src/config/workSystem.json';
import type { PolisiSpktCase, PolisiTrafficPatrolTask } from '../../../../functions/src/helpers/polisiPatroliRuntime';
import {
  generateDeterministicQueueUnits,
  getWorkplaceSlotContext,
  hashWorkplaceSeed,
  JobRuntime,
  resolveJobWorkConfig,
} from '../../../../functions/src/helpers/workRuntime';
import { localSimulation } from '../localSimulation';

describe('Work System Runtime & LocalSimulation Parity (All 16 Embodied Jobs)', () => {
  beforeEach(() => {
    localSimulation.reset();
  });

  it('resolves all 16 jobs in jobs.json cleanly as embodied across runtime families', () => {
    expect(jobsJson.jobs.length).toBeGreaterThanOrEqual(16);
    for (const job of jobsJson.jobs) {
      const cfg = resolveJobWorkConfig(job.id);
      expect(cfg.workMode).toBe('embodied');
      expect(cfg.workplaceId).toBeTruthy();
      expect(cfg.family.allowedEvents.length).toBeGreaterThan(0);
      expect(cfg.family.unitIncrementEvents.length).toBeGreaterThan(0);
    }
  });

  it('produces identical deterministic queue items for two clients in the same workplace & slot', () => {
    const seedA = hashWorkplaceSeed('minimarket', 12, 3);
    const seedB = hashWorkplaceSeed('minimarket', 12, 3);
    const seedOtherSlot = hashWorkplaceSeed('minimarket', 12, 4);
    expect(seedA).toBe(seedB);
    expect(seedA).not.toBe(seedOtherSlot);

    const queue1 = generateDeterministicQueueUnits({
      workplaceId: 'minimarket',
      runtimeFamily: 'kasir_toko',
      seed: seedA,
      startCursor: 0,
      count: 6,
    });
    const queue2 = generateDeterministicQueueUnits({
      workplaceId: 'minimarket',
      runtimeFamily: 'kasir_toko',
      seed: seedB,
      startCursor: 0,
      count: 6,
    });

    expect(queue1).toEqual(queue2);
    expect(queue1).toHaveLength(6);
    expect(queue1[0].unitKey).toBe('minimarket_u0');
  });

  it('prevents two workers in the same workplace from claiming the same SPKT unit', () => {
    const now = 1_750_000_000_000;
    const cfg = resolveJobWorkConfig('polisi');
    const slot = getWorkplaceSlotContext(cfg.workplaceId, now);
    let workplace = JobRuntime.createWorkplaceState(cfg.workplaceId, cfg.zone, slot, now, cfg.runtimeFamily);
    workplace = JobRuntime.registerWorkerInWorkplace(workplace, 'worker_a', now);
    workplace = JobRuntime.registerWorkerInWorkplace(workplace, 'worker_b', now);

    const sessionA = JobRuntime.createInitialSession({
      uid: 'worker_a',
      sessionId: 'ws_a',
      jobConfig: cfg,
      slot,
      nowMs: now,
    });
    const sessionB = JobRuntime.createInitialSession({
      uid: 'worker_b',
      sessionId: 'ws_b',
      jobConfig: cfg,
      slot,
      nowMs: now,
    });

    const spktA = sessionA.state.spktCase as PolisiSpktCase;
    const correctSpktA = spktA.options.find((o) => o.isCorrect)!;

    const resA = JobRuntime.processEventBatch({
      session: sessionA,
      workplace,
      jobConfig: cfg,
      events: [
        {
          eventId: 'evt_a_gear',
          type: 'equip_patrol_gear',
          stationId: 'lemari_berkas',
          occurredAtMs: now + 2_000,
          payload: { carryDurationMs: 1_200 },
        },
        {
          eventId: 'evt_a_1',
          type: 'process_polsek_service',
          unitKey: spktA.unitKey,
          stationId: 'meja_penyidik',
          occurredAtMs: now + 5_000,
          payload: { polisiSpkt: { optionId: correctSpktA.id } },
        },
      ],
      nowMs: now + 5_000,
    });
    expect(resA.acceptedEventIds).toEqual(['evt_a_gear', 'evt_a_1']);

    const spktB = sessionB.state.spktCase as PolisiSpktCase;
    const correctSpktB = spktB.options.find((o) => o.isCorrect)!;
    const trafficB = sessionB.state.trafficTask as PolisiTrafficPatrolTask;
    const hasViolation =
      trafficB.measuredSpeedKmh > trafficB.speedLimitKmh || !trafficB.stnkValid || !trafficB.simValid;
    const trafficDecision = hasViolation ? 'tilang_resmi' : 'bebaskan';

    const resBConflict = JobRuntime.processEventBatch({
      session: sessionB,
      workplace: resA.nextWorkplace,
      jobConfig: cfg,
      events: [
        {
          eventId: 'evt_b_gear',
          type: 'equip_patrol_gear',
          stationId: 'lemari_berkas',
          occurredAtMs: now + 6_500,
          payload: { carryDurationMs: 1_200 },
        },
        {
          eventId: 'evt_b_conflict',
          type: 'process_polsek_service',
          unitKey: spktB.unitKey, // polsek_spkt_0 sudah diselesaikan worker_a
          stationId: 'meja_penyidik',
          occurredAtMs: now + 8_500,
          payload: { polisiSpkt: { optionId: correctSpktB.id } },
        },
        {
          eventId: 'evt_b_valid',
          type: 'resolve_traffic_stop',
          unitKey: trafficB.unitKey,
          stationId: trafficB.spotId,
          coords: { x: trafficB.x, z: trafficB.z, interiorId: null },
          occurredAtMs: now + 11_000,
          payload: { polisiTraffic: { decision: trafficDecision } },
        },
      ],
      nowMs: now + 11_000,
    });

    expect(resBConflict.acceptedEventIds).toEqual(['evt_b_gear', 'evt_b_valid']);
    expect(resBConflict.rejectedEvents).toHaveLength(1);
    expect(resBConflict.rejectedEvents[0].eventId).toBe('evt_b_conflict');
    expect(resBConflict.nextSession.counters.unitsDone).toBe(1);
  });

  it('enforces anti-AFK zero pay, idle time capping, idempotent eventIds, and anti-bot interval checks', () => {
    const now = 1_750_000_000_000;
    const cfg = resolveJobWorkConfig('polisi');
    const slot = getWorkplaceSlotContext(cfg.workplaceId, now);
    const workplace = JobRuntime.createWorkplaceState(cfg.workplaceId, cfg.zone, slot, now, cfg.runtimeFamily);
    const session = JobRuntime.createInitialSession({
      uid: 'worker_afk',
      sessionId: 'ws_afk',
      jobConfig: cfg,
      slot,
      nowMs: now,
    });

    // 0 units done -> AFK zero pay
    const afkWage = JobRuntime.computeWageBreakdown({
      session,
      jobConfig: cfg,
      nowMs: now + 120_000,
    });
    expect(afkWage.isAfkZeroPay).toBe(true);
    expect(afkWage.netPay).toBe(0);

    // Equip patrol gear terlebih dahulu, lalu diam 5 menit sebelum menyelesaikan kasus SPKT (idle capped di idleTimeoutSec)
    const idleCapMs = Number(workSystemJson.sessionRules.idleTimeoutSec) * 1000;
    const gearRes = JobRuntime.processEventBatch({
      session,
      workplace,
      jobConfig: cfg,
      events: [
        {
          eventId: 'e_gear',
          type: 'equip_patrol_gear',
          stationId: 'lemari_berkas',
          occurredAtMs: now + 2_000,
          payload: { carryDurationMs: 1_200 },
        },
      ],
      nowMs: now + 2_000,
    });
    expect(gearRes.nextSession.activeWorkMs).toBe(2_000);

    const spkt = gearRes.nextSession.state.spktCase as PolisiSpktCase;
    const correctSpkt = spkt.options.find((o) => o.isCorrect)!;
    const afterLongIdle = JobRuntime.processEventBatch({
      session: gearRes.nextSession,
      workplace: gearRes.nextWorkplace,
      jobConfig: cfg,
      events: [
        {
          eventId: 'e1',
          type: 'process_polsek_service',
          unitKey: spkt.unitKey,
          stationId: 'meja_penyidik',
          occurredAtMs: now + 302_000,
          payload: { polisiSpkt: { optionId: correctSpkt.id } },
        },
      ],
      nowMs: now + 302_000,
    });
    expect(afterLongIdle.acceptedEventIds).toEqual(['e1']);
    expect(afterLongIdle.nextSession.activeWorkMs).toBe(2_000 + idleCapMs);
    expect(afterLongIdle.nextSession.counters.unitsDone).toBe(1);

    // Duplicate eventId & rapid-fire bot interval (< minEventIntervalMs) are rejected
    const minIntMs = Number(workSystemJson.sessionRules.minEventIntervalMs);
    const nextSpkt = afterLongIdle.nextSession.state.spktCase as PolisiSpktCase;
    const nextCorrect = nextSpkt.options.find((o) => o.isCorrect)!;
    const spamBatch = JobRuntime.processEventBatch({
      session: afterLongIdle.nextSession,
      workplace: afterLongIdle.nextWorkplace,
      jobConfig: cfg,
      events: [
        {
          eventId: 'e1',
          type: 'process_polsek_service',
          unitKey: nextSpkt.unitKey,
          stationId: 'meja_penyidik',
          occurredAtMs: now + 306_000,
          payload: { polisiSpkt: { optionId: nextCorrect.id } },
        },
        {
          eventId: 'e_bot',
          type: 'process_polsek_service',
          unitKey: nextSpkt.unitKey,
          stationId: 'meja_penyidik',
          occurredAtMs: now + 302_000 + Math.floor(minIntMs / 2),
          payload: { polisiSpkt: { optionId: nextCorrect.id } },
        },
      ],
      nowMs: now + 306_000,
    });

    expect(spamBatch.acceptedEventIds).toHaveLength(0);
    expect(spamBatch.rejectedEvents).toHaveLength(2);
    expect(spamBatch.nextSession.counters.unitsDone).toBe(1);
  });

  it('runs complete localSimulation lifecycle with break, two-stage clockOut + claimWage, and double-claim idempotency', () => {
    localSimulation.activateNewCharacter('uid_polisi_sim', {
      name: 'Bima Polisi',
      gender: 'laki-laki',
      skinColor: '#e0ac69',
      hairColor: '#1e1b18',
      shirtColor: '#2563eb',
      pantsColor: '#1e293b',
    });

    const unsubInit = localSimulation.subscribe((s) => {
      if (s.character) {
        s.character.currentZone = 'cicalengka';
        s.character.skills = { komunikasi: 15, fisik: 15, hitung: 15, teknis: 15 };
      }
    });
    unsubInit();
    localSimulation.applyJob('polisi');
    const startMs = Date.now();

    const clockInRes = localSimulation.clockIn(undefined, startMs);
    expect(clockInRes.ok).toBe(true);
    expect(clockInRes.session?.status).toBe('working');
    expect(clockInRes.queuePreview.length).toBeGreaterThan(0);

    const spkt = clockInRes.session!.state!.spktCase as PolisiSpktCase;
    const correctSpkt = spkt.options.find((o) => o.isCorrect)!;
    const traffic = clockInRes.session!.state!.trafficTask as PolisiTrafficPatrolTask;
    const hasViolation =
      traffic.measuredSpeedKmh > traffic.speedLimitKmh || !traffic.stnkValid || !traffic.simValid;
    const trafficDecision = hasViolation ? 'tilang_resmi' : 'bebaskan';

    // Break pause blocks event submission until endBreak
    const brStart = localSimulation.startBreak(startMs + 6_000);
    expect(brStart.session.mode).toBe('break');
    const rejectedDuringBreak = localSimulation.submitWorkEvents({
      sessionId: clockInRes.session!.sessionId,
      events: [
        {
          eventId: 'during_break',
          type: 'equip_patrol_gear',
          stationId: 'lemari_berkas',
          occurredAtMs: startMs + 8_000,
        },
      ],
      nowOverrideMs: startMs + 8_000,
    });
    expect(rejectedDuringBreak.acceptedEventIds).toHaveLength(0);

    const brEnd = localSimulation.endBreak(startMs + 14_000);
    expect(brEnd.session.mode).toBe('active');
    expect(brEnd.session.totalBreakMs).toBe(8_000);

    // Complete gear equip + 2 service units cleanly
    const evRes = localSimulation.submitWorkEvents({
      sessionId: clockInRes.session!.sessionId,
      events: [
        {
          eventId: 'check_1',
          type: 'equip_patrol_gear',
          stationId: 'lemari_berkas',
          occurredAtMs: startMs + 17_000,
          payload: { carryDurationMs: 1_500 },
        },
        {
          eventId: 'svc_1',
          type: 'process_polsek_service',
          unitKey: spkt.unitKey,
          stationId: 'meja_penyidik',
          occurredAtMs: startMs + 20_000,
          payload: { polisiSpkt: { optionId: correctSpkt.id } },
        },
        {
          eventId: 'svc_2',
          type: 'resolve_traffic_stop',
          unitKey: traffic.unitKey,
          stationId: traffic.spotId,
          coords: { x: traffic.x, z: traffic.z, interiorId: null },
          occurredAtMs: startMs + 24_000,
          payload: { polisiTraffic: { decision: trafficDecision } },
        },
      ],
      nowOverrideMs: startMs + 26_000,
    });
    expect(evRes.acceptedEventIds).toEqual(['check_1', 'svc_1', 'svc_2']);
    expect(evRes.session.state?.gearEquipped).toBe(true);
    expect(evRes.session.counters.unitsDone).toBe(2);
    expect(evRes.session.wagePreview.netPay).toBeGreaterThan(0);

    // Stage 1: clockOut -> awaiting_claim
    const outRes = localSimulation.clockOut({
      sessionId: clockInRes.session!.sessionId,
      autoClaim: false,
      nowOverrideMs: startMs + 32_000,
    });
    expect('awaitingClaim' in outRes ? outRes.awaitingClaim : false).toBe(true);
    expect(outRes.session.status).toBe('awaiting_claim');

    let currentCharacterMoney = 0;
    let currentActiveWorkSession: unknown = null;
    const unsub = localSimulation.subscribe((s) => {
      currentCharacterMoney = s.character?.money ?? 0;
      currentActiveWorkSession = s.character?.activeWorkSession ?? null;
    });

    // Stage 2: claimWage pays once
    const moneyBefore = currentCharacterMoney;
    const claimRes = localSimulation.claimWage({
      sessionId: clockInRes.session!.sessionId,
      nowOverrideMs: startMs + 33_000,
    });
    expect(claimRes.alreadyClaimed).toBe(false);
    expect(claimRes.payEarned).toBeGreaterThan(0);
    expect(currentCharacterMoney).toBe(moneyBefore + claimRes.payEarned!);
    expect(currentActiveWorkSession).toBeNull();

    // Idempotent duplicate claim does not pay twice
    const dupClaimRes = localSimulation.claimWage({
      sessionId: clockInRes.session!.sessionId,
      nowOverrideMs: startMs + 34_000,
    });
    expect(dupClaimRes.alreadyClaimed).toBe(true);
    expect(currentCharacterMoney).toBe(moneyBefore + claimRes.payEarned!);
    unsub();
  });
});
