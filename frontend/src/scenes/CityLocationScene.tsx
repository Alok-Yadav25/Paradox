import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import { createWetAsphaltMaterial } from '../shaders';
import { DustMotes3D, FlickeringLamp3D, RainWindow3D } from './SceneAtmosphere3D';
import { useProceduralMaterialTexture } from './useProceduralMaterialTexture';
import { getThemeLightingPalette } from './qualityConfig';
import { resolveCityPreset } from './sceneHotspots';
import { SceneHotspotMarker3D } from './SceneHotspotMarker3D';
import { SceneViewport } from './SceneViewport';
import type { CityScenePreset, Scene3DContentProps, SceneViewportProps } from './types';

function WetGroundPlane({
  reducedMotion,
  warmColor,
  coolColor,
}: {
  reducedMotion: boolean;
  warmColor: string;
  coolColor: string;
}) {
  const groundRef = useRef<THREE.Mesh>(null);
  const mat = useMemo(
    () =>
      createWetAsphaltMaterial({
        reflectionWarm: warmColor,
        reflectionCool: coolColor,
        reducedMotion,
      }),
    [warmColor, coolColor, reducedMotion],
  );

  useEffect(() => {
    return () => {
      mat.dispose();
    };
  }, [mat]);

  useFrame((state) => {
    const shader = groundRef.current?.material as THREE.ShaderMaterial | undefined;
    if (shader?.uniforms?.uTime) {
      shader.uniforms.uTime.value = state.clock.elapsedTime;
      shader.uniforms.uReducedMotion.value = reducedMotion ? 1.0 : 0.0;
    }
  });

  return (
    <mesh ref={groundRef} rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={mat}>
      <planeGeometry args={[12, 12]} />
    </mesh>
  );
}

