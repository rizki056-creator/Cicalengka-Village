import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import jobsJson from '../../../../../functions/src/config/jobs.json';
import workSystemJson from '../../../../../functions/src/config/workSystem.json';
import { generateMinimarketOrder } from '../../../../../functions/src/helpers/kasirMinimarketRuntime';
import { generateLapakOrder } from '../../../../../functions/src/helpers/lapakNiagaRuntime';
import {
  JobRuntime,
  resolveJobWorkConfig,
  type WorkRuntimeFamily,
} from '../../../../../functions/src/helpers/workRuntime';
import type { CharacterDoc, CharacterStatsDoc } from '../../../types/game';
import { getGameClockInfo } from '../../../firebase/gameTime';
import { localSimulation } from '../../../firebase/localSimulation';

function seedStep9Char(uid: string, overrides: Partial<CharacterDoc> = {}) {
  localSimulation.reset();
  const now = Date.now();
  const character: CharacterDoc = {
    uid,
    name: 'Tester Langkah 9',
    nameLower: 'tester langkah 9',
    gender: 'laki-laki',
    skinColor: '#e0ac69',
    hairColor: '#1e1b18',
    shirtColor: '#2563eb',
    pantsColor: '#1e293b',
    money: 250_000,
    health: 100,
    hygiene: 100,
    mood: 85,
    currentZone: 'cicalengka',
    skills: { komunikasi: 18, fisik: 18, hitung: 18, teknis: 18 },
    currentJob: null,
    activeShift: null,
    activeTrip: null,
    activeClinic: null,
    activeCourse: null,
    faintedCount: 0,
    lastPosition: { x: 0, y: 0, z: 0, rotY: 0 },
    reputation: 85,
    creditScore: 80,
    completedShifts: 0,
    completedJobTutorials: [],
    homeless: false,
    currentHomeId: null,
    wantedLevel: 0,
    wantedUpdatedAtMs: now,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
  const stats: CharacterStatsDoc = {
    uid,
    hunger: 100,
    thirst: 100,
    energy: 100,
    health: 100,
    hygiene: 100,
    mood: 85,
    lastCalculatedAt: now,
  };
  localSimulation.seedFromFirestore(character, stats);
}

function getSimSnapshot() {
  type Snap = Parameters<Parameters<typeof localSimulation.subscribe>[0]>[0];
  let cur!: Snap;
  const unsub = localSimulation.subscribe((s) => {
    cur = s;
  });
  unsub();
  return cur;
}

describe('Langkah 9 — Kalibrasi Ekonomi, Mode Latihan Hari Pertama, & Pembersihan Mini-Game Legacy', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-15T10:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    localSimulation.reset();
  });

  it('memastikan seluruh 16 pekerjaan resmi berstatus embodied dan memiliki override kalibrasi ekonomi lengkap', () => {
    expect(jobsJson.jobs.length).toBeGreaterThanOrEqual(16);
    const overrides = workSystemJson.jobOverrides as Record<string, { activeMinutePay?: number; qualityBonusMax?: number }>;

    for (const job of jobsJson.jobs) {
      const cfg = resolveJobWorkConfig(job.id);
      expect(cfg.workMode).toBe('embodied');
      expect(overrides[job.id]).toBeDefined();
      expect(overrides[job.id].activeMinutePay).toBeGreaterThan(0);
      expect(overrides[job.id].qualityBonusMax).toBeGreaterThan(0);
    }
  });

  it('memiliki panduan lengkap tutorial hari pertama untuk seluruh 7 rumpun pekerjaan', () => {
    const requiredFamilies: WorkRuntimeFamily[] = [
      'kasir_toko',
      'lapak_niaga',
      'rute_armada',
      'produksi_teknis',
      'guru_kelas',
      'polisi_patroli',
      'administrasi_properti',
    ];
    const tutorials = (workSystemJson as unknown as {
      tutorials: Record<string, { mentorName: string; intro: string; zeroPayNote: string; steps: string[] }>;
    }).tutorials;

    for (const fam of requiredFamilies) {
      const tut = tutorials[fam];
      expect(tut).toBeDefined();
      expect(tut.mentorName.length).toBeGreaterThan(3);
      expect(tut.intro.length).toBeGreaterThan(10);
      expect(tut.zeroPayNote).toContain('Rp 0');
      expect(tut.steps.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('mengenakan upah Rp 0 pada sesi latihan hari pertama, tidak memotong vital/kuota/cooldown, & mencatat tutorial sekali', () => {
    seedStep9Char('training_tester_1');
    localSimulation.applyJob('kasir_minimarket');
    const beforeState = getSimSnapshot();
    const moneyBefore = beforeState.character!.money;

    // Jalankan sesi latihan (isTraining = true)
    const trClock = localSimulation.clockIn(undefined, Date.now(), true);
    expect(trClock.session?.isTraining).toBe(true);
    const t0 = Date.now();
    const order = generateMinimarketOrder({
      workplaceId: trClock.session!.workplaceId,
      seed: trClock.session!.seed,
      unitIndex: 0,
      rankIndex: 0,
    });
    const evRes = localSimulation.submitWorkEvents({
      sessionId: trClock.session!.sessionId,
      events: [
        {
          eventId: 'tr_serve_0',
          type: 'serve_customer',
          unitKey: order.unitKey,
          stationId: 'pos_kasir',
          occurredAtMs: t0 + 4_500,
          payload: {
            kasirReceipt: {
              scannedLineIds: order.items.filter((i) => !i.isDefective).map((i) => i.lineId),
              rejectedLineIds: order.items.filter((i) => i.isDefective).map((i) => i.lineId),
              paymentMethodSubmitted: order.finalPaymentMethod,
              changeGiven: order.expectedChange,
              priceAdjusted: order.hasPriceMismatchComplaint,
              counterfeitRejected: order.isCounterfeitIncident,
              serviceDurationMs: 4_500,
            },
          },
        },
      ],
      nowOverrideMs: t0 + 4_500,
    });
    expect(evRes.acceptedEventIds).toEqual(['tr_serve_0']);
    // Preview gaji wajib 0 selama sesi latihan
    expect(evRes.session.wagePreview.netPay).toBe(0);
    expect(evRes.session.wagePreview.isAfkZeroPay).toBe(false);

    vi.advanceTimersByTime(25_000);
    const trDone = localSimulation.clockOut({
      sessionId: trClock.session!.sessionId,
      autoClaim: true,
      nowOverrideMs: t0 + 25_000,
    });
    expect(trDone.payEarned).toBe(0);
    expect(trDone.incomeTax).toBe(0);

    const afterTraining = getSimSnapshot();
    expect(afterTraining.character!.money).toBe(moneyBefore);
    expect(afterTraining.character!.shiftsToday ?? 0).toBe(0);
    expect(afterTraining.character!.completedJobTutorials).toEqual(['kasir_minimarket']);
    expect(afterTraining.stats!.energy).toBeGreaterThan(99);

    // Latihan selesai tidak memicu cooldown -> pemain bisa langsung clockIn shift resmi!
    const officialClock = localSimulation.clockIn(undefined, Date.now(), false);
    expect(officialClock.session?.isTraining).toBe(false);
    expect(officialClock.session?.status).toBe('working');

    // Abandon latihan ulang tidak menduplikasi completedJobTutorials
    localSimulation.clockOut({
      sessionId: officialClock.session!.sessionId,
      abandon: true,
      autoClaim: true,
    });
    vi.advanceTimersByTime(60_000);
    const trClock2 = localSimulation.clockIn(undefined, Date.now(), true);
    const order2 = generateMinimarketOrder({
      workplaceId: trClock2.session!.workplaceId,
      seed: trClock2.session!.seed,
      unitIndex: 1,
      rankIndex: 0,
    });
    localSimulation.submitWorkEvents({
      sessionId: trClock2.session!.sessionId,
      events: [
        {
          eventId: 'tr_serve_1',
          type: 'serve_customer',
          unitKey: order2.unitKey,
          stationId: 'pos_kasir',
          occurredAtMs: Date.now() + 4_500,
          payload: {
            kasirReceipt: {
              scannedLineIds: order2.items.filter((i) => !i.isDefective).map((i) => i.lineId),
              rejectedLineIds: order2.items.filter((i) => i.isDefective).map((i) => i.lineId),
              paymentMethodSubmitted: order2.finalPaymentMethod,
              changeGiven: order2.expectedChange,
              priceAdjusted: order2.hasPriceMismatchComplaint,
              counterfeitRejected: order2.isCounterfeitIncident,
              serviceDurationMs: 4_500,
            },
          },
        },
      ],
      nowOverrideMs: Date.now() + 4_500,
    });
    vi.advanceTimersByTime(25_000);
    localSimulation.clockOut({ sessionId: trClock2.session!.sessionId, autoClaim: true });
    expect(getSimSnapshot().character!.completedJobTutorials).toEqual(['kasir_minimarket']);
  });

  it('menghapus flag training agar JobRuntime.computeWageBreakdown membayar 0 saat isTraining true dan mendukung pekerjaan bisnis bengkel/jasa', () => {
    const bizRetailCfg = resolveJobWorkConfig('biz_toko_1', 'warung');
    const bizServiceCfg = resolveJobWorkConfig('biz_bengkel_1', 'bengkel');
    expect(bizRetailCfg.workMode).toBe('embodied');
    expect(bizRetailCfg.runtimeFamily).toBe('kasir_toko');
    expect(bizServiceCfg.workMode).toBe('embodied');
    expect(bizServiceCfg.runtimeFamily).toBe('lapak_niaga');

    // Uji alur embodied penuh karyawan bisnis jasa -> lapak_niaga
    seedStep9Char('biz_jasa_worker', {
      currentJob: {
        employmentId: 'emp_jasa_1',
        jobId: 'biz_jasa_kilat',
        businessId: 'jasa_kilat',
        title: 'Staf Jasa (Jasa Kilat)',
        employer: 'Jasa Kilat',
        rankIndex: 0,
        rankTitle: 'Staf',
        totalWorkSeconds: 0,
        shiftsCompleted: 0,
        hiredAtMs: Date.now(),
        lastShiftAtMs: Date.now(),
        consecutivePoorShifts: 0,
      },
    });
    const st = getSimSnapshot();
    st.businesses.push({
      id: 'jasa_kilat',
      ownerId: 'bos_jasa',
      ownerName: 'Kang Jasa',
      name: 'Jasa Kilat',
      type: 'jasa',
      propertyId: 'prop_ruko_2',
      status: 'active',
      level: 1,
      cash: 500_000,
      popularity: 60,
      isOpen: true,
      hours: { openHour: 6, closeHour: 22 },
      lastSettledAtMs: Date.now(),
      createdAtMs: Date.now(),
    });
    st.businessEmployees['jasa_kilat'] = [
      {
        id: 'emp_jasa_1',
        businessId: 'jasa_kilat',
        ownerId: 'bos_jasa',
        uid: 'biz_jasa_worker',
        name: 'Tester Langkah 9',
        isNpc: false,
        roleTitle: 'Staf',
        wagePerCycle: 32_000,
        productivity: 1.2,
        status: 'active',
        hiredAtMs: Date.now(),
        lastPaidAtMs: Date.now(),
        unpaidWage: 0,
      },
    ];

    let openMs = Date.now();
    for (let step = 0; step < 60; step++) {
      const candidate = Date.now() + step * 120_000;
      if (getGameClockInfo(candidate).hour === 10) {
        openMs = candidate;
        break;
      }
    }
    vi.setSystemTime(openMs);

    const clock = localSimulation.clockIn(undefined, openMs);
    expect(clock.session?.runtimeFamily).toBe('lapak_niaga');
    const order = generateLapakOrder({
      workplaceId: clock.session!.workplaceId,
      seed: clock.session!.seed,
      unitIndex: 0,
      rankIndex: 0,
    });
    const sub = localSimulation.submitWorkEvents({
      sessionId: clock.session!.sessionId,
      events: [
        {
          eventId: 'jasa_serve_0',
          type: 'serve_buyer',
          unitKey: order.unitKey,
          stationId: 'timbangan_lapak',
          occurredAtMs: openMs + 4_500,
          payload: {
            lapakSubmission: {
              selectedLotIds: order.crateLots.filter((l) => l.fresh).map((l) => l.lotId),
              discardedBadLotIds: order.crateLots.filter((l) => !l.fresh).map((l) => l.lotId),
              weighedGrams: order.targetTotalGrams,
              negotiationChoice: 'counter_middle',
              serviceDurationMs: 4_500,
            },
          },
        },
      ],
      nowOverrideMs: openMs + 4_500,
    });
    expect(sub.acceptedEventIds).toEqual(['jasa_serve_0']);
    vi.advanceTimersByTime(25_000);
    const done = localSimulation.clockOut({ sessionId: clock.session!.sessionId, autoClaim: true });
    expect(done.payEarned).toBeGreaterThan(0);

    // Pastikan tidak ada legacy API di localSimulation
    expect('startShift' in localSimulation).toBe(false);
    expect('endShift' in localSimulation).toBe(false);
    expect(typeof JobRuntime.computeWageBreakdown).toBe('function');
  });
});
