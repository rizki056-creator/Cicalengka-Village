import trafficJson from '../config/traffic.json';

export interface OjekWaypoint {
  x: number;
  z: number;
}

export interface OjekPangkalanCfg {
  id: string;
  label: string;
  x: number;
  z: number;
  spotX: number;
  spotZ: number;
  roadId: string;
}

export interface OjekDestinationCfg {
  id: string;
  label: string;
  category: string;
  x: number;
  z: number;
}

export interface OjekConfig {
  enabled: boolean;
  baseFare: number;
  perMeterFare: number;
  minFare: number;
  maxFare: number;
  rushHours: Array<[number, number]>;
  rushHourMultiplier: number;
  weatherFareMultipliers: Record<string, number>;
  approachSpeedMps: number;
  rideSpeedMps: number;
  approachMinSec: number;
  approachMaxSec: number;
  maxCancelFee: number;
  pangkalanPickupRadiusMeters: number;
  pangkalans: OjekPangkalanCfg[];
  destinations: OjekDestinationCfg[];
}

export const ojekConfig: OjekConfig = ((trafficJson as unknown as { ojek?: OjekConfig }).ojek) ?? {
  enabled: true,
  baseFare: 4000,
  perMeterFare: 65,
  minFare: 5000,
  maxFare: 35000,
  rushHours: [
    [6, 9],
    [16, 19],
  ],
  rushHourMultiplier: 1.25,
  weatherFareMultipliers: {
    cerah: 1.0,
    gerimis: 1.2,
    hujan_deras: 1.45,
  },
  approachSpeedMps: 12,
  rideSpeedMps: 13,
  approachMinSec: 2.5,
  approachMaxSec: 8.5,
  maxCancelFee: 0,
  pangkalanPickupRadiusMeters: 6,
  pangkalans: [],
  destinations: [],
};

interface RoadNode {
  id: string;
  x: number;
  z: number;
}

interface RoadEdge {
  a: number;
  b: number;
  roadId: string;
}

const ROAD_NODES: RoadNode[] = [
  // z = -40 (Jalan Stasiun)
  { id: 'n_w_st', x: -60, z: -40 },
  { id: 'n_ab_st', x: -18, z: -40 },
  { id: 'n_at_st', x: 18, z: -40 },
  { id: 'n_e_st', x: 60, z: -40 },
  // z = -10 (Jalan Raya)
  { id: 'n_w_ry', x: -60, z: -10 },
  { id: 'n_ab_ry', x: -18, z: -10 },
  { id: 'n_at_ry', x: 18, z: -10 },
  { id: 'n_e_ry', x: 60, z: -10 },
  // z = 18 (Jalan Alun Selatan)
  { id: 'n_w_as', x: -60, z: 18 },
  { id: 'n_ab_as', x: -18, z: 18 },
  { id: 'n_at_as', x: 18, z: 18 },
  { id: 'n_e_as', x: 60, z: 18 },
  // z = 48 (Jalan Kampung Selatan)
  { id: 'n_w_ks', x: -60, z: 48 },
  { id: 'n_ab_ks', x: -18, z: 48 },
  { id: 'n_at_ks', x: 18, z: 48 },
  { id: 'n_e_ks', x: 60, z: 48 },
  // z = 66 (Gang Hunian Selatan)
  { id: 'n_ab_gh', x: -18, z: 66 },
  { id: 'n_at_gh', x: 18, z: 66 },
  // Utara rel kereta di Jalan Perumahan Timur
  { id: 'n_e_north', x: 60, z: -73 },
];

