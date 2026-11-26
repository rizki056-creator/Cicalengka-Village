import { describe, expect, it } from 'vitest';
import { localSimulation, type LocalSimulationState } from '../localSimulation';
import { getDefaultVehicleConfig } from '../vehicleConfigCache';
import {
  clampVehiclePositionToZone,
  findHighwayGateCrossing,
  getZoneRoadNetwork,
} from '../../world3d/vehicles/vehiclePhysics';
import {
  getMapLandmarkSummaries,
  getNearestValidDestination,
} from '../../world3d/interactions/registry';
import { buildExteriorSensors } from '../../world3d/interactions/sensorBuilders';
import { INITIAL_LISTINGS_DATA, INITIAL_PROPERTIES_DATA } from '../../world3d/worldConstants';
import type { ZoneId } from '../../types/game';

function seedSimUser(overrides: {
  uid?: string;
  money?: number;
  homeless?: boolean;
  currentHomeId?: string | null;
  currentZone?: ZoneId;
} = {}): {
  getState: () => LocalSimulationState;
  unsub: () => void;
} {
  localSimulation.reset();
  let snapshot!: LocalSimulationState;
  const unsub = localSimulation.subscribe((s) => {
    snapshot = s;
  });
  const uid = overrides.uid ?? 'test_intercity_user';
  const now = Date.now();
  localSimulation.seedFromFirestore(
    {
      uid,
      name: 'Kang Touring',
      nameLower: 'kang touring',
      gender: 'laki-laki',
      skinColor: '#e0ac69',
      hairColor: '#1e1b18',
      shirtColor: '#2563eb',
      pantsColor: '#1e293b',
      money: overrides.money ?? 20_000_000,
      health: 100,
      hygiene: 100,
      mood: 90,
      currentZone: overrides.currentZone ?? 'bandung',
      skills: { komunikasi: 10, fisik: 10, hitung: 10, teknis: 10 },
      currentJob: null,
      activeShift: null,
      activeTrip: null,
      activeClinic: null,
      activeCourse: null,
      faintedCount: 0,
      lastPosition: { x: 0, y: 0, z: -28, rotY: 0 },
      reputation: 80,
      homeless: overrides.homeless ?? false,
      currentHomeId: overrides.currentHomeId ?? null,
      wantedLevel: 0,
      wantedUpdatedAtMs: now,
      createdAt: now,
      updatedAt: now,
    },
    {
      uid,
      hunger: 90,
      thirst: 90,
      energy: 60,
      health: 100,
      hygiene: 90,
      mood: 80,
      lastCalculatedAt: now,
    }
  );
  return { getState: () => snapshot, unsub };
}

