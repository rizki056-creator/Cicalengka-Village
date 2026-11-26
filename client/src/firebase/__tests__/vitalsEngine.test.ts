import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import balanceConfig from '../../../../functions/src/config/balance.json';
import economyConfig from '../../../../functions/src/config/economy.json';
import {
  applyCappedMoodGain,
  calculateUnifiedVitals,
  computeFaintReviveOutcome,
  computeMovementSpeedMultiplier,
  computeWorkShiftVitalsModifiers,
  DEFAULT_DECAY_RATES,
  DEFAULT_GAME_DAY_DURATION_MS,
  DEFAULT_GAME_EPOCH_MS,
  EFFECTIVE_POLICY_VERSION,
  msToClampedGameHours,
  resolveEffectiveDecayRates,
  validateWorkStartVitals,
} from '../../../../functions/src/helpers/vitals';
import { localSimulation, type LocalSimulationState } from '../localSimulation';

let activeUnsub: (() => void) | null = null;

function seedSimCitizen(overrides: {
  uid?: string;
  money?: number;
  energy?: number;
  health?: number;
  hygiene?: number;
  mood?: number;
  hunger?: number;
  thirst?: number;
  policyVersion?: number;
} = {}) {
  if (activeUnsub) {
    activeUnsub();
    activeUnsub = null;
  }
  localSimulation.reset();
  let snapshot!: LocalSimulationState;
  activeUnsub = localSimulation.subscribe((s) => {
    snapshot = s;
  });
  const now = DEFAULT_GAME_EPOCH_MS + 10 * (DEFAULT_GAME_DAY_DURATION_MS / 24);
  const uid = overrides.uid ?? 'vitals_tester';
  localSimulation.seedFromFirestore(
    {
      uid,
      name: 'Warga Uji Vitals',
      nameLower: 'warga uji vitals',
      gender: 'laki-laki',
      skinColor: '#e0ac69',
      hairColor: '#1f2937',
      shirtColor: '#2563eb',
      pantsColor: '#1e293b',
      money: overrides.money ?? 100_000,
      health: overrides.health ?? 100,
      hygiene: overrides.hygiene ?? 100,
      mood: overrides.mood ?? 80,
      policyVersion: overrides.policyVersion ?? EFFECTIVE_POLICY_VERSION,
      currentZone: 'cicalengka',
      skills: { komunikasi: 10, fisik: 10, hitung: 10, teknis: 10 },
      currentJob: null,
      activeShift: null,
      activeTrip: null,
      activeClinic: null,
      activeCourse: null,
      faintedCount: 0,
      lastPosition: { x: 0, y: 0, z: 0, rotY: 0 },
      reputation: 65,
      homeless: false,
      currentHomeId: 'prop_kos_kampung_5',
      createdAt: DEFAULT_GAME_EPOCH_MS,
      updatedAt: now,
    },
    {
      uid,
      hunger: overrides.hunger ?? 100,
      thirst: overrides.thirst ?? 100,
      energy: overrides.energy ?? 100,
      health: overrides.health ?? 100,
      hygiene: overrides.hygiene ?? 100,
      mood: overrides.mood ?? 80,
      policyVersion: overrides.policyVersion ?? EFFECTIVE_POLICY_VERSION,
      lastCalculatedAt: now,
    }
  );
  return { uid, now, getState: () => snapshot };
}

