import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { CharacterDoc, PropertyDoc } from '../../../types/game';
import { INITIAL_PROPERTIES_DATA } from '../../worldConstants';
import { buildExteriorSensors } from '../../interactions/sensorBuilders';
import { evaluateInteractionSensors } from '../../interactions/sensorEvaluator';
import { INTERACTION_BALANCE_CONFIG } from '../../interactions/sensorTypes';
import {
  canSafeRestoreBuildingSession,
  computeSafeExteriorExitPosition,
  EntryFlowGuard,
  resolvePropertyDoorInfo,
} from '../entryFlow';
import { BUILDING_ENTRANCE_RING_RADIUS, getBuildingDef } from '../registry';

function makeChar(overrides: Partial<CharacterDoc> = {}): CharacterDoc {
  const now = Date.now();
  return {
    uid: 'tester_entry_flow',
    name: 'Warga Tester',
    nameLower: 'warga tester',
    gender: 'laki-laki',
    skinColor: '#e0ac69',
    hairColor: '#1e1b18',
    shirtColor: '#2563eb',
    pantsColor: '#1e293b',
    money: 150_000,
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
    lastPosition: { x: 0, y: 0.6, z: -42, rotY: 0 },
    reputation: 10,
    homeless: false,
    currentHomeId: null,
    currentInteriorId: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('Bagian A: Aturan Masuk Hanya Lewat Tombol, Debounce, Cooldown & Titik Keluar Aman', () => {
  it('sensor pintu bangunan & properti hanya memunculkan tombol aksi, bukan auto-masuk saat berada di pintu', () => {
    const ch = makeChar({ currentHomeId: 'prop_kos_stasiun_1' });
    const ownedProp = INITIAL_PROPERTIES_DATA.find((p) => p.id === 'prop_kos_stasiun_1') as PropertyDoc;
    const unownedProp = INITIAL_PROPERTIES_DATA.find((p) => p.id === 'prop_apt_raya_1') as PropertyDoc;
    const extSensors = buildExteriorSensors({
      character: ch,
      zone: 'cicalengka',
      gameHour: 12,
      serverNowMs: Date.now(),
      properties: [ownedProp, unownedProp],
    });

    const warungDef = getBuildingDef('warung')!;
    const nearWarungDoor = evaluateInteractionSensors({
      playerPos: { x: warungDef.entrance.x, y: 0.6, z: warungDef.entrance.z },
      sensors: extSensors,
    });
    expect(nearWarungDoor.actions.some((a) => a.target.type === 'building_enter' && a.target.buildingId === 'warung')).toBe(true);

    // Properti sendiri/kontrakan: tombol aksi 1-langkah "Masuk Rumah" langsung tersedia
    const ownedDoor = resolvePropertyDoorInfo(ownedProp);
    const nearOwned = evaluateInteractionSensors({
      playerPos: { x: ownedDoor.doorX, y: 0.6, z: ownedDoor.doorZ },
      sensors: extSensors,
    });
    expect(nearOwned.actions.some((a) => a.uiOverride?.intent === 'enter_property_direct')).toBe(true);

    // Properti belum dimiliki: tombol aksi hanya membuka modal detail (survei lewat "Lihat Dalam" di modal)
    const unownedDoor = resolvePropertyDoorInfo(unownedProp);
    const nearUnowned = evaluateInteractionSensors({
      playerPos: { x: unownedDoor.doorX, y: 0.6, z: unownedDoor.doorZ },
      sensors: extSensors,
    });
    expect(nearUnowned.actions.some((a) => a.uiOverride?.intent === 'open_property_detail')).toBe(true);
    expect(nearUnowned.actions.every((a) => a.actionId !== 'prop_survey')).toBe(true);

    // Pastikan LocalPlayer.tsx tidak lagi memiliki pemicu otomatis onEnterBuildingCircle
    const localPlayerSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'client/src/world3d/LocalPlayer.tsx'),
      'utf8'
    );
    expect(localPlayerSrc).not.toContain('onEnterBuildingCircle');
    expect(localPlayerSrc).not.toContain('findNearbyEnterableBuilding');
  });

  it('EntryFlowGuard menegakkan debounce >= 600ms, flag isEntering, idempoten, dan cooldown pasca-keluar', () => {
    const guard = new EntryFlowGuard();
    expect(INTERACTION_BALANCE_CONFIG.entryDebounceMs).toBeGreaterThanOrEqual(600);
    expect(INTERACTION_BALANCE_CONFIG.entryFadeMs).toBeLessThanOrEqual(300);

    // Klik pertama diizinkan
    expect(guard.canAttemptEntry({ nowMs: 10_000, targetKey: 'building:bank' })).toEqual({
      allowed: true,
    });
    guard.beginEnter(10_000);

    // Saat masih proses masuk (isEntering), klik kedua ditolak
    expect(guard.canAttemptEntry({ nowMs: 10_100, targetKey: 'building:bank' })).toEqual({
      allowed: false,
      reason: 'entering',
    });

    // Setelah selesai masuk, memanggil masuk ke target sama bersifat idempoten (tidak masuk ulang)
    guard.endEnter('building:bank');
    expect(guard.canAttemptEntry({ nowMs: 11_000, targetKey: 'building:bank' })).toEqual({
      allowed: false,
      reason: 'already_inside',
    });

    // Uji debounce 600ms apabila proses gagal/batal lalu langsung diklik lagi
    guard.reset();
    guard.beginEnter(20_000);
    guard.endEnter(null);
    const debounced = guard.canAttemptEntry({ nowMs: 20_350, targetKey: 'building:warung' });
    expect(debounced.allowed).toBe(false);
    expect(debounced.reason).toBe('debounce');
    expect(guard.canAttemptEntry({ nowMs: 20_650, targetKey: 'building:warung' })).toEqual({
      allowed: true,
    });

    // Uji cooldown anti-loop setelah keluar
    guard.markExit(30_000);
    const inCooldown = guard.canAttemptEntry({ nowMs: 30_800, targetKey: 'building:warung' });
    expect(inCooldown.allowed).toBe(false);
    expect(inCooldown.reason).toBe('cooldown');
    expect(
      guard.canAttemptEntry({
        nowMs: 30_000 + INTERACTION_BALANCE_CONFIG.reentryCooldownMs + 50,
        targetKey: 'building:warung',
      })
    ).toEqual({ allowed: true });
  });

  it('computeSafeExteriorExitPosition menempatkan pemain di luar radius lingkaran & sensor pintu keluar bangunan', () => {
    const buildingsToTest = ['warung', 'bank', 'kantor_desa', 'polsek', 'puskesmas'];
    for (const id of buildingsToTest) {
      const def = getBuildingDef(id)!;
      const safeOut = computeSafeExteriorExitPosition({
        buildingX: def.entrance.buildingX,
        buildingZ: def.entrance.buildingZ,
        doorX: def.entrance.x,
        doorZ: def.entrance.z,
        zone: def.zone,
      });
      const distFromDoor = Math.hypot(safeOut.x - def.entrance.x, safeOut.z - def.entrance.z);
      expect(distFromDoor).toBeGreaterThan(BUILDING_ENTRANCE_RING_RADIUS);

      // Pastikan sensor pintu masuk tidak langsung aktif di titik spawn keluar ini
      const sensors = buildExteriorSensors({
        character: makeChar(),
        zone: def.zone,
        gameHour: 12,
        serverNowMs: Date.now(),
      });
      const doorSensor = sensors.filter((s) => s.id === `door:${def.id}`);
      const evalOut = evaluateInteractionSensors({
        playerPos: { x: safeOut.x, y: safeOut.y, z: safeOut.z },
        sensors: doorSensor,
      });
      expect(evalOut.actions).toHaveLength(0);
    }
  });

  it('canSafeRestoreBuildingSession hanya mengizinkan restore saat hidrasi awal login/reconnect', () => {
    expect(
      canSafeRestoreBuildingSession({
        uid: 'u1',
        alreadyCheckedUid: null,
        currentInteriorId: 'bank',
        exitedRoomId: null,
        isEntering: false,
        activeBuildingRoomId: null,
      })
    ).toBe(true);

    // Setelah login terhidrasi untuk u1, tidak boleh auto-enter lagi selama bermain
    expect(
      canSafeRestoreBuildingSession({
        uid: 'u1',
        alreadyCheckedUid: 'u1',
        currentInteriorId: 'bank',
        exitedRoomId: null,
        isEntering: false,
        activeBuildingRoomId: null,
      })
    ).toBe(false);

    // Jika room baru saja ditinggalkan atau sedang entering, tolak restore
    expect(
      canSafeRestoreBuildingSession({
        uid: 'u1',
        alreadyCheckedUid: null,
        currentInteriorId: 'bank',
        exitedRoomId: 'bank',
        isEntering: false,
        activeBuildingRoomId: null,
      })
    ).toBe(false);
  });
});
