import type { OcclusionBox, SensorGeometry } from './sensorTypes';

export const PLAYER_CAPSULE_RADIUS = 0.35;
export const PLAYER_CAPSULE_MIN_Y_OFFSET = 0.05;
export const PLAYER_CAPSULE_MAX_Y_OFFSET = 1.65;
export const PLAYER_CHEST_Y_OFFSET = 0.9;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Mengukur jarak horizontal dari permukaan kapsul/pusat pemain ke geometri sensor
 * serta memverifikasi tumpang-tindih sumbu vertikal (Y).
 */
export function measurePlayerToSensor(
  px: number,
  py: number,
  pz: number,
  geometry: SensorGeometry,
  verticalMarginMeters: number
): { distXZ: number; verticalOverlap: boolean; focusX: number; focusY: number; focusZ: number } {
  const playerMinY = py + PLAYER_CAPSULE_MIN_Y_OFFSET - verticalMarginMeters;
  const playerMaxY = py + PLAYER_CAPSULE_MAX_Y_OFFSET + verticalMarginMeters;
  const boxMinY = geometry.y - geometry.halfH;
  const boxMaxY = geometry.y + geometry.halfH;
  const verticalOverlap = playerMaxY >= boxMinY && playerMinY <= boxMaxY;

  if (geometry.kind === 'circle') {
    const dx = px - geometry.x;
    const dz = pz - geometry.z;
    const centerDist = Math.hypot(dx, dz);
    const distXZ = Math.max(0, centerDist - geometry.radius);
    return {
      distXZ,
      verticalOverlap,
      focusX: geometry.x,
      focusY: geometry.y,
      focusZ: geometry.z,
    };
  }

  const dx = px - geometry.x;
  const dz = pz - geometry.z;
  const rotY = geometry.rotY ?? 0;

  let lx = dx;
  let lz = dz;
  if (Math.abs(rotY) > 1e-5) {
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    lx = dx * c - dz * s;
    lz = dx * s + dz * c;
  }

  const cx = clamp(lx, -geometry.halfW, geometry.halfW);
  const cz = clamp(lz, -geometry.halfD, geometry.halfD);
  const distXZ = Math.hypot(lx - cx, lz - cz);

  return {
    distXZ,
    verticalOverlap,
    focusX: geometry.x,
    focusY: geometry.y,
    focusZ: geometry.z,
  };
}

/**
 * Uji perpotongan segmen 2D (XZ) terhadap OBB penghalang (dinding / sekat / badan bangunan).
 * Menguji t pada rentang [0.02, 0.96] agar titik fokus tepat di permukaan pintu tidak
 * memblokir dirinya sendiri, namun pemain di balik dinding/sisi belakang tetap terblokir.
 */
export function segmentIntersectsOcclusionBox2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  occ: OcclusionBox
): boolean {
  const rotY = occ.rotY ?? 0;
  let lax = ax - occ.x;
  let laz = az - occ.z;
  let lbx = bx - occ.x;
  let lbz = bz - occ.z;

  if (Math.abs(rotY) > 1e-5) {
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    const tax = lax * c - laz * s;
    const taz = lax * s + laz * c;
    const tbx = lbx * c - lbz * s;
    const tbz = lbx * s + lbz * c;
    lax = tax;
    laz = taz;
    lbx = tbx;
    lbz = tbz;
  }

  const dx = lbx - lax;
  const dz = lbz - laz;

  let tMin = 0.02;
  let tMax = 0.96;

  // Slab X
  if (Math.abs(dx) < 1e-7) {
    if (lax < -occ.halfW || lax > occ.halfW) return false;
  } else {
    const inv = 1 / dx;
    let t1 = (-occ.halfW - lax) * inv;
    let t2 = (occ.halfW - lax) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return false;
  }

  // Slab Z
  if (Math.abs(dz) < 1e-7) {
    if (laz < -occ.halfD || laz > occ.halfD) return false;
  } else {
    const inv = 1 / dz;
    let t1 = (-occ.halfD - laz) * inv;
    let t2 = (occ.halfD - laz) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return false;
  }

  return tMax >= tMin;
}

/**
 * Menguji garis pandang bebas hambatan antara posisi dada pemain dan titik fokus sensor.
 */
export function hasLineOfSight(
  px: number,
  py: number,
  pz: number,
  focusX: number,
  focusY: number,
  focusZ: number,
  occluders: OcclusionBox[],
  ignoreOwnerId?: string
): boolean {
  if (occluders.length === 0) return true;
  const rayMinY = Math.min(py + PLAYER_CHEST_Y_OFFSET, focusY);
  const rayMaxY = Math.max(py + PLAYER_CHEST_Y_OFFSET, focusY);

  for (let i = 0; i < occluders.length; i++) {
    const occ = occluders[i];
    if (ignoreOwnerId && occ.ignoreOwnerId === ignoreOwnerId) continue;
    const occMinY = occ.y - occ.halfH;
    const occMaxY = occ.y + occ.halfH;
    if (occMaxY < rayMinY - 0.1 || occMinY > rayMaxY + 0.1) continue;
    if (segmentIntersectsOcclusionBox2D(px, pz, focusX, focusZ, occ)) {
      return false;
    }
  }
  return true;
}

/**
 * Mengecek apakah sensor berada di dalam kerucut sudut hadap pemain (opsional per sensor).
 */
export function isWithinFacingCone(
  px: number,
  pz: number,
  playerRotY: number,
  focusX: number,
  focusZ: number,
  maxAngleDeg: number
): boolean {
  const dx = focusX - px;
  const dz = focusZ - pz;
  const len = Math.hypot(dx, dz);
  if (len <= 0.25) return true;

  const fwdX = Math.sin(playerRotY);
  const fwdZ = Math.cos(playerRotY);
  const dot = clamp((fwdX * dx + fwdZ * dz) / len, -1, 1);
  const angleDeg = (Math.acos(dot) * 180) / Math.PI;
  return angleDeg <= maxAngleDeg;
}
