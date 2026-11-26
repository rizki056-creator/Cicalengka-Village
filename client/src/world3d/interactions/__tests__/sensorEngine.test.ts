import { describe, expect, it } from 'vitest';
import { getMinigameVenuesInZone } from '../../../../../functions/src/helpers/minigamesMultiplayer';
import type { ClientDeterministicNpcPose } from '../../../firebase/npcDeterminism';
import type { CharacterDoc, PropertyDoc, VehicleDoc } from '../../../types/game';
import { resolvePropertyDoorInfo } from '../../interiors/entryFlow';
import { ENTERABLE_BUILDINGS, getBuildingDef } from '../../interiors/registry';
import { getInteriorTemplate } from '../../interiors/templates';
import { DESTINATION_INFILL_BUILDINGS } from '../../layout/destinationInfill';
import { degToRad } from '../../layout/layoutHelpers';
import {
  ATM_LOCATIONS,
  INITIAL_LAND_PLOTS_DATA,
  INITIAL_PROPERTIES_DATA,
} from '../../worldConstants';
import {
  buildBusinessInteriorSensorsAndOccluders,
  buildEnclosedInteriorSensorsAndOccluders,
  buildExteriorOccluders,
  buildExteriorSensors,
  buildNpcSensors,
  buildParkedVehicleSensors,
  buildResidentialInteriorSensorsAndOccluders,
} from '../sensorBuilders';
import { isInteractionDebugEnabled } from '../interactionDebug';
import {
  evaluateInteractionSensors,
  InteractionSensorTracker,
} from '../sensorEvaluator';
import { PLAYER_CAPSULE_RADIUS } from '../sensorGeometry';
import {
  INTERACTION_BALANCE_CONFIG,
  type InteractionSensor,
  type OcclusionBox,
} from '../sensorTypes';