describe('Mesin Status Vital Terpadu (vitals.ts) & Anti-Farming', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localSimulation.reset();
  });

  afterEach(() => {
    if (activeUnsub) {
      activeUnsub();
      activeUnsub = null;
    }
    vi.useRealTimers();
    localSimulation.reset();
  });

  it('1. Mengonversi waktu dalam satuan JAM GAME (150.000 ms = 1 jam game) dan membatasi offline clamp 24 jam nyata', () => {
    const t0 = DEFAULT_GAME_EPOCH_MS;
    expect(msToClampedGameHours(t0, t0 + 150_000)).toBeCloseTo(1, 5);
    expect(msToClampedGameHours(t0, t0 + DEFAULT_GAME_DAY_DURATION_MS)).toBeCloseTo(24, 5);

    const maxHours = balanceConfig.migration.clampOfflineElapsedMaxRealHours * 24;
    expect(msToClampedGameHours(t0, t0 + 72 * 3_600_000)).toBeCloseTo(maxHours, 5);

    const afterOneGameHour = calculateUnifiedVitals(
      {
        hunger: 100,
        thirst: 100,
        energy: 100,
        health: 100,
        hygiene: 100,
        mood: 80,
        lastCalculatedAtMs: t0,
        policyVersion: EFFECTIVE_POLICY_VERSION,
      },
      t0 + 150_000,
      DEFAULT_DECAY_RATES
    );
    expect(afterOneGameHour.hunger).toBeCloseTo(100 - DEFAULT_DECAY_RATES.hungerDecayPerHour, 2);
    expect(afterOneGameHour.thirst).toBeCloseTo(100 - DEFAULT_DECAY_RATES.thirstDecayPerHour, 2);
    expect(afterOneGameHour.energy).toBeCloseTo(100 - DEFAULT_DECAY_RATES.energyDecayPerHour, 2);
  });

  it('2. Menolak kebocoran laju config/game lama tanpa policyVersion dan melindungi pemain lama dari pingsan mendadak', () => {
    const legacyRates = resolveEffectiveDecayRates({
      hungerDecayPerHour: 12,
      thirstDecayPerHour: 18,
      energyDecayPerHour: 10,
    });
    expect(legacyRates).toEqual(DEFAULT_DECAY_RATES);

    const t0 = DEFAULT_GAME_EPOCH_MS;
    const migrated = calculateUnifiedVitals(
      {
        hunger: 5,
        thirst: 5,
        energy: 5,
        health: 50,
        hygiene: 50,
        mood: 50,
        lastCalculatedAtMs: t0,
      },
      t0 + 48 * 3_600_000,
      DEFAULT_DECAY_RATES,
      { protectLegacyFaint: true }
    );
    expect(migrated.didFaint).toBe(false);
    expect(migrated.legacyProtected).toBe(true);
    expect(migrated.health).toBeGreaterThanOrEqual(balanceConfig.vitalsPolicy.fainting.reviveStats.health);
  });

  it('3. Menerapkan kurva penurunan mood kontinu saat tidak nyaman (< 35) hingga 2.0x pada nilai 0', () => {
    const t0 = DEFAULT_GAME_EPOCH_MS;
    const comfortable = calculateUnifiedVitals(
      { hunger: 80, thirst: 80, energy: 80, hygiene: 80, health: 100, mood: 80, lastCalculatedAtMs: t0 },
      t0 + 150_000
    );
    const slightlyUncomfortable = calculateUnifiedVitals(
      { hunger: 20, thirst: 80, energy: 80, hygiene: 80, health: 100, mood: 80, lastCalculatedAtMs: t0 },
      t0 + 150_000
    );
    const severelyUncomfortable = calculateUnifiedVitals(
      { hunger: 0, thirst: 80, energy: 80, hygiene: 80, health: 100, mood: 80, lastCalculatedAtMs: t0 },
      t0 + 150_000
    );

    const dropComfortable = 80 - comfortable.mood;
    const dropSlightly = 80 - slightlyUncomfortable.mood;
    const dropSevere = 80 - severelyUncomfortable.mood;
    expect(dropComfortable).toBeCloseTo(balanceConfig.vitalsPolicy.decayRatesPerGameHour.mood, 2);
    expect(dropSlightly).toBeGreaterThan(dropComfortable);
    expect(dropSevere).toBeGreaterThan(dropSlightly);
    expect(dropSevere).toBeCloseTo(
      balanceConfig.vitalsPolicy.decayRatesPerGameHour.mood *
        balanceConfig.vitalsPolicy.crossEffects.moodDecayCurveMaxMultiplier,
      2
    );
  });

  it('4. Menerapkan penurunan kesehatan kontinu saat kebersihan di bawah ambang kotor (< 20)', () => {
    const t0 = DEFAULT_GAME_EPOCH_MS;
    const clean = calculateUnifiedVitals(
      { hunger: 90, thirst: 90, energy: 90, hygiene: 50, health: 100, mood: 80, lastCalculatedAtMs: t0 },
      t0 + 150_000
    );
    const dirty = calculateUnifiedVitals(
      { hunger: 90, thirst: 90, energy: 90, hygiene: 5, health: 100, mood: 80, lastCalculatedAtMs: t0 },
      t0 + 150_000
    );
    expect(clean.health).toBe(100);
    expect(dirty.health).toBeLessThan(100);
  });

  it('5. Menegakkan gerbang kesehatan kerja (< 20 semua pekerjaan, < 35 pekerjaan fisik berat)', () => {
    const verySick = validateWorkStartVitals({
      jobId: 'kasir_minimarket',
      energyCost: 18,
      stats: { energy: 90, health: 19 },
    });
    expect(verySick.ok).toBe(false);

    const lightWhileFair = validateWorkStartVitals({
      jobId: 'kasir_minimarket',
      energyCost: 18,
      stats: { energy: 90, health: 28 },
    });
    expect(lightWhileFair.ok).toBe(true);

    const heavyWhileFair = validateWorkStartVitals({
      jobId: 'buruh_pabrik',
      energyCost: 30,
      stats: { energy: 90, health: 30 },
    });
    expect(heavyWhileFair.ok).toBe(false);
  });

  it('6. Menghitung penalti upah kontinu (energi/kebersihan/mood < 25), -1 rep, bonus mood tinggi, dan lembur 0.65x', () => {
    const normal = computeWorkShiftVitalsModifiers({
      stats: { energy: 70, hygiene: 70, mood: 60 },
      isBizJob: false,
      shiftNumberToday: 1,
    });
    expect(normal.totalPayMultiplier).toBe(1);
    expect(normal.lowHygieneReputationDelta).toBe(0);

    const tiredDirtySad = computeWorkShiftVitalsModifiers({
      stats: { energy: 10, hygiene: 10, mood: 10 },
      isBizJob: false,
      shiftNumberToday: 2,
    });
    expect(tiredDirtySad.totalPayMultiplier).toBeLessThan(0.7);
    expect(tiredDirtySad.lowHygieneReputationDelta).toBe(-1);

    const happy = computeWorkShiftVitalsModifiers({
      stats: { energy: 80, hygiene: 80, mood: 100 },
      isBizJob: false,
      shiftNumberToday: 1,
    });
    expect(happy.highMoodBonus).toBeCloseTo(balanceConfig.vitalsPolicy.crossEffects.maxHighMoodPayBonus, 3);
    expect(happy.totalPayMultiplier).toBeGreaterThan(1);

    const happyBiz = computeWorkShiftVitalsModifiers({
      stats: { energy: 80, hygiene: 80, mood: 100 },
      isBizJob: true,
      shiftNumberToday: 1,
    });
    expect(happyBiz.highMoodBonus).toBe(0);

    const overtime = computeWorkShiftVitalsModifiers({
      stats: { energy: 80, hygiene: 80, mood: 60 },
      isBizJob: false,
      shiftNumberToday: 4,
    });
    expect(overtime.isOvertime).toBe(true);
    expect(overtime.overtimeMultiplier).toBe(balanceConfig.antiFarming.overtimePayMultiplierAfterSoftCap);
    expect(overtime.totalPayMultiplier).toBe(balanceConfig.antiFarming.overtimePayMultiplierAfterSoftCap);
  });

  it('7. Membatasi kenaikan mood harian per kategori (dailyMoodCaps) dan mereset di hari game baru', () => {
    const tDay1 = DEFAULT_GAME_EPOCH_MS + 100_000;
    const cap = balanceConfig.vitalsPolicy.dailyMoodCaps.food;
    let mood = 40;
    let tracker = undefined;

    for (let i = 0; i < 6; i++) {
      const res = applyCappedMoodGain({
        currentMood: mood,
        tracker,
        category: 'food',
        nowMs: tDay1 + i * 5000,
      });
      mood = res.nextMood;
      tracker = res.tracker;
    }
    expect(mood - 40).toBe(cap.dailyMaxGain);

    // Masuk hari game berikutnya -> reset kuota mood makanan
    const nextDayRes = applyCappedMoodGain({
      currentMood: mood,
      tracker,
      category: 'food',
      nowMs: tDay1 + DEFAULT_GAME_DAY_DURATION_MS,
    });
    expect(nextDayRes.appliedGain).toBe(cap.perActionGain);
  });

  it('8. Menghitung biaya pingsan dan penalti pemulihan saat saldo 0 (non-permanen)', () => {
    const richRevive = computeFaintReviveOutcome({
      currentMoney: 80_000,
      currentStats: {
        hunger: 0,
        thirst: 0,
        energy: 0,
        health: 0,
        hygiene: 50,
        mood: 40,
        isCritical: true,
        didFaint: true,
      },
    });
    expect(richRevive.fee).toBe(balanceConfig.vitalsPolicy.fainting.maxFee);
    expect(richRevive.cashPaid).toBe(balanceConfig.vitalsPolicy.fainting.maxFee);
    expect(richRevive.billedAmount).toBe(0);
    expect(richRevive.totalFee).toBe(balanceConfig.vitalsPolicy.fainting.maxFee);
    expect(richRevive.nextMoney).toBe(80_000 - balanceConfig.vitalsPolicy.fainting.maxFee);
    expect(richRevive.revivedStats.health).toBe(balanceConfig.vitalsPolicy.fainting.reviveStats.health);

    const brokeRevive = computeFaintReviveOutcome({
      currentMoney: 0,
      currentStats: {
        hunger: 0,
        thirst: 0,
        energy: 0,
        health: 0,
        hygiene: 10,
        mood: 10,
        isCritical: true,
        didFaint: true,
      },
    });
    expect(brokeRevive.fee).toBe(0);
    expect(brokeRevive.cashPaid).toBe(0);
    expect(brokeRevive.billedAmount).toBe(balanceConfig.vitalsPolicy.fainting.maxFee);
    expect(brokeRevive.totalFee).toBe(balanceConfig.vitalsPolicy.fainting.maxFee);
    expect(brokeRevive.zeroCashPenaltyApplied).toBe(true);
    expect(brokeRevive.revivedStats.health).toBe(
      Math.round(
        balanceConfig.vitalsPolicy.fainting.reviveStats.health *
          balanceConfig.vitalsPolicy.fainting.zeroCashRecoveryPenaltyFactor
      )
    );
  });

  it('9. Menegakkan anti-farming di localSimulation (cooldown & batas harian rest, mandi MCK berbayar, shift + upah lembur)', () => {
    const { now, getState } = seedSimCitizen({ energy: 30, hygiene: 20, money: 50_000 });
    vi.setSystemTime(now);

    // A. Rest: +18 energi, cooldown 180s, max 2x/hari game
    localSimulation.rest();
    const afterRest1 = getState().stats!;
    expect(afterRest1.energy).toBeCloseTo(30 + balanceConfig.antiFarming.restEnergyPerUse, 1);

    expect(() => localSimulation.rest()).toThrow(/tunggu/i);

    vi.advanceTimersByTime(balanceConfig.antiFarming.restCooldownSec * 1000);
    localSimulation.rest();

    vi.advanceTimersByTime(balanceConfig.antiFarming.restCooldownSec * 1000);
    expect(() => localSimulation.rest()).toThrow(/Batas istirahat/i);

    // B. Mandi MCK umum: biaya Rp 1.500, cooldown 120s, max 3x/hari
    const moneyBeforeBath = getState().character!.money;
    const bathRes = localSimulation.takeBath();
    expect(bathRes.feePaid).toBe(balanceConfig.antiFarming.publicBathFee);
    expect(bathRes.money).toBe(moneyBeforeBath - balanceConfig.antiFarming.publicBathFee);
    expect(() => localSimulation.takeBath()).toThrow(/tunggu/i);

    for (let i = 0; i < 2; i++) {
      vi.advanceTimersByTime(balanceConfig.antiFarming.bathCooldownSec * 1000);
      localSimulation.takeBath();
    }
    vi.advanceTimersByTime(balanceConfig.antiFarming.bathCooldownSec * 1000);
    expect(() => localSimulation.takeBath()).toThrow(/Batas mandi MCK/i);

    // C. Shift kerja embodied: cooldown 45s, lembur 0.65x di shift ke-4, diblokir di shift ke-5
    const shiftSim = seedSimCitizen({ uid: 'shift_cap_tester', energy: 100, health: 100, mood: 60 });
    shiftSim.getState().character!.currentZone = 'cicalengka';
    shiftSim.getState().character!.skills = { komunikasi: 15, fisik: 15, hitung: 15, teknis: 15 };
    vi.setSystemTime(now);
    localSimulation.applyJob('kurir');

    const pays: number[] = [];
    for (let s = 1; s <= balanceConfig.antiFarming.maxShiftsPerGameDay; s++) {
      if (s > 1) {
        vi.advanceTimersByTime(balanceConfig.antiFarming.shiftCooldownSec * 1000);
      }
      // Kembalikan energi agar cukup untuk uji 4 shift beruntun di hari game yang sama
      const st = shiftSim.getState().stats!;
      st.energy = 100;
      const clock = localSimulation.clockIn();
      const sessionId = clock.session!.sessionId;
      const t0 = Date.now();
      const pick = localSimulation.submitWorkEvents({
        sessionId,
        events: [
          {
            eventId: `kurir_cap_pick_${s}_${t0}`,
            type: 'pickup_parcel_batch',
            stationId: 'loading_bay',
            occurredAtMs: t0 + 2_000,
            coords: { x: 1.8, z: -33.2, interiorId: null },
            payload: { rutePickup: { carryDurationMs: 1_500 } },
          },
        ],
        playerPos: { x: 1.8, z: -33.2, interiorId: null },
        nowOverrideMs: t0 + 2_000,
      });
      const stops = (pick.session.state?.ruteBatch as {
        stops: Array<{
          stopId: string;
          x: number;
          z: number;
          pinCode: string;
          codAmount: number;
          buyerPaidCash: number;
          unexpectedEvent: string | null;
        }>;
      }).stops;
      let cursorMs = t0 + 6_000;
      for (let i = 0; i < stops.length; i++) {
        const stop = stops[i];
        localSimulation.submitWorkEvents({
          sessionId,
          events: [
            {
              eventId: `kurir_cap_stop_${s}_${i}_${t0}`,
              type: 'deliver_parcel',
              stationId: stop.stopId,
              occurredAtMs: cursorMs,
              coords: { x: stop.x, z: stop.z, interiorId: null },
              payload: {
                ruteStop: {
                  stopId: stop.stopId,
                  pinEntered: stop.pinCode,
                  actionMode: stop.unexpectedEvent === 'rumah_kosong' ? 'safe_locker' : 'deliver',
                  rainCoverApplied: true,
                  isRaining: false,
                  changeGivenRp: stop.codAmount > 0 ? Math.max(0, stop.buyerPaidCash - stop.codAmount) : 0,
                },
              },
            },
          ],
          playerPos: { x: stop.x, z: stop.z, interiorId: null },
          nowOverrideMs: cursorMs,
        });
        cursorMs += 4_000;
      }

      vi.advanceTimersByTime(32_000);
      const done = localSimulation.clockOut({
        sessionId,
        autoClaim: true,
        nowOverrideMs: t0 + 32_000,
      });
      pays.push(done.payEarned ?? 0);
    }

    // Shift ke-1 memicu penalti lembur? Tidak (1.0x), shift ke-4 = 0.65x
    expect(pays[3]).toBeLessThan(pays[0]);
    expect(pays[3]).toBeCloseTo(
      Math.round(pays[0] * balanceConfig.antiFarming.overtimePayMultiplierAfterSoftCap),
      -2
    );

    // Cooldown shift langsung memblokir jika belum 45 detik
    expect(() => localSimulation.clockIn()).toThrow(/tunggu/i);

    // Setelah cooldown lewat, batas maxShiftsPerGameDay=4 memblokir shift ke-5
    vi.advanceTimersByTime(balanceConfig.antiFarming.shiftCooldownSec * 1000);
    expect(() => localSimulation.clockIn()).toThrow(/Batas maksimal/i);

    // Pastikan startingMoney memakai config economyJson
    expect(economyConfig.startingMoney).toBe(100_000);
  });

  it('10. Menurunkan kecepatan gerak secara monoton saat energi di bawah 25 hingga 0.70 pada energi 0', () => {
    expect(computeMovementSpeedMultiplier(80)).toBe(1);
    expect(computeMovementSpeedMultiplier(25)).toBe(1);
    expect(computeMovementSpeedMultiplier(12.5)).toBeCloseTo(0.85, 3);
    expect(computeMovementSpeedMultiplier(0)).toBeCloseTo(0.7, 3);
  });
});
