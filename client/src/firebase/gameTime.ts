import {
  calculateUnifiedVitals,
  computeMovementSpeedMultiplier,
  resolveEffectiveDecayRates,
} from '../../../functions/src/helpers/vitals';
import type { ComputedStats, GameConfigDoc } from '../types/game';
import { DEFAULT_GAME_CONFIG } from '../world3d/worldConstants';

export { computeMovementSpeedMultiplier };

const DAY_NAMES_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'] as const;
const SHORT_DAY_NAMES_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const;
const MONTH_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;
const MONTH_LONG_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export interface GameClockInfo {
  dayNumber: number;
  dayName: string;
  shortDayName: string;
  hour: number;
  minute: number;
  formattedTime: string;
  phaseLabel: string;
  dayProgress: number;
  isNight: boolean;
}

export interface RealClockInfo {
  hour: number;
  minute: number;
  second: number;
  formattedTime: string;
  phaseLabel: string;
  dayProgress: number;
  isNight: boolean;
  dayName: string;
  shortDayName: string;
  dayOfMonth: number;
  monthShort: string;
  monthLong: string;
  year: number;
  shortDateLabel: string;
  dateLabel: string;
  compactLabel: string;
  fullDateLabel: string;
}

const WIB_OFFSET_MS = 7 * 3_600_000;

export function getRealJakartaClockInfo(nowMs: number): RealClockInfo {
  const safeMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  const wib = new Date(safeMs + WIB_OFFSET_MS);
  const hour = wib.getUTCHours();
  const minute = wib.getUTCMinutes();
  const second = wib.getUTCSeconds();
  const dow = wib.getUTCDay();
  const dayOfMonth = wib.getUTCDate();
  const monthIdx = wib.getUTCMonth();
  const year = wib.getUTCFullYear();

  const dayName = DAY_NAMES_ID[dow] ?? 'Senin';
  const shortDayName = SHORT_DAY_NAMES_ID[dow] ?? 'Sen';
  const monthShort = MONTH_SHORT_ID[monthIdx] ?? 'Jan';
  const monthLong = MONTH_LONG_ID[monthIdx] ?? 'Januari';
  const formattedTime = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  const shortDateLabel = `${dayOfMonth} ${monthShort}`;
  const dateLabel = `${dayOfMonth} ${monthShort} ${year}`;
  const dayProgress = (hour * 3600 + minute * 60 + second) / 86_400;
  const isNight = hour < 6 || hour >= 18;

  let phaseLabel = 'Siang';
  if (hour >= 4 && hour < 6) phaseLabel = 'Subuh';
  else if (hour >= 6 && hour < 10) phaseLabel = 'Pagi';
  else if (hour >= 10 && hour < 15) phaseLabel = 'Siang';
  else if (hour >= 15 && hour < 18) phaseLabel = 'Sore';
  else if (hour >= 18 && hour < 20) phaseLabel = 'Maghrib';
  else phaseLabel = 'Malam';

  return {
    hour,
    minute,
    second,
    formattedTime,
    phaseLabel,
    dayProgress,
    isNight,
    dayName,
    shortDayName,
    dayOfMonth,
    monthShort,
    monthLong,
    year,
    shortDateLabel,
    dateLabel,
    compactLabel: `${shortDayName}, ${shortDateLabel}`,
    fullDateLabel: `${dayName}, ${dateLabel}`,
  };
}

export function getPerpetualDayClockInfo(nowMs: number): RealClockInfo {
  const base = getRealJakartaClockInfo(nowMs);
  const dayHour = 10 + (base.hour % 4);
  const formattedTime = `${String(dayHour).padStart(2, '0')}:${String(base.minute).padStart(2, '0')}`;
  const dayProgress = (dayHour * 3600 + base.minute * 60 + base.second) / 86_400;

  return {
    ...base,
    hour: dayHour,
    formattedTime,
    phaseLabel: 'Siang',
    dayProgress,
    isNight: false,
  };
}

export function getGameClockInfo(
  serverNowMs: number,
  config: GameConfigDoc = DEFAULT_GAME_CONFIG
): GameClockInfo {
  const dayMs = Math.max(60_000, config.dayDurationMs || DEFAULT_GAME_CONFIG.dayDurationMs);
  const elapsed = Math.max(0, serverNowMs - (config.epochMs || DEFAULT_GAME_CONFIG.epochMs));
  const dayNumber = Math.floor(elapsed / dayMs) + 1;
  // Hari ke-1 pada epoch 1 Jan 2024 adalah hari Senin
  const dow = dayNumber % 7;
  const dayName = DAY_NAMES_ID[dow] ?? 'Senin';
  const shortDayName = SHORT_DAY_NAMES_ID[dow] ?? 'Sen';
  const dayProgress = (elapsed % dayMs) / dayMs;

  const totalMinutes = Math.floor(dayProgress * 24 * 60);
  const hour = Math.floor(totalMinutes / 60) % 24;
  const minute = totalMinutes % 60;

  const formattedTime = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

  let phaseLabel = 'Beurang';
  if (hour >= 4 && hour < 6) phaseLabel = 'Subuh';
  else if (hour >= 6 && hour < 10) phaseLabel = 'Enjing';
  else if (hour >= 10 && hour < 15) phaseLabel = 'Beurang';
  else if (hour >= 15 && hour < 18) phaseLabel = 'Sore';
  else if (hour >= 18 && hour < 20) phaseLabel = 'Maghrib';
  else phaseLabel = 'Peuting';

  const isNight = hour < 6 || hour >= 18;

  return {
    dayNumber,
    dayName,
    shortDayName,
    hour,
    minute,
    formattedTime,
    phaseLabel,
    dayProgress,
    isNight,
  };
}

export function computeClientLazyStats(
  baseHunger: number,
  baseThirst: number,
  baseEnergy: number,
  lastCalculatedAtMs: number,
  serverNowMs: number,
  config: GameConfigDoc = DEFAULT_GAME_CONFIG,
  baseHealth = 100,
  baseHygiene = 100,
  baseMood = 80,
  isHomeless = false,
  policyVersion?: number,
  protectLegacyFaint = false
): ComputedStats {
  const rates = resolveEffectiveDecayRates(config as unknown as Record<string, unknown>);
  const dayDurationMs = Math.max(60_000, config.dayDurationMs || DEFAULT_GAME_CONFIG.dayDurationMs);
  const computed = calculateUnifiedVitals(
    {
      hunger: baseHunger,
      thirst: baseThirst,
      energy: baseEnergy,
      health: baseHealth,
      hygiene: baseHygiene,
      mood: baseMood,
      lastCalculatedAtMs,
      policyVersion,
    },
    serverNowMs,
    rates,
    {
      isHomeless,
      dayDurationMs,
      protectLegacyFaint,
    }
  );

  return {
    ...computed,
    movementSpeedMultiplier: computeMovementSpeedMultiplier(computed.energy),
  };
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}