const ROAD_EDGES: RoadEdge[] = [
  // EW z = -40
  { a: 0, b: 1, roadId: 'jalan_stasiun' },
  { a: 1, b: 2, roadId: 'jalan_stasiun' },
  { a: 2, b: 3, roadId: 'jalan_stasiun' },
  // EW z = -10
  { a: 4, b: 5, roadId: 'jalan_raya' },
  { a: 5, b: 6, roadId: 'jalan_raya' },
  { a: 6, b: 7, roadId: 'jalan_raya' },
  // EW z = 18
  { a: 8, b: 9, roadId: 'jalan_alun_selatan' },
  { a: 9, b: 10, roadId: 'jalan_alun_selatan' },
  { a: 10, b: 11, roadId: 'jalan_alun_selatan' },
  // EW z = 48
  { a: 12, b: 13, roadId: 'jalan_kampung_selatan' },
  { a: 13, b: 14, roadId: 'jalan_kampung_selatan' },
  { a: 14, b: 15, roadId: 'jalan_kampung_selatan' },
  // EW z = 66
  { a: 16, b: 17, roadId: 'gang_hunian_selatan' },
  // NS x = -60
  { a: 0, b: 4, roadId: 'jalan_barat' },
  { a: 4, b: 8, roadId: 'jalan_barat' },
  { a: 8, b: 12, roadId: 'jalan_barat' },
  // NS x = -18
  { a: 1, b: 5, roadId: 'jalan_alun_barat' },
  { a: 5, b: 9, roadId: 'jalan_alun_barat' },
  { a: 9, b: 13, roadId: 'jalan_alun_barat' },
  { a: 13, b: 16, roadId: 'jalan_alun_barat' },
  // NS x = 18
  { a: 2, b: 6, roadId: 'jalan_alun_timur' },
  { a: 6, b: 10, roadId: 'jalan_alun_timur' },
  { a: 10, b: 14, roadId: 'jalan_alun_timur' },
  { a: 14, b: 17, roadId: 'jalan_alun_timur' },
  // NS x = 60
  { a: 18, b: 3, roadId: 'jalan_perumahan_timur' },
  { a: 3, b: 7, roadId: 'jalan_perumahan_timur' },
  { a: 7, b: 11, roadId: 'jalan_perumahan_timur' },
  { a: 11, b: 15, roadId: 'jalan_perumahan_timur' },
];

export function snapPointToRoad(x: number, z: number): {
  x: number;
  z: number;
  edgeIndex: number;
  roadId: string;
  distMeters: number;
} {
  let bestX = 0;
  let bestZ = -10;
  let bestEdge = 4;
  let bestDist = Infinity;

  for (let i = 0; i < ROAD_EDGES.length; i++) {
    const edge = ROAD_EDGES[i];
    const na = ROAD_NODES[edge.a];
    const nb = ROAD_NODES[edge.b];
    const dx = nb.x - na.x;
    const dz = nb.z - na.z;
    const lenSq = dx * dx + dz * dz;
    const t =
      lenSq > 1e-6
        ? Math.max(0, Math.min(1, ((x - na.x) * dx + (z - na.z) * dz) / lenSq))
        : 0;
    const px = na.x + dx * t;
    const pz = na.z + dz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < bestDist) {
      bestDist = d;
      bestX = Number(px.toFixed(2));
      bestZ = Number(pz.toFixed(2));
      bestEdge = i;
    }
  }

  return {
    x: bestX,
    z: bestZ,
    edgeIndex: bestEdge,
    roadId: ROAD_EDGES[bestEdge].roadId,
    distMeters: Number(bestDist.toFixed(2)),
  };
}

