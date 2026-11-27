import balanceJson from '../../../../functions/src/config/balance.json';
import housingJson from '../../../../functions/src/config/housing.json';
import { getMinigameVenuesInZone } from '../../../../functions/src/helpers/minigamesMultiplayer';
import { formatNpcActivityLabel, type ClientDeterministicNpcPose } from '../../firebase/npcDeterminism';
import { getTrafficConfig, getVehicleModelById } from '../../firebase/vehicleConfigCache';
import type {
  BusinessDoc,
  CharacterDoc,
  ConstructionDoc,
  FurniturePlacement,
  InteriorBuildingDef,
  InteriorTemplateDef,
  LandPlotDoc,
  PropertyDoc,
  RTDBVehicle,
  VehicleDoc,
  ZoneId,
} from '../../types/game';
import { getRotatedSize, gridToInteriorWorld, INTERIOR_TILE_SIZE } from '../FurnitureModels3D';
import {
  checkBuildingAccess,
  ENTERABLE_BUILDINGS,
  isShelterOpenAtHour,
} from '../interiors/registry';
import {
  DESTINATION_INFILL_BUILDINGS,
  type DestinationInfillBuilding,
  type DestinationZoneId,
} from '../layout/destinationInfill';
import { degToRad, findLotPlacement, LAYOUT_DATA } from '../layout/layoutHelpers';
import type { RemotePlayerAppearance } from '../useMultiplayerSync';
import { getAvailablePassengerSeats } from '../vehicles/vehicleMultiplayer';
import { getZoneRoadNetwork } from '../vehicles/vehiclePhysics';
import {
  COURIER_POS,
  DEFAULT_GAME_CONFIG,
  EMPERAN_SPOTS,
  FACTORY_RANCAEKEK_POS,
  FURNITURE_CATALOG,
  INITIAL_LAND_PLOTS_DATA,
  INITIAL_PROPERTIES_DATA,
  POLSEK_POS,
  SCHOOL_BANDUNG_POS,
} from '../worldConstants';
import type {
  InteractionSensor,
  OcclusionBox,
  SensorActionSpec,
} from './sensorTypes';

const NON_OCCLUDING_LOTS = new Set([
  'sawah_timur',
  'empang',
  'prop_jpo_bridge',
  'pos_kurir',
  'pangkalan_ojek',
  'emperan_stasiun',
  'emperan_pasar',
  'atm_stasiun',
  'atm_alun',
  'atm_pasar',
]);

function rotateLocalXZ(lx: number, lz: number, rotY: number): { x: number; z: number } {
  if (Math.abs(rotY) <= 1e-5) return { x: lx, z: lz };
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  return {
    x: lx * c + lz * s,
    z: -lx * s + lz * c,
  };
}

function getInfillColliderMetrics(b: DestinationInfillBuilding) {
  const rotY = degToRad(b.rotDeg);
  const swapped = b.rotDeg === 90 || b.rotDeg === 270;
  const colHalfW = (swapped ? b.depth : b.width) / 2;
  const colHalfD = (swapped ? b.width : b.depth) / 2;
  const colHalfH = b.kind === 'gedung' ? (b.floors ?? 3) * 1.35 : b.kind === 'pabrik' ? 2.6 : 2.3;
  return { rotY, colHalfW, colHalfD, colHalfH };
}

function getStartShiftLockStatus(
  jobId: string,
  character: CharacterDoc,
  vehicles: VehicleDoc[],
  serverNowMs: number
): { locked: boolean; lockReason?: string } {
  if (character.activeWorkSession?.status === 'working') {
    return { locked: true, lockReason: 'Sedang menjalani shift aktif.' };
  }

  const maxShifts = balanceJson.antiFarming.maxShiftsPerGameDay ?? 4;
  const cooldownMs = (balanceJson.antiFarming.shiftCooldownSec ?? 45) * 1000;
  const dayDurationMs = Math.max(60_000, DEFAULT_GAME_CONFIG.dayDurationMs);
  const currentDayIdx = Math.floor(Math.max(0, serverNowMs - DEFAULT_GAME_CONFIG.epochMs) / dayDurationMs);

  if (character.shiftDayIndex === currentDayIdx && (character.shiftsToday ?? 0) >= maxShifts) {
    return {
      locked: true,
      lockReason: `Batas shift harian tercapai (${maxShifts}/${maxShifts} hari ini).`,
    };
  }

  const lastEnd = character.lastShiftEndedAtMs ?? 0;
  if (lastEnd > 0 && serverNowMs - lastEnd < cooldownMs) {
    const remSec = Math.ceil((cooldownMs - (serverNowMs - lastEnd)) / 1000);
    return { locked: true, lockReason: `Jeda antar shift: tunggu ${remSec} detik.` };
  }

  if (jobId === 'ojek_online') {
    const hasSimC = Boolean(character.simC?.active);
    const hasMotor = vehicles.some((v) => v.category === 'motor' && v.condition > 15);
    if (!hasSimC || !hasMotor) {
      return {
        locked: true,
        lockReason: !hasSimC
          ? 'Butuh SIM C aktif (urus di Samsat).'
          : 'Butuh Sepeda Motor layak jalan.',
      };
    }
  } else if (jobId === 'sopir_angkot') {
    const hasSimA = Boolean(character.simA?.active);
    const hasAngkot = vehicles.some((v) => v.modelId === 'mobil_angkot' && v.condition > 15);
    if (!hasSimA || !hasAngkot) {
      return {
        locked: true,
        lockReason: !hasSimA
          ? 'Butuh SIM A aktif (urus di Samsat).'
          : 'Butuh Kendaraan Angkot layak jalan.',
      };
    }
  }

  return { locked: false };
}

function buildJobQuickAction(
  jobId: string,
  titleLabel: string,
  applyLabel: string,
  character: CharacterDoc,
  vehicles: VehicleDoc[],
  serverNowMs: number
): SensorActionSpec {
  const isMyJob = character.currentJob?.jobId === jobId;
  if (!isMyJob) {
    return {
      actionId: `job_${jobId}`,
      target: { type: 'job_site', jobId, label: applyLabel },
      label: applyLabel,
      category: 'job_site',
    };
  }
  const lock = getStartShiftLockStatus(jobId, character, vehicles, serverNowMs);
  return {
    actionId: `job_${jobId}`,
    target: { type: 'job_site', jobId, label: titleLabel },
    label: titleLabel,
    category: 'job_site',
    priorityOffset: 25,
    locked: lock.locked,
    lockReason: lock.lockReason,
  };
}

/**
 * Membangun daftar kotak penghalang (dinding/badan bangunan) di dunia luar untuk uji LOS.
 */
