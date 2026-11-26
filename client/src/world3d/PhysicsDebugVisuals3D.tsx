import React, { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { type RapierRigidBody, useRapier } from '@react-three/rapier';
import * as THREE from 'three';
import type { FurniturePlacement, InteriorTemplateDef } from '../types/game';
import {
  getRotatedSize,
  gridToInteriorWorld,
  INTERIOR_TILE_SIZE,
} from './FurnitureModels3D';
import {
  clearPhysicsDebugState,
  inspectRapierBodyContacts,
  PHYSICS_RECORD_DURATION_MS,
  pushPhysicsDebugSample,
  startPhysicsRecording,
  stopPhysicsRecording,
} from './physicsDebug';
import { INTERIOR_PHYSICS_CONFIG } from './physicsConfig';

export interface DebugFootprintBox {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  rotY?: number;
  collidable: boolean;
}

interface PhysicsDebugVisuals3DProps {
  sceneLabel: string;
  rbRef: React.RefObject<RapierRigidBody | null>;
  visualRef: React.RefObject<THREE.Group | null>;
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
  autoRecordOnMount?: boolean;
  spawnMarker?: { x: number; y: number; z: number } | null;
  doorZoneMarker?: { x: number; z: number; radius: number } | null;
  footprints?: DebugFootprintBox[];
  lastClampedFrameRef?: React.MutableRefObject<boolean>;
}

const _scratchVisualWorldPos = new THREE.Vector3();

/**
 * Mengumpulkan telemetri fisika Rapier per frame untuk mode ?debug=physics
 * serta merender footprint furnitur, titik spawn, dan zona pintu.
 */
export const PhysicsDebugVisuals3D: React.FC<PhysicsDebugVisuals3DProps> = ({
  sceneLabel,
  rbRef,
  visualRef,
  playerPosRef,
  autoRecordOnMount = false,
  spawnMarker = null,
  doorZoneMarker = null,
  footprints = [],
  lastClampedFrameRef,
}) => {
  const { world } = useRapier();
  const { camera } = useThree();
  const prevCamYRef = useRef<number | null>(null);

  useEffect(() => {
    if (autoRecordOnMount) {
      startPhysicsRecording(sceneLabel, PHYSICS_RECORD_DURATION_MS);
    }
    return () => {
      if (autoRecordOnMount) {
        stopPhysicsRecording(true);
      }
      clearPhysicsDebugState();
    };
  }, [autoRecordOnMount, sceneLabel]);

  useFrame((_, rawDelta) => {
    const rb = rbRef.current;
    if (!rb) return;

    const dt = Math.min(rawDelta, 0.05);
    const rbPos = rb.translation();
    const linvel = rb.linvel();
    const { isGrounded, contactCount } = inspectRapierBodyContacts(world, rb);

    if (visualRef.current) {
      visualRef.current.getWorldPosition(_scratchVisualWorldPos);
    } else {
      _scratchVisualWorldPos.set(rbPos.x, rbPos.y, rbPos.z);
    }

    const camY = camera.position.y;
    const camDeltaY = prevCamYRef.current !== null ? camY - prevCamYRef.current : 0;
    prevCamYRef.current = camY;

    const clamped = Boolean(lastClampedFrameRef?.current);
    if (lastClampedFrameRef) {
      lastClampedFrameRef.current = false;
    }

    pushPhysicsDebugSample({
      sceneLabel,
      dtMs: dt * 1000,
      rawDeltaMs: rawDelta * 1000,
      rbPos: { x: rbPos.x, y: rbPos.y, z: rbPos.z },
      visualPos: {
        x: _scratchVisualWorldPos.x,
        y: _scratchVisualWorldPos.y,
        z: _scratchVisualWorldPos.z,
      },
      playerPosRef: {
        x: playerPosRef.current.x,
        y: playerPosRef.current.y,
        z: playerPosRef.current.z,
      },
      camPos: {
        x: camera.position.x,
        y: camera.position.y,
        z: camera.position.z,
      },
      camDeltaY,
      linvel: { x: linvel.x, y: linvel.y, z: linvel.z },
      isGrounded,
      contactCount,
      clamped,
    });
  }, 1);

  return (
    <group name="physics-debug-visuals">
      {/* Footprint Furnitur / Prop Interior */}
      {footprints.map((fp) => {
        const color = fp.collidable ? '#f97316' : '#e879f9';
        return (
          <group key={fp.id} position={[fp.x, 0, fp.z]} rotation={[0, fp.rotY ?? 0, 0]}>
            <mesh position={[0, fp.y, 0]}>
              <boxGeometry args={[fp.width, fp.height, fp.depth]} />
              <meshBasicMaterial color={color} wireframe transparent opacity={0.85} />
            </mesh>
            <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[fp.width, fp.depth]} />
              <meshBasicMaterial color={color} transparent opacity={0.18} depthWrite={false} />
            </mesh>
          </group>
        );
      })}

      {/* Penanda Titik Spawn Kapsul (radius 0.35m) */}
      {spawnMarker && (
        <group position={[spawnMarker.x, 0.02, spawnMarker.z]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.28, 0.38, 24]} />
            <meshBasicMaterial color="#06b6d4" side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 0.8, 0]}>
            <cylinderGeometry args={[0.35, 0.35, 1.6, 12, 1, true]} />
            <meshBasicMaterial color="#06b6d4" wireframe transparent opacity={0.6} />
          </mesh>
        </group>
      )}

      {/* Penanda Zona Sensor Pintu */}
      {doorZoneMarker && (
        <mesh
          position={[doorZoneMarker.x, 0.025, doorZoneMarker.z]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[Math.max(0.1, doorZoneMarker.radius - 0.08), doorZoneMarker.radius, 32]} />
          <meshBasicMaterial color="#facc15" side={THREE.DoubleSide} transparent opacity={0.75} />
        </mesh>
      )}
    </group>
  );
};

export function buildResidentialFurnitureFootprints(
  furniture: FurniturePlacement[],
  cols: number,
  rows: number
): DebugFootprintBox[] {
  const height = INTERIOR_PHYSICS_CONFIG.furnitureColliderHeight;
  const inset = INTERIOR_PHYSICS_CONFIG.furnitureColliderInset;
  return furniture.map((item) => {
    const { w, d } = getRotatedSize(item.furnitureId, item.rot);
    const [wx, , wz] = gridToInteriorWorld(item.gx, item.gz, w, d, cols, rows);
    const width = Math.max(0.36, w * INTERIOR_TILE_SIZE - inset * 2);
    const depth = Math.max(0.36, d * INTERIOR_TILE_SIZE - inset * 2);
    return {
      id: item.instanceId,
      label: item.furnitureId,
      x: wx,
      y: height / 2,
      z: wz,
      width,
      height,
      depth,
      collidable: true,
    };
  });
}

export function buildEnclosedTemplateFootprints(
  template: InteriorTemplateDef
): DebugFootprintBox[] {
  return template.props.map((p) => ({
    id: p.id,
    label: p.label || p.kind,
    x: p.x,
    y: p.height / 2,
    z: p.z,
    width: p.width,
    height: p.height,
    depth: p.depth,
    rotY: p.rotY ?? 0,
    collidable: p.collidable !== false,
  }));
}
