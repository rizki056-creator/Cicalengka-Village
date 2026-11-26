import { describe, expect, it } from 'vitest';
import balanceJson from '../../../../../functions/src/config/balance.json';
import interactionLocationsJson from '../../../../../functions/src/config/interactionLocations.json';
import interiorsJson from '../../../../../functions/src/config/interiors.json';
import propertyDoorsJson from '../../../../../functions/src/config/propertyDoors.json';
import {
  buildDynamicLandPlotTarget,
  buildDynamicPropertyTarget,
  evaluateLocationProximity,
  evaluatePointProximity,
  getNpcServerMaxDistance,
  getServerDistanceBudget,
  INTERACT_HYSTERESIS_METERS,
  NPC_INTERACT_RADIUS_METERS,
  pureDistance2D,
  resolveEffectiveWorldPos,
  SENSOR_MARGIN_METERS,
  SERVER_DISTANCE_TOLERANCE_METERS,
  SHARED_INTERACT_RADIUS_METERS,
} from '../../../../../functions/src/helpers/locationPolicy';
import type { CharacterDoc } from '../../../types/game';
import { findLotPlacement, LAYOUT_DATA } from '../../layout/layoutHelpers';
import { buildExteriorSensors } from '../sensorBuilders';

function makeTestCharacter(overrides: Partial<CharacterDoc> = {}): CharacterDoc {
  const now = Date.now();
  return {
    uid: 'sync_test_user',
    name: 'Uji Sinkron',
    nameLower: 'uji sinkron',
    gender: 'laki-laki',
    skinColor: '#e0ac69',
    hairColor: '#1e1b18',
    shirtColor: '#2563eb',
    pantsColor: '#1e293b',
    money: 200_000,
    health: 100,
    hygiene: 100,
    mood: 85,
    currentZone: 'cicalengka',
    skills: { komunikasi: 4, fisik: 4, hitung: 4, teknis: 4 },
    currentJob: null,
    activeShift: null,
    activeTrip: null,
    activeClinic: null,
    activeCourse: null,
    faintedCount: 0,
    lastPosition: { x: 0, y: 0, z: -36, rotY: 0 },
    reputation: 60,
    homeless: false,
    currentHomeId: 'prop_kos_1',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('Server Location Policy & Client Sensor Sync (Langkah 9)', () => {
  it('membaca seluruh toleransi jarak server & sensor langsung dari config', () => {
    expect(SERVER_DISTANCE_TOLERANCE_METERS).toBe(
      balanceJson.interaction.serverDistanceToleranceMeters
    );
    expect(SERVER_DISTANCE_TOLERANCE_METERS).toBe(2.2);
    expect(SENSOR_MARGIN_METERS).toBe(balanceJson.interaction.sensorMarginMeters);
    expect(SHARED_INTERACT_RADIUS_METERS).toBe(interactionLocationsJson.interactRadiusMeters);
    expect(INTERACT_HYSTERESIS_METERS).toBe(interactionLocationsJson.hysteresisMeters);
    expect(NPC_INTERACT_RADIUS_METERS).toBe(interactionLocationsJson.npcInteractRadiusMeters);

    expect(getServerDistanceBudget(SHARED_INTERACT_RADIUS_METERS, 0)).toBeCloseTo(
      SHARED_INTERACT_RADIUS_METERS + SERVER_DISTANCE_TOLERANCE_METERS,
      6
    );
    expect(getNpcServerMaxDistance(3.0)).toBeCloseTo(
      NPC_INTERACT_RADIUS_METERS +
        SENSOR_MARGIN_METERS +
        INTERACT_HYSTERESIS_METERS +
        SERVER_DISTANCE_TOLERANCE_METERS +
        3.0,
      6
    );
  });

  it('menyelaraskan samsat_sim, interior gedung, dan pintu lot properti antara layout, config server, dan sensor klien', () => {
    const locations = interactionLocationsJson.locations as Record<
      string,
      { zone: string; label: string; x: number; z: number; doorX: number; doorZ: number }
    >;

    // 1. Loket Samsat & Ujian SIM sinkron antara sensor exterior klien dan config server
    expect(locations.samsat_sim).toBeDefined();
    const sensors = buildExteriorSensors({
      character: makeTestCharacter(),
      zone: 'cicalengka',
      gameHour: 10,
      serverNowMs: Date.now(),
    });
    const samsatSensor = sensors.find((s) => s.id === 'kiosk:samsat_sim');
    expect(samsatSensor).toBeDefined();
    expect(samsatSensor?.geometry.x).toBe(locations.samsat_sim.doorX);
    expect(samsatSensor?.geometry.z).toBe(locations.samsat_sim.doorZ);

    // 2. Setiap bangunan di interiors.json memiliki entri sah di interactionLocations.json & pintu sensor matching
    for (const b of interiorsJson.buildings) {
      const serverLoc = locations[b.locationId];
      expect(serverLoc, `locationId ${b.locationId} hilang di interactionLocations.json`).toBeDefined();
      expect(serverLoc.zone).toBe(b.zone);

      if (b.zone === 'cicalengka') {
        const doorSensor = sensors.find((s) => s.id === `door:${b.id}`);
        if (doorSensor) {
          const dist = pureDistance2D(
            doorSensor.geometry.x,
            doorSensor.geometry.z,
            serverLoc.doorX,
            serverLoc.doorZ
          );
          expect(dist).toBeLessThanOrEqual(2.5);
        }
      }
    }

    // 3. Seluruh lot prop_* dan plot_* di cicalengka.layout.json tercatat akurat di propertyDoors.json
    const propDoors = propertyDoorsJson as Record<
      string,
      { zone: string; x: number; z: number; doorX: number; doorZ: number; width: number; depth: number }
    >;
    const layoutPropertyAndPlots = LAYOUT_DATA.lots.filter(
      (l) => l.id.startsWith('prop_') || l.id.startsWith('plot_')
    );
    expect(layoutPropertyAndPlots.length).toBeGreaterThanOrEqual(25);

    for (const lot of layoutPropertyAndPlots) {
      const pl = findLotPlacement(lot.id)!;
      const spec = propDoors[lot.id];
      expect(spec, `propertyDoors.json tidak memuat ${lot.id}`).toBeDefined();
      expect(spec.x).toBe(pl.x);
      expect(spec.z).toBe(pl.z);
      expect(spec.doorX).toBe(pl.door.x);
      expect(spec.doorZ).toBe(pl.door.z);
    }

    // Uji lot berotasi menggunakan pintu sebenarnya bukan asumsi z + d/2
    const rotatedShop = buildDynamicPropertyTarget('prop_lapak_pasar_1', {});
    const rotatedShopLot = findLotPlacement('prop_lapak_pasar_1')!;
    expect(rotatedShop.doorX).toBe(rotatedShopLot.door.x);
    expect(rotatedShop.doorZ).toBe(rotatedShopLot.door.z);

    const rotatedPlot = buildDynamicLandPlotTarget('plot_pasar_1', {});
    const rotatedPlotLot = findLotPlacement('plot_pasar_1')!;
    expect(rotatedPlot.doorX).toBe(rotatedPlotLot.door.x);
    expect(rotatedPlot.doorZ).toBe(rotatedPlotLot.door.z);
  });

  it('menutup celah panggilan jarak jauh & lintas zona sambil memberi ruang wajar untuk latensi RTDB', () => {
    const dealerLoc = interactionLocationsJson.locations.dealer_motor_baru;
    const maxAllowed = getServerDistanceBudget(SHARED_INTERACT_RADIUS_METERS, 0);

    // Menyentuh pintu -> jarak 0, lolos
    const atDoor = evaluateLocationProximity({
      pos: { x: dealerLoc.doorX, z: dealerLoc.doorZ },
      playerZone: 'cicalengka',
      locationIds: ['dealer_motor_baru'],
    });
    expect(atDoor.matched?.locationId).toBe('dealer_motor_baru');
    expect(atDoor.matched?.distanceMeters).toBe(0);

    // Berdiri di batas interaksi klien + toleransi latensi RTDB server -> tetap lolos
    const atEdge = evaluateLocationProximity({
      pos: { x: dealerLoc.doorX + maxAllowed - 0.05, z: dealerLoc.doorZ },
      playerZone: 'cicalengka',
      locationIds: ['dealer_motor_baru'],
    });
    expect(atEdge.matched?.locationId).toBe('dealer_motor_baru');

    // Jarak jauh (eksploit tembak API) -> wajib ditolak
    const farExploit = evaluateLocationProximity({
      pos: { x: dealerLoc.doorX + maxAllowed + 0.25, z: dealerLoc.doorZ },
      playerZone: 'cicalengka',
      locationIds: ['dealer_motor_baru'],
    });
    expect(farExploit.matched).toBeNull();

    // Koordinat sama persis tapi zona berbeda (bandung vs cicalengka) -> wajib ditolak
    const crossZone = evaluateLocationProximity({
      pos: { x: dealerLoc.doorX, z: dealerLoc.doorZ },
      playerZone: 'bandung',
      locationIds: ['dealer_motor_baru'],
    });
    expect(crossZone.matched).toBeNull();

    const pointCrossZone = evaluatePointProximity({
      playerPos: { x: 0, z: -42 },
      playerZone: 'bandung',
      targetPos: { x: 0, z: -42 },
      targetZone: 'cicalengka',
      baseRadiusMeters: 8,
    });
    expect(pointCrossZone.sameZone).toBe(false);
    expect(pointCrossZone.ok).toBe(false);
  });

  it('memvalidasi pemain yang sah berada di dalam interior dan menolak RTDB stale lintas zona', () => {
    const bankLoc = interactionLocationsJson.locations.bank;

    // Pemain di dalam gedung Bank (RTDB players/{uid} null karena berpindah ke room interior)
    const insideBankPos = resolveEffectiveWorldPos({
      playerZone: 'cicalengka',
      currentInteriorId: 'bank',
      lastOutsidePosition: { x: bankLoc.doorX, z: bankLoc.doorZ, zone: 'cicalengka' },
      lastPosition: { x: 0, z: 0 },
      rtdbPos: null,
    });
    expect(insideBankPos.insideLocationId).toBe('bank');
    expect(insideBankPos.x).toBe(bankLoc.doorX);
    expect(insideBankPos.z).toBe(bankLoc.doorZ);

    const bankOk = evaluateLocationProximity({
      pos: insideBankPos,
      playerZone: 'cicalengka',
      insideLocationId: insideBankPos.insideLocationId,
      locationIds: ['bank'],
    });
    expect(bankOk.matched?.locationId).toBe('bank');

    // Dari dalam Bank tetap dilarang mengakses Warung jarak jauh
    const warungBlocked = evaluateLocationProximity({
      pos: insideBankPos,
      playerZone: 'cicalengka',
      insideLocationId: insideBankPos.insideLocationId,
      locationIds: ['warung'],
    });
    expect(warungBlocked.matched).toBeNull();

    // Jika pemain baru pindah kereta ke rancaekek tapi node RTDB masih tertinggal di cicalengka,
    // gunakan lastPosition Firestore yang sudah di zona tujuan
    const staleRtdbFallback = resolveEffectiveWorldPos({
      playerZone: 'rancaekek',
      lastPosition: { x: 0, z: -42 },
      rtdbPos: { x: 4, z: -38, zone: 'cicalengka' },
    });
    expect(staleRtdbFallback.x).toBe(0);
    expect(staleRtdbFallback.z).toBe(-42);
    expect(staleRtdbFallback.insideLocationId).toBeNull();
  });
});