describe('Jaringan Antar-Stasiun Motor & Perluasan Kota 240x240m', () => {
  const bundle = getDefaultVehicleConfig();

  it('menghubungkan Bandung <-> Rancaekek <-> Cicalengka <-> Nagreg dua arah dengan motor', () => {
    const { getState, unsub } = seedSimUser({ currentZone: 'bandung' });
    try {
      const dealerMotor = bundle.dealer.dealers.find((d) => d.modelIds.includes('motor_bebek'))!;
      const bought = localSimulation.buyVehicle(dealerMotor.id, 'motor_bebek', '#ef4444');
      localSimulation.mountVehicle(bought.vehicle.id);

      // Maju dari Bandung -> Rancaekek -> Cicalengka -> Nagreg
      const g1 = localSimulation.crossZoneByRoad('gate_bandung_east');
      expect(g1.currentZone).toBe('rancaekek');
      expect(getState().vehicles.find((v) => v.id === bought.vehicle.id)?.parkedPos.zone).toBe('rancaekek');

      const g2 = localSimulation.crossZoneByRoad('gate_rancaekek_east');
      expect(g2.currentZone).toBe('cicalengka');
      expect(getState().vehicles.find((v) => v.id === bought.vehicle.id)?.parkedPos.zone).toBe('cicalengka');

      const g3 = localSimulation.crossZoneByRoad('gate_cicalengka_east');
      expect(g3.currentZone).toBe('nagreg');
      expect(getState().vehicles.find((v) => v.id === bought.vehicle.id)?.parkedPos.zone).toBe('nagreg');

      // Balik lagi dari Nagreg -> Cicalengka -> Rancaekek -> Bandung
      const b1 = localSimulation.crossZoneByRoad('gate_nagreg_west');
      expect(b1.currentZone).toBe('cicalengka');

      const b2 = localSimulation.crossZoneByRoad('gate_cicalengka_west');
      expect(b2.currentZone).toBe('rancaekek');

      const b3 = localSimulation.crossZoneByRoad('gate_rancaekek_west');
      expect(b3.currentZone).toBe('bandung');
      expect(getState().character?.currentZone).toBe('bandung');
      expect(getState().vehicles.find((v) => v.id === bought.vehicle.id)?.parkedPos.zone).toBe('bandung');
    } finally {
      unsub();
    }
  });

  it('mengizinkan pejalan kaki melintasi gapura antar-kota tanpa kendaraan beserta sensor aksinya', () => {
    const { getState, unsub } = seedSimUser({ currentZone: 'cicalengka' });
    try {
      expect(getState().character?.drivingVehicleId ?? null).toBeNull();

      // Pastikan sensor gapura pada zona aktif membuka aksi langsung tanpa uiOverride pemblokir
      const sensors = buildExteriorSensors({
        character: getState().character!,
        zone: 'cicalengka',
        gameHour: 12,
        serverNowMs: Date.now(),
      });
      const eastGateSensor = sensors.find((s) => s.id === 'gate:gate_cicalengka_east');
      expect(eastGateSensor).toBeDefined();
      expect(eastGateSensor?.actions[0]?.target.type).toBe('highway_gate');
      expect(eastGateSensor?.actions[0]?.uiOverride).toBeUndefined();

      // Jalan kaki melintasi Cicalengka -> Nagreg -> Cicalengka -> Rancaekek -> Bandung
      const walkEast = localSimulation.crossZoneByRoad('gate_cicalengka_east');
      expect(walkEast.currentZone).toBe('nagreg');
      expect(walkEast.movedVehicleId).toBeNull();

      const walkBack = localSimulation.crossZoneByRoad('gate_nagreg_west');
      expect(walkBack.currentZone).toBe('cicalengka');

      const walkWest = localSimulation.crossZoneByRoad('gate_cicalengka_west');
      expect(walkWest.currentZone).toBe('rancaekek');

      const walkBandung = localSimulation.crossZoneByRoad('gate_rancaekek_west');
      expect(walkBandung.currentZone).toBe('bandung');
      expect(getState().character?.drivingVehicleId ?? null).toBeNull();
    } finally {
      unsub();
    }
  });

  it('menolak kendaraan uji coba dealer keluar melewati gerbang antar-kota', () => {
    const { getState, unsub } = seedSimUser({ currentZone: 'cicalengka' });
    try {
      const dealerMotor = bundle.dealer.dealers.find((d) => d.modelIds.includes('motor_bebek'))!;
      const td = localSimulation.testDriveStart({
        action: 'start',
        dealerId: dealerMotor.id,
        modelId: 'motor_bebek',
      });
      expect(td.vehicleId?.startsWith('td_')).toBe(true);
      expect(getState().character?.drivingVehicleId).toBe(td.vehicleId);

      expect(() => localSimulation.crossZoneByRoad('gate_cicalengka_east')).toThrow(/uji coba/i);
    } finally {
      unsub();
    }
  });

  it('memperluas batas kota 240x240m, SPBU lokal, trigger gerbang, dan landmark minimap di keempat zona', () => {
    const zones: ZoneId[] = ['bandung', 'rancaekek', 'cicalengka', 'nagreg'];
    for (const z of zones) {
      const clamped = clampVehiclePositionToZone(114, 92, z);
      expect(clamped.x).toBe(114);
      expect(clamped.z).toBe(92);

      const farClamped = clampVehiclePositionToZone(150, -150, z);
      expect(farClamped.x).toBeLessThanOrEqual(120);
      expect(farClamped.z).toBeGreaterThanOrEqual(-120);

      const net = getZoneRoadNetwork(z);
      expect(net.gates.length).toBeGreaterThanOrEqual(1);
      expect(net.spbu).not.toBeNull();

      for (const gate of net.gates) {
        const hit = findHighwayGateCrossing(gate.triggerCenter.x, gate.triggerCenter.z, z);
        expect(hit?.id).toBe(gate.id);
      }

      const landmarks = getMapLandmarkSummaries(z);
      expect(landmarks.some((l) => l.id === 'stasiun' || l.id === `station_${z}`)).toBe(true);
      expect(landmarks.some((l) => l.id.startsWith('gate_'))).toBe(true);

      const { unsub, getState } = seedSimUser({ currentZone: z });
      try {
        const spbuDest = getNearestValidDestination(
          'spbu',
          { x: 0, z: 0 },
          { character: getState().character! }
        );
        expect(spbuDest.nearest).not.toBeNull();
        expect(spbuDest.nearest?.zone).toBe(z);
        expect(spbuDest.requiresTrain).toBe(false);
      } finally {
        unsub();
      }
    }
  });

  it('mendukung derek / penebusan kendaraan langsung ke stasiun zona aktif', () => {
    const { unsub } = seedSimUser({ currentZone: 'bandung' });
    try {
      const dealerMotor = bundle.dealer.dealers.find((d) => d.modelIds.includes('motor_bebek'))!;
      const bought = localSimulation.buyVehicle(dealerMotor.id, 'motor_bebek', '#10b981');
      const retrieved = localSimulation.retrieveVehicle(bought.vehicle.id);
      expect(retrieved.parkedPos.zone).toBe('bandung');

      const nagregRetrieved = localSimulation.retrieveVehicle(bought.vehicle.id, 'stasiun_nagreg');
      expect(nagregRetrieved.parkedPos.zone).toBe('nagreg');
    } finally {
      unsub();
    }
  });

  it('memisahkan visibilitas kendaraan remote per zona serta menyimpan zona padaSavedDrivePos', async () => {
    const { cullRemoteVehicles } = await import('../../world3d/vehicles/vehicleMultiplayer');
    const nowMs = Date.now();
    const vehiclesMap = {
      v_bdg: {
        vehicleId: 'v_bdg',
        ownerId: 'u1',
        driverId: 'u1',
        driverName: 'Kang Bandung',
        modelId: 'motor_bebek',
        category: 'motor' as const,
        color: '#ef4444',
        plateNumber: 'D 1111 BD',
        zone: 'bandung' as const,
        x: 5,
        y: 0.4,
        z: -28,
        rotY: 0,
        vx: 0,
        vz: 0,
        speed: 0,
        steerAngle: 0,
        headlights: false,
        turnSignal: 'off' as const,
        hornAtMs: 0,
        maxSpeed: 18,
        seatCapacity: 2,
        updatedAt: nowMs,
      },
      v_ngr: {
        vehicleId: 'v_ngr',
        ownerId: 'u2',
        driverId: 'u2',
        driverName: 'Kang Nagreg',
        modelId: 'motor_bebek',
        category: 'motor' as const,
        color: '#3b82f6',
        plateNumber: 'D 2222 NG',
        zone: 'nagreg' as const,
        x: 5,
        y: 0.4,
        z: -28,
        rotY: 0,
        vx: 0,
        vz: 0,
        speed: 0,
        steerAngle: 0,
        headlights: false,
        turnSignal: 'off' as const,
        hornAtMs: 0,
        maxSpeed: 18,
        seatCapacity: 2,
        updatedAt: nowMs,
      },
    };

    const inBandung = cullRemoteVehicles(vehiclesMap, {
      myUid: 'me',
      myZone: 'bandung',
      myX: 0,
      myZ: -28,
      activeDriveVehicleId: null,
      nowMs,
    });
    expect(inBandung.map((e) => e.vehicle.vehicleId)).toEqual(['v_bdg']);

    const inNagreg = cullRemoteVehicles(vehiclesMap, {
      myUid: 'me',
      myZone: 'nagreg',
      myX: 0,
      myZ: -28,
      activeDriveVehicleId: null,
      nowMs,
    });
    expect(inNagreg.map((e) => e.vehicle.vehicleId)).toEqual(['v_ngr']);
  });
});

