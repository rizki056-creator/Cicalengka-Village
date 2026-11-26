import { describe, expect, it } from 'vitest';
import {
  INTERACTION_BALANCE_CONFIG,
  type NearbyInteractAction,
} from '../../world3d/interactions/sensorTypes';
import {
  getActionShortcutLabel,
  getActionSubtitleText,
  matchActionShortcutIndex,
  partitionVisibleActions,
  resolveActionList,
  shouldHideActionButtons,
  summarizeNearbyObjects,
} from '../actionButtonUtils';

function makeAction(
  id: string,
  label: string,
  objectName: string,
  overrides: Partial<NearbyInteractAction> = {}
): NearbyInteractAction {
  return {
    id,
    sensorId: `sensor:${objectName}`,
    actionId: id,
    target: { type: 'warung', label },
    label,
    objectName,
    category: 'service_counter',
    priority: 700,
    distanceMeters: 0.5,
    locked: false,
    ...overrides,
  };
}

describe('ActionButton Multi-Aksi & Pintasan (Langkah 8)', () => {
  it('membatasi tombol langsung maksimal maxVisibleButtons (3) dan memindahkan sisanya ke Lainnya', () => {
    const actions = [
      makeAction('a1', 'Masuk Minimarket', 'Minimarket Cicalengka', { priority: 720 }),
      makeAction('a2', 'Mulai Shift Kasir', 'Minimarket Cicalengka', { priority: 690 }),
      makeAction('a3', 'Belanja Kebutuhan', 'Minimarket Cicalengka', { priority: 650 }),
      makeAction('a4', 'Bicara: Bu Siti', 'Bu Siti', { priority: 455 }),
      makeAction('a5', 'Quest & Dagang', 'Bu Siti', { priority: 450, locked: true, lockReason: 'Sedang sibuk' }),
    ];

    const { visibleActions, overflowActions } = partitionVisibleActions(actions);
    expect(visibleActions).toHaveLength(INTERACTION_BALANCE_CONFIG.maxVisibleButtons);
    expect(visibleActions.map((a) => a.id)).toEqual(['a1', 'a2', 'a3']);
    expect(overflowActions.map((a) => a.id)).toEqual(['a4', 'a5']);
    expect(overflowActions[1].locked).toBe(true);
    expect(overflowActions[1].lockReason).toBe('Sedang sibuk');
  });

  it('memetakan pintasan keyboard E/F/R dan 1/2/3 dengan aman tanpa bentrok input atau modifier', () => {
    expect(getActionShortcutLabel(0)).toBe('E');
    expect(getActionShortcutLabel(1)).toBe('F');
    expect(getActionShortcutLabel(2)).toBe('R');

    expect(matchActionShortcutIndex({ code: 'KeyE', key: 'e' }, 3)).toBe(0);
    expect(matchActionShortcutIndex({ code: 'KeyF', key: 'f' }, 3)).toBe(1);
    expect(matchActionShortcutIndex({ code: 'KeyR', key: 'r' }, 3)).toBe(2);

    expect(matchActionShortcutIndex({ code: 'Digit1', key: '1' }, 3)).toBe(0);
    expect(matchActionShortcutIndex({ code: 'Digit2', key: '2' }, 3)).toBe(1);
    expect(matchActionShortcutIndex({ code: 'Numpad3', key: '3' }, 3)).toBe(2);

    // Tidak memicu tombol ke-2 atau ke-3 jika hanya ada 1 tombol tampil
    expect(matchActionShortcutIndex({ code: 'KeyF', key: 'f' }, 1)).toBeNull();
    expect(matchActionShortcutIndex({ code: 'Digit2', key: '2' }, 1)).toBeNull();

    // Mengabaikan repeat, modifier (Ctrl/Meta/Alt), atau saat mengetik di INPUT/TEXTAREA
    expect(matchActionShortcutIndex({ code: 'KeyE', key: 'e', repeat: true }, 3)).toBeNull();
    expect(matchActionShortcutIndex({ code: 'KeyE', key: 'e', ctrlKey: true }, 3)).toBeNull();
    expect(
      matchActionShortcutIndex(
        { code: 'KeyE', key: 'e', target: { tagName: 'INPUT' } as unknown as EventTarget },
        3
      )
    ).toBeNull();
    expect(
      matchActionShortcutIndex(
        { code: 'KeyF', key: 'f', target: { tagName: 'textarea' } as unknown as EventTarget },
        3
      )
    ).toBeNull();
    expect(
      matchActionShortcutIndex(
        { code: 'KeyR', key: 'r', target: { isContentEditable: true } as unknown as EventTarget },
        3
      )
    ).toBeNull();
  });

  it('meringkas konteks objek tunggal maupun multi-objek tanpa duplikasi', () => {
    const single = summarizeNearbyObjects([
      makeAction('a1', 'Masuk Bank', 'Bank Priangan'),
      makeAction('a2', 'Layanan Teller', 'Bank Priangan'),
    ]);
    expect(single.hasMultipleObjects).toBe(false);
    expect(single.summaryText).toBe('Bank Priangan');

    const multi = summarizeNearbyObjects([
      makeAction('a1', 'Masuk Warung', 'Warung Teh Nining'),
      makeAction('a2', 'Beli Makan', 'Warung Teh Nining'),
      makeAction('a3', 'Bicara: Kang Dedi', 'Kang Dedi'),
    ]);
    expect(multi.hasMultipleObjects).toBe(true);
    expect(multi.objectNames).toEqual(['Warung Teh Nining', 'Kang Dedi']);
    expect(multi.summaryText).toBe('2 objek di sekitar · Warung Teh Nining · Kang Dedi');
  });

  it('selalu menampilkan nama objek dan alasan terkunci pada subtitle setiap tombol', () => {
    const unlocked = makeAction('a1', 'Beli Makanan', 'Warung Teh Nining');
    expect(getActionSubtitleText(unlocked)).toBe('Warung Teh Nining');

    const lockedWithReason = makeAction('a2', 'Tarik Tunai', 'ATM Alun-Alun', {
      locked: true,
      lockReason: 'Buka rekening terlebih dahulu di Bank Priangan.',
    });
    expect(getActionSubtitleText(lockedWithReason)).toBe(
      'ATM Alun-Alun · Buka rekening terlebih dahulu di Bank Priangan.'
    );

    const lockedNoReason = makeAction('a3', 'Masuk Toko', 'Toko Mebel', { locked: true });
    expect(getActionSubtitleText(lockedNoReason)).toBe('Toko Mebel · Terkunci');
  });

  it('menyembunyikan tombol aksi saat modal terbuka, tidur, naik kendaraan, atau shift non-rute aktif', () => {
    const baseCtx = {
      droneMode: false,
      activeDriveVehicle: false,
      activePassengerVehicle: false,
      activeTrip: false,
      activeSleep: false,
      decorationMode: false,
      anyModalOpen: false,
      pendingLocationPrompt: false,
      activeNonRouteShift: false,
    };
    expect(shouldHideActionButtons(baseCtx)).toBe(false);
    expect(shouldHideActionButtons({ ...baseCtx, anyModalOpen: true })).toBe(true);
    expect(shouldHideActionButtons({ ...baseCtx, pendingLocationPrompt: true })).toBe(true);
    expect(shouldHideActionButtons({ ...baseCtx, activeNonRouteShift: true })).toBe(true);
    expect(shouldHideActionButtons({ ...baseCtx, activeSleep: true })).toBe(true);
    expect(shouldHideActionButtons({ ...baseCtx, activeDriveVehicle: true })).toBe(true);
  });

  it('tetap kompatibel dengan fallback target tunggal lama', () => {
    const fallback = resolveActionList([], { type: 'atm', atmId: 'atm_alun', label: 'ATM Alun-Alun' });
    expect(fallback).toHaveLength(1);
    expect(fallback[0].label).toBe('ATM Alun-Alun');
    expect(fallback[0].locked).toBe(false);
  });
});
