import { describe, expect, it } from 'vitest';
import { getGameClockInfo, getPerpetualDayClockInfo, getRealJakartaClockInfo } from '../gameTime';
import { DEFAULT_GAME_CONFIG } from '../../world3d/worldConstants';

describe('gameTime & real Jakarta WIB clock', () => {
  it('menghitung tanggal, waktu WIB, dan hari Indonesia secara akurat dari UTC ms', () => {
    // 2026-11-24T02:02:56Z === Selasa, 24 November 2026, 09:02:56 WIB
    const utcMs = Date.UTC(2026, 10, 24, 2, 2, 56);
    const info = getRealJakartaClockInfo(utcMs);

    expect(info.hour).toBe(9);
    expect(info.minute).toBe(2);
    expect(info.formattedTime).toBe('09:02');
    expect(info.dayName).toBe('Selasa');
    expect(info.shortDayName).toBe('Sel');
    expect(info.dayOfMonth).toBe(24);
    expect(info.monthShort).toBe('Nov');
    expect(info.year).toBe(2026);
    expect(info.shortDateLabel).toBe('24 Nov');
    expect(info.dateLabel).toBe('24 Nov 2026');
    expect(info.compactLabel).toBe('Sel, 24 Nov');
    expect(info.fullDateLabel).toBe('Selasa, 24 Nov 2026');
    expect(info.isNight).toBe(false);
    expect(info.phaseLabel).toBe('Pagi');
    expect(info.dayProgress).toBeGreaterThan(0.35);
    expect(info.dayProgress).toBeLessThan(0.45);
  });

  it('menangani pergantian hari WIB dan suasana malam/siang sesuai jam', () => {
    // 2026-11-23T18:30:00Z === Selasa, 24 November 2026, 01:30:00 WIB (Malam)
    const nightMs = Date.UTC(2026, 10, 23, 18, 30, 0);
    const night = getRealJakartaClockInfo(nightMs);

    expect(night.formattedTime).toBe('01:30');
    expect(night.dayName).toBe('Selasa');
    expect(night.dateLabel).toBe('24 Nov 2026');
    expect(night.isNight).toBe(true);
    expect(night.phaseLabel).toBe('Malam');

    // 12:00 WIB === 05:00 UTC (Siang puncak, dayProgress = 0.5)
    const noon = getRealJakartaClockInfo(Date.UTC(2026, 10, 24, 5, 0, 0));
    expect(noon.isNight).toBe(false);
    expect(noon.phaseLabel).toBe('Siang');
    expect(noon.dayProgress).toBeCloseTo(0.5, 4);

    // 18:15 WIB === 11:15 UTC (Maghrib / Malam mulai nyala lampu)
    const dusk = getRealJakartaClockInfo(Date.UTC(2026, 10, 24, 11, 15, 0));
    expect(dusk.isNight).toBe(true);
    expect(dusk.phaseLabel).toBe('Maghrib');
  });

  it('menjaga mode siang terus tetap berada di fase Siang meski waktu nyata malam', () => {
    const midnightWib = Date.UTC(2026, 10, 23, 18, 30, 0); // 01:30 WIB
    const lateNightWib = Date.UTC(2026, 10, 24, 16, 45, 0); // 23:45 WIB

    for (const ts of [midnightWib, lateNightWib]) {
      const day = getPerpetualDayClockInfo(ts);
      expect(day.isNight).toBe(false);
      expect(day.phaseLabel).toBe('Siang');
      expect(day.hour).toBeGreaterThanOrEqual(10);
      expect(day.hour).toBeLessThanOrEqual(13);
      expect(day.dayProgress).toBeGreaterThanOrEqual(10 / 24);
      expect(day.dayProgress).toBeLessThanOrEqual(14 / 24);
    }
  });

  it('menjaga perhitungan siklus jam kota 3D dan menambahkan nama hari Indonesia', () => {
    const day1 = getGameClockInfo(DEFAULT_GAME_CONFIG.epochMs, DEFAULT_GAME_CONFIG);
    expect(day1.dayNumber).toBe(1);
    expect(day1.dayName).toBe('Senin');
    expect(day1.shortDayName).toBe('Sen');
    expect(day1.formattedTime).toBe('00:00');

    const day2 = getGameClockInfo(
      DEFAULT_GAME_CONFIG.epochMs + DEFAULT_GAME_CONFIG.dayDurationMs,
      DEFAULT_GAME_CONFIG
    );
    expect(day2.dayNumber).toBe(2);
    expect(day2.dayName).toBe('Selasa');
    expect(day2.shortDayName).toBe('Sel');
  });
});
