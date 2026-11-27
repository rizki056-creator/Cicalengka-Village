import { describe, expect, it } from 'vitest';
import { getDefaultVehicleConfig } from '../../firebase/vehicleConfigCache';
import type { RTDBVehicle } from '../../types/game';
import { buildRemoteVehicleSensors } from '../interactions/sensorBuilders';
import {
  getCompanionAlightPhrase,
  getCompanionBoardPhrase,
  pickMotorCompanionPartner,
} from '../vehicles/motorTandem';
import { getVehicleSeatAnchors } from '../vehicles/vehicleMaterials';

describe('Boncengan Berdua Naik Motor (Tandem Motor)', () => {
  it('memberikan jarak jok pengemudi dan boncenger >= 0.44m pada seluruh model motor', () => {
    const cfg = getDefaultVehicleConfig();
    const motorModels = cfg.vehicles.models.filter(
      (m) => m.category === 'motor' && m.id !== 'npc_becak'
    );
    expect(motorModels.length).toBeGreaterThanOrEqual(7);

    for (const model of motorModels) {
      expect(model.seats).toBeGreaterThanOrEqual(2);
      const anchors = getVehicleSeatAnchors(model.id);
      expect(anchors.passengerOffsets.length).toBeGreaterThanOrEqual(1);
      const dz = anchors.driverOffset[2] - anchors.passengerOffsets[0][2];
      expect(dz).toBeGreaterThanOrEqual(0.44);
    }

    const sport = getVehicleSeatAnchors('motor_sport');
    expect(sport.passengerOffsets[0][1]).toBeGreaterThan(sport.driverOffset[1]);

    const becak = getVehicleSeatAnchors('npc_becak');
    expect(becak.passengerOffsets[0][2]).toBeGreaterThan(becak.driverOffset[2]);
  });

  it('membangun sensor boncengan motor remote dengan radius nyaman dan label bonceng jelas', () => {
    const remoteMotor: RTDBVehicle = {
      vehicleId: 'veh_motor_1',
      ownerId: 'driver_1',
      modelId: 'motor_matic',
      category: 'motor',
      color: '#dc2626',
      plateNumber: 'D 4567 XY',
      zone: 'cicalengka',
      driverId: 'driver_1',
      driverName: 'Kang Dedi',
      x: 10,
      y: 0,
      z: -12,
      rotY: 0,
      vx: 0,
      vz: 0,
      speed: 0,
      steerAngle: 0,
      headlights: false,
      turnSignal: 'off',
      hornAtMs: 0,
      maxSpeed: 16,
      seatCapacity: 2,
      updatedAt: Date.now(),
    };

    const sensors = buildRemoteVehicleSensors({
      vehicles: [remoteMotor],
      livePosMap: {},
      localUid: 'passenger_me',
      playerAppearances: {},
    });

    expect(sensors).toHaveLength(1);
    const geom = sensors[0].geometry;
    expect(geom.kind).toBe('box');
    if (geom.kind === 'box') {
      expect(geom.halfW).toBeGreaterThanOrEqual(1.25);
      expect(geom.halfD).toBeGreaterThanOrEqual(1.55);
    }
    expect(sensors[0].actions[0].label).toContain('Bonceng Motor D 4567 XY');
    expect(sensors[0].actions[0].priorityOffset).toBeGreaterThan(0);
  });

  it('memilih warga terdekat atau teman default untuk boncengan solo di motor', () => {
    const nearby = pickMotorCompanionPartner({
      zone: 'cicalengka',
      playerX: 12,
      playerZ: -10,
      npcWorldPosMap: {
        npc_mang_oding: { npcId: 'npc_mang_oding', name: 'Mang Oding', x: 15, z: -12 },
      },
    });
    expect(nearby.id).toBe('npc_mang_oding');
    expect(nearby.fromNearbyNpc).toBe(true);
    expect(getCompanionBoardPhrase(nearby.id).length).toBeGreaterThan(0);
    expect(getCompanionAlightPhrase(nearby.id).length).toBeGreaterThan(0);

    const fallback = pickMotorCompanionPartner({
      zone: 'cicalengka',
      playerX: 100,
      playerZ: 100,
      npcWorldPosMap: {},
    });
    expect(fallback.fromNearbyNpc).toBe(false);
    expect(fallback.name.length).toBeGreaterThan(0);
  });
});
