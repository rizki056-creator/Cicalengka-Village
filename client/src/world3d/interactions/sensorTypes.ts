import balanceJson from '../../../../functions/src/config/balance.json';
import type { MinigameKind } from '../../../../functions/src/helpers/minigamesMultiplayer';
import type { InteriorCounterAction, ZoneId } from '../../types/game';

export type NearbyInteractTarget =
  | { type: 'warung'; label: string }
  | { type: 'kontrakan'; label: string }
  | { type: 'bath'; label: string }
  | { type: 'clinic'; clinicId: string; label: string }
  | { type: 'school'; label: string }
  | { type: 'station'; label: string }
  | { type: 'highway_gate'; gateId: string; toZone: ZoneId; label: string }
  | { type: 'job_site'; jobId: string; label: string }
  | { type: 'property'; propertyId: string; label: string }
  | { type: 'toko_mebel'; label: string }
  | { type: 'penampungan'; label: string }
  | { type: 'emperan'; spotId: string; label: string }
  | { type: 'interior_exit'; label: string }
  | { type: 'interior_sleep'; label: string }
  | { type: 'interior_bath'; label: string }
  | { type: 'interior_eat'; label: string }
  | { type: 'bank'; label: string }
  | { type: 'atm'; atmId: string; label: string }
  | { type: 'kantor_desa'; label: string }
  | { type: 'pasar_grosir'; label: string }
  | { type: 'balai_lelang'; label: string }
  | { type: 'business'; businessId: string; propertyId: string; label: string }
  | { type: 'biz_cashier'; businessId: string; label: string }
  | { type: 'biz_craft'; businessId: string; label: string }
  | { type: 'biz_manage'; businessId: string; label: string }
  | { type: 'biz_work'; businessId: string; label: string }
  | { type: 'polsek'; label: string }
  | { type: 'agent_office'; label: string }
  | { type: 'land_plot'; plotId: string; label: string }
  | { type: 'construction'; constructionId: string; plotId: string; label: string }
  | { type: 'npc'; npcId: string; name: string; role: string; label: string }
  | { type: 'vehicle_board'; vehicleId: string; label: string; asPassenger?: boolean }
  | { type: 'dealer'; dealerId: string; label: string }
  | { type: 'spbu'; label: string }
  | { type: 'workshop'; businessId?: string; label: string }
  | { type: 'samsat_sim'; label: string }
  | { type: 'building_enter'; buildingId: string; label: string }
  | { type: 'building_exit'; buildingId: string; label: string }
  | { type: 'building_counter'; buildingId: string; action: InteriorCounterAction; label: string }
  | { type: 'ojek_pangkalan'; pangkalanId: string; label: string }
  | { type: 'ojek_board'; rideId: string; label: string }
  | { type: 'minigame_arena'; venueId: string; kind: MinigameKind; label: string }
  | {
      type: 'work_station';
      workplaceId: string;
      stationId: string;
      role: string;
      actionKind: string;
      label: string;
    }
  | null;

export type InteractionPriorityCategory =
  | 'emergency'
  | 'interior_exit'
  | 'vehicle_board'
  | 'service_counter'
  | 'building_door'
  | 'sleep_bed'
  | 'atm'
  | 'job_site'
  | 'npc'
  | 'property_lot'
  | 'land_plot'
  | 'passenger_board';

export interface InteractionBalanceConfig {
  sensorMarginMeters: number;
  verticalOverlapMarginMeters: number;
  exitHysteresisSec: number;
  exitHysteresisMeters: number;
  maxVisibleButtons: number;
  defaultFacingAngleDeg: number;
  requireLineOfSight: boolean;
  serverDistanceToleranceMeters: number;
  clientDebounceMs: number;
  entryDebounceMs: number;
  reentryCooldownMs: number;
  entryFadeMs: number;
  exitOutsideOffsetMeters: number;
  actionKeyBindings: string[];
  priorityWeights: Record<InteractionPriorityCategory, number>;
}

const RAW_INTERACTION_CFG = (
  balanceJson as { interaction?: Partial<InteractionBalanceConfig> }
).interaction;