export function buildExteriorOccluders(params: {
  zone: ZoneId;
  properties?: PropertyDoc[];
  constructions?: ConstructionDoc[];
  landPlots?: LandPlotDoc[];
}): OcclusionBox[] {
  const { zone, properties, constructions, landPlots } = params;
  const out: OcclusionBox[] = [];
  const plotList = landPlots && landPlots.length > 0 ? landPlots : INITIAL_LAND_PLOTS_DATA;
  const propList = properties && properties.length > 0 ? properties : INITIAL_PROPERTIES_DATA;

  if (zone === 'cicalengka') {
    for (const lot of LAYOUT_DATA.lots) {
      if (!lot.solid || lot.type === 'plot' || lot.type === 'rail_crossing' || NON_OCCLUDING_LOTS.has(lot.id)) {
        continue;
      }
      const pl = findLotPlacement(lot.id);
      if (!pl) continue;
      const off = rotateLocalXZ(pl.colliderOffset[0], pl.colliderOffset[2], pl.rotY);
      out.push({
        id: `occ_lot_${lot.id}`,
        x: pl.x + off.x,
        y: pl.colliderOffset[1],
        z: pl.z + off.z,
        halfW: Math.max(0.25, pl.colliderArgs[0] - 0.12),
        halfH: pl.colliderArgs[1],
        halfD: Math.max(0.25, pl.colliderArgs[2] - 0.12),
        rotY: pl.rotY,
      });
    }

    for (const p of propList) {
      if (((p.zone || 'cicalengka') as ZoneId) !== 'cicalengka') continue;
      const lotPl = findLotPlacement(p.id) ?? (p.builtFromPlotId ? findLotPlacement(p.builtFromPlotId) : null);
      const posX = lotPl?.x ?? p.position.x;
      const posZ = lotPl?.z ?? p.position.z;
      const rotY = lotPl?.rotY ?? p.rotationY ?? 0;
      const w = p.size?.width ?? 6;
      const d = p.size?.depth ?? 6;
      const wallH = p.type === 'lapak_pasar' ? 2.6 : p.type === 'apartemen' || p.type === 'ruko' ? 5.6 : 3.2;
      out.push({
        id: `occ_prop_${p.id}`,
        x: posX,
        y: wallH / 2,
        z: posZ,
        halfW: Math.max(0.3, w / 2 - 0.12),
        halfH: wallH / 2,
        halfD: Math.max(0.3, d / 2 - 0.12),
        rotY,
      });
    }

    for (const c of constructions || []) {
      if (c.status !== 'active' && c.status !== 'in_progress' && c.status !== 'completed_unclaimed') {
        continue;
      }
      const lp = plotList.find((pl) => pl.id === c.plotId);
      if (lp && ((lp.zone || 'cicalengka') as ZoneId) !== 'cicalengka') continue;
      const lotPl = findLotPlacement(c.plotId);
      if (!lotPl) continue;
      out.push({
        id: `occ_con_${c.id}`,
        x: lotPl.x,
        y: 1.6,
        z: lotPl.z,
        halfW: Math.max(0.5, lotPl.footprint.width / 2 - 0.45),
        halfH: 1.6,
        halfD: Math.max(0.5, lotPl.footprint.depth / 2 - 0.45),
        rotY: lotPl.rotY,
      });
    }
    return out;
  }

  // Zona tujuan: stasiun + landmark
  out.push({
    id: `occ_station_${zone}`,
    x: 0,
    y: 2.2,
    z: -45.3,
    halfW: 9.8,
    halfH: 2.2,
    halfD: 2.3,
  });

  const zoneRoadNet = getZoneRoadNetwork(zone);
  if (zoneRoadNet.spbu) {
    out.push({
      id: `occ_spbu_${zone}`,
      x: zoneRoadNet.spbu.x,
      y: 2.2,
      z: zoneRoadNet.spbu.z,
      halfW: 4.5,
      halfH: 2.2,
      halfD: 3.1,
    });
  }

  if (zone === 'rancaekek') {
    out.push(
      { id: 'occ_factory_rancaekek', x: FACTORY_RANCAEKEK_POS.x, y: 3.2, z: FACTORY_RANCAEKEK_POS.z - 1.0, halfW: 10.2, halfH: 3.2, halfD: 6.5 },
      { id: 'occ_gudang_ekspedisi_rancaekek', x: 67, y: 3.2, z: -12.0, halfW: 10.2, halfH: 3.2, halfD: 6.5 },
      { id: 'occ_ruko_dangdeur', x: -24, y: 3.0, z: -14, halfW: 5.3, halfH: 3.0, halfD: 3.4 },
      { id: 'occ_minimarket_rancaekek', x: -66, y: 2.4, z: -1, halfW: 5.0, halfH: 2.4, halfD: 3.4 },
      { id: 'occ_kecamatan_rancaekek', x: -24, y: 2.6, z: -1, halfW: 5.2, halfH: 2.6, halfD: 3.6 },
      { id: 'occ_masjid_rancaekek', x: 66, y: 3.2, z: 25, halfW: 4.3, halfH: 3.2, halfD: 4.3 },
      { id: 'occ_perumahan_kencana', x: -66, y: 3.0, z: 26, halfW: 5.3, halfH: 3.0, halfD: 3.4 },
      { id: 'occ_warung_kencana', x: 66, y: 3.0, z: 40, halfW: 5.3, halfH: 3.0, halfD: 3.4 },
      { id: 'occ_klinik_rancaekek', x: 23, y: 2.5, z: 26.6, halfW: 5.3, halfH: 2.5, halfD: 3.4 },
      { id: 'occ_bank_rancaekek', x: -66, y: 2.8, z: 69.7, halfW: 5.4, halfH: 2.8, halfD: 3.6 },
      { id: 'occ_bengkel_rancaekek', x: 66, y: 2.0, z: 70, halfW: 3.9, halfH: 2.0, halfD: 2.4 }
    );
  } else if (zone === 'bandung') {
    out.push(
      { id: 'occ_school_bandung', x: SCHOOL_BANDUNG_POS.x, y: 2.2, z: SCHOOL_BANDUNG_POS.z + 3.5, halfW: 7.2, halfH: 2.2, halfD: 2.4 },
      { id: 'occ_gedung_sate', x: 22, y: 3.4, z: -10, halfW: 9.2, halfH: 3.4, halfD: 4.8 },
      { id: 'occ_koridor_braga', x: -22, y: 3.0, z: -1, halfW: 5.3, halfH: 3.0, halfD: 3.4 },
      { id: 'occ_pvj_mall_bandung', x: 66, y: 3.8, z: -14, halfW: 6.8, halfH: 3.8, halfD: 3.8 },
      { id: 'occ_plaza_cibiru', x: 66, y: 2.4, z: 0, halfW: 5.0, halfH: 2.4, halfD: 3.4 },
      { id: 'occ_pasteur_mart', x: -66, y: 2.4, z: 0, halfW: 5.0, halfH: 2.4, halfD: 3.4 },
      { id: 'occ_pasar_kosambi_bandung', x: -66, y: 2.5, z: 25, halfW: 5.5, halfH: 2.5, halfD: 4.5 },
      { id: 'occ_masjid_raya_bandung', x: 66, y: 3.2, z: 25, halfW: 4.3, halfH: 3.2, halfD: 4.3 },
      { id: 'occ_balai_kota_bandung', x: 22, y: 2.6, z: 63, halfW: 5.2, halfH: 2.6, halfD: 3.6 },
      { id: 'occ_soekarno_hatta', x: -66, y: 3.0, z: 40, halfW: 5.3, halfH: 3.0, halfD: 3.4 },
      { id: 'occ_antapani_square', x: 66, y: 3.0, z: 40, halfW: 5.3, halfH: 3.0, halfD: 3.4 },
      { id: 'occ_kuliner_buah_batu', x: -24, y: 3.0, z: 78, halfW: 5.3, halfH: 3.0, halfD: 3.4 },
      { id: 'occ_klinik_bandung', x: 22, y: 2.5, z: 77.6, halfW: 5.3, halfH: 2.5, halfD: 3.4 },
      { id: 'occ_bank_bandung', x: -66, y: 2.8, z: 76.7, halfW: 5.4, halfH: 2.8, halfD: 3.6 },
      { id: 'occ_bengkel_bandung', x: 66, y: 2.0, z: 78, halfW: 3.9, halfH: 2.0, halfD: 2.4 }
    );
  } else if (zone === 'nagreg') {
    out.push(
      { id: 'occ_villa_nagreg_barat', x: -66, y: 2.6, z: -74, halfW: 3.8, halfH: 2.6, halfD: 3.6 },
      { id: 'occ_pondok_nagreg_barat', x: -24, y: 2.2, z: -74, halfW: 5.0, halfH: 2.2, halfD: 3.2 },
      { id: 'occ_penginapan_cikaledong', x: 24, y: 3.8, z: -74, halfW: 4.8, halfH: 3.8, halfD: 3.6 },
      { id: 'occ_kontrakan_nagreg_utara', x: 66, y: 2.2, z: -74, halfW: 3.8, halfH: 2.2, halfD: 3.2 },
      { id: 'occ_minimarket_nagreg', x: -66, y: 2.4, z: 0, halfW: 5.0, halfH: 2.4, halfD: 3.4 },
      { id: 'occ_masjid_nagreg', x: -28, y: 3.2, z: -10, halfW: 4.3, halfH: 3.2, halfD: 4.3 },
      { id: 'occ_pasar_wisata_nagreg', x: 28, y: 2.5, z: -10, halfW: 5.5, halfH: 2.5, halfD: 4.5 },
      { id: 'occ_warung_sate_nagreg', x: 66, y: 2.2, z: 1, halfW: 4.2, halfH: 2.2, halfD: 3.0 },
      { id: 'occ_pos_terpadu_nagreg', x: -66, y: 2.6, z: 41, halfW: 5.2, halfH: 2.6, halfD: 3.6 },
      { id: 'occ_rest_area_nagreg', x: -24, y: 2.4, z: 30, halfW: 4.3, halfH: 2.4, halfD: 3.3 },
      { id: 'occ_gardu_pandang_nagreg', x: 24, y: 3.0, z: 30, halfW: 5.3, halfH: 3.0, halfD: 3.4 },
      { id: 'occ_puskesmas_nagreg', x: -66, y: 2.5, z: 25.6, halfW: 5.3, halfH: 2.5, halfD: 3.4 },
      { id: 'occ_bengkel_nagreg', x: 66, y: 2.0, z: 26, halfW: 3.9, halfH: 2.0, halfD: 2.4 },
      { id: 'occ_kedai_kopi_nagreg', x: 66, y: 2.2, z: 41, halfW: 4.2, halfH: 2.2, halfD: 3.0 },
      { id: 'occ_kios_oleh_oleh_nagreg', x: -24, y: 3.0, z: 70, halfW: 5.3, halfH: 3.0, halfD: 3.4 },
      { id: 'occ_bank_nagreg', x: 24, y: 2.8, z: 69.7, halfW: 5.4, halfH: 2.8, halfD: 3.6 }
    );
  }

  const infillList = DESTINATION_INFILL_BUILDINGS[zone as DestinationZoneId] ?? [];
  for (const b of infillList) {
    const { rotY, colHalfW, colHalfD, colHalfH } = getInfillColliderMetrics(b);
    out.push({
      id: `occ_infill_${b.id}`,
      x: b.x,
      y: colHalfH,
      z: b.z,
      halfW: Math.max(0.3, colHalfW - 0.25),
      halfH: colHalfH,
      halfD: Math.max(0.3, colHalfD - 0.25),
      rotY,
    });
  }

  for (const p of propList) {
    if (((p.zone || 'cicalengka') as ZoneId) !== zone) continue;
    const w = p.size?.width ?? 6;
    const d = p.size?.depth ?? 6;
    const wallH = p.type === 'lapak_pasar' ? 2.6 : p.type === 'apartemen' || p.type === 'ruko' ? 5.6 : 3.2;
    out.push({
      id: `occ_prop_${p.id}`,
      x: p.position.x,
      y: wallH / 2,
      z: p.position.z,
      halfW: Math.max(0.3, w / 2 - 0.12),
      halfH: wallH / 2,
      halfD: Math.max(0.3, d / 2 - 0.12),
      rotY: p.rotationY ?? 0,
    });
  }

  for (const c of constructions || []) {
    if (c.status !== 'active' && c.status !== 'in_progress' && c.status !== 'completed_unclaimed') {
      continue;
    }
    const lp = plotList.find((pl) => pl.id === c.plotId);
    if (!lp || ((lp.zone || 'cicalengka') as ZoneId) !== zone) continue;
    out.push({
      id: `occ_con_${c.id}`,
      x: lp.position.x,
      y: 1.6,
      z: lp.position.z,
      halfW: Math.max(0.5, (lp.size?.width ?? 7) / 2 - 0.45),
      halfH: 1.6,
      halfD: Math.max(0.5, (lp.size?.depth ?? 7) / 2 - 0.45),
      rotY: lp.rotationY ?? 0,
    });
  }

  return out;
}

