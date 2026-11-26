import type { CharacterHeldPropId } from '../assets/CharacterLowPoly';
import type { CarriedWorkItemKind, CarriedWorkObject } from './workTypes';

export interface CarriedItemSpec {
  kind: CarriedWorkItemKind;
  label: string;
  heldProp: CharacterHeldPropId;
  weightSpeedMultiplier: number;
}

export const CARRIED_ITEM_SPECS: Record<CarriedWorkItemKind, CarriedItemSpec> = {
  grocery_bag: {
    kind: 'grocery_bag',
    label: 'Kantong Belanja',
    heldProp: 'grocery_bag',
    weightSpeedMultiplier: 0.97,
  },
  stock_box: {
    kind: 'stock_box',
    label: 'Kardus Stok Rak',
    heldProp: 'stock_box',
    weightSpeedMultiplier: 0.91,
  },
  produce_crate: {
    kind: 'produce_crate',
    label: 'Peti Sayur & Sembako',
    heldProp: 'produce_crate',
    weightSpeedMultiplier: 0.9,
  },
  parcel_box: {
    kind: 'parcel_box',
    label: 'Paket Pengiriman',
    heldProp: 'parcel_box',
    weightSpeedMultiplier: 0.92,
  },
  fabric_roll: {
    kind: 'fabric_roll',
    label: 'Gulungan Kain Tekstil',
    heldProp: 'fabric_roll',
    weightSpeedMultiplier: 0.89,
  },
  machine_oil: {
    kind: 'machine_oil',
    label: 'Kaleng Oli & Perkakas',
    heldProp: 'machine_oil',
    weightSpeedMultiplier: 0.96,
  },
  textbook_stack: {
    kind: 'textbook_stack',
    label: 'Buku Materi & Absensi',
    heldProp: 'buku',
    weightSpeedMultiplier: 0.98,
  },
  evidence_kit: {
    kind: 'evidence_kit',
    label: 'Tas Pemeriksaan & Bukti',
    heldProp: 'evidence_kit',
    weightSpeedMultiplier: 0.96,
  },
  property_dossier: {
    kind: 'property_dossier',
    label: 'Map Berkas Properti / Dinas',
    heldProp: 'property_dossier',
    weightSpeedMultiplier: 0.98,
  },
  coffee_tray: {
    kind: 'coffee_tray',
    label: 'Nampan Pesanan Kafe',
    heldProp: 'coffee_tray',
    weightSpeedMultiplier: 0.94,
  },
};

export function createCarriedWorkObject(params: {
  kind: CarriedWorkItemKind;
  unitKey?: string | null;
  labelOverride?: string;
  stepTag?: string;
  nowMs?: number;
}): CarriedWorkObject {
  const spec = CARRIED_ITEM_SPECS[params.kind];
  const nowMs = params.nowMs ?? Date.now();
  return {
    id: `carry_${params.kind}_${nowMs}`,
    kind: spec.kind,
    label: params.labelOverride?.trim() || spec.label,
    heldProp: spec.heldProp,
    unitKey: params.unitKey ?? null,
    weightSpeedMultiplier: spec.weightSpeedMultiplier,
    pickedAtMs: nowMs,
    stepTag: params.stepTag,
  };
}

export function getCarriedHeldProp(carried: CarriedWorkObject | null | undefined): CharacterHeldPropId {
  return carried?.heldProp ?? 'none';
}

export function getCarriedMovementMultiplier(carried: CarriedWorkObject | null | undefined): number {
  if (!carried) return 1;
  return Math.max(0.75, Math.min(1, carried.weightSpeedMultiplier));
}

export function canAcceptCarriedItem(
  acceptedKinds: readonly CarriedWorkItemKind[] | undefined,
  carried: CarriedWorkObject | null | undefined
): boolean {
  if (!acceptedKinds || acceptedKinds.length === 0) return true;
  if (!carried) return false;
  return acceptedKinds.includes(carried.kind);
}

export function formatCarriedObjectBadge(carried: CarriedWorkObject | null | undefined): string | null {
  if (!carried) return null;
  return `Membawa: ${carried.label}`;
}
