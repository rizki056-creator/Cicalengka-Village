import type { CharacterHeldPropId } from '../assets/CharacterLowPoly';
import type { Gender, WorkRuntimeFamily, ZoneId } from '../../types/game';
import type { HairStyleId, OutfitPresetId } from '../assets/CharacterLowPoly';

export type CarriedWorkItemKind =
  | 'grocery_bag'
  | 'stock_box'
  | 'produce_crate'
  | 'parcel_box'
  | 'fabric_roll'
  | 'machine_oil'
  | 'textbook_stack'
  | 'evidence_kit'
  | 'property_dossier'
  | 'coffee_tray';

export interface CarriedWorkObject {
  id: string;
  kind: CarriedWorkItemKind;
  label: string;
  heldProp: CharacterHeldPropId;
  unitKey?: string | null;
  weightSpeedMultiplier: number;
  pickedAtMs: number;
  stepTag?: string;
}

export type WorkStationRole =
  | 'clock_board'
  | 'shelf'
  | 'counter_pos'
  | 'scale'
  | 'dispatch_desk'
  | 'loading_bay'
  | 'loom_machine'
  | 'qc_table'
  | 'blackboard'
  | 'podium'
  | 'patrol_post'
  | 'evidence_desk'
  | 'archive_rack'
  | 'client_desk'
  | 'service_bay'
  | 'tool_rack';

export type WorkStationActionKind =
  | 'clock_toggle'
  | 'pick_item'
  | 'deliver_item'
  | 'serve_unit'
  | 'operate_tool'
  | 'inspect_unit'
  | 'break_toggle'
  | 'handle_incident'
  | 'settle_drawer';

export interface WorkstationDef {
  id: string;
  workplaceId: string;
  locationScope: 'interior' | 'exterior';
  zone?: ZoneId;
  role: WorkStationRole;
  actionKind: WorkStationActionKind;
  objectName: string;
  label: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  rotY?: number;
  accentColor?: string;
  acceptedCarryKinds?: CarriedWorkItemKind[];
  givesCarryKind?: CarriedWorkItemKind;
}

export type WorkNpcVisualStatus =
  | 'boss_idle'
  | 'entering'
  | 'queuing'
  | 'at_counter'
  | 'being_served'
  | 'leaving_happy'
  | 'leaving_upset';

export interface WorkNpcAgentState {
  id: string;
  unitKey: string;
  queueIndex: number;
  name: string;
  roleLabel: string;
  status: WorkNpcVisualStatus;
  x: number;
  y: number;
  z: number;
  rotY: number;
  anim: 'idle' | 'walk';
  gender: Gender;
  skinColor: string;
  hairColor: string;
  shirtColor: string;
  pantsColor: string;
  hairStyle: HairStyleId;
  outfitPreset: OutfitPresetId;
  heldProp: CharacterHeldPropId;
  patienceRatio: number;
  isClaimedByOther: boolean;
  claimedByUid: string | null;
  orderHint: string;
  bubbleText: string | null;
}

export interface WorkBossNpcState {
  id: string;
  name: string;
  roleTitle: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  gender: Gender;
  skinColor: string;
  hairColor: string;
  shirtColor: string;
  pantsColor: string;
  outfitPreset: OutfitPresetId;
  bubbleText: string;
}

export interface WorkQueueVisualSnapshot {
  workplaceId: string;
  runtimeFamily: WorkRuntimeFamily;
  boss: WorkBossNpcState | null;
  queueNpcs: WorkNpcAgentState[];
}