function getBuildingDoorMultiActions(
  b: InteriorBuildingDef,
  character: CharacterDoc,
  gameHour: number,
  vehicles: VehicleDoc[],
  serverNowMs: number
): SensorActionSpec[] {
  const access = checkBuildingAccess(b.id, character, gameHour);
  const actions: SensorActionSpec[] = [
    {
      actionId: `enter_${b.id}`,
      target: {
        type: 'building_enter',
        buildingId: b.id,
        label: `Masuk ${b.name}`,
      },
      label: `Masuk ${b.name}`,
      category: 'building_door',
      priorityOffset: 20,
      locked: !access.allowed,
      lockReason: access.reason,
    },
  ];

  switch (b.id) {
    case 'warung':
    case 'warung_sate_nagreg':
    case 'kedai_kopi_nagreg':
      actions.push({
        actionId: b.id === 'warung' ? 'warung_buy' : `warung_buy_${b.id}`,
        target: { type: 'warung', label: 'Beli Makanan & Minuman' },
        label:
          b.id === 'warung_sate_nagreg'
            ? 'Pesan Sate Maranggi & Makanan'
            : b.id === 'kedai_kopi_nagreg'
              ? 'Pesan Kopi Gunung & Camilan'
              : 'Beli Makanan & Minuman',
        category: 'service_counter',
        priorityOffset: 10,
      });
      break;
    case 'minimarket':
    case 'minimarket_rancaekek':
    case 'pasteur_mart':
    case 'minimarket_nagreg': {
      const shiftJobId =
        b.id === 'minimarket_nagreg'
          ? 'pemandu_wisata_nagreg'
          : b.id === 'minimarket_rancaekek'
            ? 'kasir_dangdeur'
            : b.id === 'pasteur_mart'
              ? 'barista_braga'
              : 'kasir_minimarket';
      const shiftTitle =
        b.id === 'minimarket_nagreg'
          ? 'Info Kerja Wisata Nagreg'
          : 'Mulai Shift Kasir';
      const shiftApplyLabel =
        b.id === 'minimarket_nagreg'
          ? 'Lowongan Wisata Nagreg'
          : 'Info Kerja Kasir';
      actions.push(
        buildJobQuickAction(
          shiftJobId,
          shiftTitle,
          shiftApplyLabel,
          character,
          vehicles,
          serverNowMs
        )
      );
      actions.push({
        actionId: b.id === 'minimarket' ? 'minimarket_shop' : `minimarket_shop_${b.id}`,
        target: { type: 'warung', label: 'Belanja Kebutuhan (Warung)' },
        label: 'Belanja Kebutuhan (Warung)',
        category: 'service_counter',
        priorityOffset: -10,
      });
      break;
    }
    case 'kontrakan_1':
    case 'kontrakan_2':
    case 'kontrakan_3':
    case 'kontrakan_4':
    case 'kontrakan_5': {
      const isHomeless = Boolean(character.homeless);
      const hasHome = Boolean(character.currentHomeId);
      const restFee = Number(
        (balanceJson.antiFarming as typeof balanceJson.antiFarming & { kontrakanRestFee?: number })
          .kontrakanRestFee ?? 5000
      );
      const bathFee = Number(balanceJson.antiFarming.publicBathFee ?? 1500);
      const restLabel = hasHome
        ? 'Istirahat di Kontrakan (Penghuni)'
        : `Istirahat Singgah Kontrakan (Rp ${restFee.toLocaleString('id-ID')})`;
      actions.push({
        actionId: 'kontrakan_rest',
        target: { type: 'kontrakan', label: restLabel },
        label: restLabel,
        category: 'sleep_bed',
        locked: isHomeless,
        lockReason: isHomeless
          ? 'Tidak ada kontrakan gratis untuk tunawisma. Sewa kos/kontrakan resmi atau istirahat di Penampungan.'
          : undefined,
      });
      actions.push({
        actionId: 'kontrakan_bath',
        target: { type: 'bath', label: `Mandi Kontrakan / MCK (Rp ${bathFee.toLocaleString('id-ID')})` },
        label: `Mandi Kontrakan / MCK (Rp ${bathFee.toLocaleString('id-ID')})`,
        category: 'service_counter',
      });
      break;
    }
    case 'penampungan': {
      const open = isShelterOpenAtHour(gameHour);
      const { openStartHour, openEndHour } = housingJson.homelessSettings.shelter;
      actions.push({
        actionId: 'shelter_sleep',
        target: { type: 'penampungan', label: 'Tidur di Penampungan' },
        label: 'Tidur di Penampungan',
        category: 'sleep_bed',
        locked: !open,
        lockReason: open
          ? undefined
          : `Buka pukul ${String(openStartHour).padStart(2, '0')}:00–${String(openEndHour).padStart(2, '0')}:00`,
      });
      break;
    }
    case 'bank':
    case 'bank_bandung':
    case 'bank_rancaekek':
    case 'bank_nagreg':
      actions.push({
        actionId: 'bank_teller',
        target: { type: 'bank', label: `Layanan Teller ${b.name}` },
        label: `Layanan Teller ${b.name}`,
        category: 'service_counter',
        priorityOffset: 5,
      });
      actions.push({
        actionId: 'bank_mortgage',
        target: {
          type: 'building_counter',
          buildingId: b.id,
          action: 'apply_mortgage',
          label: 'Ajukan KPR & Pinjaman',
        },
        label: 'Ajukan KPR & Pinjaman',
        category: 'service_counter',
        priorityOffset: -5,
      });
      break;
    case 'polsek':
      actions.push({
        actionId: 'polsek_law',
        target: { type: 'polsek', label: 'Layanan Polsek & Hukum' },
        label: character.currentJob?.jobId === 'polisi' ? 'Panel Patroli Polisi' : 'Layanan Polsek & Hukum',
        category: 'service_counter',
      });
      break;
    case 'stasiun':
    case 'loket_tiket':
    case 'station_rancaekek':
    case 'station_bandung':
    case 'station_nagreg':
      actions.push({
        actionId: 'station_ticket',
        target: { type: 'station', label: 'Beli Tiket & Naik Kereta' },
        label: 'Beli Tiket & Naik Kereta',
        category: 'service_counter',
      });
      break;
    case 'puskesmas':
    case 'klinik_swasta':
    case 'klinik_bandung':
    case 'klinik_rancaekek':
    case 'puskesmas_nagreg':
      actions.push({
        actionId: `clinic_${b.id}`,
        target: { type: 'clinic', clinicId: b.id, label: `Berobat di ${b.name}` },
        label: `Berobat di ${b.name}`,
        category: 'service_counter',
      });
      break;
    case 'sekolah':
      actions.push({
        actionId: 'school_courses',
        target: { type: 'school', label: 'Kursus Keterampilan' },
        label: 'Kursus Keterampilan',
        category: 'service_counter',
      });
      break;
    case 'school_bandung':
      actions.push(
        buildJobQuickAction(
          'guru_honorer',
          'Mulai Shift Guru Honorer',
          'Info Kerja Guru Honorer',
          character,
          vehicles,
          serverNowMs
        )
      );
      actions.push({
        actionId: 'school_bandung_course',
        target: { type: 'school', label: 'Info Kursus & Sekolah' },
        label: 'Info Kursus & Sekolah',
        category: 'service_counter',
        priorityOffset: -10,
      });
      break;
    case 'toko_mebel':
      actions.push({
        actionId: 'toko_mebel_shop',
        target: { type: 'toko_mebel', label: 'Belanja Furnitur Rumah' },
        label: 'Belanja Furnitur Rumah',
        category: 'service_counter',
      });
      break;
    case 'kantor_desa':
      actions.push({
        actionId: 'kantor_desa_biz',
        target: { type: 'kantor_desa', label: 'Izin Usaha & Layanan Desa' },
        label: 'Izin Usaha & Layanan Desa',
        category: 'service_counter',
      });
      break;
    case 'pasar_grosir':
      actions.push({
        actionId: 'pasar_grosir_buy',
        target: { type: 'pasar_grosir', label: 'Belanja Stok Grosir' },
        label: 'Belanja Stok Grosir',
        category: 'service_counter',
      });
      break;
    case 'balai_lelang':
      actions.push({
        actionId: 'balai_lelang_open',
        target: { type: 'balai_lelang', label: 'Buka Balai Lelang' },
        label: 'Buka Balai Lelang',
        category: 'service_counter',
      });
      break;
    case 'kantor_agen':
      actions.push({
        actionId: 'agen_office',
        target: { type: 'agent_office', label: 'Layanan Agen Properti' },
        label: 'Layanan Agen Properti',
        category: 'service_counter',
      });
      actions.push(
        buildJobQuickAction(
          'agen_properti',
          'Mulai Shift Agen Properti',
          'Info Kerja Agen Properti',
          character,
          vehicles,
          serverNowMs
        )
      );
      break;
    case 'dealer_motor_baru':
    case 'lapak_motor_bekas':
    case 'showroom_mobil_baru':
    case 'showroom_mobil_bekas':
      actions.push({
        actionId: `dealer_${b.id}`,
        target: { type: 'dealer', dealerId: b.id, label: `Lihat Katalog ${b.name}` },
        label: `Lihat Katalog ${b.name}`,
        category: 'service_counter',
      });
      break;
    case 'bengkel_umum':
    case 'bengkel_bandung':
    case 'bengkel_rancaekek':
      actions.push({
        actionId: `bengkel_service_${b.id}`,
        target: { type: 'workshop', label: 'Servis & Modifikasi Kendaraan' },
        label: 'Servis & Modifikasi Kendaraan',
        category: 'service_counter',
      });
      break;
    case 'bengkel_nagreg':
      actions.push({
        actionId: 'bengkel_service_nagreg',
        target: { type: 'workshop', label: 'Servis & Modifikasi Kendaraan' },
        label: 'Servis & Modifikasi Kendaraan',
        category: 'service_counter',
        priorityOffset: 5,
      });
      actions.push(
        buildJobQuickAction(
          'mekanik_nagreg',
          'Mulai Shift Mekanik Nagreg',
          'Info Kerja Mekanik Nagreg',
          character,
          vehicles,
          serverNowMs
        )
      );
      break;
    case 'bath_mck':
      actions.push({
        actionId: 'bath_mck_wash',
        target: { type: 'bath', label: 'Mandi di MCK Umum' },
        label: 'Mandi di MCK Umum',
        category: 'service_counter',
      });
      break;
    case 'masjid_reserved':
      actions.push({
        actionId: 'masjid_pray',
        target: {
          type: 'building_counter',
          buildingId: 'masjid_reserved',
          action: 'masjid_pray',
          label: 'Wudhu & Ibadah Masjid',
        },
        label: 'Wudhu & Ibadah Masjid',
        category: 'service_counter',
      });
      break;
    case 'pabrik_reserved':
    case 'factory_rancaekek':
      actions.push(
        buildJobQuickAction(
          'buruh_pabrik',
          'Mulai Shift Buruh Pabrik',
          'Info Kerja Buruh Pabrik',
          character,
          vehicles,
          serverNowMs
        )
      );
      break;
    case 'gudang_ekspedisi_rancaekek':
      actions.push(
        buildJobQuickAction(
          'operator_gudang_rancaekek',
          'Mulai Shift Operator Gudang',
          'Info Kerja Operator Gudang',
          character,
          vehicles,
          serverNowMs
        )
      );
      break;
    case 'pasar':
      actions.push(
        buildJobQuickAction(
          'pedagang_pasar',
          'Mulai Shift Pedagang Pasar',
          'Info Kerja Pedagang Pasar',
          character,
          vehicles,
          serverNowMs
        )
      );
      break;
    case 'gedung_sate':
      actions.push(
        buildJobQuickAction(
          'staf_gedung_sate',
          'Mulai Shift Staf Gedung Sate',
          'Info Kerja Staf Gedung Sate',
          character,
          vehicles,
          serverNowMs
        )
      );
      break;
    case 'koridor_braga':
      actions.push({
        actionId: 'braga_cafe_buy',
        target: { type: 'warung', label: 'Beli Kopi & Camilan Braga' },
        label: 'Beli Kopi & Camilan Braga',
        category: 'service_counter',
        priorityOffset: 5,
      });
      actions.push(
        buildJobQuickAction(
          'barista_braga',
          'Mulai Shift Barista Braga',
          'Info Kerja Barista Braga',
          character,
          vehicles,
          serverNowMs
        )
      );
      break;
    case 'plaza_cibiru':
    case 'antapani_square':
      actions.push({
        actionId: `warung_${b.id}`,
        target: { type: 'warung', label: `Belanja Kuliner (${b.name})` },
        label: `Belanja Kuliner (${b.name})`,
        category: 'service_counter',
        priorityOffset: 5,
      });
      if (b.id === 'antapani_square') {
        actions.push({
          actionId: 'mebel_antapani',
          target: { type: 'toko_mebel', label: 'Galeri Furnitur Antapani' },
          label: 'Belanja Furnitur Rumah',
          category: 'service_counter',
        });
      }
      actions.push({
        actionId: `jobs_${b.id}`,
        target: { type: 'job_site', jobId: 'barista_braga', label: 'Lowongan Kerja Bandung' },
        label: 'Lowongan Kerja Bandung',
        category: 'job_site',
      });
      break;
    case 'pvj_mall_bandung':
      actions.push({
        actionId: 'pvj_mebel',
        target: { type: 'toko_mebel', label: 'Galeri Furnitur PVJ Bandung' },
        label: 'Belanja Furnitur Rumah',
        category: 'service_counter',
        priorityOffset: 5,
      });
      actions.push({
        actionId: 'pvj_lelang',
        target: { type: 'balai_lelang', label: 'Lelang Properti & Aset PVJ' },
        label: 'Buka Balai Lelang',
        category: 'service_counter',
      });
      break;
    case 'pasar_kosambi_bandung':
      actions.push({
        actionId: 'grosir_kosambi',
        target: { type: 'pasar_grosir', label: 'Belanja Stok Grosir Kosambi' },
        label: 'Belanja Stok Grosir',
        category: 'service_counter',
        priorityOffset: 5,
      });
      break;
    case 'pasar_wisata_nagreg':
      actions.push({
        actionId: 'grosir_nagreg',
        target: { type: 'pasar_grosir', label: 'Belanja Stok Grosir Nagreg' },
        label: 'Belanja Stok Grosir',
        category: 'service_counter',
        priorityOffset: 5,
      });
      actions.push({
        actionId: 'mebel_pasar_nagreg',
        target: { type: 'toko_mebel', label: 'Gerai Perabot & Mebel Nagreg' },
        label: 'Belanja Furnitur Rumah',
        category: 'service_counter',
      });
      break;
    case 'kecamatan_rancaekek':
    case 'balai_kota_bandung':
    case 'pos_terpadu_nagreg': {
      const shelterOpen = isShelterOpenAtHour(gameHour);
      const { openStartHour, openEndHour } = housingJson.homelessSettings.shelter;
      actions.push({
        actionId: `biz_office_${b.id}`,
        target: { type: 'kantor_desa', label: `Izin Usaha & Layanan (${b.name})` },
        label: 'Izin Usaha & Layanan Warga',
        category: 'service_counter',
        priorityOffset: 10,
      });
      actions.push({
        actionId: `agent_${b.id}`,
        target: { type: 'agent_office', label: 'Layanan Agen Properti & Renovasi' },
        label: 'Layanan Agen Properti',
        category: 'service_counter',
      });
      actions.push({
        actionId: `lelang_${b.id}`,
        target: { type: 'balai_lelang', label: 'Balai Lelang Aset Kota' },
        label: 'Buka Balai Lelang',
        category: 'service_counter',
      });
      actions.push({
        actionId: `shelter_${b.id}`,
        target: { type: 'penampungan', label: `Pos Singgah Malam (${b.name})` },
        label: 'Tidur di Pos Penampungan',
        category: 'sleep_bed',
        locked: !shelterOpen,
        lockReason: shelterOpen
          ? undefined
          : `Buka pukul ${String(openStartHour).padStart(2, '0')}:00–${String(openEndHour).padStart(2, '0')}:00`,
      });
      break;
    }
    case 'soekarno_hatta':
    case 'perumahan_kencana':
      actions.push({
        actionId: `biz_office_${b.id}`,
        target: { type: 'kantor_desa', label: `Layanan Izin Usaha (${b.name})` },
        label: `Layanan Izin Usaha (${b.name})`,
        category: 'service_counter',
      });
      actions.push({
        actionId: `agent_${b.id}`,
        target: { type: 'agent_office', label: 'Layanan Agen Properti' },
        label: 'Layanan Agen Properti',
        category: 'service_counter',
      });
      break;
    case 'masjid_raya_bandung':
    case 'masjid_rancaekek':
    case 'masjid_nagreg': {
      const shelterOpen = isShelterOpenAtHour(gameHour);
      const { openStartHour, openEndHour } = housingJson.homelessSettings.shelter;
      actions.push({
        actionId: `masjid_pray_${b.id}`,
        target: {
          type: 'building_counter',
          buildingId: b.id,
          action: 'masjid_pray',
          label: `Wudhu & Ibadah (${b.name})`,
        },
        label: 'Wudhu & Ibadah Masjid',
        category: 'service_counter',
        priorityOffset: 8,
      });
      actions.push({
        actionId: `bath_${b.id}`,
        target: { type: 'bath', label: `Mandi & Bersih Diri (${b.name})` },
        label: 'Mandi di MCK Umum',
        category: 'service_counter',
        priorityOffset: 5,
      });
      if (b.id === 'masjid_raya_bandung' || b.id === 'masjid_nagreg') {
        actions.push({
          actionId: `shelter_${b.id}`,
          target: {
            type: 'penampungan',
            label: b.id === 'masjid_nagreg' ? 'Serambi Singgah Masjid Nagreg' : 'Serambi Singgah Malam Bandung',
          },
          label: 'Istirahat Serambi Malam',
          category: 'sleep_bed',
          locked: !shelterOpen,
          lockReason: shelterOpen
            ? undefined
            : `Buka pukul ${String(openStartHour).padStart(2, '0')}:00–${String(openEndHour).padStart(2, '0')}:00`,
        });
      }
      break;
    }
    case 'kuliner_buah_batu':
    case 'warung_kencana':
      actions.push({
        actionId: `warung_${b.id}`,
        target: { type: 'warung', label: `Beli Makanan & Minuman (${b.name})` },
        label: `Beli Makanan & Minuman (${b.name})`,
        category: 'service_counter',
        priorityOffset: 10,
      });
      break;
    case 'rest_area_nagreg':
      actions.push({
        actionId: 'warung_rest_area_nagreg',
        target: { type: 'warung', label: 'Beli Makanan & Kopi Rest Area' },
        label: 'Beli Makanan & Kopi Rest Area',
        category: 'service_counter',
        priorityOffset: 10,
      });
      actions.push({
        actionId: 'bath_rest_area_nagreg',
        target: { type: 'bath', label: 'Mandi di MCK Rest Area Nagreg' },
        label: 'Mandi di MCK Umum',
        category: 'service_counter',
      });
      break;
    case 'ruko_dangdeur':
      actions.push(
        buildJobQuickAction(
          'kasir_dangdeur',
          'Mulai Shift Kasir Dangdeur',
          'Info Kerja Kasir Dangdeur',
          character,
          vehicles,
          serverNowMs
        )
      );
      actions.push({
        actionId: 'dangdeur_shop',
        target: { type: 'warung', label: 'Belanja Kebutuhan Ruko Dangdeur' },
        label: 'Belanja Kebutuhan Ruko Dangdeur',
        category: 'service_counter',
        priorityOffset: -5,
      });
      actions.push({
        actionId: 'dangdeur_grosir',
        target: { type: 'pasar_grosir', label: 'Stok Grosir Dangdeur' },
        label: 'Belanja Stok Grosir',
        category: 'service_counter',
      });
      actions.push({
        actionId: 'dangdeur_mebel',
        target: { type: 'toko_mebel', label: 'Gerai Furnitur Ruko Dangdeur' },
        label: 'Belanja Furnitur Rumah',
        category: 'service_counter',
      });
      break;
    case 'kios_oleh_oleh_nagreg':
      actions.push(
        buildJobQuickAction(
          'pemandu_wisata_nagreg',
          'Mulai Shift Pemandu Wisata Nagreg',
          'Info Kerja Pemandu Wisata Nagreg',
          character,
          vehicles,
          serverNowMs
        )
      );
      actions.push({
        actionId: 'kios_nagreg_shop',
        target: { type: 'warung', label: 'Beli Kopi & Oleh-Oleh Nagreg' },
        label: 'Beli Kopi & Oleh-Oleh Nagreg',
        category: 'service_counter',
        priorityOffset: -5,
      });
      actions.push({
        actionId: 'kios_nagreg_mebel',
        target: { type: 'toko_mebel', label: 'Kerajinan & Mebel Kayu Nagreg' },
        label: 'Belanja Furnitur Rumah',
        category: 'service_counter',
      });
      break;
    case 'gardu_pandang_nagreg':
      actions.push(
        buildJobQuickAction(
          'pemandu_wisata_nagreg',
          'Mulai Shift Pemandu Wisata Nagreg',
          'Info Kerja Wisata Nagreg',
          character,
          vehicles,
          serverNowMs
        )
      );
      actions.push({
        actionId: 'gardu_nagreg_biz',
        target: { type: 'kantor_desa', label: 'Izin Usaha Kawasan Wisata' },
        label: 'Izin Usaha & Layanan Kota',
        category: 'service_counter',
      });
      actions.push({
        actionId: 'gardu_nagreg_agent',
        target: { type: 'agent_office', label: 'Agen Villa & Properti Nagreg' },
        label: 'Layanan Agen Properti',
        category: 'service_counter',
      });
      break;
  }

  return actions;
}

