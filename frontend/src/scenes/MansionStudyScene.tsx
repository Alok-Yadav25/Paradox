import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { DustMotes3D, FlickeringLamp3D, RainWindow3D } from './SceneAtmosphere3D';
import { useProceduralMaterialTexture } from './useProceduralMaterialTexture';
import { getThemeLightingPalette } from './qualityConfig';
import { SceneHotspotMarker3D } from './SceneHotspotMarker3D';
import { SceneViewport } from './SceneViewport';
import type { Scene3DContentProps, SceneViewportProps } from './types';

export function MansionStudyScene3D({
  hotspots,
  activeHotspotId,
  onSelectHotspot,
  observationAssist = false,
  reducedMotion = false,
  highContrast = false,
  themePreset,
  interactiveStates = {},
}: Scene3DContentProps) {
  const palette = getThemeLightingPalette(themePreset);
  const walnutTex = useProceduralMaterialTexture('walnut');
  const brassTex = useProceduralMaterialTexture('brass');
  const parchmentTex = useProceduralMaterialTexture('parchment');

  const drawerOpen =
    interactiveStates.hs_study_desk_drawer === 'open' ||
    interactiveStates.hs_study_desk === 'open' ||
    activeHotspotId === 'hs_study_desk_drawer';
  const safeOpen =
    interactiveStates.hs_study_wall_safe === 'open' || activeHotspotId === 'hs_study_wall_safe';

  const drawerRef = useRef<THREE.Group>(null);
  const safeDoorRef = useRef<THREE.Group>(null);
  const emberRef = useRef<THREE.PointLight>(null);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const targetDrawerZ = drawerOpen ? 0.34 : 0;
    const targetSafeRot = safeOpen ? -1.15 : 0;

    if (drawerRef.current) {
      drawerRef.current.position.z = reducedMotion
        ? targetDrawerZ
        : THREE.MathUtils.lerp(drawerRef.current.position.z, targetDrawerZ, 1 - Math.exp(-8 * dt));
    }
    if (safeDoorRef.current) {
      safeDoorRef.current.rotation.y = reducedMotion
        ? targetSafeRot
        : THREE.MathUtils.lerp(
            safeDoorRef.current.rotation.y,
            targetSafeRot,
            1 - Math.exp(-7 * dt),
          );
    }
    if (emberRef.current && !reducedMotion && !highContrast) {
      emberRef.current.intensity = 1.65 + Math.sin(state.clock.elapsedTime * 3.1) * 0.25;
    }
  });

  const triggerSpot = (id: string) => {
    const found = hotspots.find((h) => h.id === id);
    if (found) onSelectHotspot(found);
  };

  return (
    <group>
      {/* Floor & Mahogany Wainscoting Walls */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[10, 10]} />
        <meshStandardMaterial map={walnutTex ?? undefined} color="#1a120d" roughness={0.78} />
      </mesh>
      <mesh position={[0, 1.9, -2.2]}>
        <planeGeometry args={[10, 4.2]} />
        <meshStandardMaterial color="#181214" roughness={0.88} />
      </mesh>

      {/* Tall Rain-Streaked Window */}
      <RainWindow3D
        position={[0.3, 1.62, -2.14]}
        size={[1.65, 2.15]}
        tint={palette.fillColor}
        cityGlow={palette.accent}
        reducedMotion={reducedMotion}
        onClick={() => triggerSpot('hs_study_window')}
      />

      {/* Grandfather Clock with Shattered Pendulum */}
      <group
        position={[-1.75, 0, -1.65]}
        onClick={(e) => {
          e.stopPropagation();
          triggerSpot('hs_grandfather_clock');
        }}
      >
        <mesh position={[0, 1.05, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.58, 2.1, 0.42]} />
          <meshStandardMaterial map={walnutTex ?? undefined} color="#261710" roughness={0.62} />
        </mesh>
        <mesh position={[0, 1.68, 0.22]}>
          <circleGeometry args={[0.2, 24]} />
          <meshStandardMaterial color="#e9e3d8" roughness={0.5} />
        </mesh>
        {/* Stopped pendulum resting tilted inside */}
        <mesh position={[0.04, 0.85, 0.22]} rotation={[0, 0, 0.28]}>
          <cylinderGeometry args={[0.015, 0.015, 0.65, 8]} />
          <meshStandardMaterial
            map={brassTex ?? undefined}
            color="#b89b65"
            metalness={0.85}
            roughness={0.25}
          />
        </mesh>
      </group>

      {/* Stone Fireplace on Left */}
      <group
        position={[-2.2, 0.72, -0.45]}
        rotation={[0, Math.PI / 2, 0]}
        onClick={(e) => {
          e.stopPropagation();
          triggerSpot('hs_study_fireplace');
        }}
      >
        <mesh castShadow>
          <boxGeometry args={[1.45, 1.44, 0.36]} />
          <meshStandardMaterial color="#1f2128" roughness={0.9} />
        </mesh>
        <mesh position={[0, -0.28, 0.08]}>
          <boxGeometry args={[0.8, 0.72, 0.25]} />
          <meshStandardMaterial color="#0b0807" roughness={0.95} />
        </mesh>
        <mesh position={[0, -0.5, 0.12]}>
          <boxGeometry args={[0.52, 0.1, 0.16]} />
          <meshStandardMaterial color="#8f303b" emissive="#c45c2c" emissiveIntensity={1.4} />
        </mesh>
        <pointLight
          ref={emberRef}
          position={[0, -0.35, 0.35]}
          color="#d97b3e"
          intensity={1.7}
          distance={4.5}
        />
      </group>

      {/* Framed Portrait */}
      <group
        position={[-0.85, 1.62, -2.14]}
        onClick={(e) => {
          e.stopPropagation();
          triggerSpot('hs_study_portraits');
        }}
      >
        <mesh castShadow>
          <boxGeometry args={[0.68, 0.86, 0.05]} />
          <meshStandardMaterial
            map={brassTex ?? undefined}
            color="#b89b65"
            metalness={0.65}
            roughness={0.35}
          />
        </mesh>
        <mesh position={[0, 0, 0.03]}>
          <planeGeometry args={[0.52, 0.7]} />
          <meshStandardMaterial color="#231c24" roughness={0.75} />
        </mesh>
      </group>

      {/* Concealed Wall Safe with Animated Swing Door */}
      <group
        position={[1.45, 1.48, -2.12]}
        onClick={(e) => {
          e.stopPropagation();
          triggerSpot('hs_study_wall_safe');
        }}
      >
        <mesh>
          <boxGeometry args={[0.64, 0.64, 0.18]} />
          <meshStandardMaterial color="#1a1f28" metalness={0.65} roughness={0.45} />
        </mesh>
        <group ref={safeDoorRef} position={[-0.28, 0, 0.09]}>
          <mesh position={[0.28, 0, 0]}>
            <boxGeometry args={[0.56, 0.56, 0.04]} />
            <meshStandardMaterial color="#262c36" metalness={0.75} roughness={0.38} />
          </mesh>
          <mesh position={[0.38, 0, 0.03]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.075, 0.075, 0.03, 16]} />
            <meshStandardMaterial
              map={brassTex ?? undefined}
              color="#b89b65"
              metalness={0.85}
              roughness={0.25}
            />
          </mesh>
        </group>
      </group>

      {/* Study Desk with Animated Drawer + Ledger/Documents */}
      <group position={[0.05, 0, -0.35]}>
        <mesh position={[0, 0.76, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.95, 0.08, 0.96]} />
          <meshStandardMaterial map={walnutTex ?? undefined} color="#281a13" roughness={0.58} />
        </mesh>
        <mesh position={[-0.72, 0.37, 0]} castShadow>
          <boxGeometry args={[0.42, 0.72, 0.84]} />
          <meshStandardMaterial color="#1a120d" roughness={0.75} />
        </mesh>
        <mesh position={[0.72, 0.37, 0]} castShadow>
          <boxGeometry args={[0.42, 0.72, 0.84]} />
          <meshStandardMaterial color="#1a120d" roughness={0.75} />
        </mesh>

        {/* Animated Desk Drawer */}
        <group
          ref={drawerRef}
          position={[0.22, 0.62, 0]}
          onClick={(e) => {
            e.stopPropagation();
            triggerSpot('hs_study_desk_drawer');
          }}
        >
          <mesh position={[0, 0, 0.14]} castShadow>
            <boxGeometry args={[0.62, 0.14, 0.6]} />
            <meshStandardMaterial color="#2f1f16" roughness={0.62} />
          </mesh>
          <mesh position={[0, 0, 0.45]}>
            <boxGeometry args={[0.14, 0.025, 0.03]} />
            <meshStandardMaterial
              map={brassTex ?? undefined}
              color="#b89b65"
              metalness={0.8}
              roughness={0.28}
            />
          </mesh>
        </group>

        {/* Open Ledger & Documents */}
        <mesh
          position={[-0.25, 0.81, 0.05]}
          rotation={[0, 0.18, 0]}
          onClick={(e) => {
            e.stopPropagation();
            triggerSpot('hs_study_ledger');
          }}
        >
          <boxGeometry args={[0.46, 0.025, 0.34]} />
          <meshStandardMaterial map={parchmentTex ?? undefined} color="#dfd4be" roughness={0.82} />
        </mesh>
      </group>

      <FlickeringLamp3D
        mode="warm_lamp"
        position={[0.4, 2.3, -0.3]}
        color={palette.keyColor}
        baseIntensity={3.2}
        reducedMotion={reducedMotion}
        highContrast={highContrast}
        castShadow
      />
      <DustMotes3D count={80} color={palette.keyColor} reducedMotion={reducedMotion} />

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

export type MansionStudySceneProps = Omit<SceneViewportProps, 'sceneId'>;

export function MansionStudyScene(props: MansionStudySceneProps) {
  return (
    <SceneViewport
      {...props}
      sceneId="mansion_study"
      ariaLabel={props.ariaLabel ?? "Vance's Private Study Crime Scene"}
    />
  );
}