function PresetArchitecture({
  preset,
  accent,
  fillColor,
  reducedMotion,
  highContrast,
}: {
  preset: CityScenePreset;
  accent: string;
  fillColor: string;
  reducedMotion: boolean;
  highContrast: boolean;
}) {
  const walnutTex = useProceduralMaterialTexture('walnut');
  const brassTex = useProceduralMaterialTexture('brass');

  switch (preset) {
    case 'luxury_hotel':
      return (
        <group>
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[10, 10]} />
            <meshStandardMaterial color="#181216" roughness={0.85} />
          </mesh>
          <mesh position={[0, 1.8, -2.2]}>
            <planeGeometry args={[10, 4]} />
            <meshStandardMaterial color="#1b141a" roughness={0.8} />
          </mesh>
          <RainWindow3D
            position={[1.15, 1.6, -2.12]}
            size={[1.6, 1.8]}
            tint={fillColor}
            cityGlow={accent}
            reducedMotion={reducedMotion}
          />
          <mesh position={[-1.1, 0.72, -1.6]} castShadow>
            <boxGeometry args={[1.6, 1.15, 0.14]} />
            <meshStandardMaterial color="#421c25" roughness={0.85} />
          </mesh>
          <mesh position={[0.25, 0.45, -1.4]} castShadow>
            <boxGeometry args={[0.55, 0.9, 0.45]} />
            <meshStandardMaterial map={walnutTex ?? undefined} color="#281a13" roughness={0.55} />
          </mesh>
          <FlickeringLamp3D
            mode="warm_lamp"
            position={[0.25, 1.25, -1.4]}
            color={accent}
            baseIntensity={2.9}
            reducedMotion={reducedMotion}
            highContrast={highContrast}
          />
        </group>
      );

    case 'railway_station':
      return (
        <group>
          <WetGroundPlane reducedMotion={reducedMotion} warmColor={accent} coolColor={fillColor} />
          {[-2.2, 0, 2.2].map((zPos, idx) => (
            <mesh key={idx} position={[0, 1.9, zPos - 0.6]} castShadow>
              <torusGeometry args={[2.5, 0.06, 8, 24, Math.PI]} />
              <meshStandardMaterial color="#252c36" metalness={0.7} roughness={0.45} />
            </mesh>
          ))}
          <mesh position={[-0.9, 0.4, -0.8]} castShadow>
            <boxGeometry args={[1.6, 0.12, 0.45]} />
            <meshStandardMaterial map={walnutTex ?? undefined} color="#251a14" roughness={0.8} />
          </mesh>
          <mesh position={[0, 2.15, -1.7]}>
            <cylinderGeometry args={[0.3, 0.3, 0.1, 20]} />
            <meshStandardMaterial color="#e9e3d8" roughness={0.5} />
          </mesh>
          <FlickeringLamp3D
            mode="cold_fluorescent"
            position={[-0.9, 2.2, -0.8]}
            color="#9bc1ca"
            baseIntensity={3.1}
            reducedMotion={reducedMotion}
            highContrast={highContrast}
          />
        </group>
      );

    case 'art_gallery':
      return (
        <group>
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[10, 10]} />
            <meshStandardMaterial color="#12141a" roughness={0.35} metalness={0.15} />
          </mesh>
          <mesh position={[0, 1.9, -2.3]}>
            <planeGeometry args={[10, 4.2]} />
            <meshStandardMaterial color="#161a23" roughness={0.8} />
          </mesh>
          {[-1.55, 0, 1.55].map((xPos, idx) => (
            <group key={idx} position={[xPos, 1.55, -2.2]}>
              <mesh castShadow>
                <boxGeometry args={[0.92, 1.15, 0.06]} />
                <meshStandardMaterial
                  map={brassTex ?? undefined}
                  color="#b89b65"
                  metalness={0.65}
                  roughness={0.35}
                />
              </mesh>
              <mesh position={[0, 0, 0.036]}>
                <planeGeometry args={[0.76, 0.98]} />
                <meshStandardMaterial color={idx === 1 ? '#2e161d' : '#18242c'} roughness={0.75} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 0.52, -0.35]} castShadow>
            <boxGeometry args={[0.56, 1.04, 0.56]} />
            <meshStandardMaterial color="#1c222e" roughness={0.4} />
          </mesh>
          <FlickeringLamp3D
            mode="warm_lamp"
            position={[0, 2.4, -0.5]}
            color={accent}
            baseIntensity={3.2}
            reducedMotion={reducedMotion}
            highContrast={highContrast}
          />
        </group>
      );

    case 'corporate_office':
      return (
        <group>
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[10, 10]} />
            <meshStandardMaterial color="#0e1218" roughness={0.4} />
          </mesh>
          <RainWindow3D
            position={[0, 1.65, -2.25]}
            size={[4.2, 2.4]}
            tint={fillColor}
            cityGlow={accent}
            reducedMotion={reducedMotion}
          />
          <mesh position={[0, 0.76, -0.35]} castShadow>
            <boxGeometry args={[2.5, 0.05, 1.1]} />
            <meshStandardMaterial
              color="#1c2a34"
              metalness={0.5}
              roughness={0.18}
              transparent
              opacity={0.85}
            />
          </mesh>
          <FlickeringLamp3D
            mode="cold_fluorescent"
            position={[0, 2.4, -0.35]}
            color="#9bc1ca"
            baseIntensity={3.0}
            reducedMotion={reducedMotion}
            highContrast={highContrast}
          />
        </group>
      );

    case 'underground_archive':
    case 'workshop':
      return (
        <group>
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[10, 10]} />
            <meshStandardMaterial color="#101216" roughness={0.88} />
          </mesh>
          <mesh position={[0, 1.85, -2.2]}>
            <planeGeometry args={[10, 4]} />
            <meshStandardMaterial color="#14171d" roughness={0.92} />
          </mesh>
          {[-1.55, 1.55].map((xPos, idx) => (
            <mesh key={idx} position={[xPos, 1.05, -1.2]} castShadow>
              <boxGeometry args={[0.72, 2.1, 1.5]} />
              <meshStandardMaterial color="#1c2029" metalness={0.45} roughness={0.55} />
            </mesh>
          ))}
          <mesh position={[0, 0.78, -0.45]} castShadow>
            <boxGeometry args={[1.65, 0.08, 0.85]} />
            <meshStandardMaterial map={walnutTex ?? undefined} color="#281a13" roughness={0.6} />
          </mesh>
          <FlickeringLamp3D
            mode="warm_lamp"
            position={[0, 2.2, -0.45]}
            color={accent}
            baseIntensity={3.0}
            reducedMotion={reducedMotion}
            highContrast={highContrast}
          />
        </group>
      );

    case 'conservatory':
      return (
        <group>
          <WetGroundPlane reducedMotion={reducedMotion} warmColor={accent} coolColor={fillColor} />
          <RainWindow3D
            position={[0, 1.72, -2.1]}
            size={[4.6, 2.6]}
            tint={fillColor}
            cityGlow={accent}
            reducedMotion={reducedMotion}
          />
          <mesh position={[-0.9, 0.72, -0.65]} castShadow>
            <boxGeometry args={[1.35, 0.08, 0.62]} />
            <meshStandardMaterial map={walnutTex ?? undefined} color="#261c15" roughness={0.78} />
          </mesh>
          <FlickeringLamp3D
            mode="warm_lamp"
            position={[-0.5, 2.2, -0.7]}
            color={accent}
            baseIntensity={2.8}
            reducedMotion={reducedMotion}
            highContrast={highContrast}
          />
        </group>
      );

    case 'rain_alley':
    default:
      return (
        <group>
          <WetGroundPlane reducedMotion={reducedMotion} warmColor={accent} coolColor={fillColor} />
          <mesh position={[-2.2, 1.8, -1.0]} rotation={[0, Math.PI / 2, 0]} castShadow>
            <planeGeometry args={[6.5, 4.0]} />
            <meshStandardMaterial color="#181214" roughness={0.92} />
          </mesh>
          <mesh position={[2.2, 1.8, -1.0]} rotation={[0, -Math.PI / 2, 0]} castShadow>
            <planeGeometry args={[6.5, 4.0]} />
            <meshStandardMaterial color="#13161e" roughness={0.92} />
          </mesh>
          <mesh position={[1.45, 1.45, -1.5]}>
            <cylinderGeometry args={[0.045, 0.06, 2.9, 8]} />
            <meshStandardMaterial color="#1f242c" metalness={0.7} roughness={0.4} />
          </mesh>
          <mesh position={[-0.85, 0.35, -0.95]} castShadow>
            <boxGeometry args={[0.72, 0.7, 0.65]} />
            <meshStandardMaterial map={walnutTex ?? undefined} color="#261b14" roughness={0.85} />
          </mesh>
          <FlickeringLamp3D
            mode="warm_lamp"
            position={[1.25, 2.5, -1.5]}
            color={accent}
            baseIntensity={3.3}
            reducedMotion={reducedMotion}
            highContrast={highContrast}
          />
        </group>
      );
  }
}

export function CityLocationScene3D({
  location = null,
  hotspots,
  activeHotspotId,
  onSelectHotspot,
  observationAssist = false,
  reducedMotion = false,
  highContrast = false,
  themePreset,
}: Scene3DContentProps) {
  const palette = getThemeLightingPalette(themePreset);
  const preset = resolveCityPreset(location);

  return (
    <group>
      <PresetArchitecture
        preset={preset}
        accent={palette.accent}
        fillColor={palette.fillColor}
        reducedMotion={reducedMotion}
        highContrast={highContrast}
      />
      <DustMotes3D count={75} color={palette.fillColor} reducedMotion={reducedMotion} />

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

export type CityLocationSceneProps = Omit<SceneViewportProps, 'sceneId'>;

export function CityLocationScene(props: CityLocationSceneProps) {
  return (
    <SceneViewport
      {...props}
      sceneId="city_location"
      ariaLabel={props.ariaLabel ?? props.location?.name ?? 'Vesper City Location'}
    />
  );
}
