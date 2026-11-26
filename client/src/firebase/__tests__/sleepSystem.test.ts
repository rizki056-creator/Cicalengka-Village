import { describe, expect, it, vi } from 'vitest';
import economyConfig from '../../../../functions/src/config/economy.json';
import housingConfig from '../../../../functions/src/config/housing.json';
import trainScheduleConfig from '../../../../functions/src/config/trainSchedule.json';
import {
  applySleepEffects,
  computeHomeRecoveryValues,
  computeSleepTimeAdvanceMs,
  DEFAULT_DAY_DURATION_MS,
  DEFAULT_EPOCH_MS,
  resolveCompletedSleepStats,
  resolveSleepRules,
  validateHomeSleepAccess,
  validateSleepStartPreconditions,
  type ActiveSleepRecord,
} from '../../../../functions/src/helpers/sleep';
import { DEFAULT_DECAY_RATES, type ComputedSurvivalStats } from '../../../../functions/src/helpers/stats';
import { getGameClockInfo } from '../gameTime';
import { type LocalSimulationState, localSimulation } from '../localSimulation';
import { getDeterministicTrainState } from '../phase2ConfigCache';
import { DEFAULT_GAME_CONFIG } from '../../world3d/worldConstants';

const DAY_MS = DEFAULT_DAY_DURATION_MS; // 3_600_000 ms (1 jam real = 24 jam game)
const EPOCH_MS = DEFAULT_EPOCH_MS;

function makeStats(overrides: Partial<ComputedSurvivalStats> = {}): ComputedSurvivalStats {
  return {
    hunger: 70,
    thirst: 65,
    energy: 30,
    health: 75,
    hygiene: 80,
    mood: 60,
    isCritical: false,
    didFaint: false,
    ...overrides,
  };
}

function seedSleepTestSim(overrides: {
  uid?: string;
  money?: number;
  energy?: number;
  hunger?: number;
  thirst?: number;
  health?: number;
  hygiene?: number;
  mood?: number;
  homeless?: boolean;
  currentHomeId?: string | null;
  activeLeaseId?: string | null;
  nowMs?: number;
} = {}): { uid: string; now: number; getState: () => LocalSimulationState; unsub: () => void } {
  localSimulation.reset();
  let snapshot!: LocalSimulationState;
  const unsub = localSimulation.subscribe((s) => {
    snapshot = s;
  });

  const uid = overrides.uid ?? 'sleep_tester_1';
  const now = overrides.nowMs ?? EPOCH_MS + 12 * (DAY_MS / 24); // Jam 12:00 siang game day 1

  localSimulation.seedFromFirestore(
    {
      uid,
      name: 'Teh Uji',
      nameLower: 'teh uji',
      gender: 'perempuan',
      skinColor: '#e0ac69',
      hairColor: '#1e1b18',
      shirtColor: '#2563eb',
      pantsColor: '#1e293b',
      money: overrides.money ?? 250_000,
      health: overrides.health ?? 80,
      hygiene: overrides.hygiene ?? 80,
      mood: overrides.mood ?? 70,
      currentZone: 'cicalengka',
      skills: { komunikasi: 5, fisik: 5, hitung: 5, teknis: 5 },
      currentJob: null,
      activeShift: null,
      activeTrip: null,
      activeClinic: null,
      activeCourse: null,
      faintedCount: 0,
      lastPosition: { x: 0, y: 0, z: 0, rotY: 0 },
      reputation: 65,
      homeless: overrides.homeless ?? true,
      currentHomeId: overrides.currentHomeId ?? null,
      activeLeaseId: overrides.activeLeaseId ?? null,
      wantedLevel: 0,
      wantedUpdatedAtMs: now,
      createdAt: EPOCH_MS,
      updatedAt: now,
    },
    {
      uid,
      hunger: overrides.hunger ?? 75,
      thirst: overrides.thirst ?? 75,
      energy: overrides.energy ?? 30,
      health: overrides.health ?? 80,
      hygiene: overrides.hygiene ?? 80,
      mood: overrides.mood ?? 70,
      lastCalculatedAt: now,
    }
  );
  return { uid, now, getState: () => snapshot, unsub };
}

