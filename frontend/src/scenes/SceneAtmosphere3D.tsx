import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useSettingsStore } from '../stores/useSettingsStore';
import { getQualityConfig } from './qualityConfig';
const DEFAULT_DUST_BOUNDS: [number, number, number] = [5.5, 2.8, 4.5];
import {
  createDustMotesMaterial,
  createDustPositions,
  createFlickerLightMaterial,
  createRainWindowMaterial,
  createVolumetricFogMaterial,
  evaluateLightFlicker,
  type FlickerLightMode,
} from '../shaders';

export interface RainWindow3DProps {
  position?: [number, number, number];
  size?: [number, number];
  tint?: string;
  cityGlow?: string;
  reducedMotion?: boolean;
  onClick?: () => void;
}

export function RainWindow3D({
  position = [0, 1.55, -2.1],
  size = [2.4, 1.85],
  tint = '#527d87',
  cityGlow = '#b89b65',
  reducedMotion = false,
  onClick,
}: RainWindow3DProps) {
  const paneRef = useRef<THREE.Mesh>(null);
  const material = useMemo(
    () =>
      createRainWindowMaterial({
        colorTint: tint,
        cityGlow,
        reducedMotion,
      }),
    [tint, cityGlow, reducedMotion],
  );

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  useFrame((state) => {
    const shader = paneRef.current?.material as THREE.ShaderMaterial | undefined;
    if (shader?.uniforms?.uTime) {
      shader.uniforms.uTime.value = state.clock.elapsedTime;
      shader.uniforms.uReducedMotion.value = reducedMotion ? 1.0 : 0.0;
    }
  });

  const [w, h] = size;

  return (
    <group
      position={position}
      onClick={(e) => {
        if (!onClick) return;
        e.stopPropagation();
        onClick();
      }}
    >
      <mesh ref={paneRef} material={material}>
        <planeGeometry args={[w, h]} />
      </mesh>
      <mesh position={[0, h / 2, 0.03]}>
        <boxGeometry args={[w + 0.14, 0.08, 0.08]} />
        <meshStandardMaterial color="#1a1e28" roughness={0.7} />
      </mesh>
      <mesh position={[0, -h / 2, 0.03]}>
        <boxGeometry args={[w + 0.14, 0.09, 0.12]} />
        <meshStandardMaterial color="#1a1e28" roughness={0.7} />
      </mesh>
      <mesh position={[-w / 2, 0, 0.03]}>
        <boxGeometry args={[0.08, h, 0.08]} />
        <meshStandardMaterial color="#1a1e28" roughness={0.7} />
      </mesh>
      <mesh position={[w / 2, 0, 0.03]}>
        <boxGeometry args={[0.08, h, 0.08]} />
        <meshStandardMaterial color="#1a1e28" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0, 0.02]}>
        <boxGeometry args={[0.04, h, 0.04]} />
        <meshStandardMaterial color="#161a23" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.1, 0.02]}>
        <boxGeometry args={[w, 0.04, 0.04]} />
        <meshStandardMaterial color="#161a23" roughness={0.75} />
      </mesh>
    </group>
  );
}

export interface DustMotes3DProps {
  count?: number;
  bounds?: [number, number, number];
  position?: [number, number, number];
  color?: string;
  reducedMotion?: boolean;
}

export function DustMotes3D({
  count = 90,
  bounds = DEFAULT_DUST_BOUNDS,
  position = [0, 0.3, -0.3],
  color = '#d7be91',
  reducedMotion = false,
}: DustMotes3DProps) {
  const pointsRef = useRef<THREE.Points>(null);
  const qualityPreset = useSettingsStore((s) => s.qualityPreset);
  const effectiveCount = Math.min(count, getQualityConfig(qualityPreset).particleCount);
  const { geometry, material } = useMemo(() => {
    const data = createDustPositions(effectiveCount, bounds, 1928);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    geo.setAttribute('aScale', new THREE.BufferAttribute(data.scales, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(data.phases, 1));
    const mat = createDustMotesMaterial({
      color,
      reducedMotion,
    });
    return { geometry: geo, material: mat };
  }, [effectiveCount, bounds, color, reducedMotion]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((state) => {
    const shader = pointsRef.current?.material as THREE.ShaderMaterial | undefined;
    if (shader?.uniforms?.uTime) {
      shader.uniforms.uTime.value = state.clock.elapsedTime;
      shader.uniforms.uReducedMotion.value = reducedMotion ? 1.0 : 0.0;
    }
  });

  return <points ref={pointsRef} position={position} geometry={geometry} material={material} />;
}

export interface VolumetricFogBeam3DProps {
  position?: [number, number, number];
  rotation?: [number, number, number];
  size?: [number, number];
  color?: string;
  density?: number;
  reducedMotion?: boolean;
}

export function VolumetricFogBeam3D({
  position = [-0.5, 1.4, -0.4],
  rotation = [0, 0.2, -0.25],
  size = [2.4, 2.4],
  color = '#527d87',
  density = 0.2,
  reducedMotion = false,
}: VolumetricFogBeam3DProps) {
  const beamRef = useRef<THREE.Mesh>(null);
  const material = useMemo(
    () =>
      createVolumetricFogMaterial({
        color,
        density,
        reducedMotion,
      }),
    [color, density, reducedMotion],
  );

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  useFrame((state) => {
    const shader = beamRef.current?.material as THREE.ShaderMaterial | undefined;
    if (shader?.uniforms?.uTime) {
      shader.uniforms.uTime.value = state.clock.elapsedTime;
      shader.uniforms.uReducedMotion.value = reducedMotion ? 1.0 : 0.0;
    }
  });

  return (
    <mesh ref={beamRef} position={position} rotation={rotation} material={material}>
      <planeGeometry args={size} />
    </mesh>
  );
}

export interface FlickeringLamp3DProps {
  mode?: FlickerLightMode;
  position?: [number, number, number];
  color?: string;
  baseIntensity?: number;
  reducedMotion?: boolean;
  highContrast?: boolean;
  castShadow?: boolean;
}

export function FlickeringLamp3D({
  mode = 'warm_lamp',
  position = [0, 2.4, 0],
  color,
  baseIntensity = 2.8,
  reducedMotion = false,
  highContrast = false,
  castShadow = false,
}: FlickeringLamp3DProps) {
  const lightRef = useRef<THREE.PointLight>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  const resolvedColor = color ?? (mode === 'warm_lamp' ? '#d7be91' : '#8ab3bd');

  const glowMat = useMemo(
    () =>
      createFlickerLightMaterial({
        mode,
        reducedMotion,
        highContrast,
      }),
    [mode, reducedMotion, highContrast],
  );

  useEffect(() => {
    return () => {
      glowMat.dispose();
    };
  }, [glowMat]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const shader = haloRef.current?.material as THREE.ShaderMaterial | undefined;
    if (shader?.uniforms?.uTime) {
      shader.uniforms.uTime.value = t;
    }
    const mod = evaluateLightFlicker(t, mode, reducedMotion, highContrast);
    if (lightRef.current) {
      lightRef.current.intensity = baseIntensity * mod;
    }
  });

  return (
    <group position={position}>
      <pointLight
        ref={lightRef}
        color={resolvedColor}
        intensity={baseIntensity}
        distance={9}
        decay={1.8}
        castShadow={castShadow}
      />
      <mesh
        ref={haloRef}
        position={[0, -0.05, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        material={glowMat}
      >
        <planeGeometry args={[0.9, 0.9]} />
      </mesh>
    </group>
  );
}
