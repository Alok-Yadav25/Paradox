import { useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { ProjectedHtml } from './ProjectedHtml';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { Evidence, InspectableDetail, QualityPreset } from '../game/core/types';
import type { EvidenceMeshKind } from './evidenceMeshKind';
import { getQualityConfig } from './qualityConfig';
import { useProceduralMaterialTexture } from './useProceduralMaterialTexture';
import { WebGLResourceDisposer } from './WebGLResourceDisposer';

function ProceduralEvidenceMesh({ kind }: { kind: EvidenceMeshKind }) {
  const brassTex = useProceduralMaterialTexture('brass');
  const parchmentTex = useProceduralMaterialTexture('parchment');
  const walnutTex = useProceduralMaterialTexture('walnut');

  switch (kind) {
    case 'pocketwatch':
      return (
        <group>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.62, 0.62, 0.14, 28]} />
            <meshStandardMaterial
              map={brassTex ?? undefined}
              color="#b89b65"
              metalness={0.85}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[0, 0, 0.075]}>
            <circleGeometry args={[0.52, 28]} />
            <meshStandardMaterial color="#e9e3d8" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.69, 0]}>
            <torusGeometry args={[0.11, 0.025, 8, 16]} />
            <meshStandardMaterial
              map={brassTex ?? undefined}
              color="#b89b65"
              metalness={0.85}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[0, 0.14, 0.085]}>
            <boxGeometry args={[0.025, 0.28, 0.01]} />
            <meshStandardMaterial color="#0a0b0f" />
          </mesh>
          <mesh position={[0.13, 0, 0.085]} rotation={[0, 0, Math.PI / 2]}>
            <boxGeometry args={[0.02, 0.26, 0.01]} />
            <meshStandardMaterial color="#8f303b" />
          </mesh>
        </group>
      );

    case 'photograph':
      return (
        <group>
          <mesh castShadow>
            <boxGeometry args={[1.28, 0.96, 0.06]} />
            <meshStandardMaterial map={walnutTex ?? undefined} color="#281a13" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0, 0.036]}>
            <planeGeometry args={[1.08, 0.78]} />
            <meshStandardMaterial color="#cfc4b0" roughness={0.75} />
          </mesh>
        </group>
      );

    case 'ledger':
      return (
        <group rotation={[-0.25, 0, 0]}>
          <mesh castShadow>
            <boxGeometry args={[1.15, 0.16, 1.45]} />
            <meshStandardMaterial color="#381d22" roughness={0.72} />
          </mesh>
          <mesh position={[0.03, 0.02, 0]}>
            <boxGeometry args={[1.05, 0.12, 1.38]} />
            <meshStandardMaterial
              map={parchmentTex ?? undefined}
              color="#dfd4be"
              roughness={0.85}
            />
          </mesh>
        </group>
      );

    case 'cassette':
      return (
        <group>
          <mesh castShadow>
            <boxGeometry args={[1.25, 0.78, 0.14]} />
            <meshStandardMaterial color="#181d26" roughness={0.45} metalness={0.3} />
          </mesh>
          <mesh position={[-0.28, 0, 0.075]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.14, 0.14, 0.04, 16]} />
            <meshStandardMaterial color="#d7be91" metalness={0.6} roughness={0.3} />
          </mesh>
          <mesh position={[0.28, 0, 0.075]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.14, 0.14, 0.04, 16]} />
            <meshStandardMaterial color="#d7be91" metalness={0.6} roughness={0.3} />
          </mesh>
        </group>
      );

    case 'keycard':
      return (
        <group>
          <mesh castShadow>
            <boxGeometry args={[1.25, 0.78, 0.04]} />
            <meshStandardMaterial color="#1d2838" metalness={0.45} roughness={0.32} />
          </mesh>
          <mesh position={[0, 0.18, 0.024]}>
            <boxGeometry args={[1.22, 0.14, 0.005]} />
            <meshStandardMaterial color="#0a0b0f" roughness={0.2} />
          </mesh>
          <mesh position={[-0.36, -0.1, 0.024]}>
            <boxGeometry args={[0.22, 0.18, 0.006]} />
            <meshStandardMaterial
              map={brassTex ?? undefined}
              color="#b89b65"
              metalness={0.85}
              roughness={0.25}
            />
          </mesh>
        </group>
      );

    case 'vial':
      return (
        <group>
          <mesh castShadow>
            <cylinderGeometry args={[0.26, 0.26, 1.15, 20]} />
            <meshStandardMaterial
              color="#527d87"
              transparent
              opacity={0.48}
              roughness={0.12}
              metalness={0.1}
            />
          </mesh>
          <mesh position={[0, -0.22, 0]}>
            <cylinderGeometry args={[0.22, 0.22, 0.52, 20]} />
            <meshStandardMaterial color="#8f303b" roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.65, 0]}>
            <cylinderGeometry args={[0.22, 0.19, 0.18, 16]} />
            <meshStandardMaterial color="#755a41" roughness={0.85} />
          </mesh>
        </group>
      );

    case 'document':
    default:
      return (
        <group rotation={[-0.3, 0, 0]}>
          <mesh castShadow>
            <boxGeometry args={[1.05, 0.03, 1.36]} />
            <meshStandardMaterial
              map={parchmentTex ?? undefined}
              color="#dfd4be"
              roughness={0.85}
            />
          </mesh>
          <mesh position={[0.24, 0.022, 0.35]}>
            <cylinderGeometry args={[0.1, 0.11, 0.02, 14]} />
            <meshStandardMaterial color="#8f303b" roughness={0.45} />
          </mesh>
        </group>
      );
  }
}

