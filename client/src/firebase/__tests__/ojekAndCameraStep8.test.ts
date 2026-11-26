import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  computeOjekFare,
  computeOjekRoadRoute,
  ojekConfig,
  sampleOjekPoseAlongRoute,
} from '../../../../functions/src/helpers/ojek';
import {
  CAMERA_MODE_ORDER,
  cycleCameraMode,
  loadSavedCameraMode,
  resolveCameraObstaclePushForward,
  saveCameraMode,
  type CameraObstacleBox,
} from '../../world3d/camera/CameraRig';
import { localSimulation, type LocalSimulationState } from '../localSimulation';

describe('Step 8 — Ojek NPC, Kamera 6 Mode, & Anti-Clipping', () => {
  let simState!: LocalSimulationState;
  let unsubscribe: (() => void) | null = null;

  beforeEach(() => {
    localSimulation.reset();
    saveCameraMode('third_person');
    unsubscribe = localSimulation.subscribe((s) => {
      simState = s;
    });
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
  });

  afterEach(() => {
    unsubscribe?.();
    unsubscribe = null;
  });

  it('menghitung rute jalan Dijkstra beserta lajur kiri dan tarif ojek jam sibuk + hujan dari config', () => {
    const route = computeOjekRoadRoute(8, -40, 42, -10, 0.25);
    expect(route.waypoints.length).toBeGreaterThanOrEqual(2);
    expect(route.distanceMeters).toBeGreaterThan(20);

    const midPose = sampleOjekPoseAlongRoute(route.waypoints, 0.5);
    expect(Number.isFinite(midPose.x)).toBe(true);
    expect(Number.isFinite(midPose.z)).toBe(true);

    const normalFare = computeOjekFare(80, 12, 'cerah', ojekConfig);
    const rushFare = computeOjekFare(80, 7, 'cerah', ojekConfig);
    const rainRushFare = computeOjekFare(80, 7, 'hujan_deras', ojekConfig);

    expect(rushFare.isRushHour).toBe(true);
    expect(rushFare.fare).toBeGreaterThan(normalFare.fare);
    expect(rainRushFare.fare).toBeGreaterThan(rushFare.fare);
    expect(rainRushFare.fare).toBeLessThanOrEqual(ojekConfig.maxFare);
    expect(normalFare.fare).toBeGreaterThanOrEqual(ojekConfig.minFare);
  });

  it('menjalankan alur penuh requestOjek -> boardOjek -> completeOjek dan cancelOjek di tengah perjalanan', () => {
    localSimulation.activateNewCharacter('u_ojek_1', {
      name: 'Rudi Warga',
      username: 'rudi.ojek',
      gender: 'laki-laki',
      skinColor: '#E8B88E',
      hairColor: '#1F2937',
      shirtColor: '#2563EB',
      pantsColor: '#1E293B',
    });
    const initialMoney = simState.character!.money;

    // 1. Pesan ojek menuju Alun-Alun
    const req = localSimulation.requestOjek({
      destinationId: 'alun_alun',
    });
    expect(req.ride.status).toBe('approaching');
    expect(simState.character?.activeOjekRide?.rideId).toBe(req.ride.rideId);

    // 2. Naik setelah pengemudi tiba -> saldo terpotong + ledger + transaksi tercatat
    simState.character!.activeOjekRide!.driverArrivesAtMs = Date.now() - 1000;
    const board = localSimulation.boardOjek(req.ride.rideId);
    expect(board.activeOjekRide.status).toBe('riding');
    expect(simState.character!.money).toBe(initialMoney - board.activeOjekRide.fare);
    expect(simState.transactions[0]?.category).toBe('ojek');
    expect(simState.ledger[0]?.reason).toBe('ojek_fare');

    // 3. Selesaikan perjalanan saat tiba -> posisi pemain berpindah ke tujuan
    simState.character!.activeOjekRide!.arrivesAtMs = Date.now() - 200;
    const comp = localSimulation.completeOjek();
    expect(comp.ok).toBe(true);
    expect(simState.character?.activeOjekRide ?? null).toBeNull();
    expect(simState.character?.lastPosition.x).toBe(comp.lastPosition.x);
    expect(simState.ojekRides[0]?.status).toBe('completed');

    // 4. Uji batalkan di tengah perjalanan (cancelOjek tidak memindah ke tujuan akhir)
    const req2 = localSimulation.requestOjek({
      destinationId: 'pasar_sehat',
    });
    simState.character!.activeOjekRide!.driverArrivesAtMs = Date.now() - 1000;
    localSimulation.boardOjek(req2.ride.rideId);

    // Simulasikan posisi setengah jalan (durasi baru berjalan sebagian)
    const now = Date.now();
    simState.character!.activeOjekRide!.boardedAtMs = now - 2000;
    simState.character!.activeOjekRide!.arrivesAtMs = now + 8000;

    const cancelRes = localSimulation.cancelOjek();
    expect(cancelRes.cancelledStatus).toBe('riding');
    expect(simState.character?.activeOjekRide ?? null).toBeNull();
    expect(cancelRes.lastPosition).not.toBeNull();
    expect(
      Math.hypot(
        cancelRes.lastPosition!.x - req2.ride.destination.x,
        cancelRes.lastPosition!.z - req2.ride.destination.z
      )
    ).toBeGreaterThan(2);

    // 5. Uji tolak saat ditahan Polsek
    simState.character!.sentence = {
      active: true,
      sentenceId: 'sent_test',
      offenseId: 'test',
      endAtMs: Date.now() + 60000,
    };
    expect(() =>
      localSimulation.requestOjek({ destinationId: 'alun_alun' })
    ).toThrow(/tahanan/i);
  });

  it('menyimpan mode kamera, memutar 6 mode berurutan, dan mendorong kamera maju saat terhalang dinding/tanah', () => {
    expect(CAMERA_MODE_ORDER).toEqual([
      'third_person',
      'side',
      'shoulder',
      'first_person',
      'cinematic',
      'top_down',
    ]);

    saveCameraMode('shoulder');
    expect(loadSavedCameraMode()).toBe('shoulder');
    const next = cycleCameraMode('shoulder');
    expect(next).toBe('first_person');
    expect(loadSavedCameraMode()).toBe('first_person');

    const wallObstacles: CameraObstacleBox[] = [
      {
        id: 'test_wall',
        minX: -2,
        maxX: 2,
        minY: 0,
        maxY: 5,
        minZ: 2,
        maxZ: 6,
      },
    ];

    // Kamera di balik tembok (z=8 melihat target di z=0) -> didorong ke depan tembok (z < 2)
    const pushed = resolveCameraObstaclePushForward(
      { x: 0, y: 1.4, z: 0 },
      { x: 0, y: -0.5, z: 8 },
      wallObstacles,
      0.38,
      0.45
    );
    expect(pushed.z).toBeLessThan(2.0);
    expect(pushed.y).toBeGreaterThanOrEqual(0.45);
  });
});