export function computeOjekRoadRoute(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  laneOffsetRatio = 0.25
): { waypoints: OjekWaypoint[]; distanceMeters: number; snappedPickup: OjekWaypoint } {
  const startSnap = snapPointToRoad(fromX, fromZ);
  const endSnap = snapPointToRoad(toX, toZ);

  const nodes: Array<{ x: number; z: number }> = ROAD_NODES.map((n) => ({ x: n.x, z: n.z }));
  const adj = new Map<number, Array<{ to: number; w: number }>>();
  const addEdge = (u: number, v: number) => {
    const w = Math.hypot(nodes[u].x - nodes[v].x, nodes[u].z - nodes[v].z);
    if (!adj.has(u)) adj.set(u, []);
    if (!adj.has(v)) adj.set(v, []);
    adj.get(u)!.push({ to: v, w });
    adj.get(v)!.push({ to: u, w });
  };

  const startIdx = nodes.length;
  nodes.push({ x: startSnap.x, z: startSnap.z });
  const endIdx = nodes.length;
  nodes.push({ x: endSnap.x, z: endSnap.z });

  for (let i = 0; i < ROAD_EDGES.length; i++) {
    const e = ROAD_EDGES[i];
    const hasStart = i === startSnap.edgeIndex;
    const hasEnd = i === endSnap.edgeIndex;
    if (hasStart && hasEnd) {
      const da = Math.hypot(nodes[startIdx].x - nodes[e.a].x, nodes[startIdx].z - nodes[e.a].z);
      const db = Math.hypot(nodes[endIdx].x - nodes[e.a].x, nodes[endIdx].z - nodes[e.a].z);
      if (da <= db) {
        addEdge(e.a, startIdx);
        addEdge(startIdx, endIdx);
        addEdge(endIdx, e.b);
      } else {
        addEdge(e.a, endIdx);
        addEdge(endIdx, startIdx);
        addEdge(startIdx, e.b);
      }
    } else if (hasStart) {
      addEdge(e.a, startIdx);
      addEdge(startIdx, e.b);
    } else if (hasEnd) {
      addEdge(e.a, endIdx);
      addEdge(endIdx, e.b);
    } else {
      addEdge(e.a, e.b);
    }
  }

  // Dijkstra dari startIdx ke endIdx
  const dist = new Array<number>(nodes.length).fill(Infinity);
  const prev = new Array<number>(nodes.length).fill(-1);
  const visited = new Array<boolean>(nodes.length).fill(false);
  dist[startIdx] = 0;

  for (let step = 0; step < nodes.length; step++) {
    let u = -1;
    let bestD = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      if (!visited[i] && dist[i] < bestD) {
        bestD = dist[i];
        u = i;
      }
    }
    if (u === -1 || u === endIdx) break;
    visited[u] = true;
    for (const edge of adj.get(u) || []) {
      const nd = dist[u] + edge.w;
      if (nd < dist[edge.to]) {
        dist[edge.to] = nd;
        prev[edge.to] = u;
      }
    }
  }

  const rawPoints: OjekWaypoint[] = [];
  let cur = endIdx;
  while (cur !== -1) {
    rawPoints.unshift({ x: nodes[cur].x, z: nodes[cur].z });
    cur = prev[cur];
  }
  if (rawPoints.length === 0) {
    rawPoints.push({ x: startSnap.x, z: startSnap.z }, { x: endSnap.x, z: endSnap.z });
  }

  // Filter titik duplikat terlalu dekat (< 0.4m)
  const deduped: OjekWaypoint[] = [];
  for (const pt of rawPoints) {
    const last = deduped[deduped.length - 1];
    if (!last || Math.hypot(pt.x - last.x, pt.z - last.z) >= 0.4) {
      deduped.push({ x: Number(pt.x.toFixed(2)), z: Number(pt.z.toFixed(2)) });
    }
  }
  if (deduped.length === 1) {
    deduped.push({
      x: Number((deduped[0].x + 0.5).toFixed(2)),
      z: deduped[0].z,
    });
  }

  // Terapkan offset lajur kiri Indonesia halus di sepanjang segmen jalan
  const offsetDist = Math.max(0.6, Math.min(1.6, laneOffsetRatio * 5.2));
  const lanePoints: OjekWaypoint[] = deduped.map((pt, idx) => {
    const a = idx === 0 ? pt : deduped[idx - 1];
    const b = idx === deduped.length - 1 ? pt : deduped[idx + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) return pt;
    const ux = dx / len;
    const uz = dz / len;
    // Normal kiri Indonesia untuk (+X, +Z) = (uz, -ux)
    return {
      x: Number((pt.x + uz * offsetDist).toFixed(2)),
      z: Number((pt.z - ux * offsetDist).toFixed(2)),
    };
  });

  let totalMeters = 0;
  for (let i = 1; i < lanePoints.length; i++) {
    totalMeters += Math.hypot(lanePoints[i].x - lanePoints[i - 1].x, lanePoints[i].z - lanePoints[i - 1].z);
  }

  return {
    waypoints: lanePoints,
    distanceMeters: Math.max(12, Math.round(totalMeters)),
    snappedPickup: lanePoints[0] ?? { x: startSnap.x, z: startSnap.z },
  };
}

export function sampleOjekPoseAlongRoute(
  waypoints: OjekWaypoint[],
  progress01: number
): { x: number; z: number; rotY: number } {
  if (!waypoints || waypoints.length === 0) {
    return { x: 0, z: -10, rotY: 0 };
  }
  if (waypoints.length === 1) {
    return { x: waypoints[0].x, z: waypoints[0].z, rotY: 0 };
  }

  const clamped = Math.max(0, Math.min(1, progress01));
  const segLengths: number[] = [];
  let total = 0;
  for (let i = 1; i < waypoints.length; i++) {
    const len = Math.hypot(waypoints[i].x - waypoints[i - 1].x, waypoints[i].z - waypoints[i - 1].z);
    segLengths.push(len);
    total += len;
  }

  if (total < 1e-4) {
    return { x: waypoints[0].x, z: waypoints[0].z, rotY: 0 };
  }

  const targetDist = clamped * total;
  let accum = 0;
  for (let i = 0; i < segLengths.length; i++) {
    const segLen = segLengths[i];
    if (accum + segLen >= targetDist || i === segLengths.length - 1) {
      const a = waypoints[i];
      const b = waypoints[i + 1];
      const localT = segLen > 1e-4 ? Math.max(0, Math.min(1, (targetDist - accum) / segLen)) : 0;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      return {
        x: a.x + dx * localT,
        z: a.z + dz * localT,
        rotY: Math.atan2(dx, dz),
      };
    }
    accum += segLen;
  }

  const last = waypoints[waypoints.length - 1];
  const prev = waypoints[waypoints.length - 2];
  return {
    x: last.x,
    z: last.z,
    rotY: Math.atan2(last.x - prev.x, last.z - prev.z),
  };
}