/**
 * Membangun seluruh sensor statis + properti + kavling untuk dunia luar pada zona aktif.
 */
export function buildExteriorSensors(params: {
  character: CharacterDoc;
  zone: ZoneId;
  gameHour: number;
  serverNowMs: number;
  properties?: PropertyDoc[];
  businesses?: BusinessDoc[];
  landPlots?: LandPlotDoc[];
  constructions?: ConstructionDoc[];
  vehicles?: VehicleDoc[];
}): InteractionSensor[] {
  const {
    character,
    zone,
    gameHour,
    serverNowMs,
    properties,
    businesses,
    landPlots,
    constructions,
    vehicles = [],
  } = params;

  const sensors: InteractionSensor[] = [];
  const isJailed = Boolean(character.sentence?.active);

  if (isJailed && zone === 'cicalengka') {
    sensors.push({
      id: 'jail_emergency_polsek',
      objectName: 'Sel Tahanan Polsek',
      geometry: {
        kind: 'circle',
        x: POLSEK_POS.jailCenter.x,
        y: 1.0,
        z: POLSEK_POS.jailCenter.z,
        radius: 5.0,
        halfH: 1.5,
      },
      requireLineOfSight: false,
      actions: [
        {
          actionId: 'polsek_jail',
          target: { type: 'polsek', label: 'Status Tahanan · Kerja & Jaminan' },
          label: 'Status Tahanan · Kerja & Jaminan',
          category: 'emergency',
        },
      ],
    });
    return sensors;
  }

  // 1. Pintu Bangunan Publik Berinterior
  for (const b of ENTERABLE_BUILDINGS) {
    if (b.zone !== zone) continue;
    const lotPl = zone === 'cicalengka' ? findLotPlacement(b.locationId) : null;
    sensors.push({
      id: `door:${b.id}`,
      ownerId: b.locationId,
      objectName: b.name,
      geometry: {
        kind: 'box',
        x: b.entrance.x,
        y: 1.0,
        z: b.entrance.z,
        halfW: 1.05,
        halfH: 1.15,
        halfD: 0.9,
        rotY: lotPl?.rotY ?? 0,
      },
      focusPoint: { x: b.entrance.x, y: 1.0, z: b.entrance.z },
      actions: getBuildingDoorMultiActions(b, character, gameHour, vehicles, serverNowMs),
    });
  }

  if (zone === 'cicalengka') {
    // 2. 3 Bilik ATM
    for (const atm of LAYOUT_DATA.anchors.atms) {
      const hasAccount = Boolean(character.bankAccount);
      sensors.push({
        id: `atm:${atm.id}`,
        objectName: atm.label,
        geometry: {
          kind: 'box',
          x: atm.x,
          y: 1.0,
          z: atm.z,
          halfW: 0.95,
          halfH: 1.15,
          halfD: 0.85,
          rotY: degToRad(atm.rotDeg),
        },
        actions: [
          {
            actionId: `atm_${atm.id}`,
            target: { type: 'atm', atmId: atm.id, label: atm.label },
            label: `${atm.label} (Setor / Tarik / Transfer)`,
            category: 'atm',
            locked: !hasAccount,
            lockReason: hasAccount ? undefined : 'Buka rekening terlebih dahulu di Bank Priangan.',
          },
        ],
      });
    }

    // 3. Loket Samsat & Ujian SIM (-24.2, 8.6)
    sensors.push({
      id: 'kiosk:samsat_sim',
      objectName: 'Loket Samsat & Ujian SIM',
      geometry: {
        kind: 'box',
        x: -24.2,
        y: 1.0,
        z: 8.6,
        halfW: 1.6,
        halfH: 1.15,
        halfD: 1.2,
        rotY: Math.PI / 2,
      },
      actions: [
        {
          actionId: 'samsat_sim',
          target: { type: 'samsat_sim', label: 'Loket Samsat · Pajak STNK & Ujian SIM' },
          label: 'Loket Samsat · Pajak STNK & Ujian SIM',
          category: 'service_counter',
        },
      ],
    });

    // 4. SPBU & Stasiun Cas EV Cicalengka
    const spbuPl = findLotPlacement('spbu_cicalengka');
    const spbuX = spbuPl?.door.x ?? -70;
    const spbuZ = spbuPl?.door.z ?? -14;
    sensors.push({
      id: 'ext:spbu_cicalengka',
      ownerId: 'spbu_cicalengka',
      objectName: 'SPBU & Cas EV Cicalengka',
      geometry: {
        kind: 'box',
        x: spbuX,
        y: 1.1,
        z: spbuZ,
        halfW: 3.4,
        halfH: 1.35,
        halfD: 2.8,
        rotY: spbuPl?.rotY ?? 0,
      },
      actions: [
        {
          actionId: 'spbu',
          target: { type: 'spbu', label: 'SPBU & Stasiun Cas EV Cicalengka' },
          label: 'Isi BBM / Cas EV (SPBU)',
          category: 'service_counter',
        },
      ],
    });

    // 5. Pos Kurir Cicalengka
    const kurirPl = findLotPlacement('pos_kurir');
    sensors.push({
      id: 'ext:pos_kurir',
      objectName: 'Pos Kurir Cicalengka',
      geometry: {
        kind: 'box',
        x: kurirPl?.x ?? COURIER_POS.x,
        y: 1.0,
        z: kurirPl?.z ?? COURIER_POS.z,
        halfW: 1.75,
        halfH: 1.15,
        halfD: 1.5,
        rotY: kurirPl?.rotY ?? 0,
      },
      actions: [
        buildJobQuickAction(
          'kurir',
          'Mulai Shift Kurir',
          'Info Kerja Kurir',
          character,
          vehicles,
          serverNowMs
        ),
      ],
    });

    // 6. Pangkalan CikOjek Stasiun (8, -40)
    const ojekPl = findLotPlacement('pangkalan_ojek');
    const ojekX = ojekPl?.door.x ?? 8;
    const ojekZ = ojekPl?.door.z ?? -40;
    sensors.push({
      id: 'ext:pangkalan_ojek',
      objectName: 'Pangkalan CikOjek Stasiun',
      geometry: {
        kind: 'circle',
        x: ojekX,
        y: 1.0,
        z: ojekZ,
        radius: 1.35,
        halfH: 1.15,
      },
      actions: [
        buildJobQuickAction(
          'ojek_online',
          'Mulai Shift CikOjek',
          'Pangkalan CikOjek',
          character,
          vehicles,
          serverNowMs
        ),
      ],
    });

    // 6b. 4 Titik Pangkalan Ojek NPC (Pesan antar warga & jemputan aktif)
    const pangkalans = getTrafficConfig().ojek?.pangkalans ?? [];
    for (const pkl of pangkalans) {
      sensors.push({
        id: `ojek_pangkalan:${pkl.id}`,
        objectName: pkl.label,
        geometry: {
          kind: 'circle',
          x: pkl.spotX,
          y: 1.0,
          z: pkl.spotZ,
          radius: 1.75,
          halfH: 1.25,
        },
        requireLineOfSight: false,
        actions: [
          {
            actionId: `ojek_order_${pkl.id}`,
            target: {
              type: 'ojek_pangkalan',
              pangkalanId: pkl.id,
              label: `Pesan Ojek (${pkl.label})`,
            },
            label: `Pesan Ojek (${pkl.label})`,
            category: 'service_counter',
            priorityOffset: 15,
            locked: Boolean(character.activeOjekRide),
            lockReason: character.activeOjekRide
              ? 'Sudah ada pesanan ojek aktif saat ini.'
              : undefined,
          },
        ],
      });
    }

    if (character.activeOjekRide?.status === 'approaching') {
      const ride = character.activeOjekRide;
      sensors.push({
        id: `ojek_board:${ride.rideId}`,
        objectName: `Ojek ${ride.driverName} (${ride.plateNumber})`,
        geometry: {
          kind: 'circle',
          x: ride.pickup.x,
          y: 1.0,
          z: ride.pickup.z,
          radius: 3.8,
          halfH: 1.4,
        },
        requireLineOfSight: false,
        actions: [
          {
            actionId: `ojek_board_${ride.rideId}`,
            target: {
              type: 'ojek_board',
              rideId: ride.rideId,
              label: `Naik Ojek (${ride.driverName})`,
            },
            label: `Naik Ojek · ${ride.driverName}`,
            category: 'vehicle_board',
            priorityOffset: 35,
          },
        ],
      });
    }

    // 7. Terminal Halte Angkot Stasiun (4, -44.2)
    sensors.push({
      id: 'ext:terminal_angkot',
      objectName: 'Terminal Halte Angkot',
      geometry: {
        kind: 'box',
        x: 4,
        y: 1.0,
        z: -44.2,
        halfW: 1.9,
        halfH: 1.15,
        halfD: 1.15,
      },
      actions: [
        buildJobQuickAction(
          'sopir_angkot',
          'Mulai Trayek Angkot',
          'Terminal Halte Angkot',
          character,
          vehicles,
          serverNowMs
        ),
      ],
    });

    // 8. Titik Tidur Darurat Emperan
    for (const emp of EMPERAN_SPOTS) {
      const empPl = findLotPlacement(emp.id);
      sensors.push({
        id: `emperan:${emp.id}`,
        objectName: emp.label,
        geometry: {
          kind: 'box',
          x: empPl?.x ?? emp.x,
          y: 1.0,
          z: empPl?.z ?? emp.z,
          halfW: 2.2,
          halfH: 1.15,
          halfD: 1.4,
          rotY: empPl?.rotY ?? 0,
        },
        actions: [
          {
            actionId: `emperan_${emp.id}`,
            target: { type: 'emperan', spotId: emp.id, label: `Tidur di ${emp.label}` },
            label: `Tidur di ${emp.label}`,
            category: 'sleep_bed',
          },
        ],
      });
    }

  } else {
    const destNet = getZoneRoadNetwork(zone);
    if (destNet.spbu) {
      sensors.push({
        id: `ext:${destNet.spbu.id}`,
        ownerId: destNet.spbu.id,
        objectName: destNet.spbu.label,
        geometry: {
          kind: 'box',
          x: destNet.spbu.doorX,
          y: 1.1,
          z: destNet.spbu.doorZ,
          halfW: 3.4,
          halfH: 1.35,
          halfD: 2.8,
          rotY: Math.PI,
        },
        actions: [
          {
            actionId: 'spbu',
            target: { type: 'spbu', label: destNet.spbu.label },
            label: 'Isi BBM / Cas EV (SPBU)',
            category: 'service_counter',
          },
        ],
      });
    }

    const empId = `emperan_${zone}`;
    const empLabel =
      zone === 'bandung'
        ? 'Bangku Emperan Stasiun Bandung'
        : zone === 'rancaekek'
          ? 'Bangku Emperan Stasiun Rancaekek'
          : 'Bangku Emperan Stasiun Nagreg';
    sensors.push({
      id: `emperan:${empId}`,
      objectName: empLabel,
      geometry: {
        kind: 'box',
        x: -12,
        y: 1.0,
        z: -43,
        halfW: 2.2,
        halfH: 1.15,
        halfD: 1.4,
      },
      actions: [
        {
          actionId: empId,
          target: { type: 'emperan', spotId: empId, label: `Tidur di ${empLabel}` },
          label: `Tidur di ${empLabel}`,
          category: 'sleep_bed',
        },
      ],
    });

    if (zone === 'rancaekek') {
      sensors.push({
        id: 'ext:pasar_dangdeur_rancaekek',
        ownerId: 'pasar_dangdeur_rancaekek',
        objectName: 'Pasar Dangdeur Rancaekek',
        geometry: {
          kind: 'box',
          x: -97,
          y: 1.1,
          z: 8,
          halfW: 2.2,
          halfH: 1.3,
          halfD: 2.6,
          rotY: Math.PI / 2,
        },
        actions: [
          {
            actionId: 'grosir_dangdeur_pasar',
            target: { type: 'pasar_grosir', label: 'Belanja Stok Grosir Dangdeur' },
            label: 'Belanja Stok Grosir',
            category: 'service_counter',
            priorityOffset: 10,
          },
          {
            actionId: 'mebel_dangdeur_pasar',
            target: { type: 'toko_mebel', label: 'Gerai Perabot Pasar Dangdeur' },
            label: 'Belanja Furnitur Rumah',
            category: 'service_counter',
          },
        ],
      });
    }

    const hasAccount = Boolean(character.bankAccount);
    const cityAtm =
      zone === 'bandung'
        ? { id: 'atm_bandung', label: 'ATM Bank Priangan Bandung', x: -61.75, z: 82 }
        : zone === 'rancaekek'
          ? { id: 'atm_rancaekek', label: 'ATM Bank Priangan Rancaekek', x: -61.75, z: 75 }
          : { id: 'atm_nagreg', label: 'ATM Bank Priangan Nagreg', x: 28.25, z: 75 };
    sensors.push({
      id: `atm:${cityAtm.id}`,
      objectName: cityAtm.label,
      geometry: { kind: 'box', x: cityAtm.x, y: 1.0, z: cityAtm.z, halfW: 0.95, halfH: 1.15, halfD: 0.85 },
      actions: [
        {
          actionId: `atm_${cityAtm.id}`,
          target: { type: 'atm', atmId: cityAtm.id, label: cityAtm.label },
          label: `${cityAtm.label} (Setor / Tarik / Transfer)`,
          category: 'atm',
          locked: !hasAccount,
          lockReason: hasAccount ? undefined : 'Buka rekening terlebih dahulu di Bank Priangan.',
        },
      ],
    });

    if (zone === 'rancaekek') {
      sensors.push(
        {
          id: 'zone_npc:mandor_pabrik',
          objectName: 'Mandor Pabrik Rancaekek',
          geometry: { kind: 'circle', x: 14, y: 1.0, z: -9, radius: 0.9, halfH: 1.15 },
          actions: [
            buildJobQuickAction(
              'buruh_pabrik',
              'Lapor Shift ke Mandor Pabrik',
              'Info Kerja ke Mandor Pabrik',
              character,
              vehicles,
              serverNowMs
            ),
          ],
        },
        {
          id: 'zone_npc:koordinator_gudang',
          objectName: 'Koordinator Gudang Ekspedisi',
          geometry: { kind: 'circle', x: 63, y: 1.0, z: -2.2, radius: 1.0, halfH: 1.15 },
          actions: [
            buildJobQuickAction(
              'operator_gudang_rancaekek',
              'Mulai Shift Operator Gudang',
              'Info Kerja Operator Gudang',
              character,
              vehicles,
              serverNowMs
            ),
          ],
        }
      );
    } else if (zone === 'bandung') {
      sensors.push(
        {
          id: 'zone_npc:kepala_sekolah',
          objectName: 'Kepala Sekolah SDN Harapan',
          geometry: { kind: 'circle', x: -14, y: 1.0, z: -8, radius: 0.9, halfH: 1.15 },
          actions: [
            buildJobQuickAction(
              'guru_honorer',
              'Lapor Mengajar ke Kepala Sekolah',
              'Info Kerja Guru Honorer',
              character,
              vehicles,
              serverNowMs
            ),
            {
              actionId: 'kepsek_kursus',
              target: { type: 'school', label: 'Info Kursus & Sertifikasi' },
              label: 'Info Kursus & Sertifikasi',
              category: 'npc',
            },
          ],
        },
        {
          id: 'zone_npc:staf_gedung_sate',
          objectName: 'Resepsionis Gedung Sate',
          geometry: { kind: 'circle', x: 18, y: 1.0, z: -6.5, radius: 1.0, halfH: 1.15 },
          actions: [
            buildJobQuickAction(
              'staf_gedung_sate',
              'Mulai Shift Staf Gedung Sate',
              'Info Kerja Staf Gedung Sate',
              character,
              vehicles,
              serverNowMs
            ),
          ],
        }
      );
    } else if (zone === 'nagreg') {
      sensors.push({
        id: 'zone_npc:penjaga_gazebo',
        objectName: 'Penjaga Gazebo Nagreg',
        geometry: { kind: 'circle', x: 0, y: 1.0, z: -5.2, radius: 1.4, halfH: 1.15 },
        actions: [
          {
            actionId: 'sapa_penjaga_nagreg',
            target: {
              type: 'npc',
              npcId: 'npc_penjaga_gazebo',
              name: 'Penjaga Gazebo Nagreg',
              role: 'penjaga',
              label: 'Sapa Penjaga Gazebo',
            },
            label: 'Sapa Penjaga Gazebo',
            category: 'npc',
            uiOverride: {
              intent: 'zone_npc_greet',
              npcName: 'Penjaga Gazebo Nagreg',
              message:
                'Penjaga Gazebo: "Wilujeng sumping di Puncak Nagreg! Udara pegunungan di sini sejuk dan menyegarkan pikiran."',
            },
          },
          buildJobQuickAction(
            'pemandu_wisata_nagreg',
            'Mulai Shift Pemandu Wisata Nagreg',
            'Info Kerja Pemandu Wisata Nagreg',
            character,
            vehicles,
            serverNowMs
          ),
        ],
      });

      const nagregVillas = [
        {
          id: 'villa_nagreg_barat',
          title: 'Villa Pegunungan Barat',
          npcName: 'Pengurus Villa Barat',
          greeting: 'Pengurus Villa Barat: "Villa keluarga menghadap rel dan lembah Nagreg. Silakan cek hunian sewa di direktori properti!"',
          x: -66,
          z: -74,
          halfD: 3.8,
          halfW: 3.8,
        },
        {
          id: 'pondok_nagreg_barat',
          title: 'Pondok Wisata Barat',
          npcName: 'Penjaga Pondok Barat',
          greeting: 'Penjaga Pondok: "Kamar pondok sejuk ber-AC untuk wisatawan dan pekerja jalur Nagreg!"',
          x: -24,
          z: -74,
          halfD: 3.4,
          halfW: 4.8,
        },
        {
          id: 'penginapan_cikaledong',
          title: 'Penginapan Cikaledong',
          npcName: 'Resepsionis Cikaledong',
          greeting: 'Resepsionis Cikaledong: "Selamat datang di Resort Pegunungan Cikaledong! Pemandangan lembah terbaik ada di selatan jalan."',
          x: 24,
          z: -74,
          halfD: 3.8,
          halfW: 4.8,
        },
        {
          id: 'kontrakan_nagreg_utara',
          title: 'Kontrakan Bukit Utara',
          npcName: 'Pemilik Kontrakan Utara',
          greeting: 'Pemilik Kontrakan: "Sedang cari tempat tinggal di Nagreg? Lihat daftar rumah & kos tersedia di Direktori Hunian."',
          x: 66,
          z: -74,
          halfD: 3.4,
          halfW: 3.8,
        },
      ];
      for (const villa of nagregVillas) {
        const frontZ = villa.z + villa.halfD + 0.6;
        sensors.push({
          id: `landmark:${villa.id}`,
          ownerId: villa.id,
          objectName: villa.title,
          geometry: {
            kind: 'box',
            x: villa.x,
            y: 1.0,
            z: frontZ,
            halfW: Math.min(2.2, villa.halfW * 0.55),
            halfH: 1.2,
            halfD: 1.05,
          },
          focusPoint: { x: villa.x, y: 1.0, z: villa.z + villa.halfD + 0.4 },
          actions: [
            {
              actionId: `greet_${villa.id}`,
              target: {
                type: 'npc',
                npcId: `npc_${villa.id}`,
                name: villa.npcName,
                role: 'pengurus',
                label: `Sapa ${villa.npcName}`,
              },
              label: `Sapa ${villa.npcName}`,
              category: 'npc',
              priorityOffset: 5,
              uiOverride: {
                intent: 'zone_npc_greet',
                npcName: villa.npcName,
                message: villa.greeting,
              },
            },
            {
              actionId: `house_search_${villa.id}`,
              target: { type: 'property', propertyId: '', label: 'Cari Kos / Villa Nagreg' },
              label: 'Cari Kos / Villa Nagreg',
              category: 'property_lot',
              uiOverride: { intent: 'open_house_search' },
            },
          ],
        });
      }
    }

    // Sensor Pintu Depan untuk seluruh bangunan jalanan (DESTINATION_INFILL_BUILDINGS)
    const infillList = DESTINATION_INFILL_BUILDINGS[zone as DestinationZoneId] ?? [];
    for (const b of infillList) {
      const { rotY, colHalfW, colHalfD } = getInfillColliderMetrics(b);
      const frontOffset = rotateLocalXZ(0, colHalfD + 0.6, rotY);
      const focusOffset = rotateLocalXZ(0, colHalfD + 0.4, rotY);
      const sensorX = b.x + frontOffset.x;
      const sensorZ = b.z + frontOffset.z;
      const focusPoint = { x: b.x + focusOffset.x, y: 1.0, z: b.z + focusOffset.z };
      const boxHalfW = Math.min(2.2, Math.max(1.2, colHalfW * 0.6));

      const infillActions: SensorActionSpec[] = [];
      if (b.kind === 'warung') {
        infillActions.push(
          {
            actionId: `infill_greet_${b.id}`,
            target: {
              type: 'npc',
              npcId: `npc_${b.id}`,
              name: `Penjual ${b.title}`,
              role: 'pedagang',
              label: `Sapa Penjual (${b.title})`,
            },
            label: `Sapa Penjual (${b.title})`,
            category: 'npc',
            priorityOffset: 5,
            uiOverride: {
              intent: 'zone_npc_greet',
              npcName: b.title,
              message: `${b.title}: "Mangga mampir! Sedia ${b.subtitle ? b.subtitle.toLowerCase() : 'kopi panas & makanan khas'} buat pelepas lelah."`,
            },
          },
          {
            actionId: `infill_warung_${b.id}`,
            target: { type: 'warung', label: 'Beli Makanan (Warung Terdekat)' },
            label: 'Pesan Makanan / Kopi (Warung)',
            category: 'service_counter',
          }
        );
      } else if (b.kind === 'ruko') {
        infillActions.push(
          {
            actionId: `infill_greet_${b.id}`,
            target: {
              type: 'npc',
              npcId: `npc_${b.id}`,
              name: `Pemilik ${b.title}`,
              role: 'pedagang',
              label: `Info Toko (${b.title})`,
            },
            label: `Info Toko (${b.title})`,
            category: 'npc',
            priorityOffset: 5,
            uiOverride: {
              intent: 'zone_npc_greet',
              npcName: b.title,
              message: `${b.title} (${b.subtitle || 'Niaga Lokal'}): "Toko buka setiap hari! Untuk buka usaha atau beli ruko resmi, cek layanan kota atau direktori properti."`,
            },
          },
          {
            actionId: `infill_dir_${b.id}`,
            target: { type: 'property', propertyId: '', label: 'Direktori Properti & Usaha' },
            label: 'Direktori Properti & Usaha',
            category: 'property_lot',
            uiOverride: { intent: 'open_house_search' },
          }
        );
      } else if (b.kind === 'pabrik') {
        const zoneJobId =
          zone === 'nagreg'
            ? 'pemandu_wisata_nagreg'
            : zone === 'bandung'
              ? 'staf_gedung_sate'
              : 'buruh_pabrik';
        infillActions.push(
          {
            actionId: `infill_greet_${b.id}`,
            target: {
              type: 'npc',
              npcId: `npc_${b.id}`,
              name: `Petugas ${b.title}`,
              role: 'petugas',
              label: `Info Pos (${b.title})`,
            },
            label: `Info Pos (${b.title})`,
            category: 'npc',
            priorityOffset: 5,
            uiOverride: {
              intent: 'zone_npc_greet',
              npcName: b.title,
              message: `${b.title}: "Area operasional ${b.subtitle || 'logistik'} aktif melayani distribusi warga."`,
            },
          },
          {
            actionId: `infill_job_${b.id}`,
            target: { type: 'job_site', jobId: zoneJobId, label: 'Lowongan Kerja Area Ini' },
            label: 'Lowongan Kerja Area Ini',
            category: 'job_site',
          }
        );
      } else {
        infillActions.push(
          {
            actionId: `infill_greet_${b.id}`,
            target: {
              type: 'npc',
              npcId: `npc_${b.id}`,
              name: `Penghuni ${b.title}`,
              role: 'warga',
              label: `Sapa Penghuni (${b.title})`,
            },
            label: `Sapa Penghuni (${b.title})`,
            category: 'npc',
            priorityOffset: 5,
            uiOverride: {
              intent: 'zone_npc_greet',
              npcName: b.title,
              message: `${b.title}: "Halo! Area hunian di sini nyaman dan ramai warga. Cari rumah atau kos siap sewa lewat Direktori Hunian."`,
            },
          },
          {
            actionId: `infill_housing_${b.id}`,
            target: { type: 'property', propertyId: '', label: 'Cari Kos / Rumah Sewa' },
            label: 'Cari Kos / Rumah Sewa',
            category: 'property_lot',
            uiOverride: { intent: 'open_house_search' },
          }
        );
      }

      sensors.push({
        id: `infill:${b.id}`,
        ownerId: b.id,
        objectName: b.title,
        geometry: {
          kind: 'box',
          x: sensorX,
          y: 1.0,
          z: sensorZ,
          halfW: boxHalfW,
          halfH: 1.2,
          halfD: 1.05,
          rotY,
        },
        focusPoint,
        actions: infillActions,
      });
    }
  }

  // Properti Hunian & Bisnis Warga Dinamis di Kota Ini (berbasis pintu properti & rotationY)
  const propList = properties && properties.length > 0 ? properties : INITIAL_PROPERTIES_DATA;
  for (const p of propList) {
    if (((p.zone || 'cicalengka') as ZoneId) !== zone) continue;
    const lotPl =
      zone === 'cicalengka'
        ? findLotPlacement(p.id) ?? (p.builtFromPlotId ? findLotPlacement(p.builtFromPlotId) : null)
        : null;
    const posX = lotPl?.x ?? p.position.x;
    const posZ = lotPl?.z ?? p.position.z;
    const rotY = lotPl?.rotY ?? p.rotationY ?? 0;
    const d = p.size?.depth ?? 6;
    const frontOffset = rotateLocalXZ(0, d / 2 + 0.45, rotY);
    const doorX = lotPl?.door.x ?? posX + frontOffset.x;
    const doorZ = lotPl?.door.z ?? posZ + frontOffset.z;

    const activeBiz = businesses?.find((b) => b.status === 'active' && b.propertyId === p.id);
    if (activeBiz) {
      const isBizOwner = activeBiz.ownerId === character.uid;
      const canEnterBiz = isBizOwner || activeBiz.isOpen;
      sensors.push({
        id: `biz:${activeBiz.id}`,
        ownerId: p.id,
        objectName: activeBiz.name,
        geometry: {
          kind: 'box',
          x: doorX,
          y: 1.0,
          z: doorZ,
          halfW: 1.25,
          halfH: 1.15,
          halfD: 0.95,
          rotY,
        },
        actions: [
          {
            actionId: 'biz_enter',
            target: {
              type: 'business',
              businessId: activeBiz.id,
              propertyId: p.id,
              label: isBizOwner
                ? `Masuk & Kelola ${activeBiz.name}`
                : `Kunjungi ${activeBiz.name} (${activeBiz.isOpen ? 'Buka' : 'Tutup'})`,
            },
            label: isBizOwner
              ? `Masuk & Kelola ${activeBiz.name}`
              : `Kunjungi ${activeBiz.name} (${activeBiz.isOpen ? 'Buka' : 'Tutup'})`,
            category: 'building_door',
            priorityOffset: 10,
            locked: !canEnterBiz,
            lockReason: canEnterBiz ? undefined : `${activeBiz.name} sedang tutup saat ini.`,
          },
          {
            actionId: 'biz_prop_detail',
            target: { type: 'property', propertyId: p.id, label: `Detail Properti (${p.name})` },
            label: `Detail Properti (${p.name})`,
            category: 'property_lot',
            uiOverride: { intent: 'open_property_detail', propertyId: p.id },
          },
        ],
      });
    } else {
      const isResidentOrOwner =
        character.currentHomeId === p.id ||
        p.ownerId === character.uid;
      const actions: SensorActionSpec[] = isResidentOrOwner
        ? [
            {
              actionId: 'prop_enter_direct',
              target: { type: 'property', propertyId: p.id, label: `Masuk Rumah (${p.name})` },
              label: `Masuk Rumah (${p.name})`,
              category: 'building_door',
              priorityOffset: 10,
              uiOverride: { intent: 'enter_property_direct', propertyId: p.id },
            },
            {
              actionId: 'prop_detail',
              target: { type: 'property', propertyId: p.id, label: `Detail & Kelola ${p.name}` },
              label: `Detail & Kelola ${p.name}`,
              category: 'property_lot',
              uiOverride: { intent: 'open_property_detail', propertyId: p.id },
            },
          ]
        : [
            {
              actionId: 'prop_detail',
              target: { type: 'property', propertyId: p.id, label: `Lihat / Sewa / Beli (${p.name})` },
              label: `Lihat / Sewa / Beli (${p.name})`,
              category: 'property_lot',
              priorityOffset: 10,
              uiOverride: { intent: 'open_property_detail', propertyId: p.id },
            },
          ];

      sensors.push({
        id: `prop:${p.id}`,
        ownerId: p.id,
        objectName: p.name,
        geometry: {
          kind: 'box',
          x: doorX,
          y: 1.0,
          z: doorZ,
          halfW: 1.25,
          halfH: 1.15,
          halfD: 0.95,
          rotY,
        },
        actions,
      });
    }
  }

  // Kavling Tanah & Proyek Konstruksi di Kota Ini
  const plotList = landPlots && landPlots.length > 0 ? landPlots : INITIAL_LAND_PLOTS_DATA;
  for (const lp of plotList) {
    if (((lp.zone || 'cicalengka') as ZoneId) !== zone) continue;
    const builtId = lp.builtPropertyId || lp.propertyId;
    if ((lp.status === 'built' || Boolean(builtId)) && builtId) continue;

    const lotPl = zone === 'cicalengka' ? findLotPlacement(lp.id) : null;
    const posX = lotPl?.x ?? lp.position.x;
    const posZ = lotPl?.z ?? lp.position.z;
    const rotY = lotPl?.rotY ?? lp.rotationY ?? 0;
    const w = lp.size?.width ?? 7;
    const d = lp.size?.depth ?? 7;

    const activeCon = constructions?.find(
      (c) =>
        c.plotId === lp.id &&
        (c.status === 'active' ||
          c.status === 'in_progress' ||
          c.status === 'completed_unclaimed')
    );

    if (activeCon) {
      const bpName =
        activeCon.blueprintName ||
        (activeCon.blueprintId === 'besar'
          ? 'Rumah Tipe 72'
          : activeCon.blueprintId === 'sedang'
            ? 'Rumah Tipe 45'
            : 'Rumah Tipe 27');
      const frontOffset = rotateLocalXZ(0, d / 2 + 0.35, rotY);
      sensors.push({
        id: `con:${activeCon.id}`,
        ownerId: lp.id,
        objectName: `Proyek ${bpName}`,
        geometry: {
          kind: 'box',
          x: posX + frontOffset.x,
          y: 1.0,
          z: posZ + frontOffset.z,
          halfW: Math.min(2.4, w / 2),
          halfH: 1.2,
          halfD: 1.0,
          rotY,
        },
        actions: [
          {
            actionId: `con_${activeCon.id}`,
            target: {
              type: 'construction',
              constructionId: activeCon.id,
              plotId: lp.id,
              label: `Proyek: ${bpName} (${activeCon.phase})`,
            },
            label: `Pantau Proyek: ${bpName} (${activeCon.phase})`,
            category: 'land_plot',
            priorityOffset: 15,
          },
        ],
      });
    } else {
      const isOwner = lp.ownerId === character.uid;
      sensors.push({
        id: `plot:${lp.id}`,
        objectName: lp.name,
        geometry: {
          kind: 'box',
          x: posX,
          y: 1.0,
          z: posZ,
          halfW: w / 2,
          halfH: 1.15,
          halfD: d / 2,
          rotY,
        },
        actions: [
          {
            actionId: `plot_${lp.id}`,
            target: {
              type: 'land_plot',
              plotId: lp.id,
              label: isOwner ? `Kelola Kavling (${lp.name})` : `Info Kavling (${lp.name})`,
            },
            label: isOwner ? `Kelola Kavling (${lp.name})` : `Info & Beli Kavling (${lp.name})`,
            category: 'land_plot',
          },
        ],
      });
    }
  }

  // Sensor Gerbang Jalan Antar-Kota (untuk pejalan kaki yang mendekati gapura batas kota)
  const gateNet = getZoneRoadNetwork(zone);
  for (const gate of gateNet.gates) {
    sensors.push({
      id: `gate:${gate.id}`,
      objectName: gate.roadLabel,
      geometry: {
        kind: 'circle',
        x: gate.archPos.x,
        y: 1.0,
        z: gate.archPos.z,
        radius: 4.5,
        halfH: 1.35,
      },
      requireLineOfSight: false,
      actions: [
        {
          actionId: `gate_cross_${gate.id}`,
          target: {
            type: 'highway_gate',
            gateId: gate.id,
            toZone: gate.toZone,
            label: `Lintasi Gapura → ${gate.toLabel}`,
          },
          label: `Lintasi Gapura (Jalan Kaki) → ${gate.toLabel}`,
          category: 'service_counter',
          priorityOffset: 18,
        },
      ],
    });
  }

  // Sensor Arena Multiplayer 3D (Futsal, Basket, Balap Motor) di seluruh kota
  for (const venue of getMinigameVenuesInZone(zone)) {
    sensors.push({
      id: `arena:${venue.id}`,
      ownerId: venue.id,
      objectName: venue.name,
      geometry: {
        kind: 'circle',
        x: venue.kioskPos.x,
        y: 1.0,
        z: venue.kioskPos.z,
        radius: 4.5,
        halfH: 1.4,
      },
      requireLineOfSight: false,
      actions: [
        {
          actionId: `arena_join_${venue.id}`,
          target: {
            type: 'minigame_arena',
            venueId: venue.id,
            kind: venue.kind,
            label: `Main ${venue.shortName}`,
          },
          label: `Buka Lobby · ${venue.shortName}`,
          category: 'service_counter',
          priorityOffset: 20,
        },
      ],
    });
  }

  return sensors;
}

