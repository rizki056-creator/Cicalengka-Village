import type {
  InteriorCameraBounds,
  InteriorCellZone,
  InteriorTemplateDef,
} from '../../types/game';

import { INTERIOR_PHYSICS_CONFIG } from '../physicsConfig';

export interface InteriorBoxColliderSpec {
  id: string;
  center: [number, number, number];
  halfExtents: [number, number, number];
}

export interface InteriorColliderBundle {
  floor: InteriorBoxColliderSpec;
  ceiling: InteriorBoxColliderSpec;
  perimeterWalls: InteriorBoxColliderSpec[];
  propColliders: InteriorBoxColliderSpec[];
  cellWallRestriction: InteriorCellZone | null;
  cameraBounds: InteriorCameraBounds;
}

export function buildCustomRoomCameraBounds(
  width: number,
  depth: number,
  height: number,
  margin = 0.42
): InteriorCameraBounds {
  const safeHalfW = Math.max(0.5, width / 2 - margin);
  const safeHalfD = Math.max(0.5, depth / 2 - margin);
  const minY = 0.72;
  const maxY = Math.max(minY + 0.25, height - margin);
  return {
    minX: -safeHalfW,
    maxX: safeHalfW,
    minY,
    maxY,
    minZ: -safeHalfD,
    maxZ: safeHalfD,
  };
}

/**
 * Menghasilkan seluruh collider pembatas ruangan tertutup (lantai, atap, 4 dinding penuh tanpa overlap sudut,
 * serta props interior dan batas kamera) langsung dari template JSON.
 */
export function buildInteriorColliders(
  template: InteriorTemplateDef,
  opts?: { margin?: number }
): InteriorColliderBundle {
  const { width, depth, height } = template.dimensions;
  const halfW = width / 2;
  const halfD = depth / 2;
  const wallThickness = INTERIOR_PHYSICS_CONFIG.enclosedWallThickness;
  const margin = opts?.margin ?? 0.42;

  const floor: InteriorBoxColliderSpec = {
    id: 'floor',
    center: [0, -0.2, 0],
    halfExtents: [halfW + 0.5, 0.2, halfD + 0.5],
  };

  const ceiling: InteriorBoxColliderSpec = {
    id: 'ceiling',
    center: [0, height + 0.2, 0],
    halfExtents: [halfW + 0.5, 0.2, halfD + 0.5],
  };

  const perimeterWalls: InteriorBoxColliderSpec[] = [
    {
      id: 'wall_north',
      center: [0, height / 2, -halfD - wallThickness / 2],
      halfExtents: [halfW, height / 2, wallThickness / 2],
    },
    {
      id: 'wall_south',
      center: [0, height / 2, halfD + wallThickness / 2],
      halfExtents: [halfW, height / 2, wallThickness / 2],
    },
    {
      id: 'wall_west',
      center: [-halfW - wallThickness / 2, height / 2, 0],
      halfExtents: [wallThickness / 2, height / 2, halfD + wallThickness],
    },
    {
      id: 'wall_east',
      center: [halfW + wallThickness / 2, height / 2, 0],
      halfExtents: [wallThickness / 2, height / 2, halfD + wallThickness],
    },
  ];

  const propColliders: InteriorBoxColliderSpec[] = template.props
    .filter((p) => p.collidable !== false)
    .map((prop) => {
      const rotated90 = Math.abs(Math.sin(prop.rotY ?? 0)) > 0.7;
      const effW = rotated90 ? prop.depth : prop.width;
      const effD = rotated90 ? prop.width : prop.depth;
      return {
        id: `prop_${prop.id}`,
        center: [prop.x, prop.height / 2, prop.z],
        halfExtents: [Math.max(0.12, effW / 2), Math.max(0.15, prop.height / 2), Math.max(0.12, effD / 2)],
      };
    });

  return {
    floor,
    ceiling,
    perimeterWalls,
    propColliders,
    cellWallRestriction: template.cellZone ?? null,
    cameraBounds: buildCustomRoomCameraBounds(width, depth, height, margin),
  };
}
