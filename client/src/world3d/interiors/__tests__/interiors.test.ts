import { describe, expect, it } from 'vitest';
import housingJson from '../../../../../functions/src/config/housing.json';
import interactionLocationsJson from '../../../../../functions/src/config/interactionLocations.json';
import interiorsJson from '../../../../../functions/src/config/interiors.json';
import {
  DEFAULT_DAY_DURATION_MS,
  DEFAULT_EPOCH_MS,
} from '../../../../../functions/src/helpers/sleep';
import type { CharacterDoc, InteriorTemplateId } from '../../../types/game';
import { localSimulation, type LocalSimulationState } from '../../../firebase/localSimulation';
import { clampCameraToInteriorBounds } from '../../ThirdPersonCamera';
import { isMenuAllowedInsideBuilding } from '../../interactions/useLocationGate';
import { findLotPlacement } from '../../layout/layoutHelpers';
import { buildCustomRoomCameraBounds, buildInteriorColliders } from '../InteriorColliderBuilder';
import {
  BUILDING_ENTRANCE_RING_RADIUS,
  checkBuildingAccess,
  ENTERABLE_BUILDINGS,
  EXTERIOR_ONLY_OBJECTS,
  findNearbyEnterableBuilding,
  getBuildingDef,
  isShelterOpenAtHour,
  parseBaseBuildingId,
} from '../registry';
import { ALL_INTERIOR_TEMPLATE_IDS, getInteriorTemplate, INTERIOR_TEMPLATES } from '../templates';

const EXPECTED_TEMPLATE_IDS: InteriorTemplateId[] = [
  'stasiun_hall',
  'klinik',
  'bank',
  'kantor_pemerintah',
  'kantor_polisi_dengan_sel',
  'kelas',
  'penampungan',
  'mck',
  'masjid',
  'toko_kecil',
  'minimarket',
  'pasar_lorong',
  'showroom',
  'bengkel',
  'hunian_kos',
  'hunian_kontrakan',
  'hunian_rumah',
  'pabrik',
];