describe('Sistem Tidur — Efek 8 Jam Game, Keamanan Akses Kos & Anti-Exploit', () => {
  it('menerapkan efek setara sleepGameHours=8 di 3 tempat (home, shelter, emperan) dan aturan kritis lapar/haus=0', () => {
    const rules = resolveSleepRules(housingConfig);
    expect(rules.sleepGameHours).toBe(8);

    const base = makeStats();
    const homeRecovery = computeHomeRecoveryValues({
      type: 'kos',
      condition: 80,
      furniture: [],
    });

    const homeRes = applySleepEffects('home', {
      currentStats: base,
      isHomeless: false,
      rates: DEFAULT_DECAY_RATES,
      dayDurationMs: DAY_MS,
      homeRecovery,
    });
    const shelterRes = applySleepEffects('shelter', {
      currentStats: base,
      isHomeless: true,
      rates: DEFAULT_DECAY_RATES,
      dayDurationMs: DAY_MS,
    });
    const emperanRes = applySleepEffects('emperan', {
      currentStats: base,
      isHomeless: true,
      rates: DEFAULT_DECAY_RATES,
      dayDurationMs: DAY_MS,
    });

    // Pemulihan energi: rumah/kos > penampungan > emperan
    expect(homeRes.after.energy).toBeGreaterThan(shelterRes.after.energy);
    expect(shelterRes.after.energy).toBeGreaterThan(emperanRes.after.energy);
    expect(shelterRes.after.energy).toBe(30 + housingConfig.homelessSettings.shelter.sleepEnergyRestore);
    expect(emperanRes.after.energy).toBe(30 + housingConfig.homelessSettings.emperanSleepEnergyRestore);

    // Lapar & haus turun sebesar 8 jam game * multiplier config
    const expectedHungerDrop =
      rules.sleepGameHours * DEFAULT_DECAY_RATES.hungerDecayPerHour * rules.sleepDecayMultipliers.hunger;
    const expectedThirstDrop =
      rules.sleepGameHours * DEFAULT_DECAY_RATES.thirstDecayPerHour * rules.sleepDecayMultipliers.thirst;
    expect(homeRes.after.hunger).toBe(Math.round((base.hunger - expectedHungerDrop) * 100) / 100);
    expect(homeRes.after.thirst).toBe(Math.round((base.thirst - expectedThirstDrop) * 100) / 100);
    expect(shelterRes.after.hunger).toBe(homeRes.after.hunger);
    expect(emperanRes.after.thirst).toBe(homeRes.after.thirst);

    // Kebersihan & mood menurun sesuai lokasi & 8 jam tidur
    expect(homeRes.after.hygiene).toBeLessThan(base.hygiene);
    expect(homeRes.after.mood).toBeGreaterThan(base.mood);
    expect(shelterRes.after.hygiene).toBeLessThan(homeRes.after.hygiene);
    expect(emperanRes.after.hygiene).toBeLessThan(shelterRes.after.hygiene);
    expect(homeRes.after.health).toBe(75 + housingConfig.livingAndSleep.homeSleepHealthRestore);

    // Jika lapar/haus menyentuh 0 saat tidur, kesehatan TIDAK pulih dan turun sesuai aturan kritis
    const starving = applySleepEffects('home', {
      currentStats: makeStats({ hunger: 1, thirst: 2, health: 50 }),
      isHomeless: false,
      rates: DEFAULT_DECAY_RATES,
      dayDurationMs: DAY_MS,
      homeRecovery,
    });
    expect(starving.after.hunger).toBe(0);
    expect(starving.after.thirst).toBe(0);
    expect(starving.after.health).toBeLessThan(50);

    // Semua stat tetap ter-clamp 0-100
    for (const s of [homeRes.after, shelterRes.after, emperanRes.after, starving.after]) {
      for (const k of ['hunger', 'thirst', 'energy', 'health', 'hygiene', 'mood'] as const) {
        expect(s[k]).toBeGreaterThanOrEqual(0);
        expect(s[k]).toBeLessThanOrEqual(100);
      }
    }
  });

  it('tidak mengubah jam global antar 2 klien & menjaga semua timer ekonomi/kereta tetap pada jam asli', () => {
    const startMs = EPOCH_MS + Math.round(22 * (DAY_MS / 24)); // 22:00 malam
    const { now, getState, unsub } = seedSleepTestSim({
      homeless: false,
      money: 2_000_000_000,
      energy: 25,
      nowMs: startMs,
    });
    const saleListing = getState().listings.find(
      (l) => l.kind === 'sale' && l.status === 'active'
    )!;
    const prop = getState().properties.find((p) => p.id === saleListing.propertyId)!;
    // Simulasikan beli properti supaya sah tidur di home
    localSimulation.buyProperty(prop.id);

    const clockBeforeA = getGameClockInfo(now, DEFAULT_GAME_CONFIG);
    const clockBeforeB = getGameClockInfo(now, DEFAULT_GAME_CONFIG);
    const trainBefore = getDeterministicTrainState(now);
    expect(clockBeforeA).toEqual(clockBeforeB);

    const startRes = localSimulation.sleepAtHome('start', 'home', prop.id, undefined, false, now);
    const sleepDoneMs = (startRes.activeSleep as ActiveSleepRecord).completesAtMs;
    const wakeRes = localSimulation.sleepAtHome('wake', 'home', prop.id, undefined, false, sleepDoneMs);

    expect(wakeRes.summary?.sleepGameHours).toBe(8);

    // Jam global klien A (baru bangun) dan klien B (tidak tidur) pada timestamp sama TETAP identik
    const clockAfterA = getGameClockInfo(sleepDoneMs, DEFAULT_GAME_CONFIG);
    const clockAfterB = getGameClockInfo(sleepDoneMs, DEFAULT_GAME_CONFIG);
    const trainAfter = getDeterministicTrainState(sleepDoneMs);
    expect(clockAfterA).toEqual(clockAfterB);
    expect(clockAfterA.dayNumber).toBe(1);
    expect(clockAfterA.hour).toBe(22); // Tidak melompat +8 jam ke 06:00 pada jam global!
    expect(trainAfter.nextArrivalSec).toBeLessThanOrEqual(trainBefore.nextArrivalSec + 1);
    unsub();
  });

  it('idempotency double wake & paralel call: pemulihan hanya diterapkan sekali', () => {
    const t0 = EPOCH_MS + Math.round(21 * (DAY_MS / 24));
    const { getState, unsub } = seedSleepTestSim({
      homeless: true,
      energy: 20,
      hunger: 80,
      thirst: 80,
      nowMs: t0,
    });

    const start = localSimulation.sleepAtHome('start', 'emperan', undefined, 'emperan_pasar', false, t0);
    const completesAtMs = (start.activeSleep as ActiveSleepRecord).completesAtMs;

    // Wake pertama berhasil menerapkan efek 8 jam sekali (20 + 32 minus sedikit decay 10d durasi tidur)
    const wake1 = localSimulation.sleepAtHome('wake', 'emperan', undefined, undefined, false, completesAtMs);
    const snapshotAfterWake1 = { ...getState().stats! };
    expect(wake1.stats?.energy).toBeGreaterThan(51.5);
    expect(wake1.stats?.energy).toBeLessThanOrEqual(52);

    // Double wake ditolak karena activeSleep sudah null, dan stats tidak berubah dua kali
    expect(() =>
      localSimulation.sleepAtHome('wake', 'emperan', undefined, undefined, false, completesAtMs + 100)
    ).toThrow(/Sedang tidak tidur/i);
    expect(getState().stats).toEqual(snapshotAfterWake1);

    // Guard idempotency jika activeSleep dengan sleepId sama masih tertinggal saat wake dipanggil ulang
    const snapshotBeforeResolve = getState();
    const staleActiveSleep: ActiveSleepRecord = {
      sleepId: 'sleep_same_id_1',
      locationType: 'emperan',
      label: 'Emperan Ruko Pasar',
      startedAtMs: t0,
      completesAtMs,
    };
    localSimulation.switchSimulatedCitizen(
      {
        ...snapshotBeforeResolve.character!,
        activeSleep: staleActiveSleep,
        lastAppliedSleepId: 'sleep_same_id_1',
      },
      snapshotBeforeResolve.stats!
    );
    const deduped = localSimulation.sleepAtHome('wake', 'emperan', undefined, undefined, false, completesAtMs);
    expect(deduped.alreadyApplied).toBe(true);
    expect(getState().stats?.energy).toBe(snapshotAfterWake1.energy);
    unsub();
  });

  it('menolak tidur saat shift aktif, penjara, kereta, menyetir, pingsan, maupun tipe kos gratis', () => {
    const noonMs = EPOCH_MS + 12 * (DAY_MS / 24);
    const baseInput = {
      locationType: 'home' as const,
      currentZone: 'cicalengka',
      activeTrip: null,
      activeShift: null,
      sentence: null,
      drivingVehicleId: null,
      activeSleep: null,
      currentStats: makeStats({ energy: 30, health: 80 }),
      lastSleepAtMs: null,
      sleepDayIndex: null,
      sleepCountToday: 0,
      nowMs: noonMs,
    };

    expect(validateSleepStartPreconditions({ ...baseInput, locationType: 'kos_gratis' }).ok).toBe(false);
    expect(validateSleepStartPreconditions({ ...baseInput, locationType: 'kos singgah' }).ok).toBe(false);
    expect(validateSleepStartPreconditions({ ...baseInput, activeShift: { shiftId: 's1' } }).ok).toBe(false);
    expect(validateSleepStartPreconditions({ ...baseInput, sentence: { active: true } }).ok).toBe(false);
    expect(validateSleepStartPreconditions({ ...baseInput, sentenceServingUntilMs: noonMs + 30_000 }).ok).toBe(false);
    expect(validateSleepStartPreconditions({ ...baseInput, activeTrip: { arrivesAtMs: noonMs + 10_000 } }).ok).toBe(false);
    expect(validateSleepStartPreconditions({ ...baseInput, drivingVehicleId: 'veh_1' }).ok).toBe(false);
    expect(validateSleepStartPreconditions({ ...baseInput, currentStats: makeStats({ health: 0, didFaint: true }) }).ok).toBe(false);
    expect(validateSleepStartPreconditions({ ...baseInput, activeSleep: { sleepId: 's_prev' } }).ok).toBe(false);
    expect(validateSleepStartPreconditions(baseInput).ok).toBe(true);
  });

  it('menegakkan ambang energi (<80 atau jam malam), cooldown antar tidur, batas harian, dan anti-bypass timer', () => {
    const noonMs = EPOCH_MS + Math.round(12 * (DAY_MS / 24)); // 12:00 siang
    const nightMs = EPOCH_MS + Math.round(22 * (DAY_MS / 24)); // 22:00 malam
    const rules = resolveSleepRules(housingConfig);

    // Siang hari energi >= 80 ditolak
    const highEnergyDay = validateSleepStartPreconditions({
      locationType: 'emperan',
      currentZone: 'cicalengka',
      currentStats: makeStats({ energy: rules.maxEnergyToSleep }),
      nowMs: noonMs,
    });
    expect(highEnergyDay.ok).toBe(false);

    // Jam malam energi >= 80 diizinkan
    const highEnergyNight = validateSleepStartPreconditions({
      locationType: 'emperan',
      currentZone: 'cicalengka',
      currentStats: makeStats({ energy: 85 }),
      nowMs: nightMs,
    });
    expect(highEnergyNight.ok).toBe(true);

    // Cooldown antar tidur memblokir tidur kedua terlalu cepat
    const cooldownBlocked = validateSleepStartPreconditions({
      locationType: 'emperan',
      currentZone: 'cicalengka',
      currentStats: makeStats({ energy: 25 }),
      lastSleepAtMs: noonMs - (rules.sleepCooldownSec - 10) * 1000,
      nowMs: noonMs,
    });
    expect(cooldownBlocked.ok).toBe(false);

    // Batas tidur per hari game (maxSleepsPerGameDay) memblokir tidur ke-3 di hari yang sama
    const currentDayIdx = Math.floor((noonMs - EPOCH_MS) / DAY_MS);
    const maxDailyBlocked = validateSleepStartPreconditions({
      locationType: 'emperan',
      currentZone: 'cicalengka',
      currentStats: makeStats({ energy: 25 }),
      lastSleepAtMs: noonMs - (rules.sleepCooldownSec + 30) * 1000,
      sleepDayIndex: currentDayIdx,
      sleepCountToday: rules.maxSleepsPerGameDay,
      nowMs: noonMs,
    });
    expect(maxDailyBlocked.ok).toBe(false);

    // Anti-bypass timer: wake sebelum completesAtMs tanpa earlyCancel ditolak; earlyCancel tidak memberi recovery
    const { unsub } = seedSleepTestSim({ homeless: true, energy: 25, nowMs: noonMs });
    localSimulation.sleepAtHome('start', 'emperan', undefined, 'emperan_pasar', false, noonMs);
    expect(() =>
      localSimulation.sleepAtHome('wake', 'emperan', undefined, undefined, false, noonMs + 1000)
    ).toThrow(/Belum waktunya bangun/i);

    const early = localSimulation.sleepAtHome('wake', 'emperan', undefined, undefined, true, noonMs + 2000);
    expect(early.cancelledEarly).toBe(true);
    expect(early.stats?.energy).toBeLessThanOrEqual(25);
    unsub();
  });

  it('offline saat tidur lalu login kembali: efek diterapkan SEKALI saat syncPlayerState tanpa duplikasi', () => {
    const startMs = EPOCH_MS + Math.round(21 * (DAY_MS / 24));
    const { getState, unsub } = seedSleepTestSim({
      homeless: true,
      energy: 30,
      hunger: 80,
      thirst: 80,
      nowMs: startMs,
    });

    const startRes = localSimulation.sleepAtHome('start', 'shelter', undefined, undefined, false, startMs);
    const sleepRec = startRes.activeSleep as ActiveSleepRecord;

    // Pemain offline dan login 30 detik setelah tidur selesai
    const loginMs = sleepRec.completesAtMs + 30_000;
    const sync1 = localSimulation.syncPlayerState(loginMs);
    expect(sync1.offlineSleepResolved).toBe(true);
    expect(getState().character?.activeSleep).toBeNull();
    const energyAfterSync1 = getState().stats!.energy;
    // Shelter restore +52 (30 + 52 = 82) dikurangi sedikit decay 30d pasca-bangun (~0.11)
    expect(energyAfterSync1).toBeGreaterThan(81);
    expect(energyAfterSync1).toBeLessThanOrEqual(82);

    // Sinkronisasi berikutnya & panggilan resolved langsung tidak menggandakan efek tidur
    const sync2 = localSimulation.syncPlayerState(loginMs + 1000);
    expect(sync2.offlineSleepResolved).toBe(false);
    expect(getState().stats!.energy).toBe(energyAfterSync1);

    // Verifikasi helper resolveCompletedSleepStats
    const resolved = resolveCompletedSleepStats({
      activeSleep: sleepRec,
      rawStats: {
        hunger: 80,
        thirst: 80,
        energy: 30,
        health: 80,
        hygiene: 80,
        mood: 70,
        lastCalculatedAtMs: startMs,
      },
      nowMs: loginMs,
      isHomeless: true,
      rates: DEFAULT_DECAY_RATES,
      dayDurationMs: DAY_MS,
      housingCfg: housingConfig,
      economyCfg: economyConfig,
    });
    expect(resolved.summary.sleepGameHours).toBe(8);
    expect(resolved.summary.after.energy).toBeGreaterThan(81);
    unsub();
  });

  it('verifikasi akses kos berbayar & pencabutan akses setelah kontrak berakhir atau diusir', () => {
    const now = EPOCH_MS + Math.round(12 * (DAY_MS / 24));
    // Guest / viewer / non-tenant / kontrak evicted DITOLAK oleh validateHomeSleepAccess
    const prop = { id: 'prop_kos_1', ownerId: 'npc_owner', activeLeaseId: 'lease_1' };
    expect(
      validateHomeSleepAccess({
        uid: 'u_viewer',
        propData: prop,
        accessData: { uid: 'u_viewer', role: 'viewer', expiresAtMs: now + 60_000 },
        leaseData: { id: 'lease_1', status: 'active', tenantId: 'u_other', roommateIds: [] },
        nowMs: now,
      }).ok
    ).toBe(false);

    expect(
      validateHomeSleepAccess({
        uid: 'u_guest',
        propData: prop,
        accessData: { uid: 'u_guest', role: 'guest', expiresAtMs: now + 60_000 },
        leaseData: { id: 'lease_1', status: 'active', tenantId: 'u_other', roommateIds: [] },
        nowMs: now,
      }).ok
    ).toBe(false);

    expect(
      validateHomeSleepAccess({
        uid: 'u_tenant',
        propData: prop,
        accessData: { uid: 'u_tenant', role: 'tenant' },
        leaseData: { id: 'lease_1', status: 'evicted', tenantId: 'u_tenant', roommateIds: [] },
        nowMs: now,
      }).ok
    ).toBe(false);

    expect(
      validateHomeSleepAccess({
        uid: 'u_tenant',
        propData: prop,
        accessData: { uid: 'u_tenant', role: 'tenant' },
        leaseData: { id: 'lease_1', status: 'active', tenantId: 'u_tenant', roommateIds: [] },
        nowMs: now,
      })
    ).toEqual({ ok: true, role: 'tenant' });

    // Alur lengkap sewa kos berbayar -> tidur -> akhiri kontrak -> akses tidur dicabut
    const nightNow = EPOCH_MS + Math.round(22 * (DAY_MS / 24)); // Jam malam agar bypass ambang energi 80%
    const { getState, unsub } = seedSleepTestSim({
      money: 200_000,
      energy: 30,
      homeless: true,
      nowMs: nightNow,
    });
    const targetKos = getState().properties.find(
      (p) => p.type === 'kos' && !p.activeLeaseId && p.ownerId !== 'sleep_tester_1'
    )!;
    const leaseRes = localSimulation.createLease(
      targetKos.id,
      'weekly',
      undefined,
      targetKos.id === housingConfig.livingAndSleep.starterOption.propertyId
    );
    expect(getState().character?.homeless).toBe(false);

    const startSleep = localSimulation.sleepAtHome('start', 'home', targetKos.id, undefined, false, nightNow);
    const doneAt = (startSleep.activeSleep as ActiveSleepRecord).completesAtMs;
    const woke = localSimulation.sleepAtHome('wake', 'home', targetKos.id, undefined, false, doneAt);
    expect(woke.stats?.energy).toBeGreaterThan(80);

    // Akhiri kontrak -> akses dicabut langsung -> tidak boleh tidur lagi di kos itu (bahkan saat energi lelah)
    localSimulation.terminateLease(leaseRes.leaseId);
    expect(getState().character?.homeless).toBe(true);
    localSimulation.switchSimulatedCitizen(getState().character!, {
      ...getState().stats!,
      energy: 35,
    });
    expect(() =>
      localSimulation.sleepAtHome(
        'start',
        'home',
        targetKos.id,
        undefined,
        false,
        doneAt + (resolveSleepRules(housingConfig).sleepCooldownSec + 10) * 1000
      )
    ).toThrow(/Tidak memiliki izin tidur/i);
    unsub();
  });

  it('menyelaraskan jam pribadi pemain saat bangun (+8 jam game) baik online maupun saat login offline tanpa mengubah jam global', () => {
    const startMs = EPOCH_MS + Math.round(22 * (DAY_MS / 24)); // 22:00 malam Hari ke-1
    const { getState, unsub } = seedSleepTestSim({
      homeless: true,
      energy: 25,
      nowMs: startMs,
    });

    const startRes = localSimulation.sleepAtHome('start', 'emperan', undefined, 'emperan_pasar', false, startMs);
    const activeRec = startRes.activeSleep as ActiveSleepRecord;
    expect(activeRec.startedWorldMs).toBe(startMs);

    const wakeRes = localSimulation.sleepAtHome(
      'wake',
      'emperan',
      undefined,
      undefined,
      false,
      activeRec.completesAtMs
    );
    const expectedAdvance = computeSleepTimeAdvanceMs(
      8,
      DAY_MS,
      activeRec.completesAtMs - activeRec.startedAtMs
    );
    expect(getState().character?.gameTimeOffsetMs).toBe(expectedAdvance);
    expect(wakeRes.summary?.startedWorldMs).toBe(startMs);
    expect(wakeRes.summary?.completedWorldAtMs).toBe(activeRec.completesAtMs + expectedAdvance);

    // Jam pribadi pemain melompat ke 06:00 pagi Hari ke-2 sementara jam server global tetap ~22:00 Hari ke-1
    const personalWakeClock = getGameClockInfo(
      activeRec.completesAtMs + (getState().character?.gameTimeOffsetMs ?? 0),
      DEFAULT_GAME_CONFIG
    );
    const sharedServerClock = getGameClockInfo(activeRec.completesAtMs, DEFAULT_GAME_CONFIG);
    expect(personalWakeClock.dayNumber).toBe(2);
    expect(personalWakeClock.hour).toBe(6);
    expect(personalWakeClock.minute).toBe(0);
    expect(sharedServerClock.dayNumber).toBe(1);
    expect(sharedServerClock.hour).toBe(22);

    // Early cancel di emperan tidak memajukan jam pribadi sama sekali
    const offsetBeforeSecondSleep = getState().character?.gameTimeOffsetMs ?? 0;
    const afterCooldown =
      activeRec.completesAtMs + (resolveSleepRules(housingConfig).sleepCooldownSec + 20) * 1000;
    localSimulation.switchSimulatedCitizen(
      { ...getState().character!, activeSleep: null },
      { ...getState().stats!, energy: 30 }
    );
    localSimulation.sleepAtHome('start', 'emperan', undefined, 'emperan_pasar', false, afterCooldown);
    localSimulation.sleepAtHome('wake', 'emperan', undefined, undefined, true, afterCooldown + 2000);
    expect(getState().character?.gameTimeOffsetMs).toBe(offsetBeforeSecondSleep);

    // Offline login resolution pada malam berikutnya juga menyelaraskan gameTimeOffsetMs + completedWorldAtMs
    const night2 = afterCooldown + Math.round(14 * (DAY_MS / 24));
    const sleepOffline = localSimulation.sleepAtHome('start', 'shelter', undefined, undefined, false, night2);
    const offlineRec = sleepOffline.activeSleep as ActiveSleepRecord;
    const loginMs = offlineRec.completesAtMs + 5000;
    const syncRes = localSimulation.syncPlayerState(loginMs);
    expect(syncRes.offlineSleepResolved).toBe(true);
    const expectedOfflineAdvance = computeSleepTimeAdvanceMs(
      8,
      DAY_MS,
      offlineRec.completesAtMs - offlineRec.startedAtMs
    );
    expect(getState().character?.gameTimeOffsetMs).toBe(
      offsetBeforeSecondSleep + expectedOfflineAdvance
    );
    expect(syncRes.sleepSummary?.startedWorldMs).toBe(offlineRec.startedWorldMs);
    expect(syncRes.sleepSummary?.completedWorldAtMs).toBe(
      offlineRec.completesAtMs + offsetBeforeSecondSleep + expectedOfflineAdvance
    );
    unsub();
  });

  it('naik kereta dari dalam interior membersihkan currentInteriorId & turun tepat di platformPos stasiun tujuan', () => {
    vi.useFakeTimers();
    try {
      // Pilih waktu di dalam jendela boarding kereta (cycle 60s: boarding 14s..40s)
      const baseTime = EPOCH_MS + 20_000;
      vi.setSystemTime(baseTime);

      const { getState, unsub } = seedSleepTestSim({
        money: 100_000,
        nowMs: baseTime,
      });

      // Simulasikan pemain membeli tiket dari dalam interior Stasiun Cicalengka
      localSimulation.switchSimulatedCitizen(
        { ...getState().character!, currentInteriorId: 'stasiun_hall', currentZone: 'cicalengka' },
        getState().stats!
      );

      for (const destZone of ['bandung', 'nagreg', 'rancaekek', 'cicalengka'] as const) {
        // Pastikan waktu saat beli tiket berada pada fase boarding terbuka
        const curTime = Date.now();
        const curTrainState = getDeterministicTrainState(curTime);
        if (!curTrainState.boardingOpen) {
          vi.advanceTimersByTime((curTrainState.nextArrivalSec + 2) * 1000);
        }

        const buyRes = localSimulation.buyTicket(destZone, 0);
        expect(buyRes.activeTrip.toZone).toBe(destZone);
        expect(getState().character?.currentInteriorId).toBeNull();

        const durationMs = buyRes.activeTrip.arrivesAtMs - buyRes.activeTrip.departedAtMs;
        vi.advanceTimersByTime(durationMs + 50);

        const doneRes = localSimulation.completeTrip();
        const expectedPlatform = trainScheduleConfig.stations[destZone].platformPos;
        expect(doneRes.currentZone).toBe(destZone);
        expect(getState().character?.currentZone).toBe(destZone);
        expect(getState().character?.activeTrip).toBeNull();
        expect(getState().character?.currentInteriorId).toBeNull();
        expect(getState().character?.lastPosition).toEqual(expectedPlatform);
      }

      unsub();
    } finally {
      vi.useRealTimers();
    }
  });
});