/**
 * Membangun sensor sentuhan untuk seluruh NPC deterministik yang sedang dekat & terjaga.
 */
export function buildNpcSensors(poses: ClientDeterministicNpcPose[]): InteractionSensor[] {
  const sensors: InteractionSensor[] = [];
  for (const pose of poses) {
    if (pose.isSleeping || pose.distanceToPlayer > 5.0) continue;
    const actText = formatNpcActivityLabel(pose.activity);
    sensors.push({
      id: `npc:${pose.npcId}`,
      objectName: `${pose.name} · ${actText}`,
      geometry: {
        kind: 'circle',
        x: pose.x,
        y: 1.0,
        z: pose.z,
        radius: 1.65,
        halfH: 1.25,
      },
      actions: [
        {
          actionId: 'npc_talk',
          target: {
            type: 'npc',
            npcId: pose.npcId,
            name: pose.name,
            role: pose.role,
            label: `Bicara: ${pose.name}`,
          },
          label: `Bicara: ${pose.name}`,
          category: 'npc',
          priorityOffset: 5,
        },
        {
          actionId: 'npc_options',
          target: {
            type: 'npc',
            npcId: pose.npcId,
            name: pose.name,
            role: pose.role,
            label: `Quest & Dagang: ${pose.name}`,
          },
          label: `Quest & Dagang (${pose.name})`,
          category: 'npc',
          priorityOffset: 0,
          uiOverride: { intent: 'open_npc_options', npcId: pose.npcId },
        },
      ],
    });
  }
  return sensors;
}

