import { useRef, useState } from 'react';
import { ProjectedHtml } from './ProjectedHtml';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SceneHotspot } from './types';

export interface SceneHotspotMarker3DProps {
  hotspot: SceneHotspot;
  active?: boolean;
  observationAssist?: boolean;
  reducedMotion?: boolean;
  onSelect: (hotspot: SceneHotspot) => void;
}

export function SceneHotspotMarker3D({
  hotspot,
  active = false,
  observationAssist = false,
  reducedMotion = false,
  onSelect,
}: SceneHotspotMarker3DProps) {
  const [hovered, setHovered] = useState(false);
  const ringRef = useRef<THREE.Mesh>(null);

  const color = hotspot.locked
    ? '#8f303b'
    : hotspot.inspected
      ? '#5d8a6b'
      : hotspot.category === 'navigation'
        ? '#527d87'
        : '#d7be91';

  useFrame((state) => {
    if (!ringRef.current) return;
    if (reducedMotion || (!observationAssist && !hovered && !active)) {
      ringRef.current.scale.set(1, 1, 1);
      return;
    }
    const pulse = 1 + Math.sin(state.clock.elapsedTime * 3.4) * 0.18;
    ringRef.current.scale.set(pulse, pulse, pulse);
  });

  return (
    <group position={hotspot.position}>
      {/* Clickable hit sphere */}
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          onSelect(hotspot);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          if (typeof document !== 'undefined') {
            document.body.style.cursor = 'pointer';
          }
        }}
        onPointerOut={() => {
          setHovered(false);
          if (typeof document !== 'undefined') {
            document.body.style.cursor = 'auto';
          }
        }}
      >
        <sphereGeometry args={[0.045, 12, 12]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={observationAssist || hovered || active ? 0.8 : 0.15}
          transparent
          opacity={observationAssist || hovered || active ? 0.8 : 0.25}
        />
      </mesh>

      {/* Halo ring */}
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.06, 0.075, 24]} />
        <meshBasicMaterial
          color={color}
          side={THREE.DoubleSide}
          transparent
          opacity={observationAssist || hovered || active ? 0.7 : 0.15}
        />
      </mesh>

      {(hovered || active || observationAssist) && (
        <ProjectedHtml center distanceFactor={6} zIndex={10} style={{ pointerEvents: 'none' }}>
          <div className="whitespace-nowrap rounded border border-[#b89b65]/60 bg-[#0a0b0f]/95 px-2 py-0.5 text-[11px] font-medium text-[#e9e3d8] shadow-lg">
            {hotspot.label}
            {hotspot.locked ? ' (Locked)' : hotspot.inspected ? ' (Verified)' : ''}
          </div>
        </ProjectedHtml>
      )}
    </group>
  );
}
