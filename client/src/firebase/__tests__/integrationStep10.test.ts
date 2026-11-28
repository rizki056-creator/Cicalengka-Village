import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import balanceConfig from '../../../../functions/src/config/balance.json';
import economyJson from '../../../../functions/src/config/economy.json';
import housingJson from '../../../../functions/src/config/housing.json';
import {
  computeEducationWageBonus,
  computeReputationDeltaForScore,
  computeSkillGainForScore,
  evaluateJobNonVehicleEligibility,
  getJobPerformanceConfig,
  isHourWithinSchedule,
} from '../../../../functions/src/helpers/jobRules';
import { generateMinimarketOrder } from '../../../../functions/src/helpers/kasirMinimarketRuntime';
import type { CharacterDoc, CharacterStatsDoc } from '../../types/game';
import { getGameClockInfo } from '../gameTime';
import { localSimulation } from '../localSimulation';
import { isMenuAllowedInsideBuilding } from '../../world3d/interactions/useLocationGate';
import { checkBuildingAccess, getBuildingDef } from '../../world3d/interiors/registry';

function getSimState() {
  type SimSnap = Parameters<Parameters<typeof localSimulation.subscribe>[0]>[0];
  let current!: SimSnap;
  const unsub = localSimulation.subscribe((s) => {
    current = s;
  });
  unsub();
  return current;
}

function seedIntegrationChar(uid: string, overrides: Partial<CharacterDoc> = {}) {
  localSimulation.reset();
  const now = Date.now();
  const character: CharacterDoc = {
    uid,
    name: 'Tester Langkah 10',
    nameLower: 'tester langkah 10',
    gender: 'laki-laki',
    skinColor: '#e0ac69',
    hairColor: '#1e1b18',
    shirtColor: '#2563eb',
    pantsColor: '#1e293b',
    money: 5_000_000,
    health: 100,
    hygiene: 100,
    mood: 90,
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
    creditScore: 80,
    completedShifts: 0,
    homeless: false,
    currentHomeId: null,
    wantedLevel: 0,
    wantedUpdatedAtMs: now,
    criminalRecordCount: 0,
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
    mood: 90,
    lastCalculatedAt: now,
  };
  localSimulation.seedFromFirestore(character, stats);
}

/** Cari timestamp dengan jam game tertentu agar pengujian jam buka deterministik */
function findTimestampForGameHour(targetHour: number, baseMs = Date.now()): number {
  for (let step = 0; step < 60; step++) {
    const candidate = baseMs + step * 120_000;
    if (getGameClockInfo(candidate).hour === targetHour) {
      return candidate;
    }
  }
  return baseMs;
}

