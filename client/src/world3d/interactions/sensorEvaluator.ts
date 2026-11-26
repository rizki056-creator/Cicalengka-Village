import {
  hasLineOfSight,
  isWithinFacingCone,
  measurePlayerToSensor,
  PLAYER_CAPSULE_RADIUS,
} from './sensorGeometry';
import {
  INTERACTION_BALANCE_CONFIG,
  type InteractionSensor,
  type NearbyInteractAction,
  type OcclusionBox,
} from './sensorTypes';

export interface EvaluateSensorsInput {
  playerPos: { x: number; y: number; z: number };
  playerRotY?: number;
  sensors: InteractionSensor[];
  occluders?: OcclusionBox[];
  activeHysteresisSensorIds?: { has(id: string): boolean };
  collectRejected?: boolean;
}

export interface RejectedSensorInfo {
  sensorId: string;
  objectName: string;
  reason: 'vertical' | 'distance' | 'facing' | 'occluded';
  distXZ: number;
}

export interface EvaluateSensorsResult {
  activeSensorIds: Set<string>;
  actions: NearbyInteractAction[];
  rejectedNear: RejectedSensorInfo[];
}

export function buildActionsSignature(actions: NearbyInteractAction[]): string {
  if (actions.length === 0) return '';
  let sig = '';
  for (let i = 0; i < actions.length; i++) {
    const a = actions[i];
    if (i > 0) sig += '|';
    sig += `${a.id}:${a.locked ? 1 : 0}:${a.label}:${a.lockReason ?? ''}`;
  }
  return sig;
}

function getDefaultDedupeKey(action: NearbyInteractAction): string {
  if (action.dedupeKey) return action.dedupeKey;
  const t = action.target;
  switch (t.type) {
    case 'npc':
      return `npc:${t.npcId}:${action.uiOverride?.intent ?? 'talk'}`;
    case 'atm':
      return `atm:${t.atmId}`;
    case 'building_enter':
      return `bldg_enter:${t.buildingId}`;
    case 'building_exit':
      return `bldg_exit:${t.buildingId}`;
    case 'building_counter':
      return `bldg_counter:${t.buildingId}:${t.action}`;
    case 'vehicle_board':
      return `veh:${t.vehicleId}:${Boolean(t.asPassenger)}:${action.uiOverride?.intent ?? 'board'}`;
    case 'property':
      return `prop:${t.propertyId}:${action.uiOverride?.intent ?? 'default'}`;
    case 'business':
      return `biz:${t.businessId}:${action.uiOverride?.intent ?? 'visit'}`;
    case 'land_plot':
      return `plot:${t.plotId}:${action.uiOverride?.intent ?? 'info'}`;
    case 'construction':
      return `con:${t.constructionId}`;
    case 'job_site':
      return `job:${t.jobId}:${action.actionId}`;
    case 'clinic':
      return `clinic:${t.clinicId}`;
    case 'dealer':
      return `dealer:${t.dealerId}`;
    case 'emperan':
      return `emperan:${t.spotId}`;
    default:
      return action.id;
  }
}

/**
 * Mengevaluasi seluruh sensor sentuhan secara serempak:
 * 1. Overlap vertikal (Y) dan jarak horizontal dari permukaan kapsul pemain ke sensor
 * 2. Histeresis keluar bagi sensor yang sudah aktif
 * 3. Uji sudut hadap (opsional)
 * 4. Uji garis pandang terhadap dinding / penyekat (LOS)
 * 5. Pengumpulan multi-aksi, deduplikasi, dan pengurutan deterministik
 */
