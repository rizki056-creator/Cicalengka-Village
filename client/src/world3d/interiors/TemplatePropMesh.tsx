import React from 'react';
import type { InteriorPropSpec } from '../../types/game';

interface TemplatePropMeshProps {
  prop: InteriorPropSpec;
}

export const TemplatePropMesh: React.FC<TemplatePropMeshProps> = ({ prop }) => {
  const { kind, x, z, rotY = 0, width: w, depth: d, height: h } = prop;
  const primary = prop.color ?? '#B87842';
  const accent = prop.accentColor ?? '#F2BC2E';

  return (
    <group position={[x, 0, z]} rotation={[0, rotY, 0]}>
      {kind === 'counter_desk' && (
        <group>
          <mesh position={[0, h * 0.45, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, h * 0.9, d]} />
            <meshStandardMaterial color={primary} roughness={0.8} />
          </mesh>
          <mesh position={[0, h * 0.94, 0]} castShadow>
            <boxGeometry args={[w + 0.08, 0.09, d + 0.08]} />
            <meshStandardMaterial color={accent} roughness={0.62} />
          </mesh>
          <mesh position={[-w * 0.22, h + 0.16, 0]} castShadow>
            <boxGeometry args={[0.38, 0.28, 0.06]} />
            <meshStandardMaterial color="#333942" roughness={0.4} metalness={0.3} />
          </mesh>
          {prop.id === 'kasir_minimarket' && (
            <group>
              {/* Scanner barcode meja & lampu laser merah */}
              <mesh position={[0.12, h + 0.025, 0.06]}>
                <boxGeometry args={[0.24, 0.04, 0.2]} />
                <meshStandardMaterial color="#1E293B" roughness={0.45} />
              </mesh>
              <mesh position={[0.12, h + 0.048, 0.06]}>
                <boxGeometry args={[0.14, 0.008, 0.1]} />
                <meshStandardMaterial
                  color="#EF4444"
                  emissive="#EF4444"
                  emissiveIntensity={0.85}
                />
              </mesh>
              {/* Laci uang kasir di sisi petugas */}
              <mesh position={[-w * 0.22, h * 0.72, d * 0.52]}>
                <boxGeometry args={[0.48, 0.14, 0.03]} />
                <meshStandardMaterial color="#475569" roughness={0.5} metalness={0.35} />
              </mesh>
            </group>
          )}
        </group>
      )}

      {kind === 'office_desk' && (
        <group>
          <mesh position={[0, h - 0.05, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, 0.09, d]} />
            <meshStandardMaterial color={primary} roughness={0.78} />
          </mesh>
          <mesh position={[-w * 0.42, (h - 0.08) / 2, 0]} castShadow>
            <boxGeometry args={[0.14, h - 0.08, d * 0.85]} />
            <meshStandardMaterial color="#4A515E" roughness={0.7} />
          </mesh>
          <mesh position={[w * 0.42, (h - 0.08) / 2, 0]} castShadow>
            <boxGeometry args={[0.14, h - 0.08, d * 0.85]} />
            <meshStandardMaterial color="#4A515E" roughness={0.7} />
          </mesh>
          <mesh position={[0.15, h + 0.17, -0.08]} castShadow>
            <boxGeometry args={[0.42, 0.3, 0.05]} />
            <meshStandardMaterial color="#1F2D3D" roughness={0.35} />
          </mesh>
        </group>
      )}

      {kind === 'teller_booth' && (
        <group>
          <mesh position={[0, h * 0.22, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, h * 0.44, d]} />
            <meshStandardMaterial color={primary} roughness={0.75} />
          </mesh>
          <mesh position={[0, h * 0.47, 0]} castShadow>
            <boxGeometry args={[w + 0.12, 0.09, d + 0.12]} />
            <meshStandardMaterial color={accent} roughness={0.65} />
          </mesh>
          <mesh position={[-w * 0.46, h * 0.72, 0]}>
            <boxGeometry args={[0.1, h * 0.5, d * 0.75]} />
            <meshStandardMaterial color={primary} roughness={0.75} />
          </mesh>
          <mesh position={[w * 0.46, h * 0.72, 0]}>
            <boxGeometry args={[0.1, h * 0.5, d * 0.75]} />
            <meshStandardMaterial color={primary} roughness={0.75} />
          </mesh>
          <mesh position={[0, h * 0.72, d * 0.22]}>
            <boxGeometry args={[w * 0.86, h * 0.45, 0.04]} />
            <meshStandardMaterial color="#A8D5EE" transparent opacity={0.32} roughness={0.18} />
          </mesh>
          <mesh position={[0, h * 0.96, 0]}>
            <boxGeometry args={[w + 0.1, 0.14, d + 0.1]} />
            <meshStandardMaterial color={primary} roughness={0.7} />
          </mesh>
        </group>
      )}

      {kind === 'bench' && (
        <group>
          <mesh position={[0, h * 0.48, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, 0.1, d]} />
            <meshStandardMaterial color={primary} roughness={0.78} />
          </mesh>
          <mesh position={[0, h * 0.8, -d * 0.4]} castShadow>
            <boxGeometry args={[w, h * 0.45, 0.09]} />
            <meshStandardMaterial color={primary} roughness={0.78} />
          </mesh>
          <mesh position={[-w * 0.4, h * 0.23, 0]}>
            <boxGeometry args={[0.1, h * 0.46, d * 0.85]} />
            <meshStandardMaterial color="#4A515E" roughness={0.6} />
          </mesh>
          <mesh position={[w * 0.4, h * 0.23, 0]}>
            <boxGeometry args={[0.1, h * 0.46, d * 0.85]} />
            <meshStandardMaterial color="#4A515E" roughness={0.6} />
          </mesh>
        </group>
      )}

      {kind === 'chair_row' && (
        <group>
          <mesh position={[0, 0.26, 0]} castShadow>
            <boxGeometry args={[w * 0.92, 0.07, 0.1]} />
            <meshStandardMaterial color="#4A515E" roughness={0.5} />
          </mesh>
          {[-0.32, 0, 0.32].map((frac, idx) => (
            <group key={idx} position={[w * frac, 0, 0]}>
              <mesh position={[0, 0.45, 0.05]} castShadow>
                <boxGeometry args={[w * 0.25, 0.08, d * 0.72]} />
                <meshStandardMaterial color={primary} roughness={0.65} />
              </mesh>
              <mesh position={[0, 0.68, -d * 0.32]} castShadow>
                <boxGeometry args={[w * 0.25, 0.42, 0.07]} />
                <meshStandardMaterial color={primary} roughness={0.65} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {(kind === 'shelf_tall' || kind === 'display_rack') && (
        <group>
          <mesh position={[-w * 0.46, h / 2, 0]} castShadow>
            <boxGeometry args={[0.08, h, d]} />
            <meshStandardMaterial color={primary} roughness={0.78} />
          </mesh>
          <mesh position={[w * 0.46, h / 2, 0]} castShadow>
            <boxGeometry args={[0.08, h, d]} />
            <meshStandardMaterial color={primary} roughness={0.78} />
          </mesh>
          {[0.2, 0.48, 0.74, 0.96].map((lvl, idx) => (
            <group key={idx}>
              <mesh position={[0, h * lvl, 0]} castShadow receiveShadow>
                <boxGeometry args={[w * 0.92, 0.06, d * 0.95]} />
                <meshStandardMaterial color={primary} roughness={0.8} />
              </mesh>
              {idx < 3 && (
                <mesh position={[((idx % 2 === 0 ? -1 : 1) * w) * 0.18, h * lvl + 0.14, 0]}>
                  <boxGeometry args={[w * 0.46, 0.2, d * 0.6]} />
                  <meshStandardMaterial color={idx === 1 ? accent : '#F2BC2E'} roughness={0.7} />
                </mesh>
              )}
            </group>
          ))}
        </group>
      )}

      {kind === 'fridge_unit' && (
        <group>
          <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial color={primary} roughness={0.45} />
          </mesh>
          <mesh position={[0, h * 0.55, d / 2 + 0.02]}>
            <boxGeometry args={[w * 0.84, h * 0.72, 0.04]} />
            <meshStandardMaterial
              color="#CFEFFF"
              emissive="#8AD4F5"
              emissiveIntensity={0.25}
              transparent
              opacity={0.7}
            />
          </mesh>
          <mesh position={[0, h - 0.14, d / 2 + 0.02]}>
            <boxGeometry args={[w * 0.88, 0.18, 0.04]} />
            <meshStandardMaterial color={accent} roughness={0.5} />
          </mesh>
        </group>
      )}

      {(kind === 'exam_bed' || kind === 'cot_bed') && (
        <group>
          <mesh position={[0, h * 0.42, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, 0.14, d]} />
            <meshStandardMaterial color={primary} roughness={0.75} />
          </mesh>
          <mesh position={[0, h * 0.58, 0]} castShadow>
            <boxGeometry args={[w * 0.9, 0.2, d * 0.92]} />
            <meshStandardMaterial color={accent} roughness={0.88} />
          </mesh>
          <mesh position={[0, h * 0.74, -d * 0.34]} castShadow>
            <boxGeometry args={[w * 0.62, 0.12, 0.32]} />
            <meshStandardMaterial color="#F8FAFC" roughness={0.9} />
          </mesh>
          {[-0.42, 0.42].map((fx) =>
            [-0.42, 0.42].map((fz) => (
              <mesh key={`${fx}_${fz}`} position={[w * fx, h * 0.2, d * fz]}>
                <boxGeometry args={[0.09, h * 0.4, 0.09]} />
                <meshStandardMaterial color="#4A515E" roughness={0.6} />
              </mesh>
            ))
          )}
        </group>
      )}

      {(kind === 'dining_table' || kind === 'school_desk') && (
        <group>
          <mesh position={[0, h - 0.05, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, 0.09, d]} />
            <meshStandardMaterial color={primary} roughness={0.78} />
          </mesh>
          {[-0.4, 0.4].map((fx) =>
            [-0.38, 0.38].map((fz) => (
              <mesh key={`${fx}_${fz}`} position={[w * fx, (h - 0.08) / 2, d * fz]}>
                <boxGeometry args={[0.09, h - 0.08, 0.09]} />
                <meshStandardMaterial color="#4A3C31" roughness={0.75} />
              </mesh>
            ))
          )}
        </group>
      )}

      {kind === 'blackboard' && (
        <group>
          <mesh position={[0, 1.55, 0]} castShadow>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial color={primary} roughness={0.85} />
          </mesh>
          <mesh position={[0, 1.55, d / 2 + 0.02]}>
            <boxGeometry args={[w * 0.93, h * 0.86, 0.03]} />
            <meshStandardMaterial color={accent} roughness={0.92} />
          </mesh>
        </group>
      )}

      {kind === 'prison_bars' && (
        <group>
          <mesh position={[0, 0.06, 0]}>
            <boxGeometry args={[w, 0.12, d]} />
            <meshStandardMaterial color={primary} roughness={0.45} metalness={0.7} />
          </mesh>
          <mesh position={[0, h - 0.06, 0]}>
            <boxGeometry args={[w, 0.12, d]} />
            <meshStandardMaterial color={primary} roughness={0.45} metalness={0.7} />
          </mesh>
          {Array.from({ length: Math.max(4, Math.floor(w / 0.34)) }).map((_, idx, arr) => {
            const bx = -w / 2 + 0.18 + (idx / Math.max(1, arr.length - 1)) * (w - 0.36);
            return (
              <mesh key={idx} position={[bx, h / 2, 0]} castShadow>
                <cylinderGeometry args={[0.035, 0.035, h - 0.12, 8]} />
                <meshStandardMaterial color={primary} roughness={0.35} metalness={0.8} />
              </mesh>
            );
          })}
        </group>
      )}

      {kind === 'vault_door' && (
        <group>
          <mesh position={[0, h / 2, 0]} castShadow>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial color={primary} roughness={0.38} metalness={0.68} />
          </mesh>
          <mesh position={[0, h * 0.52, d / 2 + 0.04]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.38, 0.38, 0.08, 12]} />
            <meshStandardMaterial color={accent} roughness={0.35} metalness={0.75} />
          </mesh>
        </group>
      )}

      {kind === 'atm_kiosk' && (
        <group>
          <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial color={primary} roughness={0.45} />
          </mesh>
          <mesh position={[0, h * 0.62, d / 2 + 0.02]}>
            <boxGeometry args={[w * 0.65, h * 0.28, 0.03]} />
            <meshStandardMaterial color="#8AD4F5" emissive="#4588AF" emissiveIntensity={0.45} />
          </mesh>
          <mesh position={[0, h * 0.42, d / 2 + 0.05]}>
            <boxGeometry args={[w * 0.72, 0.06, 0.12]} />
            <meshStandardMaterial color={accent} roughness={0.5} />
          </mesh>
        </group>
      )}

      {kind === 'market_stall' && (
        <group>
          <mesh position={[0, 0.48, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, 0.96, d]} />
            <meshStandardMaterial color="#B87842" roughness={0.82} />
          </mesh>
          <mesh position={[0, 1.02, 0.12]} castShadow>
            <boxGeometry args={[w * 0.85, 0.22, d * 0.75]} />
            <meshStandardMaterial color={accent} roughness={0.85} />
          </mesh>
          <mesh position={[-w * 0.44, h * 0.68, -d * 0.4]}>
            <boxGeometry args={[0.09, h * 0.64, 0.09]} />
            <meshStandardMaterial color="#744A2D" roughness={0.8} />
          </mesh>
          <mesh position={[w * 0.44, h * 0.68, -d * 0.4]}>
            <boxGeometry args={[0.09, h * 0.64, 0.09]} />
            <meshStandardMaterial color="#744A2D" roughness={0.8} />
          </mesh>
          <mesh position={[0, h - 0.1, 0]} rotation={[0.14, 0, 0]} castShadow>
            <boxGeometry args={[w + 0.25, 0.12, d + 0.35]} />
            <meshStandardMaterial color={primary} roughness={0.75} />
          </mesh>
        </group>
      )}

      {kind === 'crate_stack' && (
        <group>
          <mesh position={[-w * 0.2, h * 0.28, 0]} castShadow receiveShadow>
            <boxGeometry args={[w * 0.54, h * 0.56, d * 0.85]} />
            <meshStandardMaterial color={primary} roughness={0.84} />
          </mesh>
          <mesh position={[w * 0.25, h * 0.24, 0.08]} castShadow receiveShadow>
            <boxGeometry args={[w * 0.46, h * 0.48, d * 0.78]} />
            <meshStandardMaterial color="#9E6234" roughness={0.84} />
          </mesh>
          <mesh position={[-w * 0.04, h * 0.76, -0.05]} castShadow>
            <boxGeometry args={[w * 0.48, h * 0.44, d * 0.7]} />
            <meshStandardMaterial color="#CFA261" roughness={0.84} />
          </mesh>
        </group>
      )}

      {kind === 'vehicle_podium' && (
        <group>
          <mesh position={[0, h * 0.18, 0]} receiveShadow>
            <boxGeometry args={[w, h * 0.36, d]} />
            <meshStandardMaterial color={primary} roughness={0.55} />
          </mesh>
          <mesh position={[0, h * 0.38, 0]}>
            <boxGeometry args={[w - 0.15, 0.05, d - 0.15]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.22} roughness={0.4} />
          </mesh>
          <mesh position={[0, h * 0.78, 0]} castShadow>
            <boxGeometry args={[w * 0.68, h * 0.65, d * 0.56]} />
            <meshStandardMaterial color={accent} roughness={0.35} metalness={0.35} />
          </mesh>
        </group>
      )}

      {kind === 'service_bay' && (
        <group>
          <mesh position={[0, 0.03, 0]} receiveShadow>
            <boxGeometry args={[w, 0.05, d]} />
            <meshStandardMaterial color={primary} roughness={0.85} />
          </mesh>
          <mesh position={[-w * 0.48, 0.05, 0]}>
            <boxGeometry args={[0.12, 0.06, d]} />
            <meshStandardMaterial color={accent} roughness={0.65} />
          </mesh>
          <mesh position={[w * 0.48, 0.05, 0]}>
            <boxGeometry args={[0.12, 0.06, d]} />
            <meshStandardMaterial color={accent} roughness={0.65} />
          </mesh>
        </group>
      )}

      {kind === 'tool_rack' && (
        <group>
          <mesh position={[0, h / 2, 0]} castShadow>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial color={primary} roughness={0.58} />
          </mesh>
          <mesh position={[0, h * 0.58, d / 2 + 0.02]}>
            <boxGeometry args={[w * 0.85, h * 0.55, 0.04]} />
            <meshStandardMaterial color={accent} roughness={0.5} />
          </mesh>
        </group>
      )}

      {kind === 'tire_stack' && (
        <group>
          {[0.18, 0.52, 0.86, 1.2].map((ty, idx) => (
            <mesh key={idx} position={[idx % 2 === 0 ? 0 : 0.06, ty, 0]} castShadow>
              <cylinderGeometry args={[w * 0.42, w * 0.42, 0.3, 14]} />
              <meshStandardMaterial color={primary} roughness={0.88} />
            </mesh>
          ))}
        </group>
      )}

      {kind === 'conveyor_line' && (
        <group>
          <mesh position={[0, h * 0.65, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, 0.22, d]} />
            <meshStandardMaterial color={primary} roughness={0.55} />
          </mesh>
          <mesh position={[0, h * 0.78, 0]}>
            <boxGeometry args={[w - 0.16, 0.06, d * 0.8]} />
            <meshStandardMaterial color="#1E293B" roughness={0.78} />
          </mesh>
          {[-0.4, 0, 0.4].map((fx, idx) => (
            <group key={idx}>
              <mesh position={[w * fx, h * 0.32, 0]}>
                <boxGeometry args={[0.18, h * 0.64, d * 0.85]} />
                <meshStandardMaterial color={accent} roughness={0.6} />
              </mesh>
              <mesh position={[w * fx * 0.7, h * 0.96, 0]} castShadow>
                <boxGeometry args={[0.52, 0.32, 0.52]} />
                <meshStandardMaterial color="#CFA261" roughness={0.8} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {kind === 'machine_unit' && (
        <group>
          <mesh position={[0, h * 0.45, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, h * 0.9, d]} />
            <meshStandardMaterial color={primary} roughness={0.5} metalness={0.35} />
          </mesh>
          <mesh position={[0, h * 0.94, 0]}>
            <boxGeometry args={[w * 0.7, 0.18, d * 0.7]} />
            <meshStandardMaterial color={accent} roughness={0.5} />
          </mesh>
        </group>
      )}

      {kind === 'mihrab' && (
        <group>
          <mesh position={[0, h / 2, 0]} castShadow>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial color={primary} roughness={0.72} />
          </mesh>
          <mesh position={[0, h * 0.5, d / 2 + 0.02]}>
            <boxGeometry args={[w * 0.65, h * 0.82, 0.04]} />
            <meshStandardMaterial color={accent} roughness={0.55} />
          </mesh>
        </group>
      )}

      {kind === 'prayer_rug' && (
        <mesh position={[0, 0.025, 0]} receiveShadow>
          <boxGeometry args={[w, 0.04, d]} />
          <meshStandardMaterial color={primary} roughness={0.92} />
        </mesh>
      )}

      {kind === 'bath_stall' && (
        <group>
          <mesh position={[0, h / 2, -d / 2 + 0.06]} castShadow>
            <boxGeometry args={[w, h, 0.12]} />
            <meshStandardMaterial color={primary} roughness={0.75} />
          </mesh>
          <mesh position={[-w / 2 + 0.06, h / 2, 0]} castShadow>
            <boxGeometry args={[0.12, h, d]} />
            <meshStandardMaterial color={primary} roughness={0.75} />
          </mesh>
          <mesh position={[w / 2 - 0.06, h / 2, 0]} castShadow>
            <boxGeometry args={[0.12, h, d]} />
            <meshStandardMaterial color={primary} roughness={0.75} />
          </mesh>
          <mesh position={[0, h * 0.44, d * 0.2]} castShadow>
            <boxGeometry args={[w * 0.72, h * 0.84, 0.08]} />
            <meshStandardMaterial color={accent} roughness={0.62} />
          </mesh>
        </group>
      )}

      {kind === 'water_tub' && (
        <group>
          <mesh position={[0, h * 0.45, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, h * 0.9, d]} />
            <meshStandardMaterial color={primary} roughness={0.55} />
          </mesh>
          <mesh position={[0, h * 0.88, 0]}>
            <boxGeometry args={[w * 0.82, 0.08, d * 0.82]} />
            <meshStandardMaterial color={accent} roughness={0.18} transparent opacity={0.85} />
          </mesh>
        </group>
      )}

      {kind === 'sink_unit' && (
        <group>
          <mesh position={[0, h * 0.45, 0]} castShadow>
            <boxGeometry args={[w, h * 0.9, d]} />
            <meshStandardMaterial color={primary} roughness={0.55} />
          </mesh>
          <mesh position={[0, h * 0.92, 0]}>
            <boxGeometry args={[w * 0.7, 0.08, d * 0.7]} />
            <meshStandardMaterial color={accent} roughness={0.35} />
          </mesh>
        </group>
      )}

      {kind === 'notice_board' && (
        <group>
          <mesh position={[0, 1.55, 0]} castShadow>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial color={primary} roughness={0.78} />
          </mesh>
          <mesh position={[0, 1.55, d / 2 + 0.02]}>
            <boxGeometry args={[w * 0.88, h * 0.82, 0.03]} />
            <meshStandardMaterial color={accent} roughness={0.88} />
          </mesh>
        </group>
      )}

      {kind === 'pillar' && (
        <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial color={primary} roughness={0.8} />
        </mesh>
      )}

      {kind === 'plant_pot' && (
        <group>
          <mesh position={[0, h * 0.25, 0]} castShadow>
            <cylinderGeometry args={[w * 0.42, w * 0.3, h * 0.5, 10]} />
            <meshStandardMaterial color={primary} roughness={0.84} />
          </mesh>
          <mesh position={[0, h * 0.72, 0]} castShadow>
            <dodecahedronGeometry args={[w * 0.52, 0]} />
            <meshStandardMaterial color={accent} roughness={0.86} flatShading />
          </mesh>
        </group>
      )}

      {kind === 'flag_stand' && (
        <group>
          <mesh position={[0, 0.12, 0]}>
            <cylinderGeometry args={[0.25, 0.3, 0.24, 10]} />
            <meshStandardMaterial color="#4A3C31" roughness={0.75} />
          </mesh>
          <mesh position={[0, h / 2, 0]}>
            <cylinderGeometry args={[0.03, 0.035, h, 8]} />
            <meshStandardMaterial color="#D6DCE5" metalness={0.5} roughness={0.4} />
          </mesh>
          <mesh position={[0.28, h - 0.22, 0]}>
            <boxGeometry args={[0.52, 0.2, 0.04]} />
            <meshStandardMaterial color={primary} roughness={0.85} />
          </mesh>
          <mesh position={[0.28, h - 0.42, 0]}>
            <boxGeometry args={[0.52, 0.2, 0.04]} />
            <meshStandardMaterial color={accent} roughness={0.85} />
          </mesh>
        </group>
      )}
    </group>
  );
};