export const INTERACTION_BALANCE_CONFIG: InteractionBalanceConfig = {
  sensorMarginMeters: RAW_INTERACTION_CFG?.sensorMarginMeters ?? 0.4,
  verticalOverlapMarginMeters: RAW_INTERACTION_CFG?.verticalOverlapMarginMeters ?? 0.5,
  exitHysteresisSec: RAW_INTERACTION_CFG?.exitHysteresisSec ?? 0.25,
  exitHysteresisMeters: RAW_INTERACTION_CFG?.exitHysteresisMeters ?? 0.3,
  maxVisibleButtons: RAW_INTERACTION_CFG?.maxVisibleButtons ?? 3,
  defaultFacingAngleDeg: RAW_INTERACTION_CFG?.defaultFacingAngleDeg ?? 115,
  requireLineOfSight: RAW_INTERACTION_CFG?.requireLineOfSight ?? true,
  serverDistanceToleranceMeters: RAW_INTERACTION_CFG?.serverDistanceToleranceMeters ?? 2.2,
  clientDebounceMs: RAW_INTERACTION_CFG?.clientDebounceMs ?? 600,
  entryDebounceMs: RAW_INTERACTION_CFG?.entryDebounceMs ?? 600,
  reentryCooldownMs: RAW_INTERACTION_CFG?.reentryCooldownMs ?? 1500,
  entryFadeMs: RAW_INTERACTION_CFG?.entryFadeMs ?? 220,
  exitOutsideOffsetMeters: RAW_INTERACTION_CFG?.exitOutsideOffsetMeters ?? 2.4,
  actionKeyBindings: RAW_INTERACTION_CFG?.actionKeyBindings ?? ['E', 'F', 'R'],
  priorityWeights: {
    emergency: RAW_INTERACTION_CFG?.priorityWeights?.emergency ?? 1000,
    interior_exit: RAW_INTERACTION_CFG?.priorityWeights?.interior_exit ?? 900,
    vehicle_board: RAW_INTERACTION_CFG?.priorityWeights?.vehicle_board ?? 800,
    service_counter: RAW_INTERACTION_CFG?.priorityWeights?.service_counter ?? 700,
    building_door: RAW_INTERACTION_CFG?.priorityWeights?.building_door ?? 650,
    sleep_bed: RAW_INTERACTION_CFG?.priorityWeights?.sleep_bed ?? 600,
    atm: RAW_INTERACTION_CFG?.priorityWeights?.atm ?? 550,
    job_site: RAW_INTERACTION_CFG?.priorityWeights?.job_site ?? 500,
    npc: RAW_INTERACTION_CFG?.priorityWeights?.npc ?? 450,
    property_lot: RAW_INTERACTION_CFG?.priorityWeights?.property_lot ?? 400,
    land_plot: RAW_INTERACTION_CFG?.priorityWeights?.land_plot ?? 350,
    passenger_board: RAW_INTERACTION_CFG?.priorityWeights?.passenger_board ?? 300,
  },
};

export type SensorGeometry =
  | {
      kind: 'box';
      x: number;
      y: number;
      z: number;
      halfW: number;
      halfH: number;
      halfD: number;
      rotY?: number;
    }
  | {
      kind: 'circle';
      x: number;
      y: number;
      z: number;
      radius: number;
      halfH: number;
    };

export interface OcclusionBox {
  id: string;
  x: number;
  y: number;
  z: number;
  halfW: number;
  halfH: number;
  halfD: number;
  rotY?: number;
  ignoreOwnerId?: string;
}

export type ActionIntentOverride =
  | { intent: 'open_rest' }
  | { intent: 'open_property_detail'; propertyId: string }
  | { intent: 'enter_property_direct'; propertyId: string }
  | { intent: 'open_npc_options'; npcId: string }
  | { intent: 'open_vehicle_garage'; vehicleId: string }
  | { intent: 'open_house_search' }
  | { intent: 'zone_npc_greet'; npcName: string; message: string };

export interface SensorActionSpec {
  actionId: string;
  target: NonNullable<NearbyInteractTarget>;
  label: string;
  objectName?: string;
  category: InteractionPriorityCategory;
  priorityOffset?: number;
  dedupeKey?: string;
  locked?: boolean;
  lockReason?: string;
  uiOverride?: ActionIntentOverride;
}

export interface InteractionSensor {
  id: string;
  ownerId?: string;
  objectName: string;
  geometry: SensorGeometry;
  focusPoint?: { x: number; y: number; z: number };
  requireFacing?: boolean;
  maxFacingAngleDeg?: number;
  requireLineOfSight?: boolean;
  sensorMarginOverride?: number;
  actions: SensorActionSpec[];
}

export interface NearbyInteractAction {
  id: string;
  sensorId: string;
  actionId: string;
  target: NonNullable<NearbyInteractTarget>;
  label: string;
  objectName: string;
  category: InteractionPriorityCategory;
  priority: number;
  distanceMeters: number;
  locked: boolean;
  lockReason?: string;
  dedupeKey?: string;
  uiOverride?: ActionIntentOverride;
}

export interface DynamicSensorSources {
  npcs: InteractionSensor[];
  parkedVehicles: InteractionSensor[];
  remoteVehicles: InteractionSensor[];
}
