/**
 * Simulator & Verifikator Konstitusi Ekonomi Cicalengka Life 3D
 * Membaca seluruh angka langsung dari file konfigurasi asli (nol angka duplikat).
 *
 * Jalankan:
 *   npm run economy:check          # Cek aturan (exit 1 jika ada pelanggaran)
 *   npx tsx tools/economy-sim.ts --write   # Tulis docs/ECONOMY_REPORT.md
 *   npx tsx tools/economy-sim.ts --no-fail # Tampilkan laporan tanpa exit 1
 */
import fs from 'node:fs';
import path from 'node:path';
import balanceConfig from '../functions/src/config/balance.json';
import bankConfig from '../functions/src/config/bank.json';
import businessConfig from '../functions/src/config/business.json';
import clinicConfig from '../functions/src/config/clinic.json';
import economyConfig from '../functions/src/config/economy.json';
import housingConfig from '../functions/src/config/housing.json';
import initialPropertiesConfig from '../functions/src/config/initialProperties.json';
import jobsConfig from '../functions/src/config/jobs.json';
import questsConfig from '../functions/src/config/quests.json';
import taxConfig from '../functions/src/config/tax.json';
import vehiclesConfig from '../functions/src/config/vehicles.json';
import workSystemConfig from '../functions/src/config/workSystem.json';
import { resolveJobWorkConfig } from '../functions/src/helpers/workRuntime';
import { calculateLazyStats, DEFAULT_DECAY_RATES } from '../functions/src/helpers/stats';
import {
  applyCappedMoodGain,
  computeFaintReviveOutcome,
  computeWorkShiftVitalsModifiers,
  type MoodDailyTracker,
} from '../functions/src/helpers/vitals';

export interface ShopMenuItem {
  id: string;
  name: string;
  price: number;
  hungerRestore: number;
  thirstRestore: number;
  energyRestore: number;
}

export interface JobEvalRow {
  id: string;
  title: string;
  basePay: number;
  taxAmount: number;
  netPayBase: number;
  vehicleOpCostPerShift: number;
  effectiveNetPay: number;
  energyCost: number;
  hygieneCost: number;
  minDurationSec: number;
  payPerEnergy: number;
  requiresVehicle: boolean;
  hasSkillGate: boolean;
  dailyCapacityShifts: number;
  dailyNetIncome: number;
  dailyBhdRatio: number;
}

export interface ArchetypeSimResult {
  id: string;
  label: string;
  daysSimulated: number;
  startingMoney: number;
  endingMoney: number;
  minMoney: number;
  maxMoney: number;
  totalIncome: number;
  totalExpense: number;
  totalShifts: number;
  faintCount: number;
  bankruptDay: number | null;
  minStats: {
    hunger: number;
    thirst: number;
    energy: number;
    health: number;
    hygiene: number;
    mood: number;
  };
  avgEndOfDayStats: {
    hunger: number;
    thirst: number;
    energy: number;
    health: number;
    hygiene: number;
    mood: number;
  };
  notes: string[];
}

export interface RuleViolation {
  ruleId: string;
  severity: 'ERROR' | 'WARN';
  title: string;
  measured: string;
  expected: string;
  detail: string;
}

export interface EmbodiedJobEvalRow {
  id: string;
  title: string;
  runtimeFamily: string;
  expectedGross: number;
  basePay: number;
  baseDeviationPct: number;
  effectiveNetPay: number;
  energyCost: number;
  embodiedPayPerEnergy: number;
}

export interface EconomyReportSummary {
  errors: number;
  warnings: number;
  violations: RuleViolation[];
  bhdRealHourRuntime: BhdBreakdown;
  bhdGameHourNominal: BhdBreakdown;
  jobsTable: JobEvalRow[];
  payPerEnergySpread: number;
  embodiedJobsTable: EmbodiedJobEvalRow[];
  embodiedPayPerEnergySpread: number;
  archetypes: ArchetypeSimResult[];
  paybackEstimates: {
    kosStarterDays: number;
    motorTuaWithSimDays: number;
    motorBebekWithSimDays: number;
    lapakPasarDays: number;
    warungRukoDays: number;
  };
  markdown: string;
}

export interface BhdBreakdown {
  modeLabel: string;
  awakeHungerDropPerDay: number;
  sleepHungerDropPerDay: number;
  totalHungerDropPerDay: number;
  awakeThirstDropPerDay: number;
  sleepThirstDropPerDay: number;
  totalThirstDropPerDay: number;
  awakeEnergyDropPerDay: number;
  sleepEnergyRecoveryHome: number;
  netEnergyBudgetBeforeWork: number;
  foodCostPerDay: number;
  drinkCostPerDay: number;
  housingRentPerDay: number;
  utilitiesPerDay: number;
  hygieneCostPerDay: number;
  totalBhdPerDay: number;
  recommendedFoodPlan: string;
  recommendedDrinkPlan: string;
}

function formatRp(n: number): string {
  return `Rp ${Math.round(n).toLocaleString('id-ID')}`;
}

function clamp100(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v * 100) / 100));
}

/**
 * Ambil menu warung & modal awal dari createCharacter.ts jika belum dipindahkan ke economy.json,
 * sehingga simulator selalu sinkron dengan kode server aktual tanpa duplikasi angka.
 */