describe('Aturan Anti-Kontrakan Gratis', () => {
  it('tidak ada kontrakan bawaan yang gratis sewa atau depositnya', () => {
    const kontraktans = INITIAL_PROPERTIES_DATA.filter((p) => p.type === 'kontrakan');
    expect(kontraktans.length).toBeGreaterThan(0);
    for (const k of kontraktans) {
      expect(k.baseRent).toBeGreaterThanOrEqual(25_000);
      expect(k.baseDeposit).toBeGreaterThanOrEqual(25_000);
    }

    const kontrakanListings = INITIAL_LISTINGS_DATA.filter((l) => l.propertyType === 'kontrakan');
    for (const lst of kontrakanListings) {
      expect(lst.price).toBeGreaterThanOrEqual(25_000);
      if (lst.kind === 'rent') {
        expect(lst.deposit).toBeGreaterThanOrEqual(25_000);
      }
    }
  });

  it('melarang tunawisma istirahat di kontrakan & mengenakan biaya Rp 5.000 bagi non-penghuni', () => {
    const homelessUser = seedSimUser({ homeless: true, currentHomeId: null, money: 50_000 });
    try {
      expect(() => localSimulation.rest()).toThrow(/tidak ada kontrakan gratis/i);
    } finally {
      homelessUser.unsub();
    }

    const brokeGuest = seedSimUser({ homeless: false, currentHomeId: null, money: 2_000 });
    try {
      expect(() => localSimulation.rest()).toThrow(/tidak ada kontrakan gratis/i);
    } finally {
      brokeGuest.unsub();
    }

    const payingGuest = seedSimUser({ homeless: false, currentHomeId: null, money: 20_000 });
    try {
      const res = localSimulation.rest();
      expect(res.fee).toBe(5_000);
      expect(res.money).toBe(15_000);
      expect(payingGuest.getState().character?.money).toBe(15_000);
    } finally {
      payingGuest.unsub();
    }
  });

  it('menolak diskon pemula, tawaran, counter-offer, dan listing di bawah batas sewa kontrakan', () => {
    const { getState, unsub } = seedSimUser({ money: 5_000_000 });
    try {
      const kontrakanRentListing = getState().listings.find(
        (l) => l.propertyType === 'kontrakan' && l.kind === 'rent' && l.status === 'active'
      )!;
      expect(kontrakanRentListing).toBeDefined();

      // Menolak starter discount pada kontrakan
      expect(() =>
        localSimulation.createLease(kontrakanRentListing.propertyId, 'weekly', undefined, true)
      ).toThrow(/gratis/i);

      // Menolak penawaran sewa kontrakan < 25.000
      expect(() => localSimulation.makeOffer(kontrakanRentListing.id, 15_000)).toThrow(/25\.000/);

      // Buat penawaran valid lalu uji counter-offer di bawah 25.000
      const validOffer = localSimulation.makeOffer(kontrakanRentListing.id, 30_000);
      if (validOffer.status === 'rejected' || validOffer.status === 'countered' || validOffer.status === 'pending') {
        expect(() =>
          localSimulation.respondOffer(validOffer.offerId, 'counter', 10_000)
        ).toThrow(/25\.000/);
      }

      // Beli kontrakan dijual lalu verifikasi pemilik kontrakan tidak bisa pasang listing sewa atau deposit < 25.000
      const kontrakanSaleListing = getState().listings.find(
        (l) => l.propertyType === 'kontrakan' && l.kind === 'sale' && l.status === 'active'
      )!;
      expect(kontrakanSaleListing).toBeDefined();
      localSimulation.buyProperty(kontrakanSaleListing.propertyId);

      expect(() =>
        localSimulation.createListing(kontrakanSaleListing.propertyId, 'rent', 10_000, 25_000)
      ).toThrow(/tidak boleh gratis/i);
      expect(() =>
        localSimulation.createListing(kontrakanSaleListing.propertyId, 'rent', 30_000, 0)
      ).toThrow(/tidak boleh gratis/i);
    } finally {
      unsub();
    }
  });
});