export function evaluateInteractionSensors(input: EvaluateSensorsInput): EvaluateSensorsResult {
  const {
    playerPos,
    playerRotY,
    sensors,
    occluders = [],
    activeHysteresisSensorIds,
    collectRejected = true,
  } = input;

  const cfg = INTERACTION_BALANCE_CONFIG;
  const activeSensorIds = new Set<string>();
  const collected: NearbyInteractAction[] = [];
  const rejectedNear: RejectedSensorInfo[] = [];

  for (let i = 0; i < sensors.length; i++) {
    const sensor = sensors[i];
    if (sensor.actions.length === 0) continue;

    const m = measurePlayerToSensor(
      playerPos.x,
      playerPos.y,
      playerPos.z,
      sensor.geometry,
      cfg.verticalOverlapMarginMeters
    );

    const baseMargin = sensor.sensorMarginOverride ?? cfg.sensorMarginMeters;
    const isHysteresisCandidate = activeHysteresisSensorIds?.has(sensor.id) ?? false;
    const effectiveMaxDist =
      PLAYER_CAPSULE_RADIUS + baseMargin + (isHysteresisCandidate ? cfg.exitHysteresisMeters : 0);

    if (!m.verticalOverlap) {
      if (collectRejected && m.distXZ <= effectiveMaxDist + 1.0) {
        rejectedNear.push({
          sensorId: sensor.id,
          objectName: sensor.objectName,
          reason: 'vertical',
          distXZ: m.distXZ,
        });
      }
      continue;
    }

    if (m.distXZ > effectiveMaxDist) {
      if (collectRejected && m.distXZ <= effectiveMaxDist + 1.5) {
        rejectedNear.push({
          sensorId: sensor.id,
          objectName: sensor.objectName,
          reason: 'distance',
          distXZ: m.distXZ,
        });
      }
      continue;
    }

    const focusX = sensor.focusPoint?.x ?? m.focusX;
    const focusY = sensor.focusPoint?.y ?? m.focusY;
    const focusZ = sensor.focusPoint?.z ?? m.focusZ;

    if (sensor.requireFacing && typeof playerRotY === 'number') {
      const maxDeg = sensor.maxFacingAngleDeg ?? cfg.defaultFacingAngleDeg;
      if (!isWithinFacingCone(playerPos.x, playerPos.z, playerRotY, focusX, focusZ, maxDeg)) {
        if (collectRejected) {
          rejectedNear.push({
            sensorId: sensor.id,
            objectName: sensor.objectName,
            reason: 'facing',
            distXZ: m.distXZ,
          });
        }
        continue;
      }
    }

    const needLos = sensor.requireLineOfSight ?? cfg.requireLineOfSight;
    if (needLos && occluders.length > 0) {
      const clear = hasLineOfSight(
        playerPos.x,
        playerPos.y,
        playerPos.z,
        focusX,
        focusY,
        focusZ,
        occluders,
        sensor.ownerId
      );
      if (!clear) {
        if (collectRejected || isHysteresisCandidate) {
          rejectedNear.push({
            sensorId: sensor.id,
            objectName: sensor.objectName,
            reason: 'occluded',
            distXZ: m.distXZ,
          });
        }
        continue;
      }
    }

    activeSensorIds.add(sensor.id);

    for (let j = 0; j < sensor.actions.length; j++) {
      const spec = sensor.actions[j];
      const weight = cfg.priorityWeights[spec.category] ?? 0;
      const priority = weight + (spec.priorityOffset ?? 0);
      collected.push({
        id: `${sensor.id}::${spec.actionId}`,
        sensorId: sensor.id,
        actionId: spec.actionId,
        target: spec.target,
        label: spec.label,
        objectName: spec.objectName ?? sensor.objectName,
        category: spec.category,
        priority,
        distanceMeters: m.distXZ,
        locked: Boolean(spec.locked),
        lockReason: spec.lockReason,
        dedupeKey: spec.dedupeKey,
        uiOverride: spec.uiOverride,
      });
    }
  }

  // Deduplikasi berdasarkan key objek+aksi (pertahankan yang tidak terkunci / prioritas lebih tinggi / lebih dekat)
  const dedupedMap = new Map<string, NearbyInteractAction>();
  for (let i = 0; i < collected.length; i++) {
    const act = collected[i];
    const dKey = getDefaultDedupeKey(act);
    const existing = dedupedMap.get(dKey);
    if (!existing) {
      dedupedMap.set(dKey, act);
      continue;
    }
    const actBetter =
      (existing.locked && !act.locked) ||
      (existing.locked === act.locked &&
        (act.priority > existing.priority ||
          (act.priority === existing.priority && act.distanceMeters < existing.distanceMeters)));
    if (actBetter) {
      dedupedMap.set(dKey, act);
    }
  }

  const actions = Array.from(dedupedMap.values());
  actions.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    if (Math.abs(a.distanceMeters - b.distanceMeters) > 0.05) {
      return a.distanceMeters - b.distanceMeters;
    }
    return a.id.localeCompare(b.id);
  });

  return {
    activeSensorIds,
    actions,
    rejectedNear,
  };
}

export interface TrackerDebugSnapshot {
  playerPos: { x: number; y: number; z: number };
  totalSensors: number;
  activeSensorIds: string[];
  actions: NearbyInteractAction[];
  rejectedNear: RejectedSensorInfo[];
}

