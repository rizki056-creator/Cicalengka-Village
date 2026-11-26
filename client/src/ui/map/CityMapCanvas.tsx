import React, { useId, useMemo, useRef, useState } from 'react';
import type { CharacterDoc, PropertyDoc, VehicleDoc, ZoneId } from '../../types/game';
import type { WorldPoint2D } from '../../world3d/interactions/registry';
import type { ActiveNavigationState } from '../../world3d/interactions/useLocationGate';
import {
  getZoneInteractiveLandmarks,
  getZoneMapGeometry,
  ZONE_META_MAP,
  type MapBuildingTone,
  type MapLandmarkItem,
  type MapPoiCategory,
} from './mapData';

const WORLD_HALF = 120;
const WORLD_SPAN = 240;

export function worldToSvg(v: number): number {
  return v + WORLD_HALF;
}

export function svgToWorld(sv: number): number {
  return sv - WORLD_HALF;
}

const BUILDING_COLORS: Record<
  MapBuildingTone,
  { fill: string; stroke: string; roof: string; ridge: string }
> = {
  transit: { fill: '#1E3A8A', stroke: '#60A5FA', roof: '#2563EB', ridge: '#93C5FD' },
  commercial: { fill: '#78350F', stroke: '#F59E0B', roof: '#B45309', ridge: '#FCD34D' },
  civic: { fill: '#3730A3', stroke: '#A78BFA', roof: '#4F46E5', ridge: '#C4B5FD' },
  health_edu: { fill: '#115E59', stroke: '#2DD4BF', roof: '#0D9488', ridge: '#99F6E4' },
  residential: { fill: '#334155', stroke: '#64748B', roof: '#475569', ridge: '#94A3B8' },
  industrial: { fill: '#3F3F46', stroke: '#A1A1AA', roof: '#52525B', ridge: '#D4D4D8' },
  sport: { fill: '#14532D', stroke: '#4ADE80', roof: '#15803D', ridge: '#86EFAC' },
  landmark: { fill: '#365314', stroke: '#A3E635', roof: '#4D7C0F', ridge: '#BEF264' },
};

export interface CustomMapPin {
  x: number;
  z: number;
  label: string;
}

export interface MapRemotePlayerPin {
  uid: string;
  name: string;
  x: number;
  z: number;
  zone?: ZoneId | string;
}

export interface CityMapCanvasProps {
  viewedZone: ZoneId;
  playerZone: ZoneId;
  playerPos: WorldPoint2D;
  playerYaw?: number;
  activeNav: ActiveNavigationState | null;
  vehicles?: VehicleDoc[];
  remotePlayers?: MapRemotePlayerPin[];
  activeOjek?: CharacterDoc['activeOjekRide'] | null;
  homeProperty?: PropertyDoc | null;
  mode: 'minimap' | 'preview' | 'atlas';
  zoom?: number;
  panCenter?: { x: number; z: number };
  followPlayer?: boolean;
  activeCategory?: MapPoiCategory;
  searchQuery?: string;
  selectedLandmarkId?: string | null;
  customPin?: CustomMapPin | null;
  showLabels?: boolean;
  showVehicles?: boolean;
  showPlayers?: boolean;
  className?: string;
  onSelectLandmark?: (lm: MapLandmarkItem) => void;
  onSelectVehicle?: (v: VehicleDoc) => void;
  onSelectPlayer?: (p: MapRemotePlayerPin) => void;
  onSelectWorldPoint?: (pt: WorldPoint2D) => void;
  onHoverWorldPoint?: (pt: WorldPoint2D | null) => void;
  onDoubleClickPoint?: (pt: WorldPoint2D) => void;
  onPanChange?: (nextCenter: { x: number; z: number }) => void;
  onWheelZoom?: (deltaY: number) => void;
  onCanvasClick?: () => void;
}