function makeChar(overrides: Partial<CharacterDoc> = {}): CharacterDoc {
  const now = Date.now();
  return {
    uid: 'u_sensor_test',
    name: 'Ujang Sensor',
    nameLower: 'ujang sensor',
    gender: 'laki-laki',
    skinColor: '#e0ac69',
    hairColor: '#1e1b18',
    shirtColor: '#2563eb',
    pantsColor: '#1e293b',
    money: 250_000,
    health: 95,
    hygiene: 90,
    mood: 80,
    currentZone: 'cicalengka',
    skills: { komunikasi: 3, fisik: 3, hitung: 3, teknis: 3 },
    currentJob: null,
    activeShift: null,
    activeTrip: null,
    activeClinic: null,
    activeCourse: null,
    faintedCount: 0,
    lastPosition: { x: 0, y: 0.5, z: 0, rotY: 0 },
    reputation: 60,
    homeless: false,
    currentHomeId: 'prop_kos_1',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeNpcPose(overrides: Partial<ClientDeterministicNpcPose> & Pick<ClientDeterministicNpcPose, 'npcId' | 'name' | 'role' | 'x' | 'z'>): ClientDeterministicNpcPose {
  return {
    personality: 'ramah',
    gender: 'laki-laki',
    appearance: {
      skinColor: '#e0ac69',
      hairColor: '#1e1b18',
      shirtColor: '#2563eb',
      pantsColor: '#1e293b',
    },
    rotY: 0,
    anim: 'idle',
    activity: 'idle_berdiri',
    zoneTag: 'alun_alun',
    isSleeping: false,
    isPatrolling: false,
    respondingAlertId: null,
    lodTier: 'near',
    distanceToPlayer: 0.4,
    ...overrides,
  };
}

describe('Interaction Sensor Engine (Langkah 7)', () => {
  it('hanya mengaktifkan sensor saat kapsul pemain benar-benar bersentuhan (bukan 2m+)', () => {
    const sensor: InteractionSensor = {
      id: 'atm:test',
      objectName: 'ATM Stasiun',
      geometry: { kind: 'box', x: 0, y: 1.0, z: 0, halfW: 0.9, halfH: 1.1, halfD: 0.8 },
      actions: [
        {
          actionId: 'atm',
          target: { type: 'atm', atmId: 'atm_stasiun', label: 'ATM Stasiun' },
          label: 'ATM Stasiun (Setor / Tarik / Transfer)',
          category: 'atm',
        },
      ],
    };

    const farResult = evaluateInteractionSensors({
      playerPos: { x: 0, y: 0.5, z: 2.3 },
      sensors: [sensor],
    });
    expect(farResult.actions).toHaveLength(0);

    const touchingResult = evaluateInteractionSensors({
      playerPos: { x: 0, y: 0.5, z: 0.8 + PLAYER_CAPSULE_RADIUS + 0.15 },
      sensors: [sensor],
    });
    expect(touchingResult.actions).toHaveLength(1);
    expect(touchingResult.actions[0].sensorId).toBe('atm:test');
  });

  it('menampilkan seluruh aksi dari beberapa objek yang bersentuhan bersamaan secara deterministik', () => {
    const ch = makeChar({ bankAccount: { accountNumber: '1234', openedAtMs: 100 } });
    const warung = getBuildingDef('warung')!;
    const atm = ATM_LOCATIONS[0];

    const extSensors = buildExteriorSensors({
      character: ch,
      zone: 'cicalengka',
      gameHour: 11,
      serverNowMs: Date.now(),
    });

    const atmOverlapSensors: InteractionSensor[] = [
      ...extSensors,
      ...buildNpcSensors([
        makeNpcPose({
          npcId: 'npc_pedagang_warung',
          name: 'Bu Siti',
          role: 'pedagang',
          gender: 'perempuan',
          x: warung.entrance.x - 0.35,
          z: warung.entrance.z,
          distanceToPlayer: 0.4,
        }),
        makeNpcPose({
          npcId: 'npc_warga_alun',
          name: 'Kang Dedi',
          role: 'warga',
          x: warung.entrance.x + 0.4,
          z: warung.entrance.z,
          activity: 'ngobrol',
          distanceToPlayer: 0.5,
        }),
      ]),
    ];

    // Dekati pintu Warung yang juga menyentuh 2 NPC sekaligus -> harus muncul aksi Warung + aksi kedua NPC!
    const multiRes = evaluateInteractionSensors({
      playerPos: { x: warung.entrance.x, y: 0.5, z: warung.entrance.z + 0.4 },
      sensors: atmOverlapSensors,
    });

    const ids = new Set(multiRes.actions.map((a) => a.id));
    expect(ids.has('door:warung::enter_warung')).toBe(true);
    expect(ids.has('door:warung::warung_buy')).toBe(true);
    expect(ids.has('npc:npc_pedagang_warung::npc_talk')).toBe(true);
    expect(ids.has('npc:npc_pedagang_warung::npc_options')).toBe(true);
    expect(ids.has('npc:npc_warga_alun::npc_talk')).toBe(true);
    expect(multiRes.actions.length).toBeGreaterThanOrEqual(5);

    // Pastikan urutan prioritas: service_counter / building_door sebelum npc
    const firstNonServiceIdx = multiRes.actions.findIndex((a) => a.category === 'npc');
    const lastWarungIdx = multiRes.actions.findIndex((a) => a.sensorId === 'door:warung');
    expect(lastWarungIdx).toBeGreaterThanOrEqual(0);
    expect(firstNonServiceIdx).toBeGreaterThan(lastWarungIdx);

    // Cek ATM terkunci otomatis jika belum punya rekening
    const noBankSensors = buildExteriorSensors({
      character: makeChar(),
      zone: 'cicalengka',
      gameHour: 11,
      serverNowMs: Date.now(),
    });
    const atmRes = evaluateInteractionSensors({
      playerPos: { x: atm.x, y: 0.5, z: atm.z },
      sensors: noBankSensors,
    });
    const atmAction = atmRes.actions.find((a) => a.target.type === 'atm');
    expect(atmAction).toBeDefined();
    expect(atmAction?.locked).toBe(true);
  });

  it('memblokir interaksi menembus dinding atau sekat kamar mandi via Line-of-Sight', () => {
    const prop = INITIAL_PROPERTIES_DATA[0] as PropertyDoc;
    const bathPos = { x: 3.15, z: -3.1 };
    const exitPos = { x: -2.9, z: 3.25 };
    const { sensors, occluders } = buildResidentialInteriorSensorsAndOccluders({
      property: prop,
      mode: 'resident',
      furniture: prop.furniture || [],
      exitPos,
      bathPos,
    });

    // Pemain berdiri persis di balik sekat kiri kamar mandi (occ_bath_partition di x = bathPos.x - 0.92)
    const behindWall = evaluateInteractionSensors({
      playerPos: { x: bathPos.x - 1.35, y: 0.5, z: bathPos.z },
      sensors,
      occluders,
    });
    expect(behindWall.actions.some((a) => a.target.type === 'interior_bath')).toBe(false);
    expect(behindWall.rejectedNear.some((r) => r.sensorId === 'int_bath' && r.reason === 'occluded')).toBe(true);

    // Pemain masuk ke sisi kanan dalam kamar mandi (garis pandang bersih)
    const insideBath = evaluateInteractionSensors({
      playerPos: { x: bathPos.x - 0.15, y: 0.5, z: bathPos.z },
      sensors,
      occluders,
    });
    expect(insideBath.actions.some((a) => a.target.type === 'interior_bath')).toBe(true);
  });

  it('menolak sensor yang terlalu jauh secara vertikal (Y)', () => {
    const sensor: InteractionSensor = {
      id: 'ground_obj',
      objectName: 'Pintu Lantai Bawah',
      geometry: { kind: 'circle', x: 0, y: 1.0, z: 0, radius: 1.0, halfH: 1.0 },
      actions: [
        {
          actionId: 'enter',
          target: { type: 'warung', label: 'Masuk Warung' },
          label: 'Masuk Warung',
          category: 'building_door',
        },
      ],
    };

    const highUp = evaluateInteractionSensors({
      playerPos: { x: 0, y: 4.5, z: 0 },
      sensors: [sensor],
    });
    expect(highUp.actions).toHaveLength(0);
    expect(highUp.rejectedNear.some((r) => r.reason === 'vertical')).toBe(true);
  });

  it('menerapkan histeresis jarak & waktu keluar sebelum menghilangkan tombol', () => {
    const tracker = new InteractionSensorTracker();
    const sensor: InteractionSensor = {
      id: 'hyst_sensor',
      objectName: 'Meja Kasir',
      geometry: { kind: 'circle', x: 0, y: 1.0, z: 0, radius: 1.0, halfH: 1.2 },
      actions: [
        {
          actionId: 'cashier',
          target: { type: 'warung', label: 'Kasir' },
          label: 'Kasir',
          category: 'service_counter',
        },
      ],
    };

    const enterDist = 1.0 + PLAYER_CAPSULE_RADIUS + INTERACTION_BALANCE_CONFIG.sensorMarginMeters - 0.1;
    const step1 = tracker.update({
      nowSec: 10.0,
      playerPos: { x: enterDist, y: 0.5, z: 0 },
      sensors: [sensor],
    });
    expect(step1.changed).toBe(true);
    expect(step1.actions).toHaveLength(1);

    // Mundur sedikit melewati batas masuk tetapi masih dalam margin histeresis jarak
    const hystDist =
      1.0 +
      PLAYER_CAPSULE_RADIUS +
      INTERACTION_BALANCE_CONFIG.sensorMarginMeters +
      INTERACTION_BALANCE_CONFIG.exitHysteresisMeters * 0.6;
    const step2 = tracker.update({
      nowSec: 10.1,
      playerPos: { x: hystDist, y: 0.5, z: 0 },
      sensors: [sensor],
    });
    expect(step2.actions).toHaveLength(1);

    // Keluar jauh dan masih dalam exitHysteresisSec -> tetap bertahan singkat
    const step3 = tracker.update({
      nowSec: 10.2,
      playerPos: { x: 4.0, y: 0.5, z: 0 },
      sensors: [sensor],
    });
    expect(step3.actions).toHaveLength(1);

    // Setelah exitHysteresisSec lewat -> baru menghilang
    const step4 = tracker.update({
      nowSec: 10.2 + INTERACTION_BALANCE_CONFIG.exitHysteresisSec + 0.05,
      playerPos: { x: 4.0, y: 0.5, z: 0 },
      sensors: [sensor],
    });
    expect(step4.changed).toBe(true);
    expect(step4.actions).toHaveLength(0);

    // Jika terhalang occluder, histeresis segera gugur tanpa menunggu timer
    const wall: OcclusionBox = {
      id: 'wall',
      x: 0.5,
      y: 1.0,
      z: 0,
      halfW: 0.1,
      halfH: 1.5,
      halfD: 2.0,
    };
    tracker.update({
      nowSec: 20.0,
      playerPos: { x: 0.8, y: 0.5, z: 0 },
      sensors: [sensor],
    });
    const occludedStep = tracker.update({
      nowSec: 20.05,
      playerPos: { x: 0.8, y: 0.5, z: 0 },
      sensors: [sensor],
      occluders: [wall],
    });
    expect(occludedStep.actions).toHaveLength(0);
  });

  it('membangun sensor multi-aksi dengan benar untuk kendaraan, interior bisnis, dan interior publik', () => {
    const ch = makeChar({
      currentJob: {
        jobId: 'kasir_minimarket',
        title: 'Kasir',
        employer: 'Minimarket',
        rankIndex: 0,
        rankTitle: 'Kasir Baru',
        totalWorkSeconds: 0,
        shiftsCompleted: 0,
        hiredAtMs: 100,
        lastShiftAtMs: 0,
      },
    });
    const parkedVehicle: VehicleDoc = {
      id: 'veh_1',
      ownerId: ch.uid,
      driverId: null,
      modelId: 'beat_110',
      name: 'Beat Cicalengka',
      plateNumber: 'D 1234 ABC',
      category: 'motor',
      color: '#ef4444',
      status: 'parked',
      fuel: 90,
      fuelCapacity: 100,
      condition: 100,
      odometerKm: 12,
      registeredAtMs: 100,
      stnkExpiresAtMs: Date.now() + 86_400_000,
      taxLastPaidAtMs: 100,
      accessories: [],
      parkedPos: { zone: 'cicalengka', x: 5, y: 0, z: -15, rotY: 0 },
      parkedType: 'roadside',
      createdAtMs: 100,
      updatedAtMs: 100,
    };
    const vehSensors = buildParkedVehicleSensors([parkedVehicle]);
    expect(vehSensors).toHaveLength(1);
    expect(vehSensors[0].actions.map((a) => a.actionId)).toEqual(['veh_board', 'veh_garage']);

    const minimarket = getBuildingDef('minimarket')!;
    const tpl = getInteriorTemplate(minimarket.templateId)!;
    const { sensors: enclosedSensors } = buildEnclosedInteriorSensorsAndOccluders({
      building: minimarket,
      template: tpl,
      isJailedHere: false,
    });
    const cashierSensor = enclosedSensors.find((s) =>
      s.actions.some((a) => a.target.type === 'building_counter' && a.target.action === 'job_kasir')
    );
    expect(cashierSensor).toBeDefined();
    expect(cashierSensor?.actions.length).toBeGreaterThanOrEqual(2);

    const bizResult = buildBusinessInteriorSensorsAndOccluders({
      business: {
        id: 'biz_1',
        ownerId: ch.uid,
        propertyId: 'prop_toko_1',
        name: 'Warung Maju',
        type: 'warung',
        cash: 0,
        popularity: 50,
        level: 1,
        isOpen: true,
        lastSettledAtMs: 100,
        status: 'active',
        createdAtMs: 100,
        updatedAtMs: 100,
      },
      character: ch,
      isOwner: true,
      isEmployee: false,
      exitSpot: { x: -3.5, z: 3.1 },
      cashierSpot: { x: 2.9, z: 0.4 },
      craftSpot: { x: -2.9, z: -2.4 },
      shelfSpot: { x: 0, z: -2.4 },
    });
    const bizCashier = bizResult.sensors.find((s) => s.id === 'biz_cashier');
    expect(bizCashier?.actions.map((a) => a.actionId)).toEqual([
      'biz_manage_cashier',
      'biz_cashier_preview',
    ]);

    const extOccluders = buildExteriorOccluders({ zone: 'cicalengka' });
    expect(extOccluders.length).toBeGreaterThan(15);
  });

  it('menghasilkan 0 tombol saat berada di ruang kosong jauh dari semua sensor Cicalengka', () => {
    const ch = makeChar();
    const extSensors = buildExteriorSensors({
      character: ch,
      zone: 'cicalengka',
      gameHour: 12,
      serverNowMs: Date.now(),
    });
    const extOccluders = buildExteriorOccluders({ zone: 'cicalengka' });

    // Titik tengah jalan raya alun-alun yang jauh dari bangunan/ATM/kavling
    const emptySpot = evaluateInteractionSensors({
      playerPos: { x: 0, y: 0.5, z: -20 },
      sensors: extSensors,
      occluders: extOccluders,
    });
    expect(emptySpot.actions).toHaveLength(0);
  });

  it('menampilkan aksi berdekatan saat ATM bersinggungan dengan pintu Stasiun/Bank serta multi-aksi Minimarket & Bank', () => {
    const ch = makeChar({ bankAccount: { accountNumber: '9988', openedAtMs: 100 } });
    const extSensors = buildExteriorSensors({
      character: ch,
      zone: 'cicalengka',
      gameHour: 11,
      serverNowMs: Date.now(),
    });
    const extOccluders = buildExteriorOccluders({ zone: 'cicalengka' });

    // 1. Minimarket harus memunculkan >= 3 aksi dari pintu yang sama (Masuk, Info/Shift Kasir, Belanja)
    const minimarket = getBuildingDef('minimarket')!;
    const minimarketRes = evaluateInteractionSensors({
      playerPos: { x: minimarket.entrance.x, y: 0.5, z: minimarket.entrance.z + 0.2 },
      sensors: extSensors,
      occluders: extOccluders,
    });
    const mmIds = new Set(minimarketRes.actions.map((a) => a.actionId));
    expect(mmIds.has('enter_minimarket')).toBe(true);
    expect(mmIds.has('job_kasir_minimarket')).toBe(true);
    expect(mmIds.has('minimarket_shop')).toBe(true);

    // 2. Bank harus memunculkan >= 3 aksi (Masuk Bank, Layanan Teller Bank, Ajukan KPR & Pinjaman)
    const bank = getBuildingDef('bank')!;
    const bankRes = evaluateInteractionSensors({
      playerPos: { x: bank.entrance.x, y: 0.5, z: bank.entrance.z + 0.2 },
      sensors: extSensors,
      occluders: extOccluders,
    });
    const bankIds = new Set(bankRes.actions.map((a) => a.actionId));
    expect(bankIds.has('enter_bank')).toBe(true);
    expect(bankIds.has('bank_teller')).toBe(true);
    expect(bankIds.has('bank_mortgage')).toBe(true);

    // 3. ATM + sensor bangunan/objek yang bertumpuk pada zona yang sama
    const atm = ATM_LOCATIONS[0];
    const bankDoorSensor = extSensors.find((s) => s.id === 'door:bank')!;
    const atmSensor = extSensors.find((s) => s.id === `atm:${atm.id}`)!;
    expect(bankDoorSensor).toBeDefined();
    expect(atmSensor).toBeDefined();
    const overlappedDoor: InteractionSensor = {
      ...bankDoorSensor,
      geometry: { ...bankDoorSensor.geometry, x: atm.x + 0.6, z: atm.z },
      focusPoint: { x: atm.x + 0.6, y: 1.0, z: atm.z },
    };
    const overlapRes = evaluateInteractionSensors({
      playerPos: { x: atm.x + 0.3, y: 0.5, z: atm.z },
      sensors: [atmSensor, overlappedDoor],
    });
    expect(overlapRes.actions.some((a) => a.target.type === 'atm')).toBe(true);
    expect(overlapRes.actions.some((a) => a.sensorId === 'door:bank')).toBe(true);
    // Urutan deterministik: building_door/service_counter lebih dulu atau sesuai bobot prioritas & jarak
    for (let i = 1; i < overlapRes.actions.length; i++) {
      expect(overlapRes.actions[i - 1].priority).toBeGreaterThanOrEqual(overlapRes.actions[i].priority);
    }
  });

  it('memblokir interaksi pintu eksterior jika pemain berada di balik tembok bangunan', () => {
    const ch = makeChar();
    const extSensors = buildExteriorSensors({
      character: ch,
      zone: 'cicalengka',
      gameHour: 12,
      serverNowMs: Date.now(),
    });
    const extOccluders = buildExteriorOccluders({ zone: 'cicalengka' });
    const bankOcc = extOccluders.find((o) => o.id === 'occ_lot_bank');
    const bankSensor = extSensors.find((s) => s.id === 'door:bank');
    expect(bankOcc).toBeDefined();
    expect(bankSensor).toBeDefined();

    // Pindahkan titik fokus pintu bank ke sisi berlawanan dari tembok occ_lot_bank agar terhalang solid
    const behindWallPlayer = {
      x: bankOcc!.x,
      y: 0.5,
      z: bankOcc!.z - bankOcc!.halfD - 0.35,
    };
    const syntheticBankSensor: InteractionSensor = {
      ...bankSensor!,
      geometry: {
        kind: 'box',
        x: bankOcc!.x,
        y: 1.0,
        z: bankOcc!.z,
        halfW: bankOcc!.halfW + 0.6,
        halfH: 1.3,
        halfD: bankOcc!.halfD + 0.9,
      },
      focusPoint: {
        x: bankOcc!.x,
        y: 1.0,
        z: bankOcc!.z + bankOcc!.halfD + 0.5,
      },
    };
    const res = evaluateInteractionSensors({
      playerPos: behindWallPlayer,
      sensors: [syntheticBankSensor],
      occluders: [bankOcc!],
    });
    expect(res.actions).toHaveLength(0);
    expect(res.rejectedNear.some((r) => r.sensorId === 'door:bank' && r.reason === 'occluded')).toBe(true);
  });

  it('stabil saat diam atau bergetar di batas margin histeresis dan memenuhi anggaran performa 1000 frame', () => {
    const ch = makeChar({ bankAccount: { accountNumber: '1234', openedAtMs: 100 } });
    const extSensors = buildExteriorSensors({
      character: ch,
      zone: 'cicalengka',
      gameHour: 12,
      serverNowMs: Date.now(),
    });
    const extOccluders = buildExteriorOccluders({ zone: 'cicalengka' });
    const warung = getBuildingDef('warung')!;
    const tracker = new InteractionSensorTracker();

    // Uji kestabilan anti-flicker di batas keluar
    const first = tracker.update({
      nowSec: 1.0,
      playerPos: { x: warung.entrance.x, y: 0.5, z: warung.entrance.z + 0.2 },
      sensors: extSensors,
      occluders: extOccluders,
      captureDebugSnapshot: false,
    });
    expect(first.changed).toBe(true);
    expect(first.actions.length).toBeGreaterThanOrEqual(2);
    expect(tracker.hasActiveActions()).toBe(true);
    expect(tracker.getDebugSnapshot()).toBeNull();

    const steady = tracker.update({
      nowSec: 1.016,
      playerPos: { x: warung.entrance.x + 0.02, y: 0.5, z: warung.entrance.z + 0.21 },
      sensors: extSensors,
      occluders: extOccluders,
      captureDebugSnapshot: false,
    });
    expect(steady.changed).toBe(false);

    // Uji performa 1000 frame evaluasi seluruh sensor eksterior
    const pos = { x: warung.entrance.x, y: 0.5, z: warung.entrance.z + 0.2 };
    const startMs = performance.now();
    for (let frame = 0; frame < 1000; frame++) {
      const res = tracker.update({
        nowSec: 2.0 + frame * 0.016,
        playerPos: pos,
        sensors: extSensors,
        occluders: extOccluders,
        captureDebugSnapshot: false,
      });
      if (frame > 0) {
        expect(res.changed).toBe(false);
      }
    }
    const elapsedMs = performance.now() - startMs;
    expect(elapsedMs).toBeLessThan(250);
  });

  it('membaca flag URL ?debug=interaction dengan akurat', () => {
    expect(isInteractionDebugEnabled('')).toBe(false);
    expect(isInteractionDebugEnabled('?debug=perf')).toBe(false);
    expect(isInteractionDebugEnabled('?debug=interaction')).toBe(true);
    expect(isInteractionDebugEnabled('?tab=map&debug=perf,interaction')).toBe(true);
  });

  it('memastikan seluruh bangunan Nagreg (enterable, infill, villa utara, properti, kavling, arena) interaktif tanpa tertutup occluder', () => {
    const ch = makeChar({
      currentZone: 'nagreg',
      bankAccount: { accountNumber: 'NGR-001', openedAtMs: 100 },
    });
    const nagregSensors = buildExteriorSensors({
      character: ch,
      zone: 'nagreg',
      gameHour: 12,
      serverNowMs: Date.now(),
    });
    const nagregOccluders = buildExteriorOccluders({ zone: 'nagreg' });

    // 1. Seluruh 13 bangunan berinterior Nagreg
    const nagregEnterable = ENTERABLE_BUILDINGS.filter((b) => b.zone === 'nagreg');
    expect(nagregEnterable.length).toBeGreaterThanOrEqual(13);
    for (const b of nagregEnterable) {
      const res = evaluateInteractionSensors({
        playerPos: { x: b.entrance.x, y: 0.5, z: b.entrance.z + 0.15 },
        sensors: nagregSensors,
        occluders: nagregOccluders,
      });
      expect(res.actions.some((a) => a.target.type === 'building_enter' && a.target.buildingId === b.id)).toBe(true);
    }

    // 2. SPBU, ATM, Emperan, Gazebo, dan 4 Villa Utara Nagreg
    const nagregSpotPoints = [
      { id: 'spbu_nagreg', x: -66, z: -20.5 },
      { id: 'atm_nagreg', x: 28.25, z: 75 },
      { id: 'emperan_nagreg', x: -12, z: -42.5 },
      { id: 'gazebo_nagreg', x: 0, z: -5.2 },
      { id: 'villa_nagreg_barat', x: -66, z: -69.5 },
      { id: 'pondok_nagreg_barat', x: -24, z: -69.9 },
      { id: 'penginapan_cikaledong', x: 24, z: -69.5 },
      { id: 'kontrakan_nagreg_utara', x: 66, z: -69.9 },
    ];
    for (const pt of nagregSpotPoints) {
      const res = evaluateInteractionSensors({
        playerPos: { x: pt.x, y: 0.5, z: pt.z },
        sensors: nagregSensors,
        occluders: nagregOccluders,
      });
      expect(res.actions.length).toBeGreaterThan(0);
    }

    // 3. Seluruh bangunan jalanan (NAGREG_INFILL) dapat diajak interaksi di sisi depan pintu
    const nagregInfill = DESTINATION_INFILL_BUILDINGS.nagreg;
    expect(nagregInfill.length).toBeGreaterThan(100);
    for (const b of nagregInfill) {
      const rotY = degToRad(b.rotDeg);
      const swapped = b.rotDeg === 90 || b.rotDeg === 270;
      const colHalfD = (swapped ? b.width : b.depth) / 2;
      const standDist = colHalfD + 0.6;
      const px = b.x + standDist * Math.sin(rotY);
      const pz = b.z + standDist * Math.cos(rotY);
      const res = evaluateInteractionSensors({
        playerPos: { x: px, y: 0.5, z: pz },
        sensors: nagregSensors,
        occluders: nagregOccluders,
      });
      expect(res.actions.some((a) => a.sensorId === `infill:${b.id}`)).toBe(true);
    }

    // 4. Seluruh properti Nagreg dapat berinteraksi di depan pintunya & resolvePropertyDoorInfo mengikuti rotationY
    const nagregProps = INITIAL_PROPERTIES_DATA.filter((p) => p.zone === 'nagreg');
    expect(nagregProps.length).toBe(22);
    for (const p of nagregProps) {
      const doorInfo = resolvePropertyDoorInfo(p);
      expect(doorInfo.rotY).toBe(p.rotationY ?? 0);
      const res = evaluateInteractionSensors({
        playerPos: { x: doorInfo.doorX, y: 0.5, z: doorInfo.doorZ },
        sensors: nagregSensors,
        occluders: nagregOccluders,
      });
      expect(res.actions.some((a) => a.sensorId === `prop:${p.id}`)).toBe(true);
    }

    // 5. Seluruh kavling tanah & arena minigame Nagreg terdeteksi
    const nagregPlots = INITIAL_LAND_PLOTS_DATA.filter((lp) => lp.zone === 'nagreg');
    expect(nagregPlots.length).toBe(8);
    for (const lp of nagregPlots) {
      const res = evaluateInteractionSensors({
        playerPos: { x: lp.position.x, y: 0.5, z: lp.position.z },
        sensors: nagregSensors,
        occluders: nagregOccluders,
      });
      expect(res.actions.some((a) => a.sensorId === `plot:${lp.id}`)).toBe(true);
    }
    for (const arena of getMinigameVenuesInZone('nagreg')) {
      const res = evaluateInteractionSensors({
        playerPos: { x: arena.kioskPos.x, y: 0.5, z: arena.kioskPos.z },
        sensors: nagregSensors,
        occluders: nagregOccluders,
      });
      expect(res.actions.some((a) => a.sensorId === `arena:${arena.id}`)).toBe(true);
    }
  });
});