/**
 * Membangun sensor OBB di sekeliling kendaraan terparkir milik pemain.
 */
export function buildParkedVehicleSensors(vehicles: VehicleDoc[]): InteractionSensor[] {
  const sensors: InteractionSensor[] = [];
  for (const v of vehicles) {
    const px = v.parkedPos?.x ?? 0;
    const py = Math.max(0, v.parkedPos?.y ?? 0);
    const pz = v.parkedPos?.z ?? 0;
    const rotY = v.parkedPos?.rotY ?? 0;
    const dims = getVehicleModelById(v.modelId)?.dimensions;
    const halfW = Math.max(0.45, (dims?.width ?? (v.category === 'motor' ? 0.72 : 1.65)) * 0.55);
    const halfH = Math.max(0.65, (dims?.height ?? (v.category === 'motor' ? 1.15 : 1.45)) * 0.65);
    const halfL = Math.max(0.95, (dims?.length ?? (v.category === 'motor' ? 1.85 : 3.9)) * 0.52);

    sensors.push({
      id: `veh:${v.id}`,
      ownerId: v.id,
      objectName: `${v.name} (${v.plateNumber})`,
      geometry: {
        kind: 'box',
        x: px,
        y: py + halfH,
        z: pz,
        halfW,
        halfH,
        halfD: halfL,
        rotY,
      },
      requireLineOfSight: false,
      actions: [
        {
          actionId: 'veh_board',
          target: {
            type: 'vehicle_board',
            vehicleId: v.id,
            label: `Naik ${v.name} (${v.plateNumber})`,
            asPassenger: false,
          },
          label: `Naik ${v.name} (${v.plateNumber})`,
          category: 'vehicle_board',
          priorityOffset: 10,
        },
        {
          actionId: 'veh_garage',
          target: {
            type: 'vehicle_board',
            vehicleId: v.id,
            label: `Status & Garasi (${v.plateNumber})`,
            asPassenger: false,
          },
          label: `Status & Garasi (${v.plateNumber})`,
          category: 'vehicle_board',
          priorityOffset: -5,
          uiOverride: { intent: 'open_vehicle_garage', vehicleId: v.id },
        },
      ],
    });
  }
  return sensors;
}