export interface EvidenceInspectorCanvasProps {
  evidence: Evidence;
  meshKind: EvidenceMeshKind;
  yawDeg: number;
  pitchDeg: number;
  zoom: number;
  inspectedDetailIds: string[];
  selectedDetailId: string | null;
  onSelectDetail: (detail: InspectableDetail) => void;
  qualityPreset: QualityPreset;
  reducedMotion: boolean;
}

export default function EvidenceInspectorCanvas({
  evidence,
  meshKind,
  yawDeg,
  pitchDeg,
  zoom,
  inspectedDetailIds,
  selectedDetailId,
  onSelectDetail,
  qualityPreset,
  reducedMotion,
}: EvidenceInspectorCanvasProps) {
  const quality = getQualityConfig(qualityPreset, { reducedMotion });
  const controlsRef = useRef<OrbitControlsImpl | null>(null);

  return (
    <Canvas
      dpr={quality.dpr}
      camera={{ position: [0, 0.35, 2.7 / zoom], fov: 38 }}
      gl={{ antialias: quality.antialias, powerPreference: 'high-performance' }}
    >
      <color attach="background" args={['#090b10']} />
      <ambientLight intensity={0.65} color="#7c909c" />
      <spotLight
        position={[2.2, 3.0, 2.5]}
        intensity={3.2}
        color="#d7be91"
        angle={0.5}
        penumbra={0.6}
      />
      <pointLight position={[-2.0, -1.2, 1.5]} intensity={1.1} color="#527d87" />

      <group rotation={[(pitchDeg * Math.PI) / 180, (yawDeg * Math.PI) / 180, 0]}>
        <ProceduralEvidenceMesh kind={meshKind} />

        {evidence.inspectableDetails.map((detail, idx) => {
          const offset = detail.hotspotOffset ?? {
            x: (idx - (evidence.inspectableDetails.length - 1) / 2) * 0.45,
            y: 0.2,
            z: 0.25,
          };
          const isDone = inspectedDetailIds.includes(detail.id);
          const isActive = selectedDetailId === detail.id;
          return (
            <group key={detail.id} position={[offset.x, offset.y, offset.z]}>
              <mesh
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectDetail(detail);
                }}
              >
                <sphereGeometry args={[0.065, 12, 12]} />
                <meshStandardMaterial
                  color={isDone ? '#5d8a6b' : '#d7be91'}
                  emissive={isActive ? '#fff0b3' : isDone ? '#5d8a6b' : '#b89b65'}
                  emissiveIntensity={1.1}
                />
              </mesh>
              <ProjectedHtml center distanceFactor={4} zIndex={10}>
                <button
                  type="button"
                  onClick={() => onSelectDetail(detail)}
                  className="whitespace-nowrap rounded border border-[#b89b65]/70 bg-[#0a0b0f]/95 px-2 py-0.5 text-[11px] text-[#e9e3d8]"
                >
                  {detail.label}
                </button>
              </ProjectedHtml>
            </group>
          );
        })}
      </group>

      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        minDistance={1.35}
        maxDistance={4.2}
        enableDamping={!reducedMotion}
      />
      <WebGLResourceDisposer />
    </Canvas>
  );
}
