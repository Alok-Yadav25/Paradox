import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  DustMotes3D,
  FlickeringLamp3D,
  RainWindow3D,
  VolumetricFogBeam3D,
} from './SceneAtmosphere3D';
import { useProceduralMaterialTexture } from './useProceduralMaterialTexture';
import { getThemeLightingPalette } from './qualityConfig';
import { SceneHotspotMarker3D } from './SceneHotspotMarker3D';
import { SceneViewport } from './SceneViewport';
import type { Scene3DContentProps, SceneViewportProps } from './types';

const CITY_TOWERS = [
  { x: -1.6, h: 1.55, w: 0.44, z: -3.2 },
  { x: -0.9, h: 2.15, w: 0.52, z: -3.6 },
  { x: -0.1, h: 1.75, w: 0.42, z: -3.4 },
  { x: 0.65, h: 2.4, w: 0.56, z: -3.8 },
  { x: 1.45, h: 1.65, w: 0.45, z: -3.3 },
];

export function HeroDeskScene3D({
  hotspots,
  activeHotspotId,
  onSelectHotspot,
  observationAssist = false,
  reducedMotion = false,
  highContrast = false,
  themePreset,
}: Scene3DContentProps) {
  const palette = getThemeLightingPalette(themePreset);
  const walnutTex = useProceduralMaterialTexture('walnut');
  const brassTex = useProceduralMaterialTexture('brass');
  const parchmentTex = useProceduralMaterialTexture('parchment');
  const secondHandRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (secondHandRef.current && !reducedMotion) {
      secondHandRef.current.rotation.z = -state.clock.elapsedTime * ((Math.PI * 2) / 60);
    }
  });

  const findSpot = (id: string) => hotspots.find((h) => h.id === id);

  return (
    <group>
      {/* Distant Vesper City Skyline behind the rain window */}
      <group position={[0.1, 0.9, 0]}>
        {CITY_TOWERS.map((tower, idx) => (
          <group key={idx} position={[tower.x, tower.h / 2 - 0.1, tower.z]}>
            <mesh>
              <boxGeometry args={[tower.w, tower.h, 0.35]} />
              <meshStandardMaterial color="#0b0f18" roughness={0.9} />
            </mesh>
            {/* Shimmering tower lights */}
            <mesh position={[0, tower.h * 0.25, 0.18]}>
              <planeGeometry args={[tower.w * 0.55, 0.08]} />
              <meshBasicMaterial color={idx % 2 === 0 ? palette.accent : '#527d87'} />
            </mesh>
            <mesh position={[0.06, -tower.h * 0.08, 0.18]}>
              <planeGeometry args={[tower.w * 0.35, 0.06]} />
              <meshBasicMaterial color="#d7be91" />
            </mesh>
          </group>
        ))}
      </group>

      {/* Rain-streaked window */}
      <RainWindow3D
        position={[0.25, 1.72, -1.95]}
        size={[2.9, 2.0]}
        tint={palette.fillColor}
        cityGlow={palette.accent}
        reducedMotion={reducedMotion}
      />

      {/* Noir Office Walls & Floor */}
      <mesh position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[10, 10]} />
        <meshStandardMaterial color="#0d0f14" roughness={0.9} />
      </mesh>
      <mesh position={[-2.6, 1.5, -0.4]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[6, 3.6]} />
        <meshStandardMaterial color="#12151d" roughness={0.88} />
      </mesh>

      {/* Partial Evidence Corkboard on Left Wall */}
      <group
        position={[-1.78, 1.55, -1.15]}
        rotation={[0, 0.52, 0]}
        onClick={(e) => {
          e.stopPropagation();
          const spot = findSpot('hs_hero_corkboard');
          if (spot) onSelectHotspot(spot);
        }}
      >
        <mesh castShadow>
          <boxGeometry args={[1.35, 0.92, 0.05]} />
          <meshStandardMaterial color="#2a2017" roughness={0.85} />
        </mesh>
        <mesh position={[-0.32, 0.14, 0.032]}>
          <planeGeometry args={[0.26, 0.32]} />
          <meshStandardMaterial map={parchmentTex ?? undefined} color="#dfd4be" roughness={0.8} />
        </mesh>
        <mesh position={[0.28, -0.06, 0.032]}>
          <planeGeometry args={[0.28, 0.24]} />
          <meshStandardMaterial map={parchmentTex ?? undefined} color="#cfc3ad" roughness={0.8} />
        </mesh>
        {/* Crimson Thread */}
        <mesh position={[-0.02, 0.04, 0.038]} rotation={[0, 0, -0.32]}>
          <boxGeometry args={[0.66, 0.012, 0.008]} />
          <meshStandardMaterial color="#8f303b" />
        </mesh>
      </group>

      {/* Detective Walnut Desk */}
      <group position={[0, 0, 0.05]}>
        <mesh position={[0, 0.76, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.35, 0.08, 1.18]} />
          <meshStandardMaterial map={walnutTex ?? undefined} color="#281a13" roughness={0.58} />
        </mesh>
        {/* Brass Edge Trim */}
        <mesh position={[0, 0.76, 0.595]}>
          <boxGeometry args={[2.35, 0.025, 0.015]} />
          <meshStandardMaterial
            map={brassTex ?? undefined}
            color="#b89b65"
            metalness={0.75}
            roughness={0.32}
          />
        </mesh>
        {/* Desk Pedestals */}
        <mesh position={[-0.88, 0.37, 0]} castShadow>
          <boxGeometry args={[0.48, 0.72, 1.02]} />
          <meshStandardMaterial color="#1a120d" roughness={0.75} />
        </mesh>
        <mesh position={[0.88, 0.37, 0]} castShadow>
          <boxGeometry args={[0.48, 0.72, 1.02]} />
          <meshStandardMaterial color="#1a120d" roughness={0.75} />
        </mesh>
      </group>

      {/* Vintage Banker's Desk Lamp */}
      <group position={[-0.74, 0.8, -0.22]}>
        <mesh position={[0, 0.02, 0]} castShadow>
          <cylinderGeometry args={[0.13, 0.16, 0.04, 16]} />
          <meshStandardMaterial
            map={brassTex ?? undefined}
            color="#b89b65"
            metalness={0.8}
            roughness={0.28}
          />
        </mesh>
        <mesh position={[0, 0.24, 0]} castShadow>
          <cylinderGeometry args={[0.018, 0.024, 0.42, 10]} />
          <meshStandardMaterial
            map={brassTex ?? undefined}
            color="#b89b65"
            metalness={0.8}
            roughness={0.28}
          />
        </mesh>
        <mesh position={[0.04, 0.44, 0.02]} rotation={[0.15, 0, -0.2]} castShadow>
          <cylinderGeometry args={[0.12, 0.18, 0.14, 14]} />
          <meshStandardMaterial color="#2b5848" roughness={0.4} metalness={0.2} />
        </mesh>
        <FlickeringLamp3D
          mode="warm_lamp"
          position={[0.08, 0.36, 0.05]}
          color={palette.keyColor}
          baseIntensity={3.4}
          reducedMotion={reducedMotion}
          highContrast={highContrast}
          castShadow
        />
      </group>

      {/* Sealed Case File Dossier */}
      <group
        position={[-0.12, 0.81, 0.16]}
        rotation={[0, 0.12, 0]}
        onClick={(e) => {
          e.stopPropagation();
          const spot = findSpot('hs_hero_case_file');
          if (spot) onSelectHotspot(spot);
        }}
      >
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.42, 0.025, 0.32]} />
          <meshStandardMaterial map={parchmentTex ?? undefined} color="#d6c5a3" roughness={0.82} />
        </mesh>
        {/* Crimson wax seal */}
        <mesh position={[0.1, 0.016, 0.08]}>
          <cylinderGeometry args={[0.036, 0.038, 0.01, 14]} />
          <meshStandardMaterial color="#8f303b" roughness={0.45} />
        </mesh>
      </group>

      {/* Scattered Crime Scene Photographs */}
      <group
        position={[0.42, 0.81, 0.24]}
        onClick={(e) => {
          e.stopPropagation();
          const spot = findSpot('hs_hero_photos');
          if (spot) onSelectHotspot(spot);
        }}
      >
        <mesh position={[0, 0, 0]} rotation={[0, -0.25, 0]} castShadow>
          <boxGeometry args={[0.18, 0.006, 0.14]} />
          <meshStandardMaterial color="#d8d1c5" roughness={0.5} />
        </mesh>
        <mesh position={[0.09, 0.006, -0.05]} rotation={[0, 0.38, 0]} castShadow>
          <boxGeometry args={[0.18, 0.006, 0.14]} />
          <meshStandardMaterial color="#2a2d35" roughness={0.45} />
        </mesh>
      </group>

      {/* Ticking Analog Brass Desk Clock */}
      <group
        position={[0.85, 0.94, -0.25]}
        rotation={[0, -0.35, 0]}
        onClick={(e) => {
          e.stopPropagation();
          const spot = findSpot('hs_hero_clock');
          if (spot) onSelectHotspot(spot);
        }}
      >
        <mesh castShadow>
          <cylinderGeometry args={[0.14, 0.14, 0.08, 20]} />
          <meshStandardMaterial
            map={brassTex ?? undefined}
            color="#b89b65"
            metalness={0.82}
            roughness={0.28}
          />
        </mesh>
        <mesh position={[0, 0, 0.043]}>
          <circleGeometry args={[0.115, 20]} />
          <meshStandardMaterial color="#e9e3d8" roughness={0.6} />
        </mesh>
        <mesh ref={secondHandRef} position={[0, 0, 0.046]}>
          <boxGeometry args={[0.008, 0.095, 0.004]} />
          <meshStandardMaterial color="#8f303b" />
        </mesh>
      </group>

      {/* Volumetric Mist & Drifting Dust Motes */}
      <VolumetricFogBeam3D
        position={[-0.35, 1.35, -0.3]}
        color={palette.fillColor}
        reducedMotion={reducedMotion}
      />
      <DustMotes3D
        count={85}
        position={[0, 0.7, -0.2]}
        color={palette.keyColor}
        reducedMotion={reducedMotion}
      />

      {hotspots.map((spot) => (
        <SceneHotspotMarker3D
          key={spot.id}
          hotspot={spot}
          active={activeHotspotId === spot.id}
          observationAssist={observationAssist}
          reducedMotion={reducedMotion}
          onSelect={onSelectHotspot}
        />
      ))}
    </group>
  );
}

export type HeroDeskSceneProps = Omit<SceneViewportProps, 'sceneId'>;

export function HeroDeskScene(props: HeroDeskSceneProps) {
  return (
    <SceneViewport
      {...props}
      sceneId="hero_desk"
      ariaLabel={props.ariaLabel ?? 'Detective Desk overlooking Vesper City'}
    />
  );
}
