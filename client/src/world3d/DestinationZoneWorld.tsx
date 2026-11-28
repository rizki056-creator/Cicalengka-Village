import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Text } from '@react-three/drei';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import type {
  BusinessDoc,
  ConstructionDoc,
  GraphicsQuality,
  LandPlotDoc,
  PropertyDoc,
  PropertyListingDoc,
  ZoneId,
} from '../types/game';
import { FACTORY_RANCAEKEK_POS, INITIAL_PROPERTIES_DATA, SCHOOL_BANDUNG_POS } from './worldConstants';
import { ArenaBasket3D, ArenaFutsal3D, SirkuitBalapMotor3D } from './assets/ArenaMinigames3D';
import { BuildingBank } from './assets/BuildingBank';
import { BuildingClinic } from './assets/BuildingClinic';
import { BuildingGedungKota } from './assets/BuildingGedungKota';
import { BuildingKantorDesa } from './assets/BuildingKantorDesa';
import { BuildingKontrakan } from './assets/BuildingKontrakan';
import { BuildingKos } from './assets/BuildingKos';
import { BuildingMasjid } from './assets/BuildingMasjid';
import { BuildingMinimarket } from './assets/BuildingMinimarket';
import { BuildingPabrik } from './assets/BuildingPabrik';
import { BuildingPasar } from './assets/BuildingPasar';
import { BuildingRuko } from './assets/BuildingRuko';
import { BuildingRumahKampung } from './assets/BuildingRumahKampung';
import { BuildingRumahModern } from './assets/BuildingRumahModern';
import { BuildingSekolah } from './assets/BuildingSekolah';
import { BuildingBengkel, BuildingSpbu } from './assets/BuildingSpbuAndBengkel';
import { BuildingStation } from './assets/BuildingStation';
import { BuildingWarung } from './assets/BuildingWarung';
import { PropRailTrack } from './assets/PropRailTrack';
import { VehicleAngkot } from './assets/VehicleAngkot';
import { VehicleOjol } from './assets/VehicleOjol';
import { VehicleTruck } from './assets/VehicleTruck';
import {
  getCustomColorMaterial,
  getLampMaterial,
  getPaletteMaterial,
  getWindowMaterial,
} from './assets/paletteMaterials';
import { IntercityHighwayGates3D } from './IntercityHighwayGates3D';
import { LandPlotsAndConstruction3D } from './LandPlotsAndConstruction3D';
import {
  DESTINATION_BENCHES,
  DESTINATION_INFILL_BUILDINGS,
  DESTINATION_LAMPS,
  DESTINATION_PALMS,
  DESTINATION_TREES,
  type DestinationZoneId,
} from './layout/destinationInfill';
import { QUALITY_PRESETS } from './performanceConfig';
import { DistanceVisibilityGroup } from './performanceHelpers';
import { PropertyBuildings3D } from './PropertyBuildings3D';
import { getZoneRoadNetwork } from './vehicles/vehiclePhysics';

interface DestinationZoneWorldProps {
  zone: Exclude<ZoneId, 'cicalengka'>;
  quality: GraphicsQuality;
  isNight: boolean;
  properties?: PropertyDoc[];
  listings?: PropertyListingDoc[];
  businesses?: BusinessDoc[];
  landPlots?: LandPlotDoc[];
  constructions?: ConstructionDoc[];
  serverNowMs?: number;
  currentHomeId?: string | null;
  currentUid?: string | null;
  playerPosRef?: React.MutableRefObject<THREE.Vector3>;
  droneMode?: boolean;
}