function loadShopMenuAndStartingMoney(): { menu: ShopMenuItem[]; startingMoney: number } {
  const econAny = economyConfig as Record<string, unknown>;
  if (Array.isArray(econAny.shopMenu) && econAny.shopMenu.length > 0) {
    return {
      menu: econAny.shopMenu as ShopMenuItem[],
      startingMoney: Number(econAny.startingMoney ?? 100_000),
    };
  }

  const createCharPath = path.resolve(process.cwd(), 'functions/src/handlers/createCharacter.ts');
  const src = fs.readFileSync(createCharPath, 'utf8');

  const itemRegex =
    /\{\s*id:\s*'([^']+)',\s*name:\s*'([^']+)',[\s\S]*?price:\s*(\d+),\s*hungerRestore:\s*(\d+),\s*thirstRestore:\s*(\d+),\s*energyRestore:\s*(\d+)/g;
  const menu: ShopMenuItem[] = [];
  let match: RegExpExecArray | null;
  while ((match = itemRegex.exec(src)) !== null) {
    menu.push({
      id: match[1],
      name: match[2],
      price: Number(match[3]),
      hungerRestore: Number(match[4]),
      thirstRestore: Number(match[5]),
      energyRestore: Number(match[6]),
    });
  }

  const moneyMatch = /money:\s*([0-9_]+)/.exec(src);
  const startingMoney = moneyMatch ? Number(moneyMatch[1].replace(/_/g, '')) : 100_000;

  return { menu, startingMoney };
}

/**
 * Cari sumber kode aktual untuk memeriksa kepatuhan arsitektural terhadap vitals.ts / anti-farming.
 */
function inspectCurrentImplementationFlags() {
  const cwd = process.cwd();
  const vitalsPath = path.resolve(cwd, 'functions/src/helpers/vitals.ts');
  const vitalsExists = fs.existsSync(vitalsPath);
  const vitalsSrc = vitalsExists ? fs.readFileSync(vitalsPath, 'utf8') : '';
  const restSrc = fs.readFileSync(path.resolve(cwd, 'functions/src/handlers/rest.ts'), 'utf8');
  const jobsPath = path.resolve(cwd, 'functions/src/handlers/jobs.ts');
  const workSystemPath = path.resolve(cwd, 'functions/src/handlers/workSystem.ts');
  const jobsSrc = fs.existsSync(jobsPath) ? fs.readFileSync(jobsPath, 'utf8') : '';
  const workSystemSrc = fs.existsSync(workSystemPath) ? fs.readFileSync(workSystemPath, 'utf8') : '';
  const workAuthSrc = `${jobsSrc}\n${workSystemSrc}`;
  const statsSrc = fs.readFileSync(path.resolve(cwd, 'functions/src/helpers/stats.ts'), 'utf8');
  const wellnessSrc = fs.readFileSync(path.resolve(cwd, 'functions/src/handlers/wellness.ts'), 'utf8');

  const statsUsesRealHourDivisor =
    statsSrc.includes('elapsedMs / 3_600_000') || !vitalsSrc.includes('msToClampedGameHours');
  const restIsFree = !restSrc.includes('fee') && !restSrc.includes('money');
  const restCooldownMatch = /REST_COOLDOWN_MS\s*=\s*([0-9_]+)/.exec(restSrc);
  const restCooldownSec = restSrc.includes('restCooldownSec')
    ? Number(balanceConfig.antiFarming.restCooldownSec)
    : restCooldownMatch
    ? Number(restCooldownMatch[1].replace(/_/g, '')) / 1000
    : 0;
  const restEnergyMatch = /ENERGY_RESTORE_AMOUNT\s*=\s*([0-9_]+)/.exec(restSrc);
  const restEnergyAmount = restSrc.includes('restEnergyPerUse')
    ? Number(balanceConfig.antiFarming.restEnergyPerUse)
    : restEnergyMatch
    ? Number(restEnergyMatch[1].replace(/_/g, ''))
    : 0;
  const restHasDailyCap = restSrc.includes('maxFreeRestsPerGameDay') || restSrc.includes('restCountToday');
  const restIsUnlimited =
    restIsFree &&
    (!restHasDailyCap ||
      restCooldownSec < Number(balanceConfig.antiFarming.restCooldownSec) ||
      restEnergyAmount > Number(balanceConfig.antiFarming.restEnergyPerUse));

  const jobsHasDailyCap = workAuthSrc.includes('maxShiftsPerGameDay') || workAuthSrc.includes('shiftsToday');
  const jobsHasShiftCooldown = workAuthSrc.includes('shiftCooldownSec') || workAuthSrc.includes('SHIFT_COOLDOWN');
  const jobsHasHealthGate =
    workAuthSrc.includes('validateWorkStartVitals') ||
    workAuthSrc.includes('anyWorkMinHealth') ||
    workAuthSrc.includes('heavyWorkMinHealth');
  const jobsHasCrossStatPayPenalty =
    workAuthSrc.includes('computeWorkShiftVitalsModifiers') ||
    workAuthSrc.includes('maxLowEnergyPayPenalty') ||
    workAuthSrc.includes('vitalsPolicy');

  const bathFeeChargedInWellness =
    wellnessSrc.includes('publicBathFee') || wellnessSrc.includes('bathFee');
  const bathHasDailyCap = wellnessSrc.includes('maxPublicBathsPerGameDay');

  return {
    vitalsExists,
    statsUsesRealHourDivisor,
    restIsFree,
    restIsUnlimited,
    restCooldownSec,
    restEnergyAmount,
    restHasDailyCap,
    jobsHasDailyCap,
    jobsHasShiftCooldown,
    jobsHasHealthGate,
    jobsHasCrossStatPayPenalty,
    bathFeeChargedInWellness,
    bathHasDailyCap,
  };
}

function computeCheapestNutritionCost(
  menu: ShopMenuItem[],
  neededPoints: number,
  statKey: 'hungerRestore' | 'thirstRestore'
): { cost: number; units: number; itemNames: string } {
  const candidates = menu.filter((m) => m[statKey] > 0);
  if (candidates.length === 0 || neededPoints <= 0) {
    return { cost: 0, units: 0, itemNames: 'Tidak ada item' };
  }

  // Biaya per poin pemulihan terendah (realistis memakai porsi bulat atau proporsional untuk BHD teoritis)
  const sorted = [...candidates].sort((a, b) => a.price / a[statKey] - b.price / b[statKey]);
  const best = sorted[0];
  const exactUnits = neededPoints / best[statKey];
  const roundedUpUnits = Math.ceil(exactUnits);
  return {
    cost: roundedUpUnits * best.price,
    units: roundedUpUnits,
    itemNames: `${roundedUpUnits}x ${best.name} (${formatRp(best.price)})`,
  };
}

function computeBhdBreakdown(mode: 'current_runtime' | 'game_hour_nominal', menu: ShopMenuItem[]): BhdBreakdown {
  const ts = balanceConfig.timeScale;
  const awakeGameHours = ts.awakeGameHoursPerDay;
  const sleepGameHours = ts.sleepGameHoursPerDay;
  const sleepMults = housingConfig.livingAndSleep.sleepRules.sleepDecayMultipliers;
  const bathCfg = balanceConfig.antiFarming;
  const impl = inspectCurrentImplementationFlags();

  const hourFactor = mode === 'current_runtime' && impl.statsUsesRealHourDivisor ? 1 / ts.gameHoursPerDay : 1;
  const calRates = (balanceConfig.vitalsPolicy as { decayRatesPerGameHour?: { hunger: number; thirst: number; energy: number } })
    .decayRatesPerGameHour;
  const hRate = mode === 'game_hour_nominal' && calRates ? calRates.hunger : DEFAULT_DECAY_RATES.hungerDecayPerHour;
  const tRate = mode === 'game_hour_nominal' && calRates ? calRates.thirst : DEFAULT_DECAY_RATES.thirstDecayPerHour;
  const eRate = mode === 'game_hour_nominal' && calRates ? calRates.energy : DEFAULT_DECAY_RATES.energyDecayPerHour;

  const awakeHungerDrop = awakeGameHours * hourFactor * hRate;
  const sleepHungerDrop = sleepGameHours * hourFactor * hRate * sleepMults.hunger;
  const totalHungerDrop = awakeHungerDrop + sleepHungerDrop;

  const awakeThirstDrop = awakeGameHours * hourFactor * tRate;
  const sleepThirstDrop = sleepGameHours * hourFactor * tRate * sleepMults.thirst;
  const totalThirstDrop = awakeThirstDrop + sleepThirstDrop;

  const awakeEnergyDrop = awakeGameHours * hourFactor * eRate;

  // Pemulihan tidur di kos starter (prop_kos_kampung_5)
  const starterProp = initialPropertiesConfig.properties.find(
    (p) => p.id === balanceConfig.livingTargets.bhdFormula.starterKosPropertyId
  );
  const kosBonus = housingConfig.propertyTypes.kos.recoveryBonus;
  const condBonus = ((starterProp?.condition ?? 78) / 100) * housingConfig.livingAndSleep.homeConditionBonusMax;
  const sleepEnergyRecoveryHome = Math.round(
    housingConfig.livingAndSleep.homeSleepEnergyRestore *
      (housingConfig.livingAndSleep.homeRecoveryMultiplierBase + kosBonus + condBonus)
  );

  // Dalam 1 siklus hari game, jumlah makan/minum minimal tetap memenuhi kebutuhan fisik
  const foodNeed = computeCheapestNutritionCost(menu, totalHungerDrop, 'hungerRestore');
  const drinkNeed = computeCheapestNutritionCost(menu, totalThirstDrop, 'thirstRestore');

  // Sewa + utilitas per hari game dari housing + starter kos
  const cycleDays = balanceConfig.livingTargets.bhdFormula.billCycleGameDays;
  const starterRentPerCycle = starterProp?.baseRent ?? 25_000;
  const housingRentPerDay = starterRentPerCycle / cycleDays;

  const util = housingConfig.livingAndSleep.utilityCostsPerCycle;
  const utilitiesPerCycle = util.electricityBase + util.waterBase;
  const utilitiesPerDay = utilitiesPerCycle / cycleDays;

  const hygieneCostPerDay = impl.bathFeeChargedInWellness ? bathCfg.publicBathFee : 0;

  const totalBhd = foodNeed.cost + drinkNeed.cost + housingRentPerDay + utilitiesPerDay + hygieneCostPerDay;

  return {
    modeLabel:
      mode === 'current_runtime'
        ? impl.statsUsesRealHourDivisor
          ? 'Runtime Aktual (stats.ts: 1 jam real = 24 jam game)'
          : 'Runtime Aktual (vitals.ts: satuan per jam game)'
        : 'Interpretasi Nominal per Jam Game (1 jam game = 150 dtk nyata)',
    awakeHungerDropPerDay: Math.round(awakeHungerDrop * 100) / 100,
    sleepHungerDropPerDay: Math.round(sleepHungerDrop * 100) / 100,
    totalHungerDropPerDay: Math.round(totalHungerDrop * 100) / 100,
    awakeThirstDropPerDay: Math.round(awakeThirstDrop * 100) / 100,
    sleepThirstDropPerDay: Math.round(sleepThirstDrop * 100) / 100,
    totalThirstDropPerDay: Math.round(totalThirstDrop * 100) / 100,
    awakeEnergyDropPerDay: Math.round(awakeEnergyDrop * 100) / 100,
    sleepEnergyRecoveryHome,
    netEnergyBudgetBeforeWork: Math.round((sleepEnergyRecoveryHome - awakeEnergyDrop) * 100) / 100,
    foodCostPerDay: foodNeed.cost,
    drinkCostPerDay: drinkNeed.cost,
    housingRentPerDay: Math.round(housingRentPerDay),
    utilitiesPerDay: Math.round(utilitiesPerDay),
    hygieneCostPerDay,
    totalBhdPerDay: Math.round(totalBhd),
    recommendedFoodPlan: foodNeed.itemNames,
    recommendedDrinkPlan: drinkNeed.itemNames,
  };
}

function evaluateAllJobs(bhdPerDay: number, netEnergyBudgetBeforeWork: number): {
  rows: JobEvalRow[];
  spread: number;
} {
  const perfCfg = economyConfig.jobPerformance;
  const repairPerPoint = vehiclesConfig.maintenanceSettings.repairPerConditionPoint;
  const fuelPrice = vehiclesConfig.fuelPrices.bensinPerUnit;
  const softCap = balanceConfig.antiFarming.softCapShiftsPerGameDay;

  const rows: JobEvalRow[] = jobsConfig.jobs.map((rawJob) => {
    const job = rawJob as (typeof jobsConfig.jobs)[number] & {
      vehicleReq?: { requiredSim?: string; categories?: string[] };
    };
    const requiresVehicle = Boolean(job.vehicleReq);
    const hasSkillGate = Object.values(job.requiredSkills).some((v) => Number(v) > 0);

    // Asumsi kinerja baik realistis (~skor 80% -> perfFactor = 0.5 + 0.5*0.8 = 0.90) atau basePay langsung (skor 100% -> 1.0)
    // Untuk rasio konfigurasi murni gunakan basePay (rank 0, skor 100%)
    const taxAmount = Math.round(job.basePay * taxConfig.incomeTaxRate);
    const netPayBase = job.basePay - taxAmount;

    // Biaya operasional kendaraan per shift (BBM + aus kondisi kendaraan sesuai jobs.ts:848-849)
    const vehicleOpCostPerShift = requiresVehicle
      ? Math.round(perfCfg.vehicleShiftFuelCost * fuelPrice + perfCfg.vehicleShiftConditionWear * repairPerPoint)
      : 0;
    const effectiveNetPay = Math.max(0, netPayBase - vehicleOpCostPerShift);
    const payPerEnergy = Math.round((effectiveNetPay / Math.max(1, job.energyCost)) * 100) / 100;

    // Kapasitas shift realistis menggunakan anggaran energi harian normal (jika anggaran positif)
    // Di runtime aktual saat ini, awakeEnergyDrop kecil (6.67) sehingga tidur memulihkan ~113 dan net budget ~100
    const usableEnergy = Math.max(0, Math.min(100, 100) + Math.max(0, netEnergyBudgetBeforeWork) * 0.5);
    const rawCap = Math.floor(Math.max(0, netEnergyBudgetBeforeWork > 0 ? netEnergyBudgetBeforeWork : usableEnergy) / job.energyCost);
    const dailyCapacityShifts = Math.max(1, Math.min(softCap, rawCap || Math.floor(100 / job.energyCost)));
    const dailyNetIncome = dailyCapacityShifts * effectiveNetPay;
    const dailyBhdRatio = bhdPerDay > 0 ? Math.round((dailyNetIncome / bhdPerDay) * 100) / 100 : 0;

    return {
      id: job.id,
      title: job.title,
      basePay: job.basePay,
      taxAmount,
      netPayBase,
      vehicleOpCostPerShift,
      effectiveNetPay,
      energyCost: job.energyCost,
      hygieneCost: job.hygieneCost,
      minDurationSec: job.minDurationSec,
      payPerEnergy,
      requiresVehicle,
      hasSkillGate,
      dailyCapacityShifts,
      dailyNetIncome,
      dailyBhdRatio,
    };
  });

  const ratios = rows.map((r) => r.payPerEnergy);
  const minR = Math.min(...ratios);
  const maxR = Math.max(...ratios);
  const spread = minR > 0 ? Math.round((maxR / minR) * 100) / 100 : 999;

  return { rows, spread };
}

function evaluateEmbodiedJobs(): {
  rows: EmbodiedJobEvalRow[];
  spread: number;
} {
  const perfCfg = economyConfig.jobPerformance;
  const repairPerPoint = vehiclesConfig.maintenanceSettings.repairPerConditionPoint;
  const fuelPrice = vehiclesConfig.fuelPrices.bensinPerUnit;

  const rows: EmbodiedJobEvalRow[] = jobsConfig.jobs.map((rawJob) => {
    const job = rawJob as (typeof jobsConfig.jobs)[number] & {
      vehicleReq?: { requiredSim?: string; categories?: string[] };
    };
    const requiresVehicle = Boolean(job.vehicleReq);
    const resolved = resolveJobWorkConfig(job.id);
    const fam = resolved.family;
    const up = fam.unitPay;
    const expectedUnits = Math.max(1, Number(fam.expectedUnitsPerShift || 4));
    let expectedUnitPay = 0;

    if (resolved.runtimeFamily === 'kasir_toko') {
      expectedUnitPay = expectedUnits * Number(up.serve_customer || 0);
    } else if (resolved.runtimeFamily === 'lapak_niaga') {
      expectedUnitPay = expectedUnits * Number(up.serve_buyer || 0);
    } else if (resolved.runtimeFamily === 'rute_armada') {
      if (job.id === 'kurir') {
        expectedUnitPay = expectedUnits * Number(up.deliver_parcel || 0);
      } else if (job.id === 'sopir_logistik') {
        expectedUnitPay = Number(up.pickup_parcel_batch || 0) + expectedUnits * Number(up.complete_route_stop || 0);
      } else {
        expectedUnitPay = expectedUnits * Number(up.complete_route_stop || 0);
      }
    } else if (resolved.runtimeFamily === 'produksi_teknis') {
      const unitRate =
        job.id === 'mekanik_nagreg'
          ? Number(up.service_vehicle || 0)
          : job.id === 'operator_gudang_rancaekek'
            ? Number(up.dispatch_pallet || 0)
            : Number(up.produce_textile_unit || 0);
      expectedUnitPay = expectedUnits * unitRate;
    } else if (resolved.runtimeFamily === 'guru_kelas') {
      expectedUnitPay =
        Number(up.teach_board_lesson || 0) +
        2 * Number(up.assist_student_desk || 0) +
        Number(up.grade_student_books || 0);
    } else if (resolved.runtimeFamily === 'polisi_patroli') {
      expectedUnitPay =
        Number(up.process_polsek_service || 0) +
        2 * Number(up.resolve_traffic_stop || 0) +
        Number(up.resolve_field_incident || 0);
    } else if (resolved.runtimeFamily === 'administrasi_properti') {
      expectedUnitPay =
        job.id === 'staf_gedung_sate'
          ? expectedUnits * Number(up.process_archive_request || 0)
          : Number(up.brief_client_and_pick_file || 0) +
            2 * Number(up.inspect_property_point || 0) +
            Number(up.propose_valuation_and_close || 0);
    }

    const activeTimePay = Math.round(Number(fam.maxActiveMinutes || 3) * Number(fam.activeMinutePay || 0));
    const qualityBonus = Math.round(Number(fam.qualityBonusMax || 0) * 0.85);
    const expectedGross = Math.max(0, activeTimePay + expectedUnitPay + qualityBonus);
    const taxAmount = Math.round(expectedGross * taxConfig.incomeTaxRate);
    const vehicleOpCostPerShift = requiresVehicle
      ? Math.round(perfCfg.vehicleShiftFuelCost * fuelPrice + perfCfg.vehicleShiftConditionWear * repairPerPoint)
      : 0;
    const effectiveNetPay = Math.max(0, expectedGross - taxAmount - vehicleOpCostPerShift);
    const embodiedPayPerEnergy = Math.round((effectiveNetPay / Math.max(1, job.energyCost)) * 100) / 100;
    const baseDeviationPct =
      job.basePay > 0 ? Math.round(((expectedGross - job.basePay) / job.basePay) * 1000) / 10 : 0;

    return {
      id: job.id,
      title: job.title,
      runtimeFamily: resolved.runtimeFamily,
      expectedGross,
      basePay: job.basePay,
      baseDeviationPct,
      effectiveNetPay,
      energyCost: job.energyCost,
      embodiedPayPerEnergy,
    };
  });

  const ratios = rows.map((r) => r.embodiedPayPerEnergy);
  const minR = Math.min(...ratios);
  const maxR = Math.max(...ratios);
  const spread = minR > 0 ? Math.round((maxR / minR) * 100) / 100 : 999;
  const _workSysCfgCheck = Boolean(workSystemConfig.version);
  void _workSysCfgCheck;

  return { rows, spread };
}

function simulateArchetypes(
  startingMoney: number,
  menu: ShopMenuItem[],
  bhdRuntime: BhdBreakdown
): ArchetypeSimResult[] {
  const days = 14;
  const dayMs = balanceConfig.timeScale.gameDayDurationMs; // 3_600_000 ms (1 real hr = 1 game day)
  const awakeRealMs = (balanceConfig.timeScale.awakeGameHoursPerDay / 24) * dayMs;
  const sleepHoursReal = balanceConfig.timeScale.sleepGameHoursPerDay / 24;
  const sleepMults = housingConfig.livingAndSleep.sleepRules.sleepDecayMultipliers;
  const faintCfg = clinicConfig.faintPenalty;
  const starterProp = initialPropertiesConfig.properties.find(
    (p) => p.id === balanceConfig.livingTargets.bhdFormula.starterKosPropertyId
  );
  const rentCycleDays = balanceConfig.livingTargets.bhdFormula.billCycleGameDays;
  const starterRent = starterProp?.baseRent ?? 25_000;
  const utilCost =
    housingConfig.livingAndSleep.utilityCostsPerCycle.electricityBase +
    housingConfig.livingAndSleep.utilityCostsPerCycle.waterBase;

  const nasiTelur = menu.find((m) => m.id === 'nasi_telur') ?? menu[0];
  const airMineral = menu.find((m) => m.id === 'air_mineral') ?? menu[menu.length - 1];
  const kasirJob = jobsConfig.jobs.find((j) => j.id === 'kasir_minimarket') ?? jobsConfig.jobs[0];
  const kasirNetPay = kasirJob.basePay - Math.round(kasirJob.basePay * taxConfig.incomeTaxRate);

  const impl = inspectCurrentImplementationFlags();

  function runSim(
    id: string,
    label: string,
    strategy: 'diligent' | 'lazy' | 'newbie' | 'farmer'
  ): ArchetypeSimResult {
    let money = startingMoney;
    let minMoney = startingMoney;
    let maxMoney = startingMoney;
    let totalIncome = 0;
    let totalExpense = 0;
    let totalShifts = 0;
    let faintCount = 0;
    let bankruptDay: number | null = null;
    const notes: string[] = [];

    let stats = {
      hunger: 100,
      thirst: 100,
      energy: 100,
      health: 100,
      hygiene: 100,
      mood: 80,
    };
    const minStats = { ...stats };
    const endDayAccum = { hunger: 0, thirst: 0, energy: 0, health: 0, hygiene: 0, mood: 0 };

    let hasHome = strategy === 'diligent';
    let lastBillPaidDay = 0;
    const isHomeless = () => !hasHome;

    if (strategy === 'newbie') {
      // Klaim bantuan awal kos murah di hari 1
      const firstCycle = housingConfig.livingAndSleep.starterOption.firstCycleRent;
      if (money >= firstCycle) {
        money -= firstCycle;
        totalExpense += firstCycle;
        hasHome = true;
        notes.push(`Klaim kos starter ${formatRp(firstCycle)} di hari ke-1.`);
      }
    }

    const stepCountPerDay = 8; // 8 langkah @ 2 jam game selama 16 jam bangun
    const stepMs = awakeRealMs / stepCountPerDay;
    const bathFee = impl.bathFeeChargedInWellness ? balanceConfig.antiFarming.publicBathFee : 0;
    let moodTracker: MoodDailyTracker = { dayIndex: 0, gains: {} };

    for (let d = 1; d <= days; d++) {
      const dayBaseMs = 1_704_067_200_000 + d * dayMs;
      // Siklus tagihan sewa + utilitas setiap 7 hari game
      if (hasHome && d - lastBillPaidDay >= rentCycleDays) {
        const bill = starterRent + utilCost;
        if (money >= bill) {
          money -= bill;
          totalExpense += bill;
          lastBillPaidDay = d;
        } else {
          // Menunggak dan berisiko tunawisma setelah masa tenggang
          if (d - lastBillPaidDay >= rentCycleDays + 2) {
            hasHome = false;
            notes.push(`Hari ${d}: Menunggak sewa ${formatRp(bill)}, menjadi tunawisma.`);
          }
        }
      }

      let shiftsToday = 0;
      let restsToday = 0;
      let bathsToday = 0;
      const targetShiftsToday =
        strategy === 'diligent'
          ? 2
          : strategy === 'newbie'
          ? d >= 2
            ? 2
            : 0
          : strategy === 'farmer'
          ? impl.jobsHasDailyCap
            ? balanceConfig.antiFarming.maxShiftsPerGameDay
            : 20
          : 0;

      for (let s = 0; s < stepCountPerDay; s++) {
        const stepNowMs = dayBaseMs + Math.round((s + 1) * stepMs);
        // 1. Jalankan lazy decay sesuai stats.ts + vitals.ts saat ini
        const computed = calculateLazyStats(
          {
            ...stats,
            lastCalculatedAtMs: 0,
            policyVersion: 1,
          },
          stepMs,
          DEFAULT_DECAY_RATES,
          { isHomeless: isHomeless(), protectLegacyFaint: false }
        );
        stats = {
          hunger: computed.hunger,
          thirst: computed.thirst,
          energy: computed.energy,
          health: computed.health,
          hygiene: computed.hygiene,
          mood: computed.mood,
        };

        if (computed.didFaint) {
          const revive = computeFaintReviveOutcome({ currentMoney: money, currentStats: computed });
          money = revive.nextMoney;
          totalExpense += revive.fee;
          faintCount++;
          stats = {
            hunger: revive.revivedStats.hunger,
            thirst: revive.revivedStats.thirst,
            energy: revive.revivedStats.energy,
            health: revive.revivedStats.health,
            hygiene: revive.revivedStats.hygiene,
            mood: revive.revivedStats.mood,
          };
        }

        // 2. Makan/minum jika butuh
        if (stats.hunger < 60 && money >= nasiTelur.price) {
          money -= nasiTelur.price;
          totalExpense += nasiTelur.price;
          stats.hunger = clamp100(stats.hunger + nasiTelur.hungerRestore);
          stats.energy = clamp100(stats.energy + nasiTelur.energyRestore);
          const m = applyCappedMoodGain({
            currentMood: stats.mood,
            tracker: moodTracker,
            category: 'food',
            nowMs: stepNowMs,
          });
          stats.mood = m.nextMood;
          moodTracker = m.tracker;
        }
        if (stats.thirst < 60 && money >= airMineral.price) {
          money -= airMineral.price;
          totalExpense += airMineral.price;
          stats.thirst = clamp100(stats.thirst + airMineral.thirstRestore);
          stats.energy = clamp100(stats.energy + airMineral.energyRestore);
          const m = applyCappedMoodGain({
            currentMood: stats.mood,
            tracker: moodTracker,
            category: 'food',
            nowMs: stepNowMs,
          });
          stats.mood = m.nextMood;
          moodTracker = m.tracker;
        }

        // 3. Aksi kerja / rest / bath sesuai arketipe
        if (strategy === 'farmer') {
          const shiftsPerStep = Math.ceil((targetShiftsToday - shiftsToday) / Math.max(1, stepCountPerDay - s));
          for (let k = 0; k < shiftsPerStep && shiftsToday < targetShiftsToday; k++) {
            if (
              stats.energy < kasirJob.energyCost &&
              (!impl.restHasDailyCap || restsToday < balanceConfig.antiFarming.maxFreeRestsPerGameDay)
            ) {
              stats.energy = clamp100(stats.energy + (impl.restEnergyAmount || 18));
              const m = applyCappedMoodGain({
                currentMood: stats.mood,
                tracker: moodTracker,
                category: 'rest',
                nowMs: stepNowMs,
              });
              stats.mood = m.nextMood;
              moodTracker = m.tracker;
              restsToday++;
            }
            if (stats.energy < kasirJob.energyCost || stats.health < balanceConfig.vitalsPolicy.workGates.anyWorkMinHealth) {
              break;
            }
            if (
              stats.hygiene < 30 &&
              money >= bathFee &&
              (!impl.bathHasDailyCap || bathsToday < balanceConfig.antiFarming.maxPublicBathsPerGameDay)
            ) {
              money -= bathFee;
              totalExpense += bathFee;
              stats.hygiene = clamp100(stats.hygiene + economyConfig.bathHygieneRestore);
              const m = applyCappedMoodGain({
                currentMood: stats.mood,
                tracker: moodTracker,
                category: 'bath',
                rawGain: economyConfig.bathMoodRestore,
                nowMs: stepNowMs,
              });
              stats.mood = m.nextMood;
              moodTracker = m.tracker;
              bathsToday++;
            }
            const shiftMod = computeWorkShiftVitalsModifiers({
              stats,
              isBizJob: false,
              shiftNumberToday: shiftsToday + 1,
            });
            const netEarned = Math.round(kasirNetPay * shiftMod.totalPayMultiplier);
            stats.energy = clamp100(stats.energy - kasirJob.energyCost);
            stats.hygiene = clamp100(stats.hygiene - kasirJob.hygieneCost);
            stats.mood = clamp100(stats.mood + 4);
            money += netEarned;
            totalIncome += netEarned;
            shiftsToday++;
            totalShifts++;
          }
        } else if (strategy === 'diligent' || strategy === 'newbie') {
          if (
            shiftsToday < targetShiftsToday &&
            stats.energy >= kasirJob.energyCost &&
            stats.health >= balanceConfig.vitalsPolicy.workGates.anyWorkMinHealth
          ) {
            const shiftMod = computeWorkShiftVitalsModifiers({
              stats,
              isBizJob: false,
              shiftNumberToday: shiftsToday + 1,
            });
            const netEarned = Math.round(kasirNetPay * shiftMod.totalPayMultiplier);
            stats.energy = clamp100(stats.energy - kasirJob.energyCost);
            stats.hygiene = clamp100(stats.hygiene - kasirJob.hygieneCost);
            stats.mood = clamp100(stats.mood + 4);
            money += netEarned;
            totalIncome += netEarned;
            shiftsToday++;
            totalShifts++;
          }
          if (stats.hygiene < 50 && (hasHome || (money >= bathFee && bathsToday < balanceConfig.antiFarming.maxPublicBathsPerGameDay))) {
            if (!hasHome && bathFee > 0) {
              money -= bathFee;
              totalExpense += bathFee;
              bathsToday++;
            }
            stats.hygiene = clamp100(stats.hygiene + economyConfig.bathHygieneRestore);
            const m = applyCappedMoodGain({
              currentMood: stats.mood,
              tracker: moodTracker,
              category: 'bath',
              rawGain: economyConfig.bathMoodRestore,
              nowMs: stepNowMs,
            });
            stats.mood = m.nextMood;
            moodTracker = m.tracker;
          }
        } else if (strategy === 'lazy') {
          if (
            stats.hygiene < 40 &&
            money >= bathFee &&
            (!impl.bathHasDailyCap || bathsToday < balanceConfig.antiFarming.maxPublicBathsPerGameDay)
          ) {
            if (bathFee > 0) {
              money -= bathFee;
              totalExpense += bathFee;
            }
            stats.hygiene = clamp100(stats.hygiene + economyConfig.bathHygieneRestore);
            bathsToday++;
          }
        }

        // Catat minimum
        minMoney = Math.min(minMoney, money);
        maxMoney = Math.max(maxMoney, money);
        if (money <= 0 && bankruptDay === null) {
          bankruptDay = d;
        }
        minStats.hunger = Math.min(minStats.hunger, stats.hunger);
        minStats.thirst = Math.min(minStats.thirst, stats.thirst);
        minStats.energy = Math.min(minStats.energy, stats.energy);
        minStats.health = Math.min(minStats.health, stats.health);
        minStats.hygiene = Math.min(minStats.hygiene, stats.hygiene);
        minStats.mood = Math.min(minStats.mood, stats.mood);
      }

      // 4. Tidur 8 jam game di akhir hari
      if (!hasHome) {
        const shelterFee = housingConfig.homelessSettings.shelter.fee;
        if (money >= shelterFee) {
          money -= shelterFee;
          totalExpense += shelterFee;
          stats.energy = clamp100(stats.energy + housingConfig.homelessSettings.shelter.sleepEnergyRestore);
          stats.hygiene = clamp100(stats.hygiene + housingConfig.homelessSettings.shelter.sleepHygieneDelta);
          stats.mood = clamp100(stats.mood + housingConfig.homelessSettings.shelter.sleepMoodDelta);
        } else {
          stats.energy = clamp100(stats.energy + housingConfig.homelessSettings.emperanSleepEnergyRestore);
          stats.hygiene = clamp100(stats.hygiene + housingConfig.homelessSettings.emperanSleepHygieneDelta);
          stats.mood = clamp100(stats.mood + housingConfig.homelessSettings.emperanSleepMoodDelta);
        }
        minMoney = Math.min(minMoney, money);
        if (money <= 0 && bankruptDay === null) {
          bankruptDay = d;
        }
      } else {
        stats.energy = clamp100(stats.energy + bhdRuntime.sleepEnergyRecoveryHome);
        stats.health = clamp100(stats.health + housingConfig.livingAndSleep.homeSleepHealthRestore);
        stats.mood = clamp100(stats.mood + housingConfig.livingAndSleep.homeSleepMoodRestore);
      }
      const sleepGameHours = balanceConfig.timeScale.sleepGameHoursPerDay * (impl.statsUsesRealHourDivisor ? 1 / 24 : 1);
      stats.hunger = clamp100(stats.hunger - sleepGameHours * DEFAULT_DECAY_RATES.hungerDecayPerHour * sleepMults.hunger);
      stats.thirst = clamp100(stats.thirst - sleepGameHours * DEFAULT_DECAY_RATES.thirstDecayPerHour * sleepMults.thirst);

      endDayAccum.hunger += stats.hunger;
      endDayAccum.thirst += stats.thirst;
      endDayAccum.energy += stats.energy;
      endDayAccum.health += stats.health;
      endDayAccum.hygiene += stats.hygiene;
      endDayAccum.mood += stats.mood;
    }

    if (strategy === 'lazy' && bankruptDay === null) {
      notes.push(
        `Tidak bangkrut dalam 14 hari karena beban hidup harian hanya ${formatRp(bhdRuntime.totalBhdPerDay)}/hari.`
      );
    }

    return {
      id,
      label,
      daysSimulated: days,
      startingMoney,
      endingMoney: Math.round(money),
      minMoney: Math.round(minMoney),
      maxMoney: Math.round(maxMoney),
      totalIncome: Math.round(totalIncome),
      totalExpense: Math.round(totalExpense),
      totalShifts,
      faintCount,
      bankruptDay,
      minStats: {
        hunger: Math.round(minStats.hunger * 10) / 10,
        thirst: Math.round(minStats.thirst * 10) / 10,
        energy: Math.round(minStats.energy * 10) / 10,
        health: Math.round(minStats.health * 10) / 10,
        hygiene: Math.round(minStats.hygiene * 10) / 10,
        mood: Math.round(minStats.mood * 10) / 10,
      },
      avgEndOfDayStats: {
        hunger: Math.round((endDayAccum.hunger / days) * 10) / 10,
        thirst: Math.round((endDayAccum.thirst / days) * 10) / 10,
        energy: Math.round((endDayAccum.energy / days) * 10) / 10,
        health: Math.round((endDayAccum.health / days) * 10) / 10,
        hygiene: Math.round((endDayAccum.hygiene / days) * 10) / 10,
        mood: Math.round((endDayAccum.mood / days) * 10) / 10,
      },
      notes,
    };
  }

  return [
    runSim('diligent', 'Pekerja Rajin (2 shift/hari, kos starter)', 'diligent'),
    runSim('lazy', 'Pemain Pemalas (0 shift, penampungan/emperan)', 'lazy'),
    runSim('newbie', 'Pemain Baru (modal 100rb, klaim kos hari 1, kerja hari 2)', 'newbie'),
    runSim('farmer', 'Farmer / Eksploitasi (spam shift + rest gratis)', 'farmer'),
  ];
}

export function runEconomySimulation(): EconomyReportSummary {
  const { menu, startingMoney } = loadShopMenuAndStartingMoney();
  const impl = inspectCurrentImplementationFlags();

  const bhdRealHourRuntime = computeBhdBreakdown('current_runtime', menu);
  const bhdGameHourNominal = computeBhdBreakdown('game_hour_nominal', menu);

  // Gunakan BHD nominal game-hour untuk menguji apakah angka sekarang kuat saat satuan disatukan,
  // sekaligus memeriksa BHD runtime aktual.
  const { rows: jobsTable, spread: payPerEnergySpread } = evaluateAllJobs(
    bhdGameHourNominal.totalBhdPerDay,
    bhdGameHourNominal.netEnergyBudgetBeforeWork
  );
  const { rows: embodiedJobsTable, spread: embodiedPayPerEnergySpread } = evaluateEmbodiedJobs();

  const archetypes = simulateArchetypes(startingMoney, menu, bhdRealHourRuntime);

  const violations: RuleViolation[] = [];

  // RULE-01: Konsistensi satuan waktu & duplikasi config
  if (impl.statsUsesRealHourDivisor) {
    violations.push({
      ruleId: 'RULE-01A',
      severity: 'ERROR',
      title: 'Ketidakcocokan Satuan Waktu di stats.ts (Jam Nyata vs Jam Game)',
      measured: `stats.ts membagi elapsedMs dengan 3_600_000 (1 hari game), sehingga lapar hanya turun ${bhdRealHourRuntime.totalHungerDropPerDay}/hari game; namun jika dibaca per jam game, lapar turun ${bhdGameHourNominal.totalHungerDropPerDay}/hari.`,
      expected: `Seluruh laju disatukan dalam satuan eksplisit per JAM GAME (24 jam game = 1 jam nyata) via vitals.ts.`,
      detail: 'Menyebabkan kesenjangan ekstrem: pemain nyaris tidak pernah lapar saat diam, tapi energi langsung tergerus 18–30 poin per shift 25 detik.',
    });
  }

  if (
    economyConfig.electricityBillAmount !== housingConfig.livingAndSleep.utilityCostsPerCycle.electricityBase ||
    economyConfig.bathCooldownSec !== balanceConfig.antiFarming.bathCooldownSec
  ) {
    violations.push({
      ruleId: 'RULE-01B',
      severity: 'WARN',
      title: 'Duplikasi / Ketidaksinkronan Angka Antar File Config',
      measured: `economy.electricityBillAmount=${formatRp(economyConfig.electricityBillAmount)} vs housing.electricityBase=${formatRp(housingConfig.livingAndSleep.utilityCostsPerCycle.electricityBase)}; economy.bathCooldownSec=${economyConfig.bathCooldownSec}s vs balance=${balanceConfig.antiFarming.bathCooldownSec}s.`,
      expected: 'Satu sumber kebenaran per parameter (tanpa konflik nilai antar config JSON).',
      detail: 'Harus diseragamkan di Langkah 4 agar simulator, server, dan UI membaca tagihan listrik & cooldown mandi yang sama.',
    });
  }

  if (!impl.vitalsExists) {
    violations.push({
      ruleId: 'RULE-01C',
      severity: 'ERROR',
      title: 'Belum Ada Modul Satu Pintu vitals.ts',
      measured: 'functions/src/helpers/vitals.ts belum ada; mutasi status tersebar di 9+ handler.',
      expected: 'Semua mutasi vital memakai functions/src/helpers/vitals.ts dan parameter balance.json.',
      detail: 'Dibutuhkan oleh Hukum #5 & Bagian 1.3 agar kurva penalti kontinu dan batas mood harian berjalan konsisten.',
    });
  }

  // RULE-02: BHD vs Gaji Pekerja Rajin (pada basis jam game nominal)
  if (bhdGameHourNominal.netEnergyBudgetBeforeWork < 0) {
    violations.push({
      ruleId: 'RULE-02A',
      severity: 'ERROR',
      title: 'Defisit Energi Harian pada Basis Jam Game Nominal',
      measured: `Penurunan energi 16 jam bangun (${bhdGameHourNominal.awakeEnergyDropPerDay}) > pemulihan tidur kos (${bhdGameHourNominal.sleepEnergyRecoveryHome}); defisit ${bhdGameHourNominal.netEnergyBudgetBeforeWork}.`,
      expected: 'AnggaranEnergiHarian = PemulihanTidur - PenurunanBangun16Jam >= 45..70 energi untuk 2–3 shift/hari.',
      detail: 'Jika laju energi saat ini (10/jam) diterapkan per jam game, pekerja rajin tidak punya sisa energi untuk bekerja tanpa rest/kopi.',
    });
  }

  const kasirRow = jobsTable.find((j) => j.id === 'kasir_minimarket') ?? jobsTable[0];
  const minRequiredIncomeGameHour = Math.round(
    bhdGameHourNominal.totalBhdPerDay * (1 + balanceConfig.livingTargets.minSavingsMarginRatio)
  );
  // Cek kapasitas 2-3 shift kasir terhadap BHD nominal game hour
  const kasirThreeShiftNet = kasirRow.effectiveNetPay * balanceConfig.antiFarming.softCapShiftsPerGameDay;
  if (kasirThreeShiftNet < minRequiredIncomeGameHour) {
    violations.push({
      ruleId: 'RULE-02B',
      severity: 'ERROR',
      title: 'Gaji Entry-Level Tidak Menutup BHD + Tabungan 15% (Basis Jam Game)',
      measured: `3 shift ${kasirRow.title} = ${formatRp(kasirThreeShiftNet)}, sedangkan BHD nominal (${formatRp(bhdGameHourNominal.totalBhdPerDay)}) + 15% = ${formatRp(minRequiredIncomeGameHour)}.`,
      expected: `2–3 shift/hari >= ${formatRp(minRequiredIncomeGameHour)} (dengan margin tabungan 15%–35%).`,
      detail: 'Laju penurunan lapar/haus per jam game terlalu tinggi dibanding harga makanan & gaji shift awal.',
    });
  }

  // Cek juga apabila diukur pada BHD runtime aktual (apakah entry-level terlalu mudah/kaya?)
  const maxEntryAllowedRuntime = Math.round(
    bhdRealHourRuntime.totalBhdPerDay * balanceConfig.livingTargets.maxEntryIncomeToBhdRatio
  );
  if (kasirThreeShiftNet > maxEntryAllowedRuntime) {
    violations.push({
      ruleId: 'RULE-02C',
      severity: 'WARN',
      title: 'Gaji Entry-Level Jauh Melampaui BHD Runtime Saat Ini',
      measured: `3 shift kasir = ${formatRp(kasirThreeShiftNet)} vs batas 1.65x BHD runtime (${formatRp(maxEntryAllowedRuntime)}).`,
      expected: `<= ${formatRp(maxEntryAllowedRuntime)} (progresi kendaraan/bisnis tetap butuh menabung terukur).`,
      detail: 'Karena decay runtime sangat pelan, gaji 3 shift langsung memberi rasio > 3x BHD runtime.',
    });
  }

  // RULE-03: Keadilan Rasio Gaji per Energi <= 1.6x
  if (payPerEnergySpread > balanceConfig.livingTargets.maxPayPerEnergyRatioSpread) {
    const sortedByRatio = [...jobsTable].sort((a, b) => a.payPerEnergy - b.payPerEnergy);
    const worst = sortedByRatio[0];
    const best = sortedByRatio[sortedByRatio.length - 1];
    violations.push({
      ruleId: 'RULE-03',
      severity: 'ERROR',
      title: 'Ketimpangan Rasio Gaji per Energi Antar Pekerjaan Melebihi Batas',
      measured: `Spread ${payPerEnergySpread}x (${worst.id}: ${formatRp(worst.payPerEnergy)}/E vs ${best.id}: ${formatRp(best.payPerEnergy)}/E).`,
      expected: `Spread <= ${balanceConfig.livingTargets.maxPayPerEnergyRatioSpread}x (Hukum #3).`,
      detail: 'Pekerjaan fisik berat seperti kurir & buruh pabrik saat ini mendapat Rp/energi terendah.',
    });
  }

  // RULE-03B: Keadilan Upah Pekerjaan Nyata 3D (Embodied workSystem.json)
  if (embodiedPayPerEnergySpread > balanceConfig.livingTargets.maxPayPerEnergyRatioSpread) {
    const sortedByRatio = [...embodiedJobsTable].sort((a, b) => a.embodiedPayPerEnergy - b.embodiedPayPerEnergy);
    const worst = sortedByRatio[0];
    const best = sortedByRatio[sortedByRatio.length - 1];
    violations.push({
      ruleId: 'RULE-03B',
      severity: 'ERROR',
      title: 'Ketimpangan Rasio Upah Embodied per Energi Antar Pekerjaan Melebihi Batas',
      measured: `Spread embodied ${embodiedPayPerEnergySpread}x (${worst.id}: ${formatRp(worst.embodiedPayPerEnergy)}/E vs ${best.id}: ${formatRp(best.embodiedPayPerEnergy)}/E).`,
      expected: `Spread <= ${balanceConfig.livingTargets.maxPayPerEnergyRatioSpread}x.`,
      detail: 'Kalibrasi activeMinutePay, unitPay, dan qualityBonusMax di workSystem.json harus menjaga keseimbangan antar pekerjaan 3D.',
    });
  }

  // RULE-04: Pemulihan Gratis Tak Terbatas (Rest & Mandi)
  if (impl.restIsUnlimited) {
    violations.push({
      ruleId: 'RULE-04A',
      severity: 'ERROR',
      title: 'Istirahat Kontrakan Memberi Energi Gratis Tak Terbatas',
      measured: `rest.ts memulihkan +${impl.restEnergyAmount} energi setiap ${impl.restCooldownSec} dtk tanpa batas harian yang memadai.`,
      expected: `Cooldown >= ${balanceConfig.antiFarming.restCooldownSec}s, batas <= ${balanceConfig.antiFarming.maxFreeRestsPerGameDay}x/hari game, energi <= ${balanceConfig.antiFarming.restEnergyPerUse}.`,
      detail: 'Memungkinkan pemain memulihkan energi penuh secara gratis kapan saja tanpa menyewa kos atau tidur.',
    });
  }

  if (!impl.bathFeeChargedInWellness || !impl.bathHasDailyCap) {
    violations.push({
      ruleId: 'RULE-04B',
      severity: 'ERROR',
      title: 'MCK Umum Gratis & Tanpa Batas Harian',
      measured: `takeBath() di wellness.ts memakai Rp 0 dengan cooldown ${economyConfig.bathCooldownSec}s tanpa batas harian.`,
      expected: `Biaya MCK ${formatRp(balanceConfig.antiFarming.publicBathFee)} (gratis hanya di rumah sewa/milik), cooldown ${balanceConfig.antiFarming.bathCooldownSec}s, batas ${balanceConfig.antiFarming.maxPublicBathsPerGameDay}x/hari.`,
      detail: 'Melanggar Hukum #4 karena kebersihan & mood dapat diisi terus-menerus tanpa sink uang atau kepemilikan hunian.',
    });
  }

  // RULE-05: Anti-Farming & Batas Shift
  const diligent = archetypes.find((a) => a.id === 'diligent')!;
  const farmer = archetypes.find((a) => a.id === 'farmer')!;
  if (!impl.jobsHasDailyCap || !impl.jobsHasShiftCooldown || !impl.jobsHasHealthGate || !impl.jobsHasCrossStatPayPenalty) {
    violations.push({
      ruleId: 'RULE-05',
      severity: 'ERROR',
      title: 'Guard Anti-Farming, Health Gate, atau Penalti Lintas Status Belum Lengkap',
      measured: `Pendapatan 14 hari Farmer (${formatRp(farmer.totalIncome)}, ${farmer.totalShifts} shift) vs Pekerja Rajin (${formatRp(diligent.totalIncome)}, ${diligent.totalShifts} shift).`,
      expected: `Batas keras ${balanceConfig.antiFarming.maxShiftsPerGameDay} shift/hari, soft cap ${balanceConfig.antiFarming.softCapShiftsPerGameDay} shift (lembur ${balanceConfig.antiFarming.overtimePayMultiplierAfterSoftCap}x), cooldown ${balanceConfig.antiFarming.shiftCooldownSec}s, health gate & penalti lintas status aktif.`,
      detail: 'Memastikan farming shift dibatasi dan status fisik berdampak pada kelayakan & hasil shift.',
    });
  }

  // RULE-06: Pemalas Jatuh Miskin dalam <= 10 Hari Game
  const lazy = archetypes.find((a) => a.id === 'lazy')!;
  if (lazy.bankruptDay === null || lazy.bankruptDay > balanceConfig.livingTargets.lazyPlayerBankruptcyMaxGameDays) {
    violations.push({
      ruleId: 'RULE-06',
      severity: 'ERROR',
      title: 'Pemain Pemalas Tidak Bangkrut dalam 10 Hari Game (Runtime Aktual)',
      measured:
        lazy.bankruptDay === null
          ? `Setelah 14 hari tanpa bekerja, pemain pemalas masih memiliki ${formatRp(lazy.endingMoney)}.`
          : `Bangkrut di hari ke-${lazy.bankruptDay}.`,
      expected: `Modal awal habis <= ${balanceConfig.livingTargets.lazyPlayerBankruptcyMaxGameDays} hari game jika 0 kerja (tetap ada jalur pulih non-fatal).`,
      detail: 'Disebabkan oleh satuan waktu stats.ts yang terlalu lambat (hanya butuh ~Rp 30k untuk makan+tidur penampungan selama 14 hari).',
    });
  }

  // RULE-07: Daya Tahan Pemain Baru >= 3 Hari Game
  const newbie = archetypes.find((a) => a.id === 'newbie')!;
  if (newbie.minMoney < 0 || newbie.faintCount > 0) {
    violations.push({
      ruleId: 'RULE-07',
      severity: 'ERROR',
      title: 'Pemain Baru Mengalami Defisit / Pingsan Sebelum Stabil',
      measured: `Uang minimum ${formatRp(newbie.minMoney)}, pingsan ${newbie.faintCount}x.`,
      expected: `Modal awal bertahan >= ${balanceConfig.livingTargets.minNewPlayerSurvivalGameDays} hari game tanpa pingsan.`,
      detail: 'Pemain baru harus bisa beradaptasi mencari kerja dan mengklaim kos pemula.',
    });
  }

  // RULE-08: Payback Period (dihitung pada pekerja rajin 2-3 shift/hari dikurangi BHD nominal/aktual)
  const diligentDailyGross = kasirRow.effectiveNetPay * 2.5;
  const dailySavingsNominal = Math.max(1, diligentDailyGross - bhdGameHourNominal.totalBhdPerDay);
  const dailySavingsRuntime = Math.max(1, diligentDailyGross - bhdRealHourRuntime.totalBhdPerDay);
  // Gunakan savings berdasarkan BHD runtime atau flag jika nominal negatif
  const refDailySavings = bhdGameHourNominal.totalBhdPerDay > diligentDailyGross ? dailySavingsRuntime : dailySavingsNominal;

  const starterKosRent =
    initialPropertiesConfig.properties.find((p) => p.id === 'prop_kos_kampung_5')?.baseRent ?? 25_000;
  const simCFee = vehiclesConfig.licenseSettings.simC.fee;
  const motorTuaPrice = vehiclesConfig.models.find((m) => m.id === 'motor_tua')?.newPrice ?? 75_000;
  const motorBebekPrice = vehiclesConfig.models.find((m) => m.id === 'motor_bebek')?.newPrice ?? 120_000;
  const lapakCost =
    businessConfig.businessTypes.lapak_pasar.permitFee + businessConfig.businessTypes.lapak_pasar.minCapital;
  const warungCost =
    businessConfig.businessTypes.warung.permitFee + businessConfig.businessTypes.warung.minCapital + 130_000;

  const paybackEstimates = {
    kosStarterDays: Math.round((starterKosRent / refDailySavings) * 100) / 100,
    motorTuaWithSimDays: Math.round(((motorTuaPrice + simCFee) / refDailySavings) * 100) / 100,
    motorBebekWithSimDays: Math.round(((motorBebekPrice + simCFee) / refDailySavings) * 100) / 100,
    lapakPasarDays: Math.round((lapakCost / refDailySavings) * 100) / 100,
    warungRukoDays: Math.round((warungCost / refDailySavings) * 100) / 100,
  };

  const motorTarget = balanceConfig.livingTargets.paybackGameDaysTarget.starterMotorWithSim;
  if (
    paybackEstimates.motorBebekWithSimDays < motorTarget.min ||
    paybackEstimates.motorBebekWithSimDays > motorTarget.max
  ) {
    violations.push({
      ruleId: 'RULE-08',
      severity: 'WARN',
      title: 'Waktu Balik Modal Motor Pemula + SIM C di Luar Target Ideal',
      measured: `Motor Bebek + SIM C = ${paybackEstimates.motorBebekWithSimDays} hari game (Motor Tua + SIM C = ${paybackEstimates.motorTuaWithSimDays} hari) dengan tabungan ${formatRp(refDailySavings)}/hari.`,
      expected: `${motorTarget.min}–${motorTarget.max} hari game kerja rajin.`,
      detail: 'Motor Tua + SIM C berada tepat di rentang target 7–10 hari; Motor Bebek membutuhkan sedikit lembur atau naik pangkat.',
    });
  }

  // RULE-10: Sinkronisasi Klinik Faint vs Balance Policy
  if (
    clinicConfig.faintPenalty.reviveHealth !== balanceConfig.vitalsPolicy.fainting.reviveStats.health ||
    clinicConfig.faintPenalty.reviveEnergy !== balanceConfig.vitalsPolicy.fainting.reviveStats.energy ||
    clinicConfig.faintPenalty.reviveHunger !== balanceConfig.vitalsPolicy.fainting.reviveStats.hunger
  ) {
    violations.push({
      ruleId: 'RULE-10',
      severity: 'WARN',
      title: 'Parameter Revive Pingsan clinic.json Belum Sinkron dengan balance.json',
      measured: `clinic.json (H=${clinicConfig.faintPenalty.reviveHunger}, T=${clinicConfig.faintPenalty.reviveThirst}, E=${clinicConfig.faintPenalty.reviveEnergy}, HP=${clinicConfig.faintPenalty.reviveHealth}) vs balance.json (H=${balanceConfig.vitalsPolicy.fainting.reviveStats.hunger}, T=${balanceConfig.vitalsPolicy.fainting.reviveStats.thirst}, E=${balanceConfig.vitalsPolicy.fainting.reviveStats.energy}, HP=${balanceConfig.vitalsPolicy.fainting.reviveStats.health}).`,
      expected: 'Nilai revive pasca-pingsan seragam antara clinic.json, balance.json, dan vitals.ts.',
      detail: 'Akan diselaraskan pada Langkah 4 & 5.',
    });
  }

  const errors = violations.filter((v) => v.severity === 'ERROR').length;
  const warnings = violations.filter((v) => v.severity === 'WARN').length;

  const md: string[] = [
    '# LAPORAN SIMULASI & AUDIT EKONOMI — CICALENGKA LIFE 3D',
    '',
    'Laporan ini dihasilkan otomatis oleh `tools/economy-sim.ts` dengan membaca langsung seluruh file konfigurasi di `functions/src/config/*.json` dan kode server aktual terhadap aturan di `docs/ECONOMY_RULES.md`.',
    '',
    `Ringkasan Kepatuhan: **${errors} ERROR**, **${warnings} WARN** (Total ${violations.length} temuan).`,
    '',
    '---',
    '',
    '## 1. Perbandingan Skala Waktu & Biaya Hidup Dasar Harian (BHD)',
    '',
    '| Komponen per 1 Hari Game (16j Bangun + 8j Tidur) | Runtime Aktual (`vitals.ts` / jam game) | Basis Nominal per Jam Game (24j game/hari) |',
    '|---|---|---|',
    `| Penurunan Lapar Harian | ${bhdRealHourRuntime.totalHungerDropPerDay} poin (${bhdRealHourRuntime.awakeHungerDropPerDay} jaga + ${bhdRealHourRuntime.sleepHungerDropPerDay} tidur) | ${bhdGameHourNominal.totalHungerDropPerDay} poin (${bhdGameHourNominal.awakeHungerDropPerDay} jaga + ${bhdGameHourNominal.sleepHungerDropPerDay} tidur) |`,
    `| Penurunan Haus Harian | ${bhdRealHourRuntime.totalThirstDropPerDay} poin (${bhdRealHourRuntime.awakeThirstDropPerDay} jaga + ${bhdRealHourRuntime.sleepThirstDropPerDay} tidur) | ${bhdGameHourNominal.totalThirstDropPerDay} poin (${bhdGameHourNominal.awakeThirstDropPerDay} jaga + ${bhdGameHourNominal.sleepThirstDropPerDay} tidur) |`,
    `| Penurunan Energi (16j Bangun) | ${bhdRealHourRuntime.awakeEnergyDropPerDay} poin | ${bhdGameHourNominal.awakeEnergyDropPerDay} poin |`,
    `| Pemulihan Energi Tidur di Kos Starter | +${bhdRealHourRuntime.sleepEnergyRecoveryHome} poin | +${bhdGameHourNominal.sleepEnergyRecoveryHome} poin |`,
    `| **Anggaran Energi Harian (Tidur - Bangun)** | **+${bhdRealHourRuntime.netEnergyBudgetBeforeWork}** | **${bhdGameHourNominal.netEnergyBudgetBeforeWork > 0 ? `+${bhdGameHourNominal.netEnergyBudgetBeforeWork}` : bhdGameHourNominal.netEnergyBudgetBeforeWork}**${bhdGameHourNominal.netEnergyBudgetBeforeWork < 0 ? ' (DEFISIT!)' : ''} |`,
    `| Biaya Makan Minimum ($C_{\\text{makan}}$) | ${formatRp(bhdRealHourRuntime.foodCostPerDay)} (${bhdRealHourRuntime.recommendedFoodPlan}) | ${formatRp(bhdGameHourNominal.foodCostPerDay)} (${bhdGameHourNominal.recommendedFoodPlan}) |`,
    `| Biaya Minum Minimum ($C_{\\text{minum}}$) | ${formatRp(bhdRealHourRuntime.drinkCostPerDay)} (${bhdRealHourRuntime.recommendedDrinkPlan}) | ${formatRp(bhdGameHourNominal.drinkCostPerDay)} (${bhdGameHourNominal.recommendedDrinkPlan}) |`,
    `| Sewa Kos Murah (\`prop_kos_kampung_5\`, /7 hari) | ${formatRp(bhdRealHourRuntime.housingRentPerDay)} | ${formatRp(bhdGameHourNominal.housingRentPerDay)} |`,
    `| Utilitas Listrik+Air (\`housing.json\`, /7 hari) | ${formatRp(bhdRealHourRuntime.utilitiesPerDay)} | ${formatRp(bhdGameHourNominal.utilitiesPerDay)} |`,
    `| Biaya Kebersihan / MCK Umum | ${formatRp(bhdRealHourRuntime.hygieneCostPerDay)} | ${formatRp(bhdGameHourNominal.hygieneCostPerDay)} |`,
    `| **TOTAL BHD / HARI GAME** | **${formatRp(bhdRealHourRuntime.totalBhdPerDay)}** | **${formatRp(bhdGameHourNominal.totalBhdPerDay)}** |`,
    '',
    '---',
    '',
    '## 2. Evaluasi Seluruh Profesi Reguler (`jobs.json`)',
    '',
    `Rasio Gaji/Energi Tertinggi vs Terendah: **${payPerEnergySpread}x** (Batas ` +
      '`ECONOMY_RULES.md`' +
      `: maks **${balanceConfig.livingTargets.maxPayPerEnergyRatioSpread}x**).`,
    '',
    '| Profesi | Gaji Pokok | PPh 3% | Biaya Kendaraan/Shift | Gaji Efektif | Energi | Rp/Energi | Kapasitas Shift/Hari | Pendapatan Harian | Rasio vs BHD Nominal |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
    ...jobsTable.map(
      (j) =>
        `| ${j.title} (\`${j.id}\`) | ${formatRp(j.basePay)} | ${formatRp(j.taxAmount)} | ${formatRp(j.vehicleOpCostPerShift)} | ${formatRp(j.effectiveNetPay)} | ${j.energyCost} | **${j.payPerEnergy.toLocaleString('id-ID')}** | ${j.dailyCapacityShifts}x | ${formatRp(j.dailyNetIncome)} | ${j.dailyBhdRatio}x |`
    ),
    '',
    '### 2B. Kalibrasi Upah Pekerjaan Nyata 3D (`workSystem.json`)',
    '',
    `Spread Rp/Energi Embodied: **${embodiedPayPerEnergySpread}x** (Batas maks **${balanceConfig.livingTargets.maxPayPerEnergyRatioSpread}x**).`,
    '',
    '| Profesi | Rumpun | Ekspektasi Kotor Shift | Target `basePay` | Deviasi | Net Efektif (-PPh & Kendaraan) | Energi | Embodied Rp/Energi |',
    '|---|---|---:|---:|---:|---:|---:|---:|',
    ...embodiedJobsTable.map(
      (e) =>
        `| ${e.title} (\`${e.id}\`) | \`${e.runtimeFamily}\` | ${formatRp(e.expectedGross)} | ${formatRp(e.basePay)} | ${e.baseDeviationPct > 0 ? `+${e.baseDeviationPct}%` : `${e.baseDeviationPct}%`} | ${formatRp(e.effectiveNetPay)} | ${e.energyCost} | **${e.embodiedPayPerEnergy.toLocaleString('id-ID')}** |`
    ),
    '',
    '---',
    '',
    '## 3. Hasil Simulasi 14 Hari Game (4 Arketipe Pemain)',
    '',
    '| Arketipe | Modal Awal | Saldo Akhir (Hari 14) | Saldo Min | Total Pemasukan | Total Pengeluaran | Shift | Pingsan | Hari Bangkrut | Rata-rata Status Akhir (H/T/E/HP/Hy/M) |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---|',
    ...archetypes.map((a) => {
      const s = a.avgEndOfDayStats;
      return `| ${a.label} | ${formatRp(a.startingMoney)} | **${formatRp(a.endingMoney)}** | ${formatRp(a.minMoney)} | ${formatRp(a.totalIncome)} | ${formatRp(a.totalExpense)} | ${a.totalShifts} | ${a.faintCount} | ${a.bankruptDay ?? '-'} | ${s.hunger}/${s.thirst}/${s.energy}/${s.health}/${s.hygiene}/${s.mood} |`;
    }),
    '',
    '---',
    '',
    '## 4. Estimasi Waktu Balik Modal (*Payback Period*) Saat Ini',
    '',
    `- **Sewa Kos Starter (\`prop_kos_kampung_5\`, Rp 25.000/siklus)**: **${paybackEstimates.kosStarterDays} hari game** (Target: 0,5–2 hari).`,
    `- **Motor Tua + SIM C (Rp 93.000)**: **${paybackEstimates.motorTuaWithSimDays} hari game**.`,
    `- **Motor Bebek + SIM C (Rp 138.000)**: **${paybackEstimates.motorBebekWithSimDays} hari game** (Target: 7–10 hari).`,
    `- **Usaha Lapak Pasar (izin + modal = Rp 65.000)**: **${paybackEstimates.lapakPasarDays} hari game**.`,
    `- **Usaha Warung di Ruko (izin + modal + sewa = Rp 255.000)**: **${paybackEstimates.warungRukoDays} hari game** (Target: 14–28 hari).`,
    '',
    '---',
    '',
    '## 5. Daftar Pelanggaran Aturan (`ECONOMY_RULES.md`)',
    '',
    ...(violations.length === 0
      ? ['Tidak ada pelanggaran aturan. Seluruh konfigurasi dan implementasi memenuhi konstitusi ekonomi.']
      : violations.map(
          (v) =>
            `### [${v.severity}] ${v.ruleId} — ${v.title}\n- **Terukur:** ${v.measured}\n- **Target Aturan:** ${v.expected}\n- **Catatan:** ${v.detail}\n`
        )),
  ];

  return {
    errors,
    warnings,
    violations,
    bhdRealHourRuntime,
    bhdGameHourNominal,
    jobsTable,
    payPerEnergySpread,
    embodiedJobsTable,
    embodiedPayPerEnergySpread,
    archetypes,
    paybackEstimates,
    markdown: md.join('\n'),
  };
}

const isDirectCli =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  typeof process.argv[1] === 'string' &&
  process.argv[1].replace(/\\/g, '/').endsWith('tools/economy-sim.ts');

if (isDirectCli) {
  const summary = runEconomySimulation();
  console.log(summary.markdown);

  if (process.argv.includes('--write')) {
    const outPath = path.resolve(process.cwd(), 'docs/ECONOMY_REPORT.md');
    fs.writeFileSync(outPath, summary.markdown + '\n', 'utf8');
    console.log(`\n[economy-sim] Laporan ditulis ke ${outPath}`);
  }

  const noFail = process.argv.includes('--no-fail');
  if (!noFail && summary.errors > 0) {
    console.error(
      `\n[economy-sim] GAGAL: ditemukan ${summary.errors} pelanggaran ERROR terhadap ECONOMY_RULES.md.`
    );
    process.exit(1);
  }
}