function makeTestCharacter(overrides: Partial<CharacterDoc> = {}): CharacterDoc {
  const now = Date.now();
  return {
    uid: 'interior_test_user',
    name: 'Warga Uji Interior',
    nameLower: 'warga uji interior',
    gender: 'laki-laki',
    skinColor: '#e0ac69',
    hairColor: '#1e1b18',
    shirtColor: '#2563eb',
    pantsColor: '#1e293b',
    money: 500_000,
    health: 100,
    hygiene: 100,
    mood: 85,
    currentZone: 'cicalengka',
    skills: { komunikasi: 5, fisik: 5, hitung: 5, teknis: 5 },
    currentJob: null,
    activeShift: null,
    activeTrip: null,
    activeClinic: null,
    activeCourse: null,
    faintedCount: 0,
    lastPosition: { x: 0, y: 0.6, z: 0, rotY: 0 },
    reputation: 60,
    homeless: false,
    currentHomeId: 'prop_kos_1',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function seedInteriorSim(overrides: Partial<CharacterDoc> = {}): {
  getState: () => LocalSimulationState;
  unsub: () => void;
} {
  localSimulation.reset();
  let snapshot!: LocalSimulationState;
  const unsub = localSimulation.subscribe((s) => {
    snapshot = s;
  });
  const now = DEFAULT_EPOCH_MS + 12 * (DEFAULT_DAY_DURATION_MS / 24);
  const baseChar = makeTestCharacter(overrides);
  localSimulation.seedFromFirestore(baseChar, {
    uid: baseChar.uid,
    hunger: 80,
    thirst: 80,
    energy: 80,
    health: 100,
    hygiene: 100,
    mood: 85,
    lastCalculatedAt: now,
  });
  return { getState: () => snapshot, unsub };
}

describe('Sistem Interior Bangunan Tertutup (Registry, Template, Collider, Akses & Simulasi)', () => {
  it('menyediakan seluruh 18 template interior dengan dimensi, pintu, spawn, jendela, dan prop valid', () => {
    expect(ALL_INTERIOR_TEMPLATE_IDS.length).toBe(18);
    for (const tid of EXPECTED_TEMPLATE_IDS) {
      expect(INTERIOR_TEMPLATES[tid]).toBeDefined();
      const tpl = getInteriorTemplate(tid);
      expect(tpl.id).toBe(tid);
      expect(tpl.dimensions.width).toBeGreaterThanOrEqual(6);
      expect(tpl.dimensions.depth).toBeGreaterThanOrEqual(6);
      expect(tpl.dimensions.height).toBeGreaterThanOrEqual(3);

      const halfW = tpl.dimensions.width / 2;
      const halfD = tpl.dimensions.depth / 2;
      expect(Math.abs(tpl.spawn.x)).toBeLessThan(halfW);
      expect(Math.abs(tpl.spawn.z)).toBeLessThan(halfD);
      expect(Math.abs(tpl.door.x)).toBeLessThan(halfW);
      expect(tpl.exitRadius).toBeGreaterThan(0);

      for (const win of tpl.windows) {
        expect(['north', 'east', 'west']).toContain(win.wall);
        expect(win.width).toBeGreaterThan(0);
        expect(win.height).toBeGreaterThan(0);
        const winY = win.y ?? 1.8;
        expect(winY + win.height / 2).toBeLessThanOrEqual(tpl.dimensions.height);
      }

      expect(tpl.interactables.length).toBeGreaterThan(0);
      for (const inter of tpl.interactables) {
        expect(Math.abs(inter.x)).toBeLessThanOrEqual(halfW);
        expect(Math.abs(inter.z)).toBeLessThanOrEqual(halfD);
        expect(inter.radius).toBeGreaterThan(0);
      }
    }

    const policeTpl = getInteriorTemplate('kantor_polisi_dengan_sel');
    expect(policeTpl.cellZone).toBeDefined();
    expect(policeTpl.cellZone?.spawnX).toBeTypeOf('number');
    expect(policeTpl.cellZone?.spawnZ).toBeTypeOf('number');
  });

  it('memetakan seluruh 70 bangunan publik & hunian dengan template valid dan koordinat identik dengan layout/interactionLocations', () => {
    expect(ENTERABLE_BUILDINGS.length).toBe(70);
    expect(ENTERABLE_BUILDINGS.length).toBe(interiorsJson.buildings.length);

    const staticLocs = interactionLocationsJson.locations as Record<
      string,
      { zone: string; x: number; z: number; doorX?: number; doorZ?: number }
    >;

    const requiredIds = [
      'stasiun',
      'loket_tiket',
      'station_rancaekek',
      'station_bandung',
      'station_nagreg',
      'puskesmas',
      'klinik_swasta',
      'klinik_bandung',
      'klinik_rancaekek',
      'puskesmas_nagreg',
      'bank',
      'bank_bandung',
      'bank_rancaekek',
      'bank_nagreg',
      'kantor_desa',
      'kantor_agen',
      'polsek',
      'sekolah',
      'school_bandung',
      'penampungan',
      'bath_mck',
      'warung',
      'toko_mebel',
      'minimarket',
      'pasar',
      'pasar_grosir',
      'balai_lelang',
      'dealer_motor_baru',
      'lapak_motor_bekas',
      'showroom_mobil_baru',
      'showroom_mobil_bekas',
      'bengkel_umum',
      'bengkel_bandung',
      'bengkel_rancaekek',
      'bengkel_nagreg',
      'pabrik_reserved',
      'factory_rancaekek',
      'masjid_reserved',
      'kontrakan_1',
      'kontrakan_5',
      'gedung_sate',
      'koridor_braga',
      'plaza_cibiru',
      'soekarno_hatta',
      'antapani_square',
      'kuliner_buah_batu',
      'gudang_ekspedisi_rancaekek',
      'ruko_dangdeur',
      'perumahan_kencana',
      'warung_kencana',
      'rest_area_nagreg',
      'gardu_pandang_nagreg',
      'kios_oleh_oleh_nagreg',
      'minimarket_nagreg',
      'masjid_nagreg',
      'pasar_wisata_nagreg',
      'pos_terpadu_nagreg',
      'warung_sate_nagreg',
      'kedai_kopi_nagreg',
    ];
    for (const id of requiredIds) {
      expect(getBuildingDef(id)).not.toBeNull();
    }

    for (const b of ENTERABLE_BUILDINGS) {
      expect(INTERIOR_TEMPLATES[b.templateId]).toBeDefined();
      const lot = b.zone === 'cicalengka' ? findLotPlacement(b.locationId) : null;
      const staticLoc = staticLocs[b.locationId];
      expect(lot || staticLoc).toBeTruthy();

      if (lot) {
        expect(b.entrance.buildingX).toBe(lot.x);
        expect(b.entrance.buildingZ).toBe(lot.z);
        expect(b.entrance.x).toBe(lot.door.x);
        expect(b.entrance.z).toBe(lot.door.z);
      } else if (staticLoc) {
        expect(b.entrance.buildingX).toBe(staticLoc.x);
        expect(b.entrance.buildingZ).toBe(staticLoc.z);
        expect(b.entrance.x).toBe(staticLoc.doorX ?? staticLoc.x);
        expect(b.entrance.z).toBe(staticLoc.doorZ ?? staticLoc.z);
      }
    }
  });

  it('memisahkan 9 objek exterior-only dengan alasan jelas dan tanpa tumpang tindih ID dengan bangunan enterable', () => {
    expect(EXTERIOR_ONLY_OBJECTS.length).toBe(9);
    const enterableIds = new Set(ENTERABLE_BUILDINGS.map((b) => b.id));
    for (const obj of EXTERIOR_ONLY_OBJECTS) {
      expect(obj.id.length).toBeGreaterThan(0);
      expect(obj.reason.trim().length).toBeGreaterThan(10);
      expect(enterableIds.has(obj.id)).toBe(false);
    }
  });

  it('menghasilkan collider 4 dinding penuh, lantai, atap, serta meng-clamp posisi kamera di dalam batas ruangan', () => {
    for (const tid of ALL_INTERIOR_TEMPLATE_IDS) {
      const tpl = getInteriorTemplate(tid);
      const bundle = buildInteriorColliders(tpl);
      expect(bundle.floor.id).toBe('floor');
      expect(bundle.ceiling.id).toBe('ceiling');
      expect(bundle.perimeterWalls.map((w) => w.id)).toEqual([
        'wall_north',
        'wall_south',
        'wall_west',
        'wall_east',
      ]);

      const { cameraBounds } = bundle;
      const extremeCam = clampCameraToInteriorBounds({ x: 999, y: 120, z: -999 }, cameraBounds);
      expect(extremeCam.x).toBe(cameraBounds.maxX);
      expect(extremeCam.y).toBe(cameraBounds.maxY);
      expect(extremeCam.z).toBe(cameraBounds.minZ);

      const lowCam = clampCameraToInteriorBounds({ x: -999, y: -5, z: 999 }, cameraBounds);
      expect(lowCam.x).toBe(cameraBounds.minX);
      expect(lowCam.y).toBe(cameraBounds.minY);
      expect(lowCam.z).toBe(cameraBounds.maxZ);
    }

    const customBounds = buildCustomRoomCameraBounds(10, 8, 4.2);
    expect(customBounds.maxY).toBeLessThan(4.2);
    expect(customBounds.minY).toBeGreaterThan(0.5);
  });

  it('menegakkan aturan akses penampungan terjadwal, pembatasan sel polsek, dan instancing roomId', () => {
    expect(parseBaseBuildingId('bank__i2')).toBe('bank');
    expect(getBuildingDef('bank__i3')?.id).toBe('bank');

    const { openStartHour, openEndHour } = housingJson.homelessSettings.shelter;
    expect(isShelterOpenAtHour(openStartHour)).toBe(true);
    expect(isShelterOpenAtHour(2)).toBe(true);
    expect(isShelterOpenAtHour(openEndHour)).toBe(false);
    expect(isShelterOpenAtHour(13)).toBe(false);

    const citizen = makeTestCharacter();
    expect(checkBuildingAccess('penampungan', citizen, 21).allowed).toBe(true);
    expect(checkBuildingAccess('penampungan', citizen, 13).allowed).toBe(false);

    const jailed = makeTestCharacter({
      sentence: {
        active: true,
        reason: 'Melanggar hukum',
        endsAtMs: Date.now() + 60_000,
        bailAmount: 50_000,
        startedAtMs: Date.now(),
      },
    });
    expect(checkBuildingAccess('polsek', jailed, 12).allowed).toBe(true);
    expect(checkBuildingAccess('bank', jailed, 12).allowed).toBe(false);
    expect(checkBuildingAccess('stasiun', jailed, 12).allowed).toBe(false);
  });

  it('memvalidasi izin menu loket di dalam masing-masing bangunan dan deteksi pintu terdekat per zona', () => {
    expect(isMenuAllowedInsideBuilding('train', 'stasiun__i2')).toBe(true);
    expect(isMenuAllowedInsideBuilding('bank', 'stasiun')).toBe(false);
    expect(isMenuAllowedInsideBuilding('bank', 'bank')).toBe(true);
    expect(isMenuAllowedInsideBuilding('apply_mortgage', 'kantor_agen')).toBe(true);
    expect(isMenuAllowedInsideBuilding('law', 'polsek')).toBe(true);
    expect(isMenuAllowedInsideBuilding('dealer', 'showroom_mobil_baru')).toBe(true);
    expect(isMenuAllowedInsideBuilding('workshop', 'bengkel_umum')).toBe(true);
    expect(isMenuAllowedInsideBuilding('clinic', 'klinik_bandung')).toBe(true);
    expect(isMenuAllowedInsideBuilding('bank', 'bank_rancaekek')).toBe(true);
    expect(isMenuAllowedInsideBuilding('workshop', 'bengkel_nagreg')).toBe(true);
    expect(isMenuAllowedInsideBuilding('warung', 'koridor_braga')).toBe(true);
    expect(isMenuAllowedInsideBuilding('jobs', 'gedung_sate')).toBe(true);
    expect(isMenuAllowedInsideBuilding('warung', 'warung_sate_nagreg')).toBe(true);
    expect(isMenuAllowedInsideBuilding('warung', 'kedai_kopi_nagreg')).toBe(true);
    expect(isMenuAllowedInsideBuilding('warung', 'minimarket_nagreg')).toBe(true);
    expect(isMenuAllowedInsideBuilding('bath_mck', 'masjid_nagreg')).toBe(true);
    expect(isMenuAllowedInsideBuilding('wholesale', 'pasar_wisata_nagreg')).toBe(true);
    expect(isMenuAllowedInsideBuilding('business_create', 'pos_terpadu_nagreg')).toBe(true);
    expect(isMenuAllowedInsideBuilding('business_create', 'gardu_pandang_nagreg')).toBe(true);

    const rancaekekStation = getBuildingDef('station_rancaekek')!;
    const foundOtherZone = findNearbyEnterableBuilding(
      rancaekekStation.entrance.x,
      rancaekekStation.entrance.z,
      'rancaekek'
    );
    expect(foundOtherZone?.building.id).toBe('station_rancaekek');

    const bragaDef = getBuildingDef('koridor_braga')!;
    const foundBandung = findNearbyEnterableBuilding(
      bragaDef.entrance.x,
      bragaDef.entrance.z,
      'bandung'
    );
    expect(foundBandung?.building.id).toBe('koridor_braga');

    const nagregKioskDef = getBuildingDef('kios_oleh_oleh_nagreg')!;
    const foundNagreg = findNearbyEnterableBuilding(
      nagregKioskDef.entrance.x,
      nagregKioskDef.entrance.z,
      'nagreg'
    );
    expect(foundNagreg?.building.id).toBe('kios_oleh_oleh_nagreg');

    const wrongZone = findNearbyEnterableBuilding(
      rancaekekStation.entrance.x,
      rancaekekStation.entrance.z,
      'cicalengka',
      3
    );
    expect(wrongZone?.building.id).not.toBe('station_rancaekek');
  });

  it('menjalankan alur enterBuilding & exitBuilding di localSimulation serta mencegah tahanan keluar Polsek', () => {
    const bankDef = getBuildingDef('bank')!;
    const { getState, unsub } = seedInteriorSim({
      lastPosition: { x: bankDef.entrance.x, y: 0.6, z: bankDef.entrance.z, rotY: 0 },
    });

    try {
      const entered = localSimulation.enterBuilding('bank');
      expect(entered.ok).toBe(true);
      expect(entered.roomId).toBe('bank');
      expect(getState().character?.currentInteriorId).toBe('bank');
      const outsidePos = getState().character?.lastOutsidePosition;
      expect(outsidePos).toBeDefined();
      const distOutsideFromDoor = Math.hypot(
        (outsidePos?.x ?? 0) - bankDef.entrance.x,
        (outsidePos?.z ?? 0) - bankDef.entrance.z
      );
      expect(distOutsideFromDoor).toBeGreaterThan(BUILDING_ENTRANCE_RING_RADIUS);

      const exited = localSimulation.exitBuilding();
      expect(exited.ok).toBe(true);
      expect(getState().character?.currentInteriorId).toBeNull();
      expect(getState().character?.lastPosition.x).toBe(outsidePos?.x);
      expect(getState().character?.lastPosition.z).toBe(outsidePos?.z);

      // Uji penolakan jika terlalu jauh dari pintu bangunan
      expect(() => localSimulation.enterBuilding('pasar_grosir')).toThrow();
    } finally {
      unsub();
    }

    const polsekDef = getBuildingDef('polsek')!;
    const jailedSim = seedInteriorSim({
      lastPosition: { x: polsekDef.entrance.x, y: 0.6, z: polsekDef.entrance.z, rotY: 0 },
      currentInteriorId: 'polsek',
      sentence: {
        active: true,
        reason: 'Pencurian',
        endsAtMs: Date.now() + 120_000,
        bailAmount: 75_000,
        startedAtMs: Date.now(),
      },
    });

    try {
      expect(() => localSimulation.exitBuilding()).toThrow();
    } finally {
      jailedSim.unsub();
    }
  });

  it('mendeteksi lingkaran masuk bangunan tepat di koordinat pintu dan menyinkronkan posisi berjalan sebelum enterBuilding', () => {
    const warungDef = getBuildingDef('warung')!;
    const hitInsideCircle = findNearbyEnterableBuilding(
      warungDef.entrance.x,
      warungDef.entrance.z,
      'cicalengka',
      BUILDING_ENTRANCE_RING_RADIUS
    );
    expect(hitInsideCircle?.building.id).toBe('warung');

    const missOutsideCircle = findNearbyEnterableBuilding(
      warungDef.entrance.x,
      warungDef.entrance.z + BUILDING_ENTRANCE_RING_RADIUS + 0.5,
      'cicalengka',
      BUILDING_ENTRANCE_RING_RADIUS
    );
    expect(missOutsideCircle).toBeNull();

    // Mulai jauh dari warung, lalu bergerak memakai syncLivePosition ke lingkaran pintu warung
    const { unsub } = seedInteriorSim({
      lastPosition: { x: 0, y: 0.6, z: -42, rotY: 0 },
    });
    try {
      expect(() => localSimulation.enterBuilding('warung')).toThrow();
      localSimulation.syncLivePosition({
        x: warungDef.entrance.x,
        y: 0.6,
        z: warungDef.entrance.z,
        rotY: 0,
      });
      const entered = localSimulation.enterBuilding('warung');
      expect(entered.ok).toBe(true);
      expect(entered.buildingId).toBe('warung');
    } finally {
      unsub();
    }
  });
});