export const DestinationZoneWorld: React.FC<DestinationZoneWorldProps> = React.memo(({
  zone,
  quality,
  isNight,
  properties,
  listings,
  businesses,
  landPlots,
  constructions,
  serverNowMs,
  currentHomeId,
  currentUid,
  playerPosRef,
  droneMode = false,
}) => {
  const shadows = QUALITY_PRESETS[quality].shadowsEnabled;
  const roadNetwork = useMemo(() => getZoneRoadNetwork(zone), [zone]);

  const stationTitle =
    zone === 'rancaekek'
      ? 'STASIUN RANCAEKEK'
      : zone === 'bandung'
        ? 'STASIUN BANDUNG'
        : 'STASIUN NAGREG';
  const stationSubtitle =
    zone === 'rancaekek'
      ? '+668m · INDUSTRI'
      : zone === 'bandung'
        ? '+709m · KOTA'
        : '+848m · PEGUNUNGAN';
  const accentRoofToken =
    zone === 'rancaekek'
      ? 'roof_industrial_blue'
      : zone === 'bandung'
        ? 'trim_clinic_green'
        : 'roof_terracotta';

  const groundMat = getPaletteMaterial(
    zone === 'bandung' ? 'paving_stone' : zone === 'nagreg' ? 'grass_hill' : 'grass_main'
  );
  const earthSkirtMat = getPaletteMaterial('earth_clay');
  const roadMat = getPaletteMaterial('road_asphalt');
  const sidewalkMat = getPaletteMaterial('paving_stone');
  const markingMat = getPaletteMaterial('road_marking');
  const hillMat = getPaletteMaterial('grass_hill', { flatShading: true });
  const sawahMat = getPaletteMaterial('paddy_lime');
  const trunkMat = getPaletteMaterial('wood_dark');
  const crownMat = getPaletteMaterial('foliage_bright', { flatShading: true });
  const woodMat = getPaletteMaterial('wood_dark');
  const concreteMat = getPaletteMaterial('wall_cream');
  const sateRoofMat = getCustomColorMaterial('#475569', { roughness: 0.72 });
  const darkMetalMat = getPaletteMaterial('vehicle_bumper_dark');
  const signGreenMat = getPaletteMaterial('trim_clinic_green');
  const windowMat = getWindowMaterial(isNight);
  const lampMat = getLampMaterial(isNight);

  const roadVisuals = useMemo(() => {
    const segs: Array<{
      id: string;
      cx: number;
      cz: number;
      lenX: number;
      lenZ: number;
      swLenX: number;
      swLenZ: number;
      dashes: Array<{ x: number; z: number; rx: number; rz: number }>;
    }> = [];

    for (const r of roadNetwork.roads) {
      const [p0, p1] = r.points;
      const horizontal = Math.abs(p1[0] - p0[0]) >= Math.abs(p1[1] - p0[1]);
      const cx = (p0[0] + p1[0]) / 2;
      const cz = (p0[1] + p1[1]) / 2;
      const span = horizontal ? Math.abs(p1[0] - p0[0]) : Math.abs(p1[1] - p0[1]);
      const lenX = horizontal ? span : r.width;
      const lenZ = horizontal ? r.width : span;
      const swLenX = horizontal ? span + r.sidewalkWidth * 2 : r.width + r.sidewalkWidth * 2;
      const swLenZ = horizontal ? r.width + r.sidewalkWidth * 2 : span + r.sidewalkWidth * 2;
      const dashes: Array<{ x: number; z: number; rx: number; rz: number }> = [];
      if (r.width >= 6) {
        const min = (horizontal ? Math.min(p0[0], p1[0]) : Math.min(p0[1], p1[1])) + 8;
        const max = (horizontal ? Math.max(p0[0], p1[0]) : Math.max(p0[1], p1[1])) - 8;
        for (let t = min; t <= max; t += 12) {
          dashes.push({
            x: horizontal ? t : cx,
            z: horizontal ? cz : t,
            rx: horizontal ? 4.8 : 0.28,
            rz: horizontal ? 0.28 : 4.8,
          });
        }
      }
      segs.push({ id: r.id, cx, cz, lenX, lenZ, swLenX, swLenZ, dashes });
    }
    return segs;
  }, [roadNetwork.roads]);

  const spbu = roadNetwork.spbu;
  const spbuTitle =
    zone === 'bandung'
      ? 'SPBU PASTEUR BANDUNG'
      : zone === 'rancaekek'
        ? 'SPBU RANCAEKEK'
        : 'SPBU LINGKAR NAGREG';

  const trees = DESTINATION_TREES[zone as DestinationZoneId];
  const palms = DESTINATION_PALMS[zone as DestinationZoneId];
  const benches = DESTINATION_BENCHES[zone as DestinationZoneId];
  const infillBuildings = DESTINATION_INFILL_BUILDINGS[zone as DestinationZoneId];
  const labelRadius = QUALITY_PRESETS[quality].labelCullRadiusMeters;

  const treeTrunkRef = useRef<THREE.InstancedMesh>(null);
  const treeCrownRef = useRef<THREE.InstancedMesh>(null);
  const palmTrunkRef = useRef<THREE.InstancedMesh>(null);
  const palmCrownRef = useRef<THREE.InstancedMesh>(null);
  const lampPoleRef = useRef<THREE.InstancedMesh>(null);
  const lampBulbRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();

    if (treeTrunkRef.current && treeCrownRef.current && trees.length > 0) {
      trees.forEach((t, i) => {
        const s = t.scale ?? 1;
        dummy.position.set(t.x, 1.3 * s, t.z);
        dummy.rotation.set(0, (i * 0.9) % (Math.PI * 2), 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        treeTrunkRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, 3.2 * s, t.z);
        dummy.updateMatrix();
        treeCrownRef.current!.setMatrixAt(i, dummy.matrix);
      });
      treeTrunkRef.current.instanceMatrix.needsUpdate = true;
      treeTrunkRef.current.computeBoundingSphere();
      treeCrownRef.current.instanceMatrix.needsUpdate = true;
      treeCrownRef.current.computeBoundingSphere();
    }

    if (palmTrunkRef.current && palmCrownRef.current && palms.length > 0) {
      palms.forEach((p, i) => {
        const s = p.scale ?? 1;
        dummy.position.set(p.x, 2.0 * s, p.z);
        dummy.rotation.set(0, (i * 1.2) % (Math.PI * 2), 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        palmTrunkRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(p.x, 4.3 * s, p.z);
        dummy.updateMatrix();
        palmCrownRef.current!.setMatrixAt(i, dummy.matrix);
      });
      palmTrunkRef.current.instanceMatrix.needsUpdate = true;
      palmTrunkRef.current.computeBoundingSphere();
      palmCrownRef.current.instanceMatrix.needsUpdate = true;
      palmCrownRef.current.computeBoundingSphere();
    }

    if (lampPoleRef.current && lampBulbRef.current && DESTINATION_LAMPS.length > 0) {
      DESTINATION_LAMPS.forEach((l, i) => {
        dummy.position.set(l.x, 2.1, l.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lampPoleRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(l.x, 4.25, l.z);
        dummy.updateMatrix();
        lampBulbRef.current!.setMatrixAt(i, dummy.matrix);
      });
      lampPoleRef.current.instanceMatrix.needsUpdate = true;
      lampPoleRef.current.computeBoundingSphere();
      lampBulbRef.current.instanceMatrix.needsUpdate = true;
      lampBulbRef.current.computeBoundingSphere();
    }
  }, [trees, palms]);

  return (
    <group>
      {/* Lantai Tanah Kota 240x240m (+ Margin Diorama 300x300m) */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[135, 1, 135]} position={[0, -1, 0]} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} material={groundMat} receiveShadow>
          <planeGeometry args={[300, 300]} />
        </mesh>
      </RigidBody>
      <mesh position={[0, -3.55, 0]} material={earthSkirtMat}>
        <boxGeometry args={[300, 7, 300]} />
      </mesh>

      {/* Jaringan Jalan Aspal Multi-Blok, Trotoar & Marka Jalan */}
      {roadVisuals.map((seg) => (
        <group key={seg.id}>
          <mesh
            position={[seg.cx, 0.018, seg.cz]}
            rotation={[-Math.PI / 2, 0, 0]}
            material={sidewalkMat}
            receiveShadow
          >
            <planeGeometry args={[seg.swLenX, seg.swLenZ]} />
          </mesh>
          <mesh
            position={[seg.cx, 0.032, seg.cz]}
            rotation={[-Math.PI / 2, 0, 0]}
            material={roadMat}
            receiveShadow
          >
            <planeGeometry args={[seg.lenX, seg.lenZ]} />
          </mesh>
          {seg.dashes.map((d, i) => (
            <mesh
              key={i}
              position={[d.x, 0.048, d.z]}
              rotation={[-Math.PI / 2, 0, 0]}
              material={markingMat}
            >
              <planeGeometry args={[d.rx, d.rz]} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Plaza / Alun-Alun Lokal */}
      {roadNetwork.plazas.map((pl) => (
        <group key={pl.id} position={[pl.x, 0, pl.z]}>
          <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]} material={sidewalkMat} receiveShadow>
            <planeGeometry args={[pl.width, pl.depth]} />
          </mesh>
          <mesh position={[0, 0.036, 0]} rotation={[-Math.PI / 2, 0, 0]} material={hillMat}>
            <planeGeometry args={[pl.width * 0.52, pl.depth * 0.52]} />
          </mesh>
          <Text
            position={[0, 2.2, 0]}
            fontSize={0.62}
            color="#e2e8f0"
            anchorX="center"
            outlineWidth={0.04}
            outlineColor="#0f172a"
          >
            {pl.label}
          </Text>
        </group>
      ))}

      {/* Rel & Stasiun Kedatangan / Kembali ke Cicalengka */}
      <group position={[0, 0, -53.5]}>
        <PropRailTrack length={240} doubleTrack={false} crossingX={null} quality={quality} isNight={isNight} />
      </group>
      <group position={[0, 0, -48]}>
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[13.5, 0.3, 3.4]} position={[0, 0.3, 1.0]} />
          <CuboidCollider args={[10, 2.2, 2.5]} position={[0, 2.8, 2.7]} />
          <BuildingStation
            title={stationTitle}
            subtitle={stationSubtitle}
            quality={quality}
            isNight={isNight}
            accentRoofToken={accentRoofToken}
          />
        </RigidBody>
      </group>

      {/* SPBU & Stasiun Cas EV Lokal */}
      {spbu && (
        <group position={[spbu.x, 0, spbu.z]} rotation={[0, Math.PI, 0]}>
          <RigidBody type="fixed" colliders={false}>
            <CuboidCollider args={[4.8, 2.4, 3.4]} position={[0, 2.4, 0]} />
            <BuildingSpbu
              quality={quality}
              isNight={isNight}
              title={spbuTitle}
              subtitle="BENSIN & STASIUN CAS EV"
            />
          </RigidBody>
        </group>
      )}

      {/* Penunjuk Jalur Motor Depan Stasiun -> Jalan Raya Antar-Kota */}
      <group position={[9.5, 0, -35.5]}>
        <mesh position={[0, 1.5, 0]} material={darkMetalMat} castShadow={shadows}>
          <cylinderGeometry args={[0.09, 0.11, 3.0, 6]} />
        </mesh>
        <mesh position={[0, 2.7, 0]} material={signGreenMat} castShadow={shadows}>
          <boxGeometry args={[4.2, 0.95, 0.14]} />
        </mesh>
        <Text
          position={[0, 2.84, 0.09]}
          fontSize={0.21}
          color="#ffffff"
          anchorX="center"
          anchorY="middle"
        >
          JALUR ANTAR-KOTA · KENDARAAN & JALAN KAKI
        </Text>
        <Text
          position={[0, 2.52, 0.09]}
          fontSize={0.2}
          color="#fef08a"
          anchorX="center"
          anchorY="middle"
        >
          {zone === 'bandung'
            ? 'Timur → Rancaekek → Cicalengka → Nagreg'
            : zone === 'rancaekek'
              ? '← Barat Bandung · Timur Cicalengka →'
              : '← Barat Cicalengka · Rancaekek · Bandung'}
        </Text>
      </group>

      {/* Lampu Jalan Instanced di Sepanjang Arteri Antar-Kota & Lingkar Luar 240x240m */}
      <instancedMesh
        ref={lampPoleRef}
        args={[undefined, undefined, DESTINATION_LAMPS.length]}
        material={darkMetalMat}
      >
        <cylinderGeometry args={[0.07, 0.1, 4.2, 6]} />
      </instancedMesh>
      <instancedMesh
        ref={lampBulbRef}
        args={[undefined, undefined, DESTINATION_LAMPS.length]}
        material={lampMat}
      >
        <sphereGeometry args={[0.22, 8, 8]} />
      </instancedMesh>

      {/* Pepohonan & Palem Tropis Instanced */}
      {trees.length > 0 && (
        <>
          <instancedMesh
            ref={treeTrunkRef}
            args={[undefined, undefined, trees.length]}
            material={trunkMat}
            castShadow={shadows}
          >
            <cylinderGeometry args={[0.25, 0.35, 2.6, 6]} />
          </instancedMesh>
          <instancedMesh
            ref={treeCrownRef}
            args={[undefined, undefined, trees.length]}
            material={crownMat}
            castShadow={shadows}
          >
            <coneGeometry args={[1.9, 3.2, 7]} />
          </instancedMesh>
        </>
      )}
      {palms.length > 0 && (
        <>
          <instancedMesh
            ref={palmTrunkRef}
            args={[undefined, undefined, palms.length]}
            material={trunkMat}
            castShadow={shadows}
          >
            <cylinderGeometry args={[0.14, 0.24, 4.0, 6]} />
          </instancedMesh>
          <instancedMesh
            ref={palmCrownRef}
            args={[undefined, undefined, palms.length]}
            material={getPaletteMaterial('foliage_palm', { flatShading: true })}
            castShadow={shadows}
          >
            <coneGeometry args={[1.7, 1.8, 6]} />
          </instancedMesh>
        </>
      )}

      {/* Bangku Taman & Emperan */}
      {benches.map((b, idx) => (
        <group key={`bench_${idx}`} position={[b.x, 0, b.z]} rotation={[0, ((b.rotDeg ?? 0) * Math.PI) / 180, 0]}>
          <mesh position={[0, 0.42, 0]} material={woodMat} castShadow={shadows}>
            <boxGeometry args={[1.8, 0.12, 0.58]} />
          </mesh>
          <mesh position={[0, 0.78, -0.22]} material={woodMat} castShadow={shadows}>
            <boxGeometry args={[1.8, 0.48, 0.1]} />
          </mesh>
          <mesh position={[-0.72, 0.21, 0]} material={darkMetalMat}>
            <boxGeometry args={[0.1, 0.42, 0.5]} />
          </mesh>
          <mesh position={[0.72, 0.21, 0]} material={darkMetalMat}>
            <boxGeometry args={[0.1, 0.42, 0.5]} />
          </mesh>
        </group>
      ))}

      {/* Bangunan Pendukung Padat Rancaekek / Bandung / Nagreg */}
      {infillBuildings.map((b, idx) => {
        const rotY = (b.rotDeg * Math.PI) / 180;
        const swapped = b.rotDeg === 90 || b.rotDeg === 270;
        const colHalfW = (swapped ? b.depth : b.width) / 2;
        const colHalfD = (swapped ? b.width : b.depth) / 2;
        const colHalfH = b.kind === 'gedung' ? (b.floors ?? 3) * 1.35 : b.kind === 'pabrik' ? 2.6 : 2.3;
        const worldPos: [number, number, number] = [b.x, 0, b.z];

        const renderInfillVisual = () => {
          switch (b.kind) {
            case 'gedung':
              return (
                <BuildingGedungKota
                  title={b.title}
                  subtitle={b.subtitle ?? zone.toUpperCase()}
                  quality={quality}
                  isNight={isNight}
                  style={b.style ?? 'office'}
                  floors={b.floors ?? 3}
                  width={Math.max(6.5, b.width - 0.6)}
                  depth={Math.max(5.5, b.depth - 0.6)}
                  wallColor={b.wallColor}
                  hasPlazaCanopy={false}
                />
              );
            case 'ruko':
              return (
                <BuildingRuko
                  title={b.title}
                  subtitle={b.subtitle ?? 'NIAGA LOKAL'}
                  quality={quality}
                  isNight={isNight}
                  wallColor={b.wallColor ?? (idx % 2 === 0 ? '#F5EBD8' : '#E3ECF8')}
                  awningToken={b.awningToken ?? 'tarp_blue'}
                  width={Math.max(5.5, b.width - 0.7)}
                  depth={Math.max(5.0, b.depth - 0.7)}
                  scale={Math.min(1, Math.min(b.width, b.depth) / 6.8)}
                  enableLod={Boolean(playerPosRef)}
                  playerPosRef={playerPosRef}
                  worldPosition={worldPos}
                />
              );
            case 'warung':
              return (
                <BuildingWarung
                  title={b.title}
                  subtitle={b.subtitle ?? 'KULINER WARGA'}
                  quality={quality}
                  isNight={isNight}
                  scale={Math.min(0.95, Math.min(b.width, b.depth) / 6.0)}
                  enableLod={Boolean(playerPosRef)}
                  playerPosRef={playerPosRef}
                  worldPosition={worldPos}
                />
              );
            case 'rumah_modern':
              return (
                <BuildingRumahModern
                  quality={quality}
                  isNight={isNight}
                  wallColor={b.wallColor ?? '#F5EBD8'}
                  width={Math.min(7.2, b.width - 0.5)}
                  depth={Math.min(7.2, b.depth - 0.5)}
                  hasCarport={false}
                  hasAc={quality !== 'low'}
                  scale={0.9}
                  enableLod={Boolean(playerPosRef)}
                  playerPosRef={playerPosRef}
                  worldPosition={worldPos}
                />
              );
            case 'rumah_kampung':
              return (
                <BuildingRumahKampung
                  quality={quality}
                  isNight={isNight}
                  wallColor={b.wallColor ?? '#F5EBD8'}
                  hasSecondFloor={idx % 2 === 0}
                  withYardProps={false}
                  scale={Math.min(0.88, Math.min(b.width, b.depth) / 7.0)}
                  enableLod={Boolean(playerPosRef)}
                  playerPosRef={playerPosRef}
                  worldPosition={worldPos}
                />
              );
            case 'kontrakan':
              return (
                <BuildingKontrakan
                  quality={quality}
                  isNight={isNight}
                  wallColor={b.wallColor ?? '#7ECBA1'}
                  hasSecondFloor={idx % 2 === 0}
                  scale={Math.min(0.92, Math.min(b.width, b.depth) / 6.0)}
                  enableLod={Boolean(playerPosRef)}
                  playerPosRef={playerPosRef}
                  worldPosition={worldPos}
                />
              );
            case 'pabrik':
              return (
                <BuildingPabrik
                  title={b.title}
                  subtitle={b.subtitle ?? 'GUDANG LOGISTIK'}
                  compact
                  quality={quality}
                  isNight={isNight}
                  scale={0.54}
                  enableLod={Boolean(playerPosRef)}
                  playerPosRef={playerPosRef}
                  worldPosition={worldPos}
                />
              );
            case 'kos':
            default:
              return (
                <BuildingKos
                  quality={quality}
                  isNight={isNight}
                  wallColor={b.wallColor ?? '#F2CB6E'}
                  units={1}
                  scale={Math.min(0.92, Math.min(b.width, b.depth) / 5.2)}
                  enableLod={Boolean(playerPosRef)}
                  playerPosRef={playerPosRef}
                  worldPosition={worldPos}
                />
              );
          }
        };

        return (
          <group key={b.id} position={[b.x, 0, b.z]} rotation={[0, rotY, 0]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider
                args={[colHalfW, colHalfH, colHalfD]}
                position={[0, colHalfH, 0]}
              />
              {renderInfillVisual()}
            </RigidBody>
            {(b.kind === 'rumah_modern' || b.kind === 'rumah_kampung' || b.kind === 'kontrakan' || b.kind === 'kos') && (
              <DistanceVisibilityGroup
                playerPosRef={playerPosRef}
                worldPosition={worldPos}
                radius={labelRadius}
                droneMode={droneMode}
              >
                <Text
                  position={[0, 4.9, 0]}
                  fontSize={0.4}
                  color="#F5EBD8"
                  anchorX="center"
                  outlineWidth={0.04}
                  outlineColor="#161E38"
                >
                  {b.title}
                </Text>
              </DistanceVisibilityGroup>
            )}
          </group>
        );
      })}

      {/* ==================== KOTA RANCAEKEK (PADAT INDUSTRI & HUNIAN) ==================== */}
      {zone === 'rancaekek' && (
        <>
          {/* Deretan Gedung Logistik & Rusunawa Utara Rel (z = -74) */}
          {[
            { x: -66, title: 'PT LOGISTIK BARAT', sub: 'DEPO EKSPOR RANCAEKEK', style: 'office' as const, floors: 3 as const },
            { x: -24, title: 'RUSUNAWA PEKERJA A', sub: 'HUNIAN KARYAWAN', style: 'apartment' as const, floors: 4 as const },
            { x: 24, title: 'RUSUNAWA PEKERJA B', sub: 'BLOK TIMUR RANCAEKEK', style: 'apartment' as const, floors: 4 as const },
            { x: 66, title: 'SENTRA INDUSTRI UTARA', sub: 'KANTOR PENGELOLA KAWASAN', style: 'office' as const, floors: 3 as const },
          ].map((b, i) => (
            <group key={`rck_north_${i}`} position={[b.x, 0, -74]}>
              <RigidBody type="fixed" colliders={false}>
                <CuboidCollider args={[5.5, b.floors * 1.3, 4]} position={[0, b.floors * 1.3, 0]} />
                <BuildingGedungKota
                  title={b.title}
                  subtitle={b.sub}
                  style={b.style}
                  floors={b.floors}
                  width={11}
                  depth={8}
                  quality={quality}
                  isNight={isNight}
                />
              </RigidBody>
            </group>
          ))}

          {/* Pabrik Utama PT Tekstil Rancaekek + Truk Bongkar Muat */}
          <group position={[FACTORY_RANCAEKEK_POS.x, 0, FACTORY_RANCAEKEK_POS.z]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[10.5, 3.2, 6.8]} position={[0, 3.2, -1.0]} />
              <BuildingPabrik
                title="PT TEKSTIL RANCAEKEK"
                subtitle="INDUSTRI & GUDANG TEKSTIL"
                quality={quality}
                isNight={isNight}
              />
            </RigidBody>
            <RigidBody type="fixed" colliders={false} position={[12.8, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
              <CuboidCollider args={[1.05, 1.3, 2.4]} position={[0, 1.3, 0]} />
              <VehicleTruck variant="box" quality={quality} isNight={isNight} />
            </RigidBody>
            <RigidBody type="fixed" colliders={false} position={[-12.8, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
              <CuboidCollider args={[1.05, 1.3, 2.4]} position={[0, 1.3, 0]} />
              <VehicleTruck variant="pickup" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>

          {/* Blok Utara (z = 0..6, menghadap Selatan ke Jalan Industri z=12) */}
          <group position={[-66, 0, -1]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.2, 2.4, 3.6]} position={[0, 2.4, 0]} />
              <BuildingMinimarket title="RANCAEKEK MART" subtitle="MINIMARKET 24 JAM" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>
          <group position={[-24, 0, -14]} rotation={[0, Math.PI, 0]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.5, 3, 3.6]} position={[0, 3, 0]} />
              <BuildingRuko title="RUKO DANGDEUR" subtitle="PERNIAGAAN & KOPI" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>
          <group position={[-24, 0, -1]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.4, 2.6, 3.8]} position={[0, 2.6, 0]} />
              <BuildingKantorDesa title="KECAMATAN RANCAEKEK" subtitle="PELAYANAN PUBLIK" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>
          <group position={[18, 0, 1]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[4.4, 2.2, 3.2]} position={[0, 2.2, 0]} />
              <BuildingWarung title="KANTIN KARYAWAN" subtitle="NASI TIMBEL & KOPI" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>
          <group position={[67, 0, -11]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[10.5, 3.2, 6.8]} position={[0, 3.2, -1.0]} />
              <BuildingPabrik
                title="GUDANG EKSPEDISI TIMUR"
                subtitle="LOGISTIK RANCAEKEK"
                compact
                quality={quality}
                isNight={isNight}
              />
            </RigidBody>
          </group>
          <group position={[67, 0, 1]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.5, 3, 3.6]} position={[0, 3, 0]} />
              <BuildingRuko title="KOPERASI INDUSTRI" subtitle="NIAGA TIMUR" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>

          {/* Blok Tengah */}
          <group position={[-66, 0, 26]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.5, 3, 3.6]} position={[0, 3, 0]} />
              <BuildingRuko title="PERUMAHAN KENCANA" subtitle="BLOK BARAT" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>
          <group position={[23, 0, 27]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.5, 2.5, 3.6]} position={[0, 2.5, -0.4]} />
              <BuildingClinic
                title="PUSKESMAS RANCAEKEK"
                subtitle="LAYANAN KESEHATAN WARGA"
                variant="puskesmas"
                quality={quality}
                isNight={isNight}
              />
            </RigidBody>
          </group>
          <group position={[23, 0, 41]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[4.4, 2.2, 3.2]} position={[0, 2.2, 0]} />
              <BuildingWarung title="APOTEK & KAFE KENCANA" subtitle="BUKA 24 JAM" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>
          <group position={[66, 0, 25]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[4.4, 3.2, 4.4]} position={[0, 3.2, 0]} />
              <BuildingMasjid title="MASJID AGUNG RANCAEKEK" subtitle="IBADAH WARGA" compact quality={quality} isNight={isNight} />
            </RigidBody>
          </group>
          <group position={[66, 0, 40]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.5, 3, 3.6]} position={[0, 3, 0]} />
              <BuildingWarung title="WARUNG KENCANA" subtitle="KULINER & ISTIRAHAT" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>

          {/* Blok Selatan */}
          <group position={[-66, 0, 70]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.6, 2.8, 3.8]} position={[0, 2.8, -0.3]} />
              <BuildingBank
                title="BANK PRIANGAN RANCAEKEK"
                subtitle="CABANG INDUSTRI · ATM 24 JAM"
                quality={quality}
                isNight={isNight}
              />
            </RigidBody>
          </group>
          <group position={[66, 0, 70]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[4.1, 2.0, 2.6]} position={[0, 2.0, 0]} />
              <BuildingBengkel
                title="BENGKEL INDUSTRI RANCAEKEK"
                subtitle="SERVIS MOTOR, ANGKOT & TRUK"
                quality={quality}
                isNight={isNight}
              />
            </RigidBody>
          </group>

          {/* Strip Luar Barat (x = -104, menghadap Timur) */}
          <group position={[-104, 0, 8]} rotation={[0, Math.PI / 2, 0]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.2, 2.4, 4.2]} position={[0, 2.4, 0]} />
              <BuildingPasar title="PASAR DANGDEUR" subtitle="PASAR RAKYAT" variant="grosir" scale={0.85} quality={quality} isNight={isNight} />
            </RigidBody>
          </group>
          <group position={[-104, 0, 30]} rotation={[0, Math.PI / 2, 0]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.0, 2.8, 3.8]} position={[0, 2.8, 0]} />
              <BuildingGedungKota title="SMK INDUSTRI" subtitle="PENDIDIKAN VOKASI" style="campus" floors={2} width={10} depth={7} quality={quality} isNight={isNight} />
            </RigidBody>
          </group>

          {/* Strip Luar Timur (x = 104, menghadap Barat) */}
          <group position={[104, 0, 8]} rotation={[0, -Math.PI / 2, 0]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.0, 2.8, 3.8]} position={[0, 2.8, 0]} />
              <BuildingGedungKota title="MENARA TEKSTIL 2" subtitle="PERKANTORAN PABRIK" style="office" floors={3} width={10} depth={7} quality={quality} isNight={isNight} />
            </RigidBody>
          </group>

          {/* Hamparan Sawah Selatan Rancaekek */}
          <mesh position={[-23, 0.03, 71]} rotation={[-Math.PI / 2, 0, 0]} material={sawahMat} receiveShadow>
            <planeGeometry args={[34, 24]} />
          </mesh>
          <mesh position={[23, 0.03, 71]} rotation={[-Math.PI / 2, 0, 0]} material={sawahMat} receiveShadow>
            <planeGeometry args={[34, 24]} />
          </mesh>

          {/* Arena Olahraga & Sirkuit Rancaekek: Basket (-36, 105), Balap Motor (0, 90), Futsal (36, 105) */}
          <group position={[-36, 0, 105]}>
            <ArenaBasket3D
              title="BASKET KENCANA RANCAEKEK"
              subtitle="STREETBALL 3PT · MASUK UTARA"
              quality={quality}
              isNight={isNight}
            />
          </group>
          <group position={[0, 0, 90]}>
            <SirkuitBalapMotor3D
              title="SIRKUIT RANCAEKEK"
              subtitle="BALAP MOTOR 2 LAP · LOKET START"
              quality={quality}
              isNight={isNight}
            />
          </group>
          <group position={[36, 0, 105]}>
            <ArenaFutsal3D
              title="FUTSAL KENCANA RANCAEKEK"
              subtitle="ARENA 5v5 · MASUK DARI SISI UTARA"
              quality={quality}
              isNight={isNight}
            />
          </group>
        </>
      )}

      {/* ==================== KOTA BANDUNG (PADAT METROPOLITAN & HERITAGE) ==================== */}
      {zone === 'bandung' && (
        <>
          <RigidBody type="fixed" colliders={false} position={[16, 0, -44]} rotation={[0, -0.35, 0]}>
            <CuboidCollider args={[0.9, 1.0, 1.95]} position={[0, 1.0, 0]} />
            <VehicleAngkot quality={quality} isNight={isNight} />
          </RigidBody>
          <RigidBody type="fixed" colliders={false} position={[19, 0, -44]} rotation={[0, -0.15, 0]}>
            <CuboidCollider args={[0.45, 0.65, 0.95]} position={[0, 0.65, 0]} />
            <VehicleOjol quality={quality} isNight={isNight} />
          </RigidBody>

          {/* Deretan Gedung Tinggi Utara Rel (Bandung Skyline z = -74) */}
          {[
            { x: -74, title: 'PASTEUR TOWER', sub: 'PERKANTORAN BARAT', style: 'office' as const, floors: 4 as const, w: 12 },
            { x: -46, title: 'APARTEMEN DAGO', sub: 'HUNIAN EKSKLUSIF', style: 'apartment' as const, floors: 4 as const, w: 12 },
            { x: -18, title: 'INSTITUT TEKNOLOGI UTARA', sub: 'KAMPUS BANDUNG', style: 'campus' as const, floors: 3 as const, w: 13 },
            { x: 18, title: 'GRAND HOTEL PRIANGAN', sub: 'HOTEL & KONVENSI', style: 'office' as const, floors: 5 as const, w: 12 },
            { x: 46, title: 'APARTEMEN SETIABUDI', sub: 'HUNIAN URBAN', style: 'apartment' as const, floors: 4 as const, w: 11 },
            { x: 74, title: 'PUSAT RISET TEKNO', sub: 'INOVASI BANDUNG', style: 'campus' as const, floors: 3 as const, w: 12 },
          ].map((b, i) => (
            <group key={`bdg_sky_${i}`} position={[b.x, 0, -74]}>
              <RigidBody type="fixed" colliders={false}>
                <CuboidCollider args={[b.w / 2, b.floors * 1.35, 4]} position={[0, b.floors * 1.35, 0]} />
                <BuildingGedungKota
                  title={b.title}
                  subtitle={b.sub}
                  style={b.style}
                  floors={b.floors}
                  width={b.w}
                  depth={8}
                  quality={quality}
                  isNight={isNight}
                />
              </RigidBody>
            </group>
          ))}

          {/* Blok Utara Barat (-83..-50): SPBU (-66,-14) + Pasteur Mart */}
          <group position={[-66, 0, 0]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.2, 2.4, 3.6]} position={[0, 2.4, 0]} />
              <BuildingMinimarket title="PASTEUR MART 24H" subtitle="SWALAYAN BARAT" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>

          {/* Blok Utara Tengah-Barat (-41..-6): SDN Harapan + Braga Mini Mart + Koridor Braga */}
          <group position={[SCHOOL_BANDUNG_POS.x, 0, SCHOOL_BANDUNG_POS.z]} rotation={[0, Math.PI, 0]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[7.4, 2.2, 2.6]} position={[0, 2.2, -3.5]} />
              <BuildingSekolah
                title="SDN HARAPAN BANDUNG"
                subtitle="SEKOLAH DASAR PERCONTOHAN"
                quality={quality}
                isNight={isNight}
              />
            </RigidBody>
          </group>
          <group position={[-35, 0, -13]} rotation={[0, Math.PI, 0]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[4.8, 2.4, 3.4]} position={[0, 2.4, 0]} />
              <BuildingMinimarket title="BRAGA MART" subtitle="MINIMARKET KOTA" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>
          <group position={[-22, 0, -1]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.5, 3, 3.6]} position={[0, 3, 0]} />
              <BuildingRuko title="KORIDOR BRAGA" subtitle="GALERI & KAFE HERITAGE" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>

          {/* Blok Utara Tengah-Timur (6..41): Landmark Art-Deco Gedung Sate Bandung + Kantin Gasibu */}
          <group position={[22, 0, -10]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[9.5, 3.6, 5.2]} position={[0, 3.6, 0]} />
              {/* Plint & Sayap Kembar Gedung Sate */}
              <mesh position={[0, 0.2, 0]} material={sidewalkMat} receiveShadow>
                <boxGeometry args={[20.5, 0.4, 11.4]} />
              </mesh>
              <mesh position={[0, 3.2, 0]} castShadow={shadows} material={concreteMat}>
                <boxGeometry args={[18.2, 5.8, 8.8]} />
              </mesh>
              {/* Arkade Kolom Putih Depan */}
              {[-6.5, -3.9, -1.3, 1.3, 3.9, 6.5].map((px, i) => (
                <mesh key={`gs_p_${i}`} position={[px, 2.8, 4.55]} material={concreteMat} castShadow={shadows}>
                  <boxGeometry args={[0.7, 5.2, 0.4]} />
                </mesh>
              ))}
              {[-5.2, -2.6, 2.6, 5.2].map((wx, i) => (
                <React.Fragment key={`gs_w_${i}`}>
                  <mesh position={[wx, 4.3, 4.45]} material={windowMat}>
                    <boxGeometry args={[1.2, 1.4, 0.1]} />
                  </mesh>
                  <mesh position={[wx, 1.9, 4.45]} material={windowMat}>
                    <boxGeometry args={[1.2, 1.4, 0.1]} />
                  </mesh>
                </React.Fragment>
              ))}
              {/* Atap Bertingkat Slate & Menara Tengah */}
              <mesh position={[0, 6.65, 0]} material={sateRoofMat} castShadow={shadows}>
                <boxGeometry args={[19.0, 1.05, 9.4]} />
              </mesh>
              <mesh position={[0, 8.2, 0]} castShadow={shadows} material={concreteMat}>
                <boxGeometry args={[5.4, 2.4, 5.4]} />
              </mesh>
              <mesh position={[0, 9.8, 0]} rotation={[0, Math.PI / 4, 0]} material={sateRoofMat} castShadow={shadows}>
                <coneGeometry args={[4.4, 1.8, 4]} />
              </mesh>
              {/* Tusuk Sate Pinnacle */}
              <mesh position={[0, 11.9, 0]}>
                <cylinderGeometry args={[0.14, 0.24, 3.2, 6]} />
                <meshStandardMaterial
                  color={isNight ? '#fde047' : '#d97706'}
                  emissive={isNight ? '#f59e0b' : '#000000'}
                />
              </mesh>
            </RigidBody>
            <Text
              position={[0, 14.1, 0]}
              fontSize={0.82}
              color="#fde68a"
              anchorX="center"
              outlineWidth={0.05}
              outlineColor="#0f172a"
            >
              GEDUNG SATE BANDUNG
            </Text>
          </group>
          <group position={[34, 0, 1]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[4.4, 2.2, 3.2]} position={[0, 2.2, 0]} />
              <BuildingWarung title="KANTIN GASIBU" subtitle="KULINER GEDUNG SATE" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>

          {/* Blok Utara Timur (51..83): PVJ Mall Bandung + Plaza Cibiru + Antapani Mart */}
          <group position={[66, 0, -14]} rotation={[0, Math.PI, 0]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[7, 4, 4]} position={[0, 4, 0]} />
              <BuildingGedungKota
                title="PVJ MALL BANDUNG"
                subtitle="PUSAT PERBELANJAAN KOTA"
                style="mall"
                floors={3}
                width={14}
                depth={8}
                quality={quality}
                isNight={isNight}
              />
            </RigidBody>
          </group>
          <group position={[66, 0, 0]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.2, 2.4, 3.6]} position={[0, 2.4, 0]} />
              <BuildingMinimarket title="ANTAPANI MART" subtitle="MINIMARKET & ATM" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>

          {/* Blok Tengah Barat (-83..-50): Pasar Kosambi & Balai Kota Bandung */}
          <group position={[-66, 0, 25]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.7, 2.5, 4.7]} position={[0, 2.5, 0]} />
              <BuildingPasar title="PASAR KOSAMBI BANDUNG" subtitle="JAJANAN & GROSIR KOTA" variant="grosir" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>
          <group position={[-66, 0, 40]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.5, 3, 3.6]} position={[0, 3, 0]} />
              <BuildingRuko title="SOEKARNO-HATTA" subtitle="APARTEMEN & KANTOR" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>

          {/* Blok Tengah Timur (51..83): Masjid Raya Bandung & Antapani Square */}
          <group position={[66, 0, 25]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[4.4, 3.2, 4.4]} position={[0, 3.2, 0]} />
              <BuildingMasjid title="MASJID RAYA BANDUNG" subtitle="ALUN-ALUN & MENARA KEMBAR" compact quality={quality} isNight={isNight} />
            </RigidBody>
          </group>
          <group position={[66, 0, 40]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.5, 3, 3.6]} position={[0, 3, 0]} />
              <BuildingRuko title="ANTAPANI SQUARE" subtitle="KAWASAN HUNIAN KOTA" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>

          {/* Blok Selatan */}
          <group position={[-66, 0, 77]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.6, 2.8, 3.8]} position={[0, 2.8, -0.3]} />
              <BuildingBank
                title="BANK PRIANGAN BANDUNG"
                subtitle="KANTOR CABANG UTAMA · ATM"
                quality={quality}
                isNight={isNight}
              />
            </RigidBody>
          </group>
          <group position={[-24, 0, 78]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[4.5, 2.6, 3.5]} position={[0, 2.6, 0]} />
              <BuildingWarung title="KULINER BUAH BATU" subtitle="JAJANAN BANDUNG" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>
          <group position={[22, 0, 63]} rotation={[0, Math.PI, 0]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.4, 2.6, 3.8]} position={[0, 2.6, 0]} />
              <BuildingKantorDesa title="BALAI KOTA BANDUNG" subtitle="PELAYANAN WARGA" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>
          <group position={[22, 0, 78]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.5, 2.5, 3.6]} position={[0, 2.5, -0.4]} />
              <BuildingClinic
                title="KLINIK MEDIKA BANDUNG"
                subtitle="LAYANAN MEDIS KOTA"
                variant="medika"
                quality={quality}
                isNight={isNight}
              />
            </RigidBody>
          </group>
          <group position={[66, 0, 78]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[4.1, 2.0, 2.6]} position={[0, 2.0, 0]} />
              <BuildingBengkel
                title="BENGKEL ASIA-AFRIKA"
                subtitle="SERVIS & MODIFIKASI BANDUNG"
                quality={quality}
                isNight={isNight}
              />
            </RigidBody>
          </group>

          {/* Strip Luar Barat (x = -104, menghadap Timur) */}
          <group position={[-104, 0, 6]} rotation={[0, Math.PI / 2, 0]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.0, 4.0, 3.8]} position={[0, 4.0, 0]} />
              <BuildingGedungKota title="WISMA PASTEUR" subtitle="GRAHA BISNIS" style="office" floors={3} width={10} depth={7} quality={quality} isNight={isNight} />
            </RigidBody>
          </group>

          {/* Strip Luar Timur (x = 104, menghadap Barat) */}
          <group position={[104, 0, 6]} rotation={[0, -Math.PI / 2, 0]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.0, 5.2, 3.8]} position={[0, 5.2, 0]} />
              <BuildingGedungKota title="MENARA CIBIRU" subtitle="PUSAT KOMERSIAL TIMUR" style="office" floors={4} width={10} depth={7} quality={quality} isNight={isNight} />
            </RigidBody>
          </group>
          <group position={[104, 0, 72]} rotation={[0, -Math.PI / 2, 0]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[4.4, 2.2, 3.2]} position={[0, 2.2, 0]} />
              <BuildingWarung title="WARUNG CIBIRU TIMUR" subtitle="BAKSO & KOPI" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>

          {/* Arena Multiplayer 3D Bandung: Futsal (-36, 105), Basket (36, 105), Balap Motor (0, 90) */}
          <group position={[-36, 0, 105]}>
            <ArenaFutsal3D
              title="BANDUNG FUTSAL ARENA"
              subtitle="ARENA 5v5 · MASUK SISI UTARA"
              quality={quality}
              isNight={isNight}
            />
          </group>
          <group position={[36, 0, 105]}>
            <ArenaBasket3D
              title="GOR BASKET SAPARUA"
              subtitle="STREETBALL 3PT · MASUK UTARA"
              quality={quality}
              isNight={isNight}
            />
          </group>
          <group position={[0, 0, 90]}>
            <SirkuitBalapMotor3D
              title="SIRKUIT ASIA AFRIKA"
              subtitle="BALAP MOTOR 2 LAP · LOKET START"
              quality={quality}
              isNight={isNight}
            />
          </group>
        </>
      )}

      {/* ==================== KAWASAN PEGUNUNGAN NAGREG (WISATA & VILLA) ==================== */}
      {zone === 'nagreg' && (
        <>
          {/* Perbukitan Tinggi 360° di Luar Batas Jalan 240x240m */}
          {[
            { pos: [-144, 15, -138] as [number, number, number], r: 36, h: 34 },
            { pos: [-96, 14, -146] as [number, number, number], r: 34, h: 30 },
            { pos: [-48, 17, -148] as [number, number, number], r: 38, h: 36 },
            { pos: [0, 19, -150] as [number, number, number], r: 42, h: 40 },
            { pos: [48, 16, -148] as [number, number, number], r: 36, h: 34 },
            { pos: [96, 15, -144] as [number, number, number], r: 34, h: 32 },
            { pos: [144, 16, -134] as [number, number, number], r: 38, h: 36 },
            { pos: [146, 14, -84] as [number, number, number], r: 34, h: 30 },
            { pos: [148, 13, -32] as [number, number, number], r: 34, h: 28 },
            { pos: [146, 14, 22] as [number, number, number], r: 32, h: 30 },
            { pos: [142, 15, 76] as [number, number, number], r: 34, h: 32 },
            { pos: [140, 16, 132] as [number, number, number], r: 36, h: 34 },
            { pos: [92, 15, 146] as [number, number, number], r: 36, h: 32 },
            { pos: [46, 17, 148] as [number, number, number], r: 38, h: 36 },
            { pos: [0, 18, 148] as [number, number, number], r: 44, h: 38 },
            { pos: [-48, 16, 148] as [number, number, number], r: 38, h: 34 },
            { pos: [-96, 15, 144] as [number, number, number], r: 36, h: 32 },
            { pos: [-142, 15, 132] as [number, number, number], r: 36, h: 34 },
            { pos: [-142, 13, 72] as [number, number, number], r: 32, h: 28 },
            { pos: [-146, 14, 18] as [number, number, number], r: 32, h: 30 },
            { pos: [-146, 13, -84] as [number, number, number], r: 34, h: 30 },
          ].map((h, i) => (
            <mesh key={i} position={h.pos} material={hillMat}>
              <coneGeometry args={[h.r, h.h, 7]} />
            </mesh>
          ))}

          {/* Koridor Paving Batu Pegunungan (Promenade Villa Utara, Kios Stasiun & Sisi Selatan) */}
          <mesh position={[0, 0.013, -83]} rotation={[-Math.PI / 2, 0, 0]} material={sidewalkMat} receiveShadow>
            <planeGeometry args={[218, 3.6]} />
          </mesh>
          <mesh position={[0, 0.013, -69.5]} rotation={[-Math.PI / 2, 0, 0]} material={sidewalkMat} receiveShadow>
            <planeGeometry args={[218, 2.8]} />
          </mesh>
          <mesh position={[-62, 0.013, -45.4]} rotation={[-Math.PI / 2, 0, 0]} material={sidewalkMat} receiveShadow>
            <planeGeometry args={[84, 5.2]} />
          </mesh>
          <mesh position={[62, 0.013, -45.4]} rotation={[-Math.PI / 2, 0, 0]} material={sidewalkMat} receiveShadow>
            <planeGeometry args={[84, 5.2]} />
          </mesh>
          <mesh position={[0, 0.013, 104]} rotation={[-Math.PI / 2, 0, 0]} material={sidewalkMat} receiveShadow>
            <planeGeometry args={[214, 18]} />
          </mesh>

          {/* Deretan Villa & Penginapan Utara Rel (z = -74) */}
          <group position={[-66, 0, -74]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[4.0, 2.6, 3.8]} position={[0, 2.6, 0]} />
              <BuildingRumahModern wallColor="#F5EBD8" hasCarport quality={quality} isNight={isNight} />
            </RigidBody>
          </group>
          <group position={[-24, 0, -74]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.2, 2.2, 3.4]} position={[0, 2.2, 0]} />
              <BuildingKos wallColor="#7ECBA1" units={3} hasAc quality={quality} isNight={isNight} />
            </RigidBody>
          </group>
          <group position={[24, 0, -74]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.0, 3.8, 3.8]} position={[0, 3.8, 0]} />
              <BuildingGedungKota title="PENGINAPAN CIKALEDONG" subtitle="RESORT PEGUNUNGAN" style="apartment" floors={3} width={10} depth={7} quality={quality} isNight={isNight} />
            </RigidBody>
          </group>
          <group position={[66, 0, -74]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[4.0, 2.2, 3.4]} position={[0, 2.2, 0]} />
              <BuildingKontrakan wallColor="#F2CB6E" hasSecondFloor quality={quality} isNight={isNight} />
            </RigidBody>
          </group>

          {/* Gazebo Puncak Nagreg */}
          <group position={[0, 0, -10]}>
            <RigidBody type="fixed" colliders="cuboid">
              <mesh position={[0, 0.2, 0]} receiveShadow material={sidewalkMat}>
                <boxGeometry args={[8, 0.4, 8]} />
              </mesh>
              <mesh position={[0, 3.2, 0]} castShadow={shadows} material={woodMat}>
                <coneGeometry args={[5.5, 2.2, 4]} />
              </mesh>
            </RigidBody>
            <Text
              position={[0, 5.2, 0]}
              fontSize={0.75}
              color="#fef08a"
              anchorX="center"
              outlineWidth={0.05}
              outlineColor="#0f172a"
            >
              GAZEBO PUNCAK NAGREG
            </Text>
          </group>

          {/* Blok Utara (di luar Gazebo Plaza -11..11) */}
          <group position={[-66, 0, 0]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.2, 2.4, 3.6]} position={[0, 2.4, 0]} />
              <BuildingMinimarket title="NAGREG MART" subtitle="MINIMARKET WISATA" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>
          <group position={[-28, 0, -10]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[4.4, 3.2, 4.4]} position={[0, 3.2, 0]} />
              <BuildingMasjid title="MASJID AL-HIDAYAH" subtitle="ISTIRAHAT & IBADAH" compact quality={quality} isNight={isNight} />
            </RigidBody>
          </group>
          <group position={[28, 0, -10]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.7, 2.5, 4.7]} position={[0, 2.5, 0]} />
              <BuildingPasar title="PASAR WISATA NAGREG" subtitle="HASIL BUMI & OLEH-OLEH" variant="grosir" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>
          <group position={[66, 0, 1]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[4.4, 2.2, 3.2]} position={[0, 2.2, 0]} />
              <BuildingWarung title="WARUNG SATE MARANGGI" subtitle="KHAS TANJAKAN" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>

          {/* Blok Tengah: Rest Area, Gardu Pandang, Puskesmas, Pos Terpadu, Bengkel, Kedai Kopi */}
          <group position={[-66, 0, 26]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.5, 2.5, 3.6]} position={[0, 2.5, -0.4]} />
              <BuildingClinic
                title="PUSKESMAS NAGREG"
                subtitle="POS MEDIS JALUR PEGUNUNGAN"
                variant="puskesmas"
                quality={quality}
                isNight={isNight}
              />
            </RigidBody>
          </group>
          <group position={[-66, 0, 41]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.4, 2.6, 3.8]} position={[0, 2.6, 0]} />
              <BuildingKantorDesa title="POS TERPADU NAGREG" subtitle="BALAI WARGA & PATROLI" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>
          <group position={[-24, 0, 30]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[4.5, 2.4, 3.5]} position={[0, 2.4, 0]} />
              <BuildingWarung title="REST AREA NAGREG" subtitle="KOPI PANAS & JAJANAN" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>
          <group position={[24, 0, 30]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.5, 3, 3.6]} position={[0, 3, 0]} />
              <BuildingRuko title="GARDU PANDANG" subtitle="PANORAMA LEMBAH CIKALEDONG" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>
          <group position={[66, 0, 26]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[4.1, 2.0, 2.6]} position={[0, 2.0, 0]} />
              <BuildingBengkel
                title="BENGKEL TOURING NAGREG"
                subtitle="SERVIS TANJAKAN & BAN"
                quality={quality}
                isNight={isNight}
              />
            </RigidBody>
          </group>
          <group position={[66, 0, 41]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[4.4, 2.2, 3.2]} position={[0, 2.2, 0]} />
              <BuildingWarung title="KEDAI KOPI GUNUNG" subtitle="PANORAMA PUNCAK" quality={quality} isNight={isNight} />
            </RigidBody>
          </group>

          {/* Blok Selatan */}
          <group position={[-24, 0, 70]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.5, 3, 3.6]} position={[0, 3, 0]} />
              <BuildingRuko
                title="KIOS OLEH-OLEH NAGREG"
                subtitle="KOPI SUNDA & WISATA"
                quality={quality}
                isNight={isNight}
              />
            </RigidBody>
          </group>
          <group position={[24, 0, 70]}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[5.6, 2.8, 3.8]} position={[0, 2.8, -0.3]} />
              <BuildingBank
                title="BANK PRIANGAN NAGREG"
                subtitle="CABANG NAGREG · ATM 24 JAM"
                quality={quality}
                isNight={isNight}
              />
            </RigidBody>
          </group>

          {/* Dua Sawah Terasering Mini + Saung Bambu di Tengah Kampung Sawah Barat & Timur */}
          {[-67, 67].map((sx) => (
            <group key={`sawah_nagreg_${sx}`} position={[sx, 0, 71]}>
              <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} material={earthSkirtMat} receiveShadow>
                <planeGeometry args={[17.2, 10.2]} />
              </mesh>
              <mesh position={[0, 0.036, 0]} rotation={[-Math.PI / 2, 0, 0]} material={sawahMat} receiveShadow>
                <planeGeometry args={[16, 9]} />
              </mesh>
              <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} material={earthSkirtMat}>
                <planeGeometry args={[16, 0.35]} />
              </mesh>
              {/* Saung Bambu Tepi Sawah */}
              <group position={[0, 0, -2.2]}>
                <mesh position={[0, 0.25, 0]} material={getPaletteMaterial('bamboo_light')} castShadow={shadows}>
                  <boxGeometry args={[2.8, 0.16, 2.4]} />
                </mesh>
                {[
                  [-1.15, -0.95],
                  [1.15, -0.95],
                  [-1.15, 0.95],
                  [1.15, 0.95],
                ].map(([px, pz], idx) => (
                  <mesh key={idx} position={[px, 1.15, pz]} material={woodMat} castShadow={shadows}>
                    <cylinderGeometry args={[0.07, 0.08, 1.9, 6]} />
                  </mesh>
                ))}
                <mesh position={[0, 2.45, 0]} rotation={[0, Math.PI / 4, 0]} material={getPaletteMaterial('roof_terracotta')} castShadow={shadows}>
                  <coneGeometry args={[2.3, 1.05, 4]} />
                </mesh>
              </group>
            </group>
          ))}

          {/* Arena Olahraga & Sirkuit Pegunungan Nagreg: Futsal (-36, 105), Balap Motor (0, 90), Basket (36, 105) */}
          <group position={[-36, 0, 105]}>
            <ArenaFutsal3D
              title="FUTSAL PUNCAK NAGREG"
              subtitle="ARENA 5v5 · MASUK DARI SISI UTARA"
              quality={quality}
              isNight={isNight}
            />
          </group>
          <group position={[0, 0, 90]}>
            <SirkuitBalapMotor3D
              title="SIRKUIT LINGKAR NAGREG"
              subtitle="BALAP MOTOR 2 LAP · LOKET START"
              quality={quality}
              isNight={isNight}
            />
          </group>
          <group position={[36, 0, 105]}>
            <ArenaBasket3D
              title="BASKET CIKALEDONG NAGREG"
              subtitle="STREETBALL 3PT · MASUK UTARA"
              quality={quality}
              isNight={isNight}
            />
          </group>
        </>
      )}

      {/* Bangku Emperan Stasiun Lokal (-12, -43) */}
      <group position={[-12, 0, -43]}>
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[2.2, 1.3, 1.4]} position={[0, 1.3, 0]} />
          <mesh position={[0, 0.08, 0]} material={sidewalkMat} receiveShadow>
            <boxGeometry args={[4.4, 0.16, 2.8]} />
          </mesh>
          <mesh position={[-0.7, 0.2, 0.1]} material={getPaletteMaterial('bamboo_light')} receiveShadow>
            <boxGeometry args={[1.9, 0.08, 1.0]} />
          </mesh>
          <mesh position={[1.1, 0.36, 0]} material={woodMat} castShadow={shadows}>
            <boxGeometry args={[1.3, 0.4, 0.65]} />
          </mesh>
          <mesh position={[-1.9, 1.35, -1.1]} material={woodMat}>
            <cylinderGeometry args={[0.07, 0.07, 2.5, 6]} />
          </mesh>
          <mesh position={[1.9, 1.35, -1.1]} material={woodMat}>
            <cylinderGeometry args={[0.07, 0.07, 2.5, 6]} />
          </mesh>
          <mesh position={[0, 2.5, -0.2]} rotation={[0.18, 0, 0]} material={getPaletteMaterial('roof_metal_grey')} castShadow={shadows}>
            <boxGeometry args={[4.3, 0.12, 2.4]} />
          </mesh>
        </RigidBody>
        <Text
          position={[0, 3.25, 0]}
          fontSize={0.38}
          color="#F4F2EC"
          anchorX="center"
          outlineWidth={0.04}
          outlineColor="#161E38"
        >
          {`EMPERAN STASIUN ${zone.toUpperCase()}`}
        </Text>
      </group>

      {/* Properti Hunian & Niaga Aktif + Kavling Tanah & Konstruksi 3D di Kota Ini */}
      <PropertyBuildings3D
        zone={zone}
        properties={properties}
        listings={listings}
        currentHomeId={currentHomeId}
        currentUid={currentUid}
        quality={quality}
        isNight={isNight}
        playerPosRef={playerPosRef}
        droneMode={droneMode}
      />
      <LandPlotsAndConstruction3D
        zone={zone}
        landPlots={landPlots}
        constructions={constructions}
        currentUid={currentUid}
        quality={quality}
        isNight={isNight}
        serverNowMs={serverNowMs}
        playerPosRef={playerPosRef}
        droneMode={droneMode}
      />

      {/* Papan Usaha Aktif Pemain di Kota Ini */}
      {(businesses || [])
        .filter((b) => {
          if (b.status !== 'active') return false;
          const p = (properties && properties.length > 0 ? properties : INITIAL_PROPERTIES_DATA).find(
            (pr) => pr.id === b.propertyId
          );
          const bZone = (b.zone || p?.zone || 'cicalengka') as ZoneId;
          return bZone === zone;
        })
        .map((biz) => {
          const bx = biz.position?.x ?? 0;
          const bz = biz.position?.z ?? 0;
          return (
            <group key={biz.id} position={[bx, 0, bz]}>
              <Text
                position={[0, 7.2, 0]}
                fontSize={0.5}
                color={biz.isOpen ? '#6ee7b7' : '#cbd5e1'}
                anchorX="center"
                outlineWidth={0.04}
                outlineColor="#0f172a"
              >
                {`${biz.name} · ${biz.isOpen ? 'BUKA' : 'TUTUP'}`}
              </Text>
            </group>
          );
        })}

      {/* Gerbang Jalan Antar-Kota Terhubung */}
      <IntercityHighwayGates3D zone={zone} isNight={isNight} quality={quality} />
    </group>
  );
});