export function normalizeOjekWeatherKey(weather?: string): 'cerah' | 'gerimis' | 'hujan_deras' {
  const clean = String(weather || 'cerah').trim().toLowerCase();
  if (clean === 'hujan_deras' || clean === 'hujan') return 'hujan_deras';
  if (clean === 'gerimis' || clean === 'mendung') return 'gerimis';
  return 'cerah';
}

export function isOjekRushHour(
  gameHour: number,
  rushHours: Array<[number, number]> = ojekConfig.rushHours
): boolean {
  const h = ((gameHour % 24) + 24) % 24;
  return rushHours.some(([start, end]) => h >= start && h < end);
}

export function computeOjekFare(
  distanceMeters: number,
  gameHour: number,
  weather: string = 'cerah',
  cfg: OjekConfig = ojekConfig
): {
  fare: number;
  distanceMeters: number;
  isRushHour: boolean;
  rushMultiplier: number;
  weatherKey: 'cerah' | 'gerimis' | 'hujan_deras';
  weatherMultiplier: number;
} {
  const dist = Math.max(10, Math.round(distanceMeters));
  const rush = isOjekRushHour(gameHour, cfg.rushHours);
  const rushMultiplier = rush ? cfg.rushHourMultiplier : 1.0;
  const weatherKey = normalizeOjekWeatherKey(weather);
  const weatherMultiplier = cfg.weatherFareMultipliers?.[weatherKey] ?? 1.0;

  const raw = (cfg.baseFare + dist * cfg.perMeterFare) * rushMultiplier * weatherMultiplier;
  const rounded = Math.round(raw / 500) * 500;
  const fare = Math.max(cfg.minFare, Math.min(cfg.maxFare, rounded));

  return {
    fare,
    distanceMeters: dist,
    isRushHour: rush,
    rushMultiplier,
    weatherKey,
    weatherMultiplier,
  };
}

const OJEK_DRIVER_NAMES = [
  'Kang Dedi',
  'Mang Asep',
  'Kang Ujang',
  'Bang Rizal',
  'Kang Ilham',
  'Mang Hendra',
  'Kang Yandi',
  'Kang Fauzan',
];

const OJEK_PLATE_CODES = ['OJ', 'CL', 'BD', 'CG', 'PR', 'KJ'];

export function pickOjekDriverIdentity(seedNumber: number): {
  driverName: string;
  motorModelId: string;
  motorColor: string;
  plateNumber: string;
} {
  const absSeed = Math.abs(Math.floor(seedNumber));
  const driverName = OJEK_DRIVER_NAMES[absSeed % OJEK_DRIVER_NAMES.length];
  const digits = 2100 + (absSeed % 7600);
  const suffix = OJEK_PLATE_CODES[(absSeed >>> 3) % OJEK_PLATE_CODES.length];
  return {
    driverName,
    motorModelId: 'motor_ojek',
    motorColor: '#16A34A',
    plateNumber: `D ${digits} ${suffix}`,
  };
}

export function findOjekDestination(destinationId: string, cfg: OjekConfig = ojekConfig): OjekDestinationCfg | null {
  return cfg.destinations.find((d) => d.id === destinationId) ?? null;
}

export function findNearestPangkalan(
  x: number,
  z: number,
  cfg: OjekConfig = ojekConfig
): { pangkalan: OjekPangkalanCfg; distanceMeters: number } | null {
  let best: OjekPangkalanCfg | null = null;
  let bestDist = Infinity;
  for (const p of cfg.pangkalans) {
    const d = Math.hypot(x - p.spotX, z - p.spotZ);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best ? { pangkalan: best, distanceMeters: bestDist } : null;
}