/**
 * Membangun sensor penumpang untuk kendaraan pemain lain yang punya kursi kosong.
 */
export function buildRemoteVehicleSensors(params: {
  vehicles: RTDBVehicle[];
  livePosMap: Record<string, { x: number; z: number; rotY?: number }>;
  localUid: string;
  playerAppearances: Record<string, RemotePlayerAppearance>;
}): InteractionSensor[] {
  const { vehicles, livePosMap, localUid, playerAppearances } = params;
  const sensors: InteractionSensor[] = [];

  for (const v of vehicles) {
    if (v.isTestDrive || v.vehicleId.startsWith('td_')) continue;
    if (!v.driverId || v.driverId === localUid) continue;
    const free = getAvailablePassengerSeats(v);
    if (free <= 0) continue;

    const live = livePosMap[v.vehicleId];
    const vx = live ? live.x : v.x;
    const vz = live ? live.z : v.z;
    const rotY = live?.rotY ?? v.rotY ?? 0;
    const dims = getVehicleModelById(v.modelId)?.dimensions;
    const isMotor = v.category === 'motor';
    const halfW = isMotor
      ? Math.max(1.25, (dims?.width ?? 0.72) * 1.1)
      : Math.max(1.35, (dims?.width ?? 1.65) * 0.78);
    const halfL = isMotor
      ? Math.max(1.55, (dims?.length ?? 1.85) * 0.78)
      : Math.max(2.2, (dims?.length ?? 3.9) * 0.58);

    const driverName =
      v.driverName || (v.driverId ? playerAppearances[v.driverId]?.name : undefined) || 'Warga';
    const boardLabel = isMotor
      ? `Bonceng Motor ${v.plateNumber} (${driverName})`
      : `Numpang ${v.plateNumber} (${driverName})`;
    const actionLabel = isMotor
      ? `Bonceng Motor ${v.plateNumber} (${driverName})`
      : `Numpang ${v.plateNumber} (${driverName} · ${free} kursi)`;

    sensors.push({
      id: `pass_veh:${v.vehicleId}`,
      objectName: `${v.plateNumber} (${driverName})`,
      geometry: {
        kind: 'box',
        x: vx,
        y: 1.0,
        z: vz,
        halfW,
        halfH: 1.3,
        halfD: halfL,
        rotY,
      },
      requireLineOfSight: false,
      actions: [
        {
          actionId: 'veh_passenger',
          target: {
            type: 'vehicle_board',
            vehicleId: v.vehicleId,
            label: boardLabel,
            asPassenger: true,
          },
          label: actionLabel,
          category: 'passenger_board',
          priorityOffset: isMotor ? 220 : 160,
        },
      ],
    });
  }

  return sensors;
}

/**
 * Membangun sensor & penghalang sekat kamar mandi untuk interior hunian warga.
 */
export function buildResidentialInteriorSensorsAndOccluders(params: {
  property: PropertyDoc;
  mode: 'resident' | 'preview';
  furniture: FurniturePlacement[];
  exitPos: { x: number; z: number };
  bathPos: { x: number; z: number };
}): { sensors: InteractionSensor[]; occluders: OcclusionBox[] } {
  const { property, mode, furniture, exitPos, bathPos } = params;
  const cols = property.layout?.gridCols ?? 6;
  const rows = property.layout?.gridRows ?? 6;
  const isPreview = mode === 'preview';

  // Sekat kamar mandi dalam (InteriorKontrakan/InteriorKos) memblokir LOS dari ruang utama
  const occluders: OcclusionBox[] = [
    {
      id: 'occ_bath_partition',
      x: bathPos.x - 0.92,
      y: 1.25,
      z: bathPos.z + 0.12,
      halfW: 0.08,
      halfH: 1.25,
      halfD: 0.85,
    },
  ];

  const sensors: InteractionSensor[] = [
    {
      id: 'int_exit',
      objectName: isPreview ? 'Pintu Keluar Survei' : 'Pintu Keluar Rumah',
      geometry: { kind: 'box', x: exitPos.x, y: 1.0, z: exitPos.z, halfW: 0.8, halfH: 1.15, halfD: 0.55 },
      requireLineOfSight: false,
      actions: [
        {
          actionId: 'interior_exit',
          target: {
            type: 'interior_exit',
            label: isPreview ? 'Selesai Survei (Keluar)' : 'Keluar ke Cicalengka',
          },
          label: isPreview ? 'Selesai Survei (Keluar)' : 'Keluar ke Cicalengka',
          category: 'interior_exit',
        },
      ],
    },
    {
      id: 'int_bath',
      objectName: 'Kamar Mandi Dalam',
      geometry: { kind: 'box', x: bathPos.x, y: 1.0, z: bathPos.z, halfW: 0.85, halfH: 1.15, halfD: 0.85 },
      actions: [
        {
          actionId: 'interior_bath',
          target: { type: 'interior_bath', label: 'Mandi di Kamar Mandi' },
          label: 'Mandi di Kamar Mandi',
          category: 'service_counter',
          locked: isPreview,
          lockReason: isPreview ? 'Mode Survei hanya pratinjau interior.' : undefined,
        },
      ],
    },
  ];

  for (const f of furniture) {
    const { w, d } = getRotatedSize(f.furnitureId, f.rot);
    const [wx, , wz] = gridToInteriorWorld(f.gx, f.gz, w, d, cols, rows);
    const halfW = (w * INTERIOR_TILE_SIZE) / 2;
    const halfD = (d * INTERIOR_TILE_SIZE) / 2;
    const itemName = FURNITURE_CATALOG.find((c) => c.id === f.furnitureId)?.name ?? f.furnitureId;

    if (
      f.furnitureId === 'kasur_lipat' ||
      f.furnitureId === 'tempat_tidur_single' ||
      f.furnitureId === 'tempat_tidur_queen'
    ) {
      sensors.push({
        id: `int_bed:${f.instanceId}`,
        ownerId: f.instanceId,
        objectName: itemName,
        geometry: { kind: 'box', x: wx, y: 0.8, z: wz, halfW, halfH: 1.0, halfD },
        actions: [
          {
            actionId: 'bed_sleep',
            target: { type: 'interior_sleep', label: 'Tidur di Rumah' },
            label: 'Tidur di Rumah',
            category: 'sleep_bed',
            priorityOffset: 10,
            locked: isPreview,
            lockReason: isPreview ? 'Mode Survei hanya pratinjau interior.' : undefined,
          },
          {
            actionId: 'bed_rest',
            target: { type: 'kontrakan', label: 'Istirahat Santai' },
            label: 'Istirahat Santai',
            category: 'sleep_bed',
            priorityOffset: 0,
            locked: isPreview,
            lockReason: isPreview ? 'Mode Survei hanya pratinjau interior.' : undefined,
            uiOverride: { intent: 'open_rest' },
          },
        ],
      });
    } else if (
      f.furnitureId === 'kulkas_mini' ||
      f.furnitureId === 'kompor_gas' ||
      f.furnitureId === 'meja_kayu'
    ) {
      sensors.push({
        id: `int_kitchen:${f.instanceId}`,
        ownerId: f.instanceId,
        objectName: itemName,
        geometry: { kind: 'box', x: wx, y: 0.9, z: wz, halfW, halfH: 1.0, halfD },
        actions: [
          {
            actionId: 'interior_eat',
            target: { type: 'interior_eat', label: 'Makan dari Inventori' },
            label: 'Makan dari Inventori',
            category: 'service_counter',
            locked: isPreview,
            lockReason: isPreview ? 'Mode Survei hanya pratinjau interior.' : undefined,
          },
        ],
      });
    } else if (f.furnitureId === 'kursi_santai' || f.furnitureId === 'tv_led') {
      sensors.push({
        id: `int_relax:${f.instanceId}`,
        ownerId: f.instanceId,
        objectName: itemName,
        geometry: { kind: 'box', x: wx, y: 0.9, z: wz, halfW, halfH: 1.0, halfD },
        actions: [
          {
            actionId: 'relax_rest',
            target: { type: 'kontrakan', label: `Bersantai (${itemName})` },
            label: `Bersantai (${itemName})`,
            category: 'sleep_bed',
            locked: isPreview,
            lockReason: isPreview ? 'Mode Survei hanya pratinjau interior.' : undefined,
            uiOverride: { intent: 'open_rest' },
          },
        ],
      });
    }
  }

  return { sensors, occluders };
}

