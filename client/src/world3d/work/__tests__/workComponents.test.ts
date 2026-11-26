import { describe, expect, it } from 'vitest';
import {
  getWorkplaceSlotContext,
  JobRuntime,
  resolveJobWorkConfig,
} from '../../../../../functions/src/helpers/workRuntime';
import type { WorkplaceDoc, WorkSessionDoc } from '../../../types/game';
import {
  canAcceptCarriedItem,
  createCarriedWorkObject,
  formatCarriedObjectBadge,
  getCarriedHeldProp,
  getCarriedMovementMultiplier,
} from '../workCarrySystem';
import { buildWorkQueueVisualSnapshot } from '../workNpcStateMachine';
import {
  buildWorkstationSensors,
  getWorkstationsForWorkplace,
} from '../workstationRegistry';

describe('Work System Step 4 Shared 3D & UI Components', () => {
  it('manages carried work object specs, held props, speed penalty, and matching rules', () => {
    expect(getCarriedHeldProp(null)).toBe('none');
    expect(getCarriedMovementMultiplier(null)).toBe(1);
    expect(formatCarriedObjectBadge(null)).toBeNull();

    const crate = createCarriedWorkObject({
      kind: 'produce_crate',
      unitKey: 'pasar_u0',
      nowMs: 1_750_000_000_000,
    });
    expect(crate.heldProp).toBe('produce_crate');
    expect(getCarriedHeldProp(crate)).toBe('produce_crate');
    expect(getCarriedMovementMultiplier(crate)).toBeLessThan(1);
    expect(getCarriedMovementMultiplier(crate)).toBeGreaterThanOrEqual(0.75);
    expect(formatCarriedObjectBadge(crate)).toContain('Peti Sayur');

    expect(canAcceptCarriedItem(['produce_crate'], crate)).toBe(true);
    expect(canAcceptCarriedItem(['stock_box'], crate)).toBe(false);
    expect(canAcceptCarriedItem(['stock_box'], null)).toBe(false);
    expect(canAcceptCarriedItem(undefined, null)).toBe(true);
  });

  it('keeps workstation sensors disabled in legacy mode and enforces lock reasons in embodied mode', () => {
    const legacySensors = buildWorkstationSensors({
      workplaceId: 'minimarket',
      locationScope: 'interior',
      playerJobId: 'kasir_minimarket',
      playerJobWorkplaceId: 'minimarket',
      playerJobWorkMode: 'legacy',
      activeSession: null,
      carriedObject: null,
    });
    expect(legacySensors).toHaveLength(0);

    // Embodied mode sebelum absen masuk: papan absen terbuka, stasiun operasional terkunci
    const preClockIn = buildWorkstationSensors({
      workplaceId: 'minimarket',
      locationScope: 'interior',
      playerJobId: 'kasir_minimarket',
      playerJobWorkplaceId: 'minimarket',
      playerJobWorkMode: 'embodied',
      activeSession: null,
      carriedObject: null,
    });
    expect(preClockIn.length).toBeGreaterThanOrEqual(4);
    const clockAction = preClockIn.find((s) => s.ownerId === 'clock_board')?.actions[0];
    const kasirActionPre = preClockIn.find((s) => s.ownerId === 'pos_kasir')?.actions[0];
    expect(clockAction?.locked).toBeFalsy();
    expect(kasirActionPre?.locked).toBe(true);
    expect(kasirActionPre?.lockReason).toContain('Absen masuk');

    // Setelah absen masuk aktif
    const now = 1_750_000_000_000;
    const cfg = resolveJobWorkConfig('kasir_minimarket');
    const slot = getWorkplaceSlotContext(cfg.workplaceId, now);
    const session = JobRuntime.createInitialSession({
      uid: 'u1',
      sessionId: 'ws_1',
      jobConfig: cfg,
      slot,
      nowMs: now,
    }) as unknown as WorkSessionDoc;

    // Sedang membawa stock_box -> rak_stok (pick_item) terkunci karena tangan penuh,
    // sedangkan rak_pendingin (deliver_item) terbuka karena menerima stock_box
    const carriedStock = createCarriedWorkObject({ kind: 'stock_box', nowMs: now });
    const whileCarrying = buildWorkstationSensors({
      workplaceId: 'minimarket',
      locationScope: 'interior',
      playerJobId: 'kasir_minimarket',
      playerJobWorkplaceId: 'minimarket',
      playerJobWorkMode: 'embodied',
      activeSession: session,
      carriedObject: carriedStock,
    });
    const pickShelf = whileCarrying.find((s) => s.ownerId === 'rak_stok')?.actions[0];
    const coolerShelf = whileCarrying.find((s) => s.ownerId === 'rak_pendingin')?.actions[0];
    expect(pickShelf?.locked).toBe(true);
    expect(pickShelf?.lockReason).toContain('Tangan penuh');
    expect(coolerShelf?.locked).toBe(false);

    // Saat istirahat -> semua stasiun kerja terkunci kecuali clock_board
    const breakSession: WorkSessionDoc = { ...session, mode: 'break', breakStartedAtMs: now };
    const whileBreak = buildWorkstationSensors({
      workplaceId: 'minimarket',
      locationScope: 'interior',
      playerJobId: 'kasir_minimarket',
      playerJobWorkplaceId: 'minimarket',
      playerJobWorkMode: 'embodied',
      activeSession: breakSession,
      carriedObject: null,
    });
    const clockActionsBreak = whileBreak.find((s) => s.ownerId === 'clock_board')?.actions ?? [];
    const kasirActionBreak = whileBreak.find((s) => s.ownerId === 'pos_kasir')?.actions[0];
    expect(clockActionsBreak.length).toBe(2);
    expect(kasirActionBreak?.locked).toBe(true);
    expect(kasirActionBreak?.lockReason).toContain('istirahat');

    // Exterior pos_kurir stations tersedia ketika mode embodied
    expect(getWorkstationsForWorkplace('pos_kurir', 'exterior').length).toBe(2);
  });

  it('builds identical deterministic NPC queue snapshots across clients and reflects shared claims & supervisor mood', () => {
    const now = 1_750_000_000_000;
    const cfg = resolveJobWorkConfig('kasir_minimarket');
    const slot = getWorkplaceSlotContext(cfg.workplaceId, now);
    const baseWp = JobRuntime.createWorkplaceState(cfg.workplaceId, cfg.zone, slot, now) as unknown as WorkplaceDoc;

    const wpWithClaim: WorkplaceDoc = {
      ...baseWp,
      claimedUnits: {
        minimarket_u0: {
          uid: 'worker_other',
          sessionId: 'ws_other',
          claimedAtMs: now,
          status: 'claimed',
        },
      },
    };

    const snapWorkerA = buildWorkQueueVisualSnapshot({
      workplaceId: 'minimarket',
      runtimeFamily: 'kasir_toko',
      workplace: wpWithClaim,
      session: null,
      localUid: 'worker_me',
      nowMs: now,
    });
    const snapWorkerB = buildWorkQueueVisualSnapshot({
      workplaceId: 'minimarket',
      runtimeFamily: 'kasir_toko',
      workplace: wpWithClaim,
      session: null,
      localUid: 'worker_me',
      nowMs: now,
    });

    expect(snapWorkerA.queueNpcs).toEqual(snapWorkerB.queueNpcs);
    expect(snapWorkerA.queueNpcs.length).toBeGreaterThanOrEqual(3);
    expect(snapWorkerA.queueNpcs[0].isClaimedByOther).toBe(true);
    expect(snapWorkerA.queueNpcs[0].bubbleText).toContain('rekan kerja');
    expect(snapWorkerA.boss?.bubbleText).toContain('absen masuk');

    // Jika diklaim oleh pemain lokal sendiri, status menjadi being_served dan supervisor menyesuaikan dialog
    const session = JobRuntime.createInitialSession({
      uid: 'worker_other',
      sessionId: 'ws_other',
      jobConfig: cfg,
      slot,
      nowMs: now,
    }) as unknown as WorkSessionDoc;
    const errorSession: WorkSessionDoc = {
      ...session,
      counters: { ...session.counters, errors: 2 },
    };

    const snapOwner = buildWorkQueueVisualSnapshot({
      workplaceId: 'minimarket',
      runtimeFamily: 'kasir_toko',
      workplace: wpWithClaim,
      session: errorSession,
      localUid: 'worker_other',
      nowMs: now,
    });

    expect(snapOwner.queueNpcs[0].isClaimedByOther).toBe(false);
    expect(snapOwner.queueNpcs[0].status).toBe('being_served');
    expect(snapOwner.boss?.bubbleText).toContain('Pelan-pelan');
  });
});