describe('Properti, Kavling, & Aktivitas Ekonomi Antar Kota (Rancaekek, Bandung, Nagreg)', () => {
  it('menyediakan properti sewa/jual, kavling siap bangun, dan layanan lokal di ketiga kota tujuan', () => {
    const destZones: ZoneId[] = ['rancaekek', 'bandung', 'nagreg'];
    const localMenus = [
      'wholesale',
      'auction',
      'agent_developer',
      'furniture_shop',
      'penampungan',
      'emperan',
      'bath_mck',
      'business_create',
    ] as const;

    for (const z of destZones) {
      const zProps = INITIAL_PROPERTIES_DATA.filter((p) => p.zone === z);
      expect(zProps.length, `Properti ${z}`).toBeGreaterThanOrEqual(10);
      expect(zProps.some((p) => p.type === 'ruko' || p.type === 'lapak_pasar')).toBe(true);
      expect(zProps.some((p) => p.type === 'kos' || p.type === 'kontrakan' || p.type === 'rumah')).toBe(true);

      const { getState, unsub } = seedSimUser({ currentZone: z });
      try {
        const zPlots = getState().landPlots.filter((lp) => lp.zone === z);
        expect(zPlots.length, `Kavling ${z}`).toBeGreaterThanOrEqual(4);

        for (const menu of localMenus) {
          const lookup = getNearestValidDestination(
            menu,
            { x: 0, z: -28 },
            { character: getState().character! }
          );
          expect(lookup.nearest, `${z} -> ${menu}`).not.toBeNull();
          expect(lookup.nearest?.zone, `${z} -> ${menu} zone`).toBe(z);
          expect(lookup.requiresTrain, `${z} -> ${menu} requiresTrain`).toBe(false);
        }
      } finally {
        unsub();
      }
    }
  });

  it('mendukung beli kavling, IMB, bangun rumah 3D, buka usaha, & shift di kota tujuan', () => {
    const destZones: ZoneId[] = ['rancaekek', 'bandung', 'nagreg'];
    for (const z of destZones) {
      const { getState, unsub } = seedSimUser({ currentZone: z, money: 50_000_000 });
      try {
        // 1. Beli kavling di kota tujuan, urus IMB, dan dirikan bangunan
        const zPlot = getState().landPlots.find((p) => p.zone === z && p.status === 'available')!;
        expect(zPlot).toBeDefined();
        localSimulation.buyLand(zPlot.id);
        expect(getState().landPlots.find((p) => p.id === zPlot.id)?.ownerId).toBe(
          getState().character?.uid
        );

        const permit = localSimulation.applyPermit(zPlot.id);
        expect(permit.permitStatus).toBe('pending');
        // Fast-forward izin IMB siap terbit
        const updatedPlot = getState().landPlots.find((p) => p.id === zPlot.id)!;
        updatedPlot.imbReadyAtMs = Date.now() - 1000;
        updatedPlot.permitReadyAtMs = Date.now() - 1000;
        const approved = localSimulation.applyPermit(zPlot.id);
        expect(approved.permitStatus).toBe('approved');

        // Beli material bangunan lewat stok grosir -> tambahkan material yang dibutuhkan blueprint kecil
        const reqMats = {
          semen_sak: 12,
          bata_merah: 20,
          kayu_balok: 10,
          genteng_pak: 8,
          cat_tembok: 6,
        };
        for (const [mId, qty] of Object.entries(reqMats)) {
          getState().inventory.push({
            id: mId,
            uid: getState().character!.uid,
            itemId: mId,
            category: 'material',
            name: mId,
            quantity: qty,
            updatedAtMs: Date.now(),
          });
        }
        const build = localSimulation.startConstruction(zPlot.id, 'kecil');
        const con = getState().constructions.find((c) => c.id === build.constructionId)!;
        con.phaseStartedAtMs = Date.now() - 600_000;
        con.phaseEndsAtMs = Date.now() - 500_000;
        const built = localSimulation.completeConstruction(build.constructionId, `Rumah Baru ${z}`);
        const builtProp = getState().properties.find((p) => p.id === built.propertyId)!;
        expect(builtProp.zone).toBe(z);
        expect(builtProp.rotationY).toBe(zPlot.rotationY ?? 0);

        // 2. Beli ruko/lapak di kota tujuan dan buka usaha
        const comListing = getState().listings.find((l) => {
          const prop = getState().properties.find((p) => p.id === l.propertyId);
          return (
            prop?.zone === z &&
            (prop.type === 'ruko' || prop.type === 'lapak_pasar') &&
            l.status === 'active'
          );
        })!;
        expect(comListing).toBeDefined();
        if (comListing.kind === 'sale') {
          localSimulation.buyProperty(comListing.propertyId);
        } else {
          localSimulation.createLease(comListing.propertyId, 'weekly');
        }
        const createdBiz = localSimulation.createBusiness('warung', `Warung ${z}`, comListing.propertyId, 150_000);
        expect(createdBiz.business.zone).toBe(z);
        const restock = localSimulation.buyStock(createdBiz.business.id, 'kopi_sachet_pak', 5);
        expect(restock.ok).toBe(true);

        // 3. Tidur darurat di emperan kota tujuan
        const sleepRes = localSimulation.sleepAtHome('start', 'emperan', undefined, `emperan_${z}`);
        expect(sleepRes.ok).toBe(true);
        const lastSleep = getState().character?.lastSleepLocation;
        expect(typeof lastSleep === 'object' && lastSleep !== null ? lastSleep.zone : undefined).toBe(z);
      } finally {
        unsub();
      }
    }
  });
});