/**
 * Pelacak sensor berbasis status (histeresis waktu keluar + deteksi perubahan event-driven).
 * Menghindari re-render React bila daftar aksi aktif belum berubah.
 */
export class InteractionSensorTracker {
  private readonly activeState = new Map<string, { firstLostAtSec: number | null }>();
  private lastSignature = '__init__';
  private lastActions: NearbyInteractAction[] = [];
  private lastSnapshot: TrackerDebugSnapshot | null = null;

  public reset(): void {
    this.activeState.clear();
    this.lastActions = [];
    if (this.lastSignature !== '') {
      this.lastSignature = '';
    }
    this.lastSnapshot = null;
  }

  public update(params: {
    nowSec: number;
    playerPos: { x: number; y: number; z: number };
    playerRotY?: number;
    sensors: InteractionSensor[];
    occluders?: OcclusionBox[];
    captureDebugSnapshot?: boolean;
  }): { changed: boolean; actions: NearbyInteractAction[] } {
    const cfg = INTERACTION_BALANCE_CONFIG;
    const captureDebug = params.captureDebugSnapshot !== false;

    const result = evaluateInteractionSensors({
      playerPos: params.playerPos,
      playerRotY: params.playerRotY,
      sensors: params.sensors,
      occluders: params.occluders,
      activeHysteresisSensorIds: this.activeState.size > 0 ? this.activeState : undefined,
      collectRejected: captureDebug,
    });

    // Perbarui timer histeresis keluar
    const keptHysteresisIds = new Set<string>();
    for (const sid of result.activeSensorIds) {
      this.activeState.set(sid, { firstLostAtSec: null });
    }

    if (this.activeState.size > 0) {
      for (const [sid, st] of this.activeState.entries()) {
        if (result.activeSensorIds.has(sid)) continue;
        // Jangan pertahankan via histeresis jika terhalang dinding
        let isOccluded = false;
        for (let r = 0; r < result.rejectedNear.length; r++) {
          const rej = result.rejectedNear[r];
          if (rej.sensorId === sid && rej.reason === 'occluded') {
            isOccluded = true;
            break;
          }
        }
        if (isOccluded) {
          this.activeState.delete(sid);
          continue;
        }
        if (st.firstLostAtSec === null) {
          st.firstLostAtSec = params.nowSec;
          keptHysteresisIds.add(sid);
        } else if (params.nowSec - st.firstLostAtSec <= cfg.exitHysteresisSec) {
          keptHysteresisIds.add(sid);
        } else {
          this.activeState.delete(sid);
        }
      }
    }

    // Jika ada sensor dalam masa tenggang waktu histeresis, ambil aksinya dari evaluasi sebelumnya
    let finalActions = result.actions;
    if (keptHysteresisIds.size > 0 && this.lastActions.length > 0) {
      const presentIds = new Set(finalActions.map((a) => a.id));
      const extras = this.lastActions.filter(
        (a) => keptHysteresisIds.has(a.sensorId) && !presentIds.has(a.id)
      );
      if (extras.length > 0) {
        finalActions = [...finalActions, ...extras].sort((a, b) => {
          if (b.priority !== a.priority) return b.priority - a.priority;
          if (Math.abs(a.distanceMeters - b.distanceMeters) > 0.05) {
            return a.distanceMeters - b.distanceMeters;
          }
          return a.id.localeCompare(b.id);
        });
      }
    }

    if (captureDebug) {
      this.lastSnapshot = {
        playerPos: { x: params.playerPos.x, y: params.playerPos.y, z: params.playerPos.z },
        totalSensors: params.sensors.length,
        activeSensorIds: Array.from(this.activeState.keys()),
        actions: finalActions,
        rejectedNear: result.rejectedNear,
      };
    } else {
      this.lastSnapshot = null;
    }

    const nextSig = buildActionsSignature(finalActions);
    const changed = nextSig !== this.lastSignature;
    if (changed) {
      this.lastSignature = nextSig;
      this.lastActions = finalActions;
    }

    return {
      changed,
      actions: changed ? finalActions : this.lastActions,
    };
  }

  public isSensorActive(sensorId: string): boolean {
    return this.activeState.has(sensorId);
  }

  public hasActiveActions(): boolean {
    return this.lastActions.length > 0;
  }

  public getDebugSnapshot(): TrackerDebugSnapshot | null {
    return this.lastSnapshot;
  }
}