describe('Langkah 10 — Integrasi Gerbang Lokasi, Jam Buka, Skill, Reputasi, Bisnis & Kendaraan', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-10T09:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('1. Gerbang lokasi mengizinkan menu pekerjaan di dalam kantor_agen, polsek, school_bandung, pasar_grosir & interior penampungan cek jam buka', () => {
    expect(isMenuAllowedInsideBuilding('jobs', 'kantor_agen')).toBe(true);
    expect(isMenuAllowedInsideBuilding('start_shift', 'kantor_agen')).toBe(true);
    expect(isMenuAllowedInsideBuilding('start_shift', 'polsek')).toBe(true);
    expect(isMenuAllowedInsideBuilding('start_shift', 'school_bandung')).toBe(true);
    expect(isMenuAllowedInsideBuilding('jobs', 'pasar_grosir')).toBe(true);
    expect(isMenuAllowedInsideBuilding('start_shift', 'minimarket')).toBe(true);
    expect(isMenuAllowedInsideBuilding('train', 'kantor_agen')).toBe(false);

    seedIntegrationChar('gate_tester_1');
    const char = getSimState().character!;
    const dayHour = 12;
    const nightHour = housingJson.homelessSettings.shelter.openStartHour;
    expect(checkBuildingAccess('penampungan', char, dayHour).allowed).toBe(false);
    expect(checkBuildingAccess('penampungan', char, nightHour).allowed).toBe(true);

    const agenDef = getBuildingDef('kantor_agen')!;
    localSimulation.savePosition({
      x: agenDef.entrance.x,
      y: 0.6,
      z: agenDef.entrance.z,
      rotY: 0,
    });
    const enterRes = localSimulation.enterBuilding('kantor_agen');
    expect(enterRes.buildingId).toBe('kantor_agen');
    expect(getSimState().character?.currentInteriorId).toBe(enterRes.roomId);
    localSimulation.exitBuilding();
    expect(getSimState().character?.currentInteriorId).toBeNull();
  });

  it('2. Jam buka: bisnis tutup atau di luar jadwal hours memblokir clockIn karyawan, dan mengizinkan saat buka sesuai jadwal', () => {
    expect(isHourWithinSchedule(10, 8, 20)).toBe(true);
    expect(isHourWithinSchedule(22, 8, 20)).toBe(false);
    expect(isHourWithinSchedule(23, 19, 7)).toBe(true);
    expect(isHourWithinSchedule(12, 19, 7)).toBe(false);

    seedIntegrationChar('biz_hour_worker', {
      currentJob: {
        employmentId: 'emp_biz_hour_worker',
        jobId: 'biz_biz_test_hours',
        businessId: 'biz_test_hours',
        title: 'Kasir Warung (Warung Test)',
        employer: 'Warung Test',
        rankIndex: 0,
        rankTitle: 'Kasir',
        totalWorkSeconds: 0,
        shiftsCompleted: 0,
        hiredAtMs: Date.now(),
        lastShiftAtMs: Date.now(),
        consecutivePoorShifts: 0,
      },
    });

    const st = getSimState();
    st.businesses.push({
      id: 'biz_test_hours',
      ownerId: 'owner_other',
      ownerName: 'Bos Warung',
      name: 'Warung Test',
      type: 'warung',
      propertyId: 'prop_ruko_1',
      status: 'active',
      level: 1,
      cash: 500_000,
      popularity: 50,
      isOpen: false,
      hours: { openHour: 8, closeHour: 20 },
      lastSettledAtMs: Date.now(),
      createdAtMs: Date.now(),
    });
    st.businessEmployees['biz_test_hours'] = [
      {
        id: 'emp_biz_hour_worker',
        businessId: 'biz_test_hours',
        ownerId: 'owner_other',
        uid: 'biz_hour_worker',
        name: 'Tester Langkah 10',
        isNpc: false,
        roleTitle: 'Kasir',
        wagePerCycle: 30_000,
        productivity: 1.25,
        status: 'active',
        hiredAtMs: Date.now(),
        lastPaidAtMs: Date.now(),
        unpaidWage: 0,
      },
    ];

    expect(() => localSimulation.clockIn()).toThrow(/sedang tutup/i);

    st.businesses[st.businesses.length - 1].isOpen = true;
    const closedHourMs = findTimestampForGameHour(2);
    expect(() => localSimulation.clockIn(undefined, closedHourMs)).toThrow(/hanya buka pukul 08:00–20:00/i);

    const openHourMs = findTimestampForGameHour(10);
    const okClock = localSimulation.clockIn(undefined, openHourMs);
    expect(okClock.session?.jobId).toBe('biz_biz_test_hours');
  });

  it('3. Skill Fase 2: skor >= 85 memberi bonus skill utama +1, skor < 25 tidak menaikkan skill, reputasi ikut menyesuaikan skor', () => {
    const perfCfg = getJobPerformanceConfig();
    const high = computeSkillGainForScore({ hitung: 2, komunikasi: 1 }, 95, perfCfg);
    expect(high.bonusApplied).toBe(true);
    expect(high.gains.hitung).toBe(3);
    expect(high.gains.komunikasi).toBe(1);

    const mid = computeSkillGainForScore({ hitung: 2, komunikasi: 1 }, 70, perfCfg);
    expect(mid.bonusApplied).toBe(false);
    expect(mid.gains.hitung).toBe(2);

    const poor = computeSkillGainForScore({ hitung: 2, komunikasi: 1 }, 10, perfCfg);
    expect(poor.gains.hitung).toBe(0);
    expect(poor.gains.komunikasi).toBe(0);

    expect(computeReputationDeltaForScore(95, perfCfg)).toBe(perfCfg.highPerfRepDelta);
    expect(computeReputationDeltaForScore(70, perfCfg)).toBe(0);
    expect(computeReputationDeltaForScore(30, perfCfg)).toBe(perfCfg.poorPerfRepDelta);
  });

  it('4. Pekerjaan bebas syarat (reputasi/kriminal/skill), skorsing Propam, bonus gaji sekolah, SP3 kinerja buruk berulang & pemecatan lazy syncPlayerState', () => {
    seedIntegrationChar('rep_law_tester', {
      reputation: 45,
      skills: { komunikasi: 0, fisik: 0, hitung: 0, teknis: 0 },
    });

    // Tanpa syarat skill/reputasi/SKCK: bisa langsung melamar agen_properti & polisi
    localSimulation.applyJob('agen_properti');
    expect(getSimState().character?.currentJob?.jobId).toBe('agen_properti');
    localSimulation.resignJob();

    // Dengan catatan kriminal tetap bisa melamar polisi tanpa syarat blokir
    getSimState().character!.reputation = 75;
    getSimState().character!.criminalRecordCount = 1;
    localSimulation.applyJob('polisi');
    expect(getSimState().character?.currentJob?.jobId).toBe('polisi');

    // Bonus gaji dari skill sekolah/kursus harus lebih besar dibanding skill 0
    const noSkillBonus = computeEducationWageBonus({
      requiredSkills: { komunikasi: 5 },
      skillGain: { komunikasi: 2, fisik: 1 },
      skills: { komunikasi: 0, fisik: 0, hitung: 0, teknis: 0 },
    });
    const schooledBonus = computeEducationWageBonus({
      requiredSkills: { komunikasi: 5 },
      skillGain: { komunikasi: 2, fisik: 1 },
      skills: { komunikasi: 10, fisik: 6, hitung: 0, teknis: 0 },
    });
    expect(noSkillBonus.bonusRate).toBe(0);
    expect(schooledBonus.bonusRate).toBeGreaterThan(0.2);

    // Jika sedang skorsing Propam -> clockIn polisi diblokir
    getSimState().character!.policeStats = {
      arrestsCount: 0,
      finesIssued: 0,
      abuseStrikes: 3,
      suspendedUntilMs: Date.now() + 300_000,
    };
    expect(() => localSimulation.clockIn()).toThrow(/skorsing Propam/i);
    getSimState().character!.policeStats = undefined;

    // 3x kinerja shift buruk (< 50%, mis. absen/AFK 0 unit) memecat pekerja secara otomatis via embodied WorkSystem
    const repBefore = getSimState().character!.reputation!;
    for (let i = 1; i <= 3; i++) {
      if (i > 1) vi.advanceTimersByTime(balanceConfig.antiFarming.shiftCooldownSec * 1000);
      const clock = localSimulation.clockIn();
      const sid = clock.session!.sessionId;
      const t0 = Date.now();
      vi.advanceTimersByTime(30_000);
      const res = localSimulation.clockOut({
        sessionId: sid,
        autoClaim: true,
        nowOverrideMs: t0 + 30_000,
      });
      expect(res.score).toBeLessThan(50);
      if (i < 3) {
        expect(res.firedPoorPerformance).toBe(false);
        expect(getSimState().character?.currentJob?.consecutivePoorShifts).toBe(i);
      } else {
        expect(res.firedPoorPerformance).toBe(true);
        expect(getSimState().character?.currentJob).toBeNull();
      }
    }
    expect(getSimState().character!.reputation!).toBeLessThan(repBefore);

    // Pemecatan lazy bolos kerja saat syncPlayerState
    localSimulation.applyJob('kasir_minimarket');
    const farFuture =
      Date.now() +
      economyJson.expectedShiftIntervalMs * (economyJson.maxMissedShiftsBeforeFiring + 1);
    const syncRes = localSimulation.syncPlayerState(farFuture);
    expect(syncRes.fired).toBe(true);
    expect(getSimState().character?.currentJob).toBeNull();
  });

  it('5. Bisnis Fase 4: karyawan usaha menyelesaikan shift, kas & popularitas toko naik, & tunggakan upah tercatat bila kas tipis', () => {
    seedIntegrationChar('biz_emp_worker', {
      currentJob: {
        employmentId: 'emp_biz_emp_worker',
        jobId: 'biz_biz_warung_maju',
        businessId: 'biz_warung_maju',
        title: 'Staf Kasir (Warung Maju)',
        employer: 'Warung Maju',
        rankIndex: 0,
        rankTitle: 'Staf Kasir',
        totalWorkSeconds: 0,
        shiftsCompleted: 0,
        hiredAtMs: Date.now(),
        lastShiftAtMs: Date.now(),
        consecutivePoorShifts: 0,
      },
    });

    const st = getSimState();
    const initialBizCash = 4_000;
    st.businesses.push({
      id: 'biz_warung_maju',
      ownerId: 'owner_warung',
      ownerName: 'Kang Maju',
      name: 'Warung Maju',
      type: 'warung',
      propertyId: 'prop_ruko_1',
      status: 'active',
      level: 1,
      cash: initialBizCash, // Lebih kecil dari upah shift sehingga menyisakan unpaidWage
      popularity: 40,
      isOpen: true,
      hours: { openHour: 6, closeHour: 22 },
      lastSettledAtMs: Date.now(),
      createdAtMs: Date.now(),
    });
    st.businessEmployees['biz_warung_maju'] = [
      {
        id: 'emp_biz_emp_worker',
        businessId: 'biz_warung_maju',
        ownerId: 'owner_warung',
        uid: 'biz_emp_worker',
        name: 'Tester Langkah 10',
        isNpc: false,
        roleTitle: 'Staf Kasir',
        wagePerCycle: 40_000,
        productivity: 1.25,
        status: 'active',
        hiredAtMs: Date.now(),
        lastPaidAtMs: Date.now(),
        unpaidWage: 0,
      },
    ];

    const openMs = findTimestampForGameHour(10);
    vi.setSystemTime(openMs);
    const clockRes = localSimulation.clockIn(undefined, openMs);
    const sid = clockRes.session!.sessionId;

    const events = [0, 1].map((uIdx) => {
      const order = generateMinimarketOrder({
        workplaceId: clockRes.session!.workplaceId,
        seed: clockRes.session!.seed,
        unitIndex: uIdx,
        rankIndex: 0,
      });
      return {
        eventId: `biz_serve_${uIdx}`,
        type: 'serve_customer',
        unitKey: order.unitKey,
        stationId: 'pos_kasir',
        occurredAtMs: openMs + (uIdx + 1) * 5_000,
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
      };
    });

    const sub = localSimulation.submitWorkEvents({
      sessionId: sid,
      events,
      nowOverrideMs: openMs + 10_000,
    });
    expect(sub.acceptedEventIds).toHaveLength(2);

    vi.advanceTimersByTime(30_000);
    const endRes = localSimulation.clockOut({
      sessionId: sid,
      autoClaim: true,
      nowOverrideMs: openMs + 30_000,
    });
    expect(endRes.score).toBe(100);
    expect(endRes.skillBonusApplied).toBe(true);

    const updatedBiz = getSimState().businesses.find((b) => b.id === 'biz_warung_maju')!;
    expect(updatedBiz.cash).toBe(0);
    expect(updatedBiz.popularity).toBe(42);

    const updatedEmp = getSimState().businessEmployees['biz_warung_maju'][0];
    expect(updatedEmp.unpaidWage).toBeGreaterThan(0);
    expect(updatedEmp.unpaidWage).toBe(endRes.wageBreakdown!.grossTotal - initialBizCash);
  });

  it('6. Kendaraan: shift ojek_online & kurir bermotor mengurangi BBM dan kondisi armada sesuai config', () => {
    seedIntegrationChar('veh_worker_1', {
      simC: { active: true, issuedAtMs: Date.now(), expiresAtMs: Date.now() + 86_400_000 },
    });

    const st = getSimState();
    const motorId = 'veh_motor_ojek_10';
    st.vehicles.push({
      id: motorId,
      ownerId: 'veh_worker_1',
      modelId: 'motor_ojek',
      name: 'Motor CikOjek Test',
      category: 'motor',
      color: '#10b981',
      plateNumber: 'D 1010 CKL',
      fuel: 90,
      fuelCapacity: 100,
      isElectric: false,
      condition: 95,
      odometerKm: 12,
      registeredAtMs: Date.now() - 10_000,
      stnkExpiresAtMs: Date.now() + 86_400_000,
      taxLastPaidAtMs: Date.now(),
      status: 'parked',
      accessories: ['box_kurir'],
      parkedPos: { zone: 'cicalengka', x: 0, y: 0.5, z: 0, rotY: 0 },
      parkedType: 'roadside',
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    });
    st.character!.drivingVehicleId = motorId;

    localSimulation.applyJob('ojek_online');
    const clock = localSimulation.clockIn(motorId);
    const sessionId = clock.session!.sessionId;
    const t0 = Date.now();
    const pick = localSimulation.submitWorkEvents({
      sessionId,
      events: [
        {
          eventId: 'ojol_pick_1',
          type: 'pickup_parcel_batch',
          stationId: 'loading_bay',
          occurredAtMs: t0 + 2_000,
          coords: { x: 12.2, z: -43.4, interiorId: null },
          payload: { rutePickup: { carryDurationMs: 1_500 } },
        },
      ],
      playerPos: { x: 12.2, z: -43.4, interiorId: null },
      nowOverrideMs: t0 + 2_000,
    });
    const stops = (pick.session.state?.ruteBatch as {
      stops: Array<{ stopId: string; x: number; z: number }>;
    }).stops;
    let cursorMs = t0 + 6_000;
    for (let i = 0; i < stops.length; i++) {
      const s = stops[i];
      localSimulation.submitWorkEvents({
        sessionId,
        events: [
          {
            eventId: `ojol_stop_${i}`,
            type: 'complete_route_stop',
            stationId: s.stopId,
            occurredAtMs: cursorMs,
            coords: { x: s.x, z: s.z, interiorId: null },
            payload: {
              hasValidVehicle: true,
              ruteStop: {
                stopId: s.stopId,
                helmGiven: true,
                rerouteConfirmed: true,
              },
            },
          },
        ],
        playerPos: { x: s.x, z: s.z, interiorId: null },
        nowOverrideMs: cursorMs,
      });
      cursorMs += 4_000;
    }

    vi.advanceTimersByTime(30_000);
    const endRes = localSimulation.clockOut({
      sessionId,
      autoClaim: true,
      nowOverrideMs: t0 + 34_000,
    });

    const perfCfg = getJobPerformanceConfig();
    expect(endRes.vehicleUsedId).toBe(motorId);
    const updatedMotor = getSimState().vehicles.find((v) => v.id === motorId)!;
    expect(updatedMotor.fuel).toBeCloseTo(90 - perfCfg.vehicleShiftFuelCost, 1);
    expect(updatedMotor.condition).toBeCloseTo(95 - perfCfg.vehicleShiftConditionWear, 1);

    // Verifikasi helper evaluateJobNonVehicleEligibility sinkron
    const nonVehClean = evaluateJobNonVehicleEligibility(
      { id: 'polisi', requiredSkills: { komunikasi: 5 }, minReputation: 55, requiresCleanRecord: true },
      getSimState().character!,
      Date.now()
    );
    expect(nonVehClean.eligible).toBe(true);
  });
});
