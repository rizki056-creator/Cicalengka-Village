import {
  INTERACTION_BALANCE_CONFIG,
  type NearbyInteractAction,
  type NearbyInteractTarget,
} from '../world3d/interactions/sensorTypes';

export interface PartitionedActions {
  visibleActions: NearbyInteractAction[];
  overflowActions: NearbyInteractAction[];
}

export function resolveActionList(
  actions: NearbyInteractAction[] = [],
  target: NearbyInteractTarget = null
): NearbyInteractAction[] {
  if (actions.length > 0) return actions;
  if (!target) return [];
  return [
    {
      id: `legacy_${target.type}`,
      sensorId: 'legacy',
      actionId: 'legacy',
      target,
      label: target.label,
      objectName: target.label,
      category: 'service_counter',
      priority: 500,
      distanceMeters: 0,
      locked: false,
    },
  ];
}

export function partitionVisibleActions(
  actions: NearbyInteractAction[],
  maxVisible: number = INTERACTION_BALANCE_CONFIG.maxVisibleButtons
): PartitionedActions {
  const safeMax = Math.max(1, maxVisible);
  return {
    visibleActions: actions.slice(0, safeMax),
    overflowActions: actions.slice(safeMax),
  };
}

export function getActionShortcutLabel(
  index: number,
  bindings: readonly string[] = INTERACTION_BALANCE_CONFIG.actionKeyBindings
): string | null {
  if (index < 0) return null;
  const bound = bindings[index];
  if (bound && bound.trim().length > 0) {
    return bound.trim().toUpperCase();
  }
  if (index < 9) {
    return String(index + 1);
  }
  return null;
}

export function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    Boolean(el.isContentEditable)
  );
}

export interface ShortcutKeyEventLike {
  code?: string;
  key?: string;
  repeat?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  target?: EventTarget | null;
}

export function matchActionShortcutIndex(
  event: ShortcutKeyEventLike,
  visibleCount: number,
  bindings: readonly string[] = INTERACTION_BALANCE_CONFIG.actionKeyBindings
): number | null {
  if (visibleCount <= 0) return null;
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return null;
  if (isEditableKeyboardTarget(event.target ?? null)) return null;

  const code = event.code ?? '';
  const upperKey = (event.key ?? '').toUpperCase();

  for (let i = 0; i < visibleCount; i++) {
    const binding = bindings[i]?.trim().toUpperCase();
    if (binding) {
      if (upperKey === binding || code === `Key${binding}`) {
        return i;
      }
    }
    const digit = String(i + 1);
    if (upperKey === digit || code === `Digit${digit}` || code === `Numpad${digit}`) {
      return i;
    }
  }

  return null;
}

export function summarizeNearbyObjects(actions: NearbyInteractAction[]): {
  hasMultipleObjects: boolean;
  objectNames: string[];
  summaryText: string | null;
} {
  if (actions.length === 0) {
    return { hasMultipleObjects: false, objectNames: [], summaryText: null };
  }
  const seen = new Set<string>();
  const objectNames: string[] = [];
  for (const act of actions) {
    const name = act.objectName?.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    objectNames.push(name);
  }
  if (objectNames.length === 0) {
    return { hasMultipleObjects: false, objectNames: [], summaryText: null };
  }
  if (objectNames.length === 1) {
    return {
      hasMultipleObjects: false,
      objectNames,
      summaryText: objectNames[0],
    };
  }
  return {
    hasMultipleObjects: true,
    objectNames,
    summaryText: `${objectNames.length} objek di sekitar · ${objectNames.slice(0, 2).join(' · ')}`,
  };
}

export function getActionSubtitleText(action: NearbyInteractAction): string | null {
  const objName = action.objectName?.trim() || '';
  const reason = action.lockReason?.trim() || '';
  if (action.locked) {
    if (objName && reason) return `${objName} · ${reason}`;
    if (reason) return `Terkunci · ${reason}`;
    if (objName) return `${objName} · Terkunci`;
    return 'Terkunci';
  }
  return objName || null;
}

export interface ActionVisibilityContext {
  droneMode: boolean;
  activeDriveVehicle: boolean;
  activePassengerVehicle: boolean;
  activeOjekRiding?: boolean;
  activeTrip: boolean;
  activeSleep: boolean;
  decorationMode: boolean;
  anyModalOpen: boolean;
  pendingLocationPrompt: boolean;
  activeNonRouteShift: boolean;
}

export function shouldHideActionButtons(ctx: ActionVisibilityContext): boolean {
  return (
    ctx.droneMode ||
    ctx.activeDriveVehicle ||
    ctx.activePassengerVehicle ||
    Boolean(ctx.activeOjekRiding) ||
    ctx.activeTrip ||
    ctx.activeSleep ||
    ctx.decorationMode ||
    ctx.anyModalOpen ||
    ctx.pendingLocationPrompt ||
    ctx.activeNonRouteShift
  );
}