export const CityMapCanvas: React.FC<CityMapCanvasProps> = ({
  viewedZone,
  playerZone,
  playerPos,
  playerYaw = 0,
  activeNav,
  vehicles = [],
  remotePlayers = [],
  activeOjek = null,
  homeProperty = null,
  mode,
  zoom = 1,
  panCenter,
  followPlayer = false,
  activeCategory = 'all',
  searchQuery = '',
  selectedLandmarkId = null,
  customPin = null,
  showLabels = true,
  showVehicles = true,
  showPlayers = true,
  className = '',
  onSelectLandmark,
  onSelectVehicle,
  onSelectPlayer,
  onSelectWorldPoint,
  onHoverWorldPoint,
  onDoubleClickPoint,
  onPanChange,
  onWheelZoom,
  onCanvasClick,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoveredLandmarkId, setHoveredLandmarkId] = useState<string | null>(null);
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startClientX: number;
    startClientY: number;
    startCenterX: number;
    startCenterZ: number;
  }>({
    active: false,
    moved: false,
    startClientX: 0,
    startClientY: 0,
    startCenterX: 0,
    startCenterZ: 0,
  });

  const zoneMeta = ZONE_META_MAP[viewedZone];
  const geom = useMemo(() => getZoneMapGeometry(viewedZone), [viewedZone]);
  const allLandmarks = useMemo(
    () => getZoneInteractiveLandmarks(viewedZone, homeProperty),
    [viewedZone, homeProperty]
  );

  const visibleLandmarks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allLandmarks.filter((lm) => {
      if (activeCategory !== 'all' && lm.category !== activeCategory) return false;
      if (q && !lm.label.toLowerCase().includes(q) && !lm.id.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allLandmarks, activeCategory, searchQuery]);

  const zoneVehicles = useMemo(
    () =>
      showVehicles
        ? vehicles.filter(
            (v) => v.status === 'parked' && (v.parkedPos?.zone || 'cicalengka') === viewedZone
          )
        : [],
    [showVehicles, vehicles, viewedZone]
  );

  const zonePlayers = useMemo(
    () =>
      showPlayers
        ? remotePlayers.filter((p) => (p.zone || 'cicalengka') === viewedZone)
        : [],
    [showPlayers, remotePlayers, viewedZone]
  );

  const clampedZoom = Math.max(1, Math.min(4.5, zoom));
  const viewSize = WORLD_SPAN / clampedZoom;
  const rawCenterX =
    followPlayer && playerZone === viewedZone ? playerPos.x : panCenter?.x ?? 0;
  const rawCenterZ =
    followPlayer && playerZone === viewedZone ? playerPos.z : panCenter?.z ?? 0;

  const halfView = viewSize / 2;
  const minBound = -WORLD_HALF + halfView;
  const maxBound = WORLD_HALF - halfView;
  const clampedCX =
    minBound <= maxBound ? Math.max(minBound, Math.min(maxBound, rawCenterX)) : 0;
  const clampedCZ =
    minBound <= maxBound ? Math.max(minBound, Math.min(maxBound, rawCenterZ)) : 0;

  const vbX = worldToSvg(clampedCX) - halfView;
  const vbY = worldToSvg(clampedCZ) - halfView;

  const playerHere = playerZone === viewedZone;
  const pxSvg = worldToSvg(playerPos.x);
  const pzSvg = worldToSvg(playerPos.z);
  const playerArrowDeg = 180 - (playerYaw * 180) / Math.PI;

  const invScale = 1 / Math.pow(clampedZoom, 0.58);
  const markerScale = mode === 'minimap' ? 1.15 : mode === 'preview' ? 1.0 : invScale;

  const polylinePoints =
    activeNav && activeNav.destination.zone === viewedZone
      ? activeNav.waypoints
          .map((p) => `${worldToSvg(p.x).toFixed(1)},${worldToSvg(p.z).toFixed(1)}`)
          .join(' ')
      : '';

  const ojekRoute =
    activeOjek && viewedZone === 'cicalengka'
      ? activeOjek.status === 'approaching' && activeOjek.approachWaypoints?.length
        ? activeOjek.approachWaypoints
        : activeOjek.waypoints
      : null;

  const ojekPoints =
    ojekRoute && ojekRoute.length > 0
      ? ojekRoute
          .map((p) => `${worldToSvg(p.x).toFixed(1)},${worldToSvg(p.z).toFixed(1)}`)
          .join(' ')
      : '';

  const convertClientToWorld = (clientX: number, clientY: number): WorldPoint2D | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const ctm = svg.getScreenCTM();
    if (ctm) {
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const transformed = pt.matrixTransform(ctm.inverse());
      return {
        x: Math.max(-WORLD_HALF, Math.min(WORLD_HALF, svgToWorld(transformed.x))),
        z: Math.max(-WORLD_HALF, Math.min(WORLD_HALF, svgToWorld(transformed.y))),
      };
    }
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const rx = (clientX - rect.left) / rect.width;
    const ry = (clientY - rect.top) / rect.height;
    return {
      x: svgToWorld(vbX + rx * viewSize),
      z: svgToWorld(vbY + ry * viewSize),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (mode !== 'atlas' || !onPanChange) return;
    if ((e.target as HTMLElement)?.closest('[data-map-pin="true"]')) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      active: true,
      moved: false,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCenterX: clampedCX,
      startCenterZ: clampedCZ,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (mode === 'atlas' && onHoverWorldPoint) {
      const hoverPt = convertClientToWorld(e.clientX, e.clientY);
      if (hoverPt) onHoverWorldPoint(hoverPt);
    }
    if (!dragRef.current.active || mode !== 'atlas' || !onPanChange) return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dxPx = e.clientX - dragRef.current.startClientX;
    const dyPx = e.clientY - dragRef.current.startClientY;
    if (Math.hypot(dxPx, dyPx) > 4) {
      dragRef.current.moved = true;
    }
    const scalePerPx = viewSize / Math.min(rect.width, rect.height);
    onPanChange({
      x: dragRef.current.startCenterX - dxPx * scalePerPx,
      z: dragRef.current.startCenterZ - dyPx * scalePerPx,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    dragRef.current.moved = false;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (!wasMoved) {
      if (
        mode === 'atlas' &&
        onSelectWorldPoint &&
        !(e.target as HTMLElement)?.closest('[data-map-pin="true"]')
      ) {
        const pt = convertClientToWorld(e.clientX, e.clientY);
        if (pt) onSelectWorldPoint(pt);
      } else if (onCanvasClick) {
        onCanvasClick();
      }
    }
  };

  const bgId = `bg_${uid}`;
  const sawahPatId = `sawah_${uid}`;
  const waterGradId = `water_${uid}`;
  const gridPatId = `grid_${uid}`;
  const coneGradId = `cone_${uid}`;
  const glowId = `glow_${uid}`;

  const gridLines = [-80, -40, 0, 40, 80];

  const isSearchingOrFiltering = searchQuery.trim().length > 0 || activeCategory !== 'all';

  return (
    <svg
      ref={svgRef}
      viewBox={`${vbX.toFixed(2)} ${vbY.toFixed(2)} ${viewSize.toFixed(2)} ${viewSize.toFixed(2)}`}
      preserveAspectRatio="xMidYMid meet"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={() => {
        if (mode === 'atlas' && onHoverWorldPoint) onHoverWorldPoint(null);
      }}
      onDoubleClick={(e) => {
        if (mode === 'atlas' && onDoubleClickPoint) {
          const pt = convertClientToWorld(e.clientX, e.clientY);
          if (pt) onDoubleClickPoint(pt);
        }
      }}
      onWheel={(e) => {
        if (mode === 'atlas' && onWheelZoom) {
          e.preventDefault();
          onWheelZoom(e.deltaY);
        }
      }}
      onClick={() => {
        if (mode !== 'atlas' && onCanvasClick) onCanvasClick();
      }}
      className={`select-none touch-none ${className}`}
      role="img"
      aria-label={`Peta ${zoneMeta.label}`}
    >
      <defs>
        <radialGradient id={bgId} cx="50%" cy="46%" r="72%">
          <stop offset="0%" stopColor={zoneMeta.groundAccentColor} />
          <stop offset="68%" stopColor={zoneMeta.groundColor} />
          <stop offset="100%" stopColor="#0B121D" />
        </radialGradient>

        <pattern
          id={sawahPatId}
          width="5"
          height="5"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(24)"
        >
          <rect width="5" height="5" fill="#1F4E2E" fillOpacity="0.72" />
          <line x1="0" y1="0" x2="0" y2="5" stroke="#65A30D" strokeWidth="1.05" strokeOpacity="0.52" />
          <line x1="2.5" y1="0" x2="2.5" y2="5" stroke="#3F6212" strokeWidth="0.55" strokeOpacity="0.45" />
        </pattern>

        <linearGradient id={waterGradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0E7490" />
          <stop offset="55%" stopColor="#0284C7" />
          <stop offset="100%" stopColor="#0369A1" />
        </linearGradient>

        <pattern id={gridPatId} width="20" height="20" patternUnits="userSpaceOnUse">
          <path
            d="M 20 0 L 0 0 0 20"
            fill="none"
            stroke="rgba(148,163,184,0.065)"
            strokeWidth="0.42"
          />
        </pattern>

        <linearGradient id={coneGradId} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#F87171" stopOpacity="0.52" />
          <stop offset="100%" stopColor="#F87171" stopOpacity="0" />
        </linearGradient>

        <filter id={glowId} x="-35%" y="-35%" width="170%" height="170%">
          <feGaussianBlur stdDeviation="1.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Latar Topografi & Grid */}
      <rect x="0" y="0" width={WORLD_SPAN} height={WORLD_SPAN} fill={`url(#${bgId})`} />
      <rect x="0" y="0" width={WORLD_SPAN} height={WORLD_SPAN} fill={`url(#${gridPatId})`} />

      {/* Kontur Pegunungan & Lembah */}
      {(viewedZone === 'nagreg' || viewedZone === 'cicalengka' || viewedZone === 'rancaekek') && (
        <g opacity="0.3" fill="none" stroke="#4ADE80" strokeWidth="0.55">
          <ellipse cx="22" cy="18" rx="26" ry="15" />
          <ellipse cx="22" cy="18" rx="16" ry="9" />
          <ellipse cx="218" cy="22" rx="28" ry="16" />
          <ellipse cx="218" cy="22" rx="16" ry="9" />
          <ellipse cx="216" cy="216" rx="24" ry="16" />
          {viewedZone === 'nagreg' && (
            <>
              <ellipse cx="120" cy="18" rx="44" ry="14" stroke="#A78BFA" />
              <ellipse cx="120" cy="220" rx="52" ry="16" stroke="#A78BFA" />
            </>
          )}
        </g>
      )}

      {/* Garis Sektor 40m */}
      {mode !== 'minimap' &&
        gridLines.map((g) => (
          <g key={`grid_${g}`} opacity="0.2">
            <line
              x1={worldToSvg(g)}
              y1="0"
              x2={worldToSvg(g)}
              y2={WORLD_SPAN}
              stroke="#94A3B8"
              strokeWidth="0.35"
              strokeDasharray="1.5 2.5"
            />
            <line
              x1="0"
              y1={worldToSvg(g)}
              x2={WORLD_SPAN}
              y2={worldToSvg(g)}
              stroke="#94A3B8"
              strokeWidth="0.35"
              strokeDasharray="1.5 2.5"
            />
          </g>
        ))}

      {/* Area Hijau, Perairan (Empang/Irigasi), Sawah & Alun-Alun */}
      {geom.areas.map((area) => {
        const ax = worldToSvg(area.minX);
        const az = worldToSvg(area.minZ);
        if (area.kind === 'water') {
          return (
            <g key={area.id}>
              <rect
                x={ax}
                y={az}
                width={area.width}
                height={area.depth}
                rx={area.width > 4 ? '2.2' : '0.4'}
                fill={`url(#${waterGradId})`}
                fillOpacity="0.86"
                stroke="#38BDF8"
                strokeOpacity="0.65"
                strokeWidth="0.55"
              />
              {area.width > 4 && (
                <>
                  <path
                    d={`M ${ax + 2} ${az + area.depth * 0.38} Q ${ax + area.width * 0.5} ${az + area.depth * 0.3} ${ax + area.width - 2} ${az + area.depth * 0.38}`}
                    fill="none"
                    stroke="#BAE6FD"
                    strokeOpacity="0.55"
                    strokeWidth="0.45"
                  />
                  <path
                    d={`M ${ax + 2.5} ${az + area.depth * 0.65} Q ${ax + area.width * 0.5} ${az + area.depth * 0.58} ${ax + area.width - 2.5} ${az + area.depth * 0.65}`}
                    fill="none"
                    stroke="#BAE6FD"
                    strokeOpacity="0.42"
                    strokeWidth="0.4"
                  />
                </>
              )}
              {mode === 'atlas' && area.label && (
                <text
                  x={ax + area.width / 2}
                  y={az + area.depth / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={2.8 * invScale}
                  fontWeight="700"
                  fill="#E0F2FE"
                  opacity="0.9"
                >
                  {area.label}
                </text>
              )}
            </g>
          );
        }
        if (area.kind === 'sawah') {
          return (
            <g key={area.id}>
              <rect
                x={ax}
                y={az}
                width={area.width}
                height={area.depth}
                rx="2.5"
                fill={`url(#${sawahPatId})`}
                stroke="#65A30D"
                strokeOpacity="0.7"
                strokeWidth="0.65"
              />
              {mode === 'atlas' && area.label && (
                <text
                  x={ax + area.width / 2}
                  y={az + area.depth / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={3.2 * invScale}
                  fontWeight="700"
                  fill="#D9F99D"
                  opacity="0.82"
                  stroke="#14532D"
                  strokeWidth={0.7 * invScale}
                  paintOrder="stroke"
                >
                  {area.label}
                </text>
              )}
            </g>
          );
        }
        if (area.kind === 'forest') {
          return (
            <g key={area.id}>
              <rect
                x={ax}
                y={az}
                width={area.width}
                height={area.depth}
                rx="5"
                fill="#14532D"
                fillOpacity="0.48"
                stroke="#22C55E"
                strokeOpacity="0.28"
                strokeWidth="0.6"
              />
              <circle cx={ax + area.width * 0.25} cy={az + area.depth * 0.35} r="3.2" fill="#166534" fillOpacity="0.6" />
              <circle cx={ax + area.width * 0.58} cy={az + area.depth * 0.55} r="3.8" fill="#15803D" fillOpacity="0.55" />
              <circle cx={ax + area.width * 0.78} cy={az + area.depth * 0.32} r="2.9" fill="#166534" fillOpacity="0.6" />
            </g>
          );
        }
        return (
          <g key={area.id}>
            <rect
              x={ax}
              y={az}
              width={area.width}
              height={area.depth}
              rx="2.5"
              fill="#1E4D3E"
              stroke="#34D399"
              strokeOpacity="0.5"
              strokeWidth="0.7"
            />
            <rect
              x={ax + area.width * 0.12}
              y={az + area.depth * 0.12}
              width={area.width * 0.76}
              height={area.depth * 0.76}
              rx="1.8"
              fill="#286E58"
              fillOpacity="0.88"
            />
            {/* Jalur pejalan kaki menyilang di taman */}
            <line
              x1={ax + area.width * 0.5}
              y1={az + 0.6}
              x2={ax + area.width * 0.5}
              y2={az + area.depth - 0.6}
              stroke="#94A3B8"
              strokeOpacity="0.32"
              strokeWidth="1.2"
            />
            <line
              x1={ax + 0.6}
              y1={az + area.depth * 0.5}
              x2={ax + area.width - 0.6}
              y2={az + area.depth * 0.5}
              stroke="#94A3B8"
              strokeOpacity="0.32"
              strokeWidth="1.2"
            />
          </g>
        );
      })}

      {/* Detail Alun-Alun (Pendopo, Pohon Beringin & Lapak Payung) */}
      {geom.plazaFeatures.map((feat) => {
        const fx = worldToSvg(feat.x);
        const fz = worldToSvg(feat.z);
        if (feat.kind === 'beringin') {
          const r = feat.radius ?? 3.2;
          return (
            <g key={feat.id}>
              <circle cx={fx + 0.6} cy={fz + 0.7} r={r} fill="#020617" fillOpacity="0.35" />
              <circle cx={fx} cy={fz} r={r} fill="#15803D" stroke="#4ADE80" strokeWidth="0.55" />
              <circle cx={fx - 0.6} cy={fz - 0.5} r={r * 0.55} fill="#22C55E" fillOpacity="0.45" />
            </g>
          );
        }
        if (feat.kind === 'pendopo') {
          const w = feat.width ?? 4.2;
          const d = feat.depth ?? 4.2;
          return (
            <g key={feat.id}>
              <rect
                x={fx - w / 2}
                y={fz - d / 2}
                width={w}
                height={d}
                rx="0.7"
                fill="#92400E"
                stroke="#FBBF24"
                strokeWidth="0.5"
              />
              <line
                x1={fx - w / 2}
                y1={fz - d / 2}
                x2={fx + w / 2}
                y2={fz + d / 2}
                stroke="#FDE68A"
                strokeOpacity="0.45"
                strokeWidth="0.35"
              />
              <line
                x1={fx + w / 2}
                y1={fz - d / 2}
                x2={fx - w / 2}
                y2={fz + d / 2}
                stroke="#FDE68A"
                strokeOpacity="0.45"
                strokeWidth="0.35"
              />
            </g>
          );
        }
        return (
          <circle
            key={feat.id}
            cx={fx}
            cy={fz}
            r={(feat.radius ?? 1.2) * 0.85}
            fill={feat.color ?? '#FBBF24'}
            stroke="#0F172A"
            strokeWidth="0.35"
          />
        );
      })}

      {/* Lapisan Trotoar Jalan */}
      {geom.roads.map((r) => (
        <rect
          key={`sw_${r.id}`}
          x={worldToSvg(r.sidewalkMinX)}
          y={worldToSvg(r.sidewalkMinZ)}
          width={r.sidewalkWidth}
          height={r.sidewalkDepth}
          rx="1.2"
          fill="#475569"
          fillOpacity="0.65"
        />
      ))}

      {/* Lapisan Aspal Jalan + Marka + Zebra Cross */}
      {geom.roads.map((r) => (
        <g key={`rd_${r.id}`}>
          <rect
            x={worldToSvg(r.minX)}
            y={worldToSvg(r.minZ)}
            width={r.width}
            height={r.depth}
            rx="0.6"
            fill={r.hierarchy === 'arteri' ? '#0F172A' : r.hierarchy === 'kolektor' ? '#172033' : '#1E293B'}
            stroke={r.hierarchy === 'arteri' ? '#334155' : '#293548'}
            strokeWidth="0.4"
          />
          {r.hierarchy === 'arteri' && (
            <line
              x1={r.horizontal ? worldToSvg(r.minX + 3) : worldToSvg(r.minX + r.width / 2)}
              y1={r.horizontal ? worldToSvg(r.minZ + r.depth / 2) : worldToSvg(r.minZ + 3)}
              x2={r.horizontal ? worldToSvg(r.minX + r.width - 3) : worldToSvg(r.minX + r.width / 2)}
              y2={r.horizontal ? worldToSvg(r.minZ + r.depth / 2) : worldToSvg(r.minZ + r.depth - 3)}
              stroke="#FBBF24"
              strokeOpacity="0.68"
              strokeWidth="0.58"
              strokeDasharray="3.2 2.4"
            />
          )}
          {r.hierarchy === 'kolektor' && (
            <line
              x1={r.horizontal ? worldToSvg(r.minX + 3) : worldToSvg(r.minX + r.width / 2)}
              y1={r.horizontal ? worldToSvg(r.minZ + r.depth / 2) : worldToSvg(r.minZ + 3)}
              x2={r.horizontal ? worldToSvg(r.minX + r.width - 3) : worldToSvg(r.minX + r.width / 2)}
              y2={r.horizontal ? worldToSvg(r.minZ + r.depth / 2) : worldToSvg(r.minZ + r.depth - 3)}
              stroke="#CBD5E1"
              strokeOpacity="0.22"
              strokeWidth="0.36"
              strokeDasharray="2.5 2.5"
            />
          )}
          {r.horizontal &&
            r.crosswalksAt?.map((cx) => (
              <line
                key={`cw_${r.id}_${cx}`}
                x1={worldToSvg(cx)}
                y1={worldToSvg(r.minZ + 0.8)}
                x2={worldToSvg(cx)}
                y2={worldToSvg(r.minZ + r.depth - 0.8)}
                stroke="#F8FAFC"
                strokeOpacity="0.42"
                strokeWidth="2.2"
                strokeDasharray="0.9 0.9"
              />
            ))}
        </g>
      ))}

      {/* Jalur Rel Kereta Api Ganda + Bantalan */}
      {geom.rails.map((rail) => {
        const ySvg = worldToSvg(rail.yZ);
        const x1 = worldToSvg(rail.minX);
        const x2 = worldToSvg(rail.maxX);
        return (
          <g key={rail.id}>
            <rect
              x={x1}
              y={ySvg - 2.8}
              width={x2 - x1}
              height={5.6}
              fill="#292524"
              fillOpacity="0.88"
            />
            <line
              x1={x1}
              y1={ySvg}
              x2={x2}
              y2={ySvg}
              stroke="#78716C"
              strokeWidth="3.8"
              strokeDasharray="0.9 2.1"
            />
            <line x1={x1} y1={ySvg - 1.1} x2={x2} y2={ySvg - 1.1} stroke="#E2E8F0" strokeWidth="0.65" />
            <line x1={x1} y1={ySvg + 1.1} x2={x2} y2={ySvg + 1.1} stroke="#E2E8F0" strokeWidth="0.65" />
            {rail.crossingX !== null && (
              <rect
                x={worldToSvg(rail.crossingX - rail.crossingWidth / 2)}
                y={ySvg - 3.4}
                width={rail.crossingWidth}
                height={6.8}
                rx="0.9"
                fill="#F59E0B"
                fillOpacity="0.38"
                stroke="#FBBF24"
                strokeWidth="0.6"
              />
            )}
          </g>
        );
      })}

      {/* Footprint Bangunan Riil dengan Detail Atap Arsitektural */}
      {geom.buildings.map((b) => {
        const palette = BUILDING_COLORS[b.tone];
        const bx = worldToSvg(b.x - b.width / 2);
        const bz = worldToSvg(b.z - b.depth / 2);
        const isWide = b.width >= b.depth;
        return (
          <g key={b.id}>
            <rect
              x={bx + 0.7}
              y={bz + 0.9}
              width={b.width}
              height={b.depth}
              rx="1.1"
              fill="#020617"
              fillOpacity="0.5"
            />
            <rect
              x={bx}
              y={bz}
              width={b.width}
              height={b.depth}
              rx="1.1"
              fill={palette.fill}
              stroke={palette.stroke}
              strokeOpacity="0.78"
              strokeWidth="0.55"
            />
            <rect
              x={bx + b.width * 0.16}
              y={bz + b.depth * 0.16}
              width={b.width * 0.68}
              height={b.depth * 0.68}
              rx="0.6"
              fill={palette.roof}
              fillOpacity="0.65"
            />
            {b.tone === 'sport' ? (
              <circle
                cx={bx + b.width / 2}
                cy={bz + b.depth / 2}
                r={Math.min(b.width, b.depth) * 0.2}
                fill="none"
                stroke={palette.ridge}
                strokeOpacity="0.7"
                strokeWidth="0.45"
              />
            ) : (
              <line
                x1={isWide ? bx + b.width * 0.22 : bx + b.width / 2}
                y1={isWide ? bz + b.depth / 2 : bz + b.depth * 0.22}
                x2={isWide ? bx + b.width * 0.78 : bx + b.width / 2}
                y2={isWide ? bz + b.depth / 2 : bz + b.depth * 0.78}
                stroke={palette.ridge}
                strokeOpacity="0.52"
                strokeWidth="0.48"
                strokeLinecap="round"
              />
            )}
          </g>
        );
      })}

      {/* Label Distrik Halus & Nama Jalan Utama (Mode Atlas) */}
      {mode === 'atlas' && showLabels && (
        <g className="pointer-events-none">
          {geom.districtLabels.map((dl) => (
            <text
              key={dl.id}
              x={worldToSvg(dl.x)}
              y={worldToSvg(dl.z)}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={3.2 * invScale}
              fontWeight="800"
              letterSpacing="0.14em"
              fill="#94A3B8"
              fillOpacity="0.42"
            >
              {dl.label}
            </text>
          ))}
          {geom.roads
            .filter((r) => r.hierarchy === 'arteri')
            .map((r) => (
              <text
                key={`rlbl_${r.id}`}
                x={worldToSvg(r.minX + r.width / 2)}
                y={worldToSvg(r.minZ + r.depth / 2)}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={3.0 * invScale}
                fontWeight="700"
                letterSpacing="0.06em"
                fill="#F8FAFC"
                fillOpacity="0.68"
                stroke="#0F172A"
                strokeWidth={0.85 * invScale}
                paintOrder="stroke"
              >
                {r.label.toUpperCase()}
              </text>
            ))}
        </g>
      )}

      {/* Rute Ojek Aktif jika sedang memesan CikOjek */}
      {activeOjek && ojekPoints && (
        <g>
          <polyline
            points={ojekPoints}
            fill="none"
            stroke="#10B981"
            strokeOpacity="0.65"
            strokeWidth={2.2 * markerScale}
            strokeDasharray={`${2.6 * markerScale} ${1.8 * markerScale}`}
            strokeLinecap="round"
          />
          <circle
            cx={worldToSvg(activeOjek.destination.x)}
            cy={worldToSvg(activeOjek.destination.z)}
            r={3.2 * markerScale}
            fill="#10B981"
            stroke="#FFFFFF"
            strokeWidth={0.8 * markerScale}
          />
        </g>
      )}

      {/* Pemain Lain Online di Zona Ini */}
      {zonePlayers.map((rp) => {
        const px = worldToSvg(rp.x);
        const pz = worldToSvg(rp.z);
        const r = 2.6 * markerScale;
        return (
          <g
            key={`rp_${rp.uid}`}
            data-map-pin={mode === 'atlas' ? 'true' : undefined}
            className={mode === 'atlas' && onSelectPlayer ? 'cursor-pointer' : undefined}
            onClick={(e) => {
              if (mode === 'atlas' && onSelectPlayer) {
                e.stopPropagation();
                onSelectPlayer(rp);
              }
            }}
          >
            <title>{`Warga: ${rp.name}`}</title>
            <circle
              cx={px}
              cy={pz}
              r={r * 1.55}
              fill="#22D3EE"
              fillOpacity="0.22"
            />
            <circle
              cx={px}
              cy={pz}
              r={r}
              fill="#06B6D4"
              stroke="#FFFFFF"
              strokeWidth={0.7 * markerScale}
            />
            {mode === 'atlas' && showLabels && clampedZoom >= 1.55 && (
              <text
                x={px}
                y={pz - r - 1.4 * invScale}
                textAnchor="middle"
                fontSize={2.7 * invScale}
                fontWeight="700"
                fill="#A5F3FC"
                stroke="#090D16"
                strokeWidth={0.9 * invScale}
                paintOrder="stroke"
              >
                {rp.name}
              </text>
            )}
          </g>
        );
      })}

      {/* Kendaraan Pribadi yang Terparkir */}
      {zoneVehicles.map((v) => {
        const vx = worldToSvg(v.parkedPos.x);
        const vz = worldToSvg(v.parkedPos.z);
        const size = 4.4 * markerScale;
        return (
          <g
            key={v.id}
            data-map-pin={mode === 'atlas' ? 'true' : undefined}
            className={mode === 'atlas' && onSelectVehicle ? 'cursor-pointer' : undefined}
            onClick={(e) => {
              if (mode === 'atlas' && onSelectVehicle) {
                e.stopPropagation();
                onSelectVehicle(v);
              }
            }}
          >
            <title>{`${v.name} (${v.plateNumber})`}</title>
            <rect
              x={vx - size / 2}
              y={vz - size / 2}
              width={size}
              height={size}
              rx={1.1 * markerScale}
              fill="#F59E0B"
              stroke="#0F172A"
              strokeWidth={0.9 * markerScale}
            />
            <circle cx={vx} cy={vz} r={size * 0.22} fill="#FEF3C7" />
          </g>
        );
      })}

      {/* Pin Landmark Interaktif */}
      {visibleLandmarks.map((lm) => {
        const lx = worldToSvg(lm.x);
        const lz = worldToSvg(lm.z);
        const isSelected = selectedLandmarkId === lm.id;
        const isHovered = hoveredLandmarkId === lm.id;
        const pinRadius =
          mode === 'minimap'
            ? lm.isGate
              ? 3.2
              : lm.priority === 1
                ? 2.7
                : 2.0
            : mode === 'preview'
              ? isSelected
                ? 5.2
                : 3.5
              : (isSelected || isHovered ? 5.6 : lm.isGate ? 4.5 : lm.priority === 1 ? 4.1 : 3.2) *
                invScale;

        const shouldShowAtlasLabel =
          mode === 'atlas' &&
          (isSelected ||
            isHovered ||
            (showLabels &&
              (isSearchingOrFiltering ||
                lm.priority === 1 ||
                (lm.priority === 2 && clampedZoom >= 1.45) ||
                (lm.priority === 3 && clampedZoom >= 2.05))));

        return (
          <g
            key={lm.id}
            data-map-pin={mode !== 'minimap' ? 'true' : undefined}
            className={onSelectLandmark ? 'cursor-pointer' : undefined}
            onMouseEnter={() => {
              if (mode === 'atlas') setHoveredLandmarkId(lm.id);
            }}
            onMouseLeave={() => {
              if (mode === 'atlas') {
                setHoveredLandmarkId((prev) => (prev === lm.id ? null : prev));
              }
            }}
            onClick={(e) => {
              if (onSelectLandmark) {
                e.stopPropagation();
                onSelectLandmark(lm);
              }
            }}
          >
            <title>{lm.label}</title>
            {(isSelected || isHovered) && (
              <circle
                cx={lx}
                cy={lz}
                r={pinRadius * 1.9}
                fill="none"
                stroke={isSelected ? '#FDE047' : '#38BDF8'}
                strokeWidth={0.95 * markerScale}
                strokeDasharray="2 1.2"
              />
            )}
            {lm.isGate ? (
              <g>
                <rect
                  x={lx - pinRadius}
                  y={lz - pinRadius}
                  width={pinRadius * 2}
                  height={pinRadius * 2}
                  rx={1.1 * markerScale}
                  fill="#22C55E"
                  stroke="#0F172A"
                  strokeWidth={0.85 * markerScale}
                />
                <circle cx={lx} cy={lz} r={pinRadius * 0.34} fill="#ECFDF5" />
              </g>
            ) : (
              <g>
                <circle
                  cx={lx}
                  cy={lz}
                  r={pinRadius}
                  fill={lm.color}
                  stroke={isSelected ? '#FFFFFF' : '#0F172A'}
                  strokeWidth={(isSelected ? 1.15 : 0.75) * markerScale}
                />
                {lm.priority === 1 && mode !== 'minimap' && (
                  <circle cx={lx} cy={lz} r={pinRadius * 0.34} fill="#0F172A" fillOpacity="0.55" />
                )}
              </g>
            )}
            {shouldShowAtlasLabel && (
              <text
                x={lx}
                y={lz - pinRadius - 1.7 * invScale}
                textAnchor="middle"
                fontSize={(isSelected || isHovered ? 3.55 : lm.priority === 1 ? 3.25 : 2.85) * invScale}
                fontWeight={isSelected || isHovered || lm.priority === 1 ? '800' : '600'}
                fill={isSelected ? '#FEF08A' : isHovered ? '#7DD3FC' : '#F8FAFC'}
                stroke="#070B13"
                strokeWidth={1.25 * invScale}
                paintOrder="stroke"
              >
                {lm.label}
              </text>
            )}
          </g>
        );
      })}

      {/* Pin Kustom Pilihan Klik Pemain di Mode Atlas */}
      {customPin && mode === 'atlas' && (
        <g>
          <circle
            cx={worldToSvg(customPin.x)}
            cy={worldToSvg(customPin.z)}
            r={7.2 * invScale}
            fill="#F472B6"
            fillOpacity="0.22"
            stroke="#F472B6"
            strokeWidth={0.9 * invScale}
          />
          <circle
            cx={worldToSvg(customPin.x)}
            cy={worldToSvg(customPin.z)}
            r={3.0 * invScale}
            fill="#F472B6"
            stroke="#FFFFFF"
            strokeWidth={0.85 * invScale}
          />
        </g>
      )}

      {/* Rute GPS Aktif */}
      {activeNav && polylinePoints && (
        <g>
          <polyline
            points={polylinePoints}
            fill="none"
            stroke="#0284C7"
            strokeOpacity="0.55"
            strokeWidth={4.6 * markerScale}
            strokeLinecap="round"
            strokeLinejoin="round"
            filter={`url(#${glowId})`}
          />
          <polyline
            points={polylinePoints}
            fill="none"
            stroke="#38BDF8"
            strokeWidth={2.35 * markerScale}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={`${4.2 * markerScale} ${2.4 * markerScale}`}
          />
        </g>
      )}

      {/* Penanda Tujuan GPS Aktif dengan Denyut Halus */}
      {activeNav && activeNav.destination.zone === viewedZone && (
        <g>
          <circle
            cx={worldToSvg(activeNav.destination.arrivalPoint.x)}
            cy={worldToSvg(activeNav.destination.arrivalPoint.z)}
            r={7.8 * markerScale}
            fill="#34D399"
            fillOpacity="0.2"
            stroke="#34D399"
            strokeWidth={1.3 * markerScale}
          >
            <animate
              attributeName="r"
              values={`${6.5 * markerScale};${10.5 * markerScale};${6.5 * markerScale}`}
              dur="2s"
              repeatCount="indefinite"
            />
            <animate
              attributeName="stroke-opacity"
              values="0.9;0.25;0.9"
              dur="2s"
              repeatCount="indefinite"
            />
          </circle>
          <circle
            cx={worldToSvg(activeNav.destination.arrivalPoint.x)}
            cy={worldToSvg(activeNav.destination.arrivalPoint.z)}
            r={3.3 * markerScale}
            fill="#FDE047"
            stroke="#0F172A"
            strokeWidth={0.95 * markerScale}
          />
        </g>
      )}

      {/* Pemain + Kerucut Arah Pandang/Jalan */}
      {playerHere && (
        <g
          transform={`translate(${pxSvg.toFixed(2)}, ${pzSvg.toFixed(2)}) rotate(${playerArrowDeg.toFixed(1)})`}
        >
          <path
            d={`M 0 0 L ${(-11.5 * markerScale).toFixed(2)} ${(-24 * markerScale).toFixed(2)} A ${(25 * markerScale).toFixed(2)} ${(25 * markerScale).toFixed(2)} 0 0 1 ${(11.5 * markerScale).toFixed(2)} ${(-24 * markerScale).toFixed(2)} Z`}
            fill={`url(#${coneGradId})`}
          />
          <circle cx="0" cy="0" r={6.0 * markerScale} fill="#FFFFFF" fillOpacity="0.24" />
          <polygon
            points={`0,${-5.6 * markerScale} ${4.2 * markerScale},${4.4 * markerScale} 0,${2.2 * markerScale} ${-4.2 * markerScale},${4.4 * markerScale}`}
            fill="#EF4444"
            stroke="#FFFFFF"
            strokeWidth={1.05 * markerScale}
            strokeLinejoin="round"
          />
        </g>
      )}
    </svg>
  );
};