/**
 * Membangun sensor & occluder interior bisnis milik warga.
 */
export function buildBusinessInteriorSensorsAndOccluders(params: {
  business: BusinessDoc;
  character: CharacterDoc;
  isOwner: boolean;
  isEmployee: boolean;
  exitSpot: { x: number; z: number };
  cashierSpot: { x: number; z: number };
  craftSpot: { x: number; z: number };
  shelfSpot: { x: number; z: number };
}): { sensors: InteractionSensor[]; occluders: OcclusionBox[] } {
  const { business, character, isOwner, isEmployee, exitSpot, cashierSpot, craftSpot, shelfSpot } = params;

  const occluders: OcclusionBox[] = [
    {
      id: 'occ_biz_shelf',
      x: shelfSpot.x,
      y: 0.8,
      z: shelfSpot.z - 0.5,
      halfW: 1.7,
      halfH: 0.8,
      halfD: 0.35,
    },
  ];

  const cashierActions: SensorActionSpec[] = [];
  if (isOwner) {
    cashierActions.push(
      {
        actionId: 'biz_manage_cashier',
        target: { type: 'biz_manage', businessId: business.id, label: `Kelola ${business.name}` },
        label: `Kelola ${business.name}`,
        category: 'service_counter',
        priorityOffset: 10,
      },
      {
        actionId: 'biz_cashier_preview',
        target: { type: 'biz_cashier', businessId: business.id, label: 'Lihat Menu Kasir Pembeli' },
        label: 'Lihat Menu Kasir Pembeli',
        category: 'service_counter',
      }
    );
  } else if (isEmployee) {
    const bizSession =
      character.activeWorkSession?.jobId === `biz_${business.id}`
        ? character.activeWorkSession
        : null;
    const bizWorkLabel =
      bizSession?.status === 'awaiting_claim'
        ? `Klaim Slip Gaji (${business.name})`
        : bizSession?.status === 'working'
          ? `Layani Pelanggan (${business.name})`
          : `Absen Masuk Karyawan (${business.name})`;
    cashierActions.push(
      {
        actionId: 'biz_work_cashier',
        target: {
          type: 'biz_work',
          businessId: business.id,
          label: bizWorkLabel,
        },
        label: bizWorkLabel,
        category: 'job_site',
        priorityOffset: 10,
      },
      {
        actionId: 'biz_cashier_emp',
        target: { type: 'biz_cashier', businessId: business.id, label: `Bayar di Kasir (${business.name})` },
        label: `Bayar di Kasir (${business.name})`,
        category: 'service_counter',
      }
    );
  } else {
    cashierActions.push({
      actionId: 'biz_cashier',
      target: { type: 'biz_cashier', businessId: business.id, label: `Bayar di Kasir (${business.name})` },
      label: `Bayar di Kasir (${business.name})`,
      category: 'service_counter',
    });
  }

  const sensors: InteractionSensor[] = [
    {
      id: 'biz_exit',
      objectName: 'Pintu Keluar Toko',
      geometry: { kind: 'box', x: exitSpot.x, y: 1.0, z: exitSpot.z, halfW: 0.85, halfH: 1.15, halfD: 0.6 },
      requireLineOfSight: false,
      actions: [
        {
          actionId: 'biz_exit',
          target: { type: 'interior_exit', label: 'Keluar Toko ke Cicalengka' },
          label: 'Keluar Toko ke Cicalengka',
          category: 'interior_exit',
        },
      ],
    },
    {
      id: 'biz_cashier',
      objectName: `Kasir ${business.name}`,
      geometry: { kind: 'box', x: cashierSpot.x, y: 1.0, z: cashierSpot.z, halfW: 1.1, halfH: 1.15, halfD: 1.2 },
      actions: cashierActions,
    },
    {
      id: 'biz_shelf',
      objectName: 'Rak Etalase Produk',
      geometry: { kind: 'box', x: shelfSpot.x, y: 1.0, z: shelfSpot.z, halfW: 1.65, halfH: 1.15, halfD: 0.8 },
      actions: [
        isOwner
          ? {
              actionId: 'biz_manage_shelf',
              target: { type: 'biz_manage', businessId: business.id, label: 'Atur Stok & Harga Rak' },
              label: 'Atur Stok & Harga Rak',
              category: 'service_counter',
            }
          : {
              actionId: 'biz_shelf_buy',
              target: { type: 'biz_cashier', businessId: business.id, label: 'Lihat Etalase Produk' },
              label: 'Lihat Etalase Produk',
              category: 'service_counter',
            },
      ],
    },
  ];

  if (isOwner || isEmployee) {
    sensors.push({
      id: 'biz_craft',
      objectName: 'Meja Produksi / Masak',
      geometry: { kind: 'box', x: craftSpot.x, y: 1.0, z: craftSpot.z, halfW: 1.1, halfH: 1.15, halfD: 1.0 },
      actions: [
        isOwner
          ? {
              actionId: 'biz_craft_make',
              target: { type: 'biz_craft', businessId: business.id, label: 'Meja Produksi / Masak' },
              label: 'Meja Produksi / Masak',
              category: 'service_counter',
            }
          : (() => {
              const bizSession =
                character.activeWorkSession?.jobId === `biz_${business.id}`
                  ? character.activeWorkSession
                  : null;
              const bizWorkLabel =
                bizSession?.status === 'awaiting_claim'
                  ? `Klaim Slip Gaji (${business.name})`
                  : bizSession?.status === 'working'
                    ? `Layani Pelanggan (${business.name})`
                    : `Absen Masuk Karyawan (${business.name})`;
              return {
                actionId: 'biz_work_craft',
                target: {
                  type: 'biz_work',
                  businessId: business.id,
                  label: bizWorkLabel,
                },
                label: bizWorkLabel,
                category: 'job_site',
              };
            })(),
      ],
    });
  }

  return { sensors, occluders };
}

/**
 * Membangun sensor & penghalang prop tinggi untuk seluruh interior bangunan publik (18 template).
 */
export function buildEnclosedInteriorSensorsAndOccluders(params: {
  building: InteriorBuildingDef;
  template: InteriorTemplateDef;
  isJailedHere: boolean;
}): { sensors: InteractionSensor[]; occluders: OcclusionBox[] } {
  const { building, template, isJailedHere } = params;

  const occluders: OcclusionBox[] = template.props
    .filter((p) => p.collidable !== false && p.height >= 1.15)
    .map((prop) => {
      const rotated90 = Math.abs(Math.sin(prop.rotY ?? 0)) > 0.7;
      const effW = rotated90 ? prop.depth : prop.width;
      const effD = rotated90 ? prop.width : prop.depth;
      return {
        id: `occ_prop_${prop.id}`,
        x: prop.x,
        y: prop.height / 2,
        z: prop.z,
        halfW: Math.max(0.12, effW / 2 - 0.05),
        halfH: prop.height / 2,
        halfD: Math.max(0.12, effD / 2 - 0.05),
      };
    });

  if (isJailedHere) {
    const jailSpot = template.interactables.find((i) => i.jailOnly);
    const cz = template.cellZone;
    return {
      sensors: [
        {
          id: 'enclosed_jail_active',
          objectName: 'Sel Tahanan Polsek',
          geometry: {
            kind: 'circle',
            x: cz?.spawnX ?? jailSpot?.x ?? 0,
            y: 1.0,
            z: cz?.spawnZ ?? jailSpot?.z ?? 0,
            radius: 4.5,
            halfH: 1.5,
          },
          requireLineOfSight: false,
          actions: [
            {
              actionId: 'law_jail',
              target: {
                type: 'building_counter',
                buildingId: building.id,
                action: jailSpot?.action ?? 'law_jail',
                label: jailSpot?.label ?? 'Status Tahanan · Kerja & Jaminan',
              },
              label: jailSpot?.label ?? 'Status Tahanan · Kerja & Jaminan',
              category: 'emergency',
              priorityOffset: 50,
            },
            {
              actionId: 'jail_exit_locked',
              target: {
                type: 'building_exit',
                buildingId: building.id,
                label: `Keluar dari ${building.name}`,
              },
              label: `Keluar dari ${building.name}`,
              category: 'interior_exit',
              locked: true,
              lockReason: 'Selesaikan masa tahanan atau bayar jaminan terlebih dahulu.',
            },
          ],
        },
      ],
      occluders,
    };
  }

  const sensors: InteractionSensor[] = [
    {
      id: `enclosed_exit:${building.id}`,
      objectName: `Pintu Keluar ${building.name}`,
      geometry: {
        kind: 'circle',
        x: template.door.x,
        y: 1.0,
        z: template.door.z - 0.35,
        radius: Math.max(0.85, Math.min(1.4, template.exitRadius - 0.45)),
        halfH: 1.2,
      },
      requireLineOfSight: false,
      actions: [
        {
          actionId: `exit_${building.id}`,
          target: {
            type: 'building_exit',
            buildingId: building.id,
            label: `Keluar dari ${building.name}`,
          },
          label: `Keluar dari ${building.name}`,
          category: 'interior_exit',
        },
      ],
    },
  ];

  for (const item of template.interactables) {
    if (item.jailOnly) continue;
    const actions: SensorActionSpec[] = [
      {
        actionId: item.id,
        target: {
          type: 'building_counter',
          buildingId: building.id,
          action: item.action,
          label: item.label,
        },
        label: item.label,
        category: item.action === 'atm' ? 'atm' : item.action.startsWith('job_') ? 'job_site' : 'service_counter',
        priorityOffset: 10,
      },
    ];

    if (item.action === 'job_kasir') {
      actions.push({
        actionId: `${item.id}_shop`,
        target: {
          type: 'building_counter',
          buildingId: building.id,
          action: 'shop_primary',
          label: 'Belanja Kebutuhan (Warung)',
        },
        label: 'Belanja Kebutuhan (Warung)',
        category: 'service_counter',
      });
    } else if (item.action === 'shop_primary' && building.id === 'koridor_braga') {
      actions.push({
        actionId: `${item.id}_barista`,
        target: {
          type: 'job_site',
          jobId: 'barista_braga',
          label: 'Kerja / Shift Barista Kafe Braga',
        },
        label: 'Kerja / Shift Barista Kafe Braga',
        category: 'job_site',
      });
    } else if (item.action === 'school' && building.id === 'school_bandung') {
      actions.push({
        actionId: `${item.id}_courses`,
        target: {
          type: 'school',
          label: 'Balai Kursus & Sertifikasi Bandung',
        },
        label: 'Balai Kursus & Sertifikasi Bandung',
        category: 'service_counter',
      });
    } else if (item.action === 'workshop' && building.id === 'bengkel_nagreg') {
      actions.push({
        actionId: `${item.id}_mekanik`,
        target: {
          type: 'job_site',
          jobId: 'mekanik_nagreg',
          label: 'Kerja / Shift Mekanik Touring Nagreg',
        },
        label: 'Kerja / Shift Mekanik Touring Nagreg',
        category: 'job_site',
      });
    } else if (item.action === 'bank') {
      actions.push({
        actionId: `${item.id}_kpr`,
        target: {
          type: 'building_counter',
          buildingId: building.id,
          action: 'apply_mortgage',
          label: 'Ajukan KPR & Pinjaman',
        },
        label: 'Ajukan KPR & Pinjaman',
        category: 'service_counter',
      });
    }

    sensors.push({
      id: `enclosed:${building.id}:${item.id}`,
      ownerId: item.id,
      objectName: item.label,
      geometry: {
        kind: 'circle',
        x: item.x,
        y: 1.0,
        z: item.z,
        radius: Math.max(0.75, Math.min(1.75, item.radius - 0.5)),
        halfH: 1.2,
      },
      actions,
    });
  }

  return { sensors, occluders };
}
