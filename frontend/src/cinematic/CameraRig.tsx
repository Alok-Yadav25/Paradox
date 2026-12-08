import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import gsap from 'gsap';
import * as THREE from 'three';
import {
  getCameraPresetConfig,
  type CameraPresetConfig,
  type SceneCameraPresetId,
} from './cameraPresets';

export interface CameraRigProps {
  presetId: SceneCameraPresetId;
  customTarget?: {
    position: [number, number, number];
    lookAt: [number, number, number];
    fov?: number;
  } | null;
  reducedMotion?: boolean;
  paused?: boolean;
  skipCinematic?: boolean;
  onTransitionComplete?: () => void;
}

interface CameraTweenState {
  px: number;
  py: number;
  pz: number;
  lx: number;
  ly: number;
  lz: number;
  fov: number;
}

/**
 * Centralized GSAP camera controller with strict animation ownership:
 * - GSAP exclusively animates camera position, lookAt target, and FOV proxy state during cuts.
 * - R3F `useFrame` applies subtle idle drift ONLY when not transitioning and when motion is enabled.
 */
export function CameraRig({
  presetId,
  customTarget = null,
  reducedMotion = false,
  paused = false,
  skipCinematic = false,
  onTransitionComplete,
}: CameraRigProps) {
  const basePreset: CameraPresetConfig = getCameraPresetConfig(presetId);

  const targetPos = customTarget?.position ?? basePreset.position;
  const targetLook = customTarget?.lookAt ?? basePreset.lookAt;
  const targetFov = customTarget?.fov ?? basePreset.fov;

  const isTransitioningRef = useRef(false);
  const hasMountedRef = useRef(false);
  const lookAtVecRef = useRef(new THREE.Vector3(...targetLook));
  const tweenStateRef = useRef<CameraTweenState>({
    px: targetPos[0],
    py: targetPos[1],
    pz: targetPos[2],
    lx: targetLook[0],
    ly: targetLook[1],
    lz: targetLook[2],
    fov: targetFov,
  });

  const [posX, posY, posZ] = targetPos;
  const [lookX, lookY, lookZ] = targetLook;

  useEffect(() => {
    const proxy = tweenStateRef.current;
    gsap.killTweensOf(proxy);

    const instant = !hasMountedRef.current || reducedMotion || skipCinematic;
    hasMountedRef.current = true;

    if (instant) {
      isTransitioningRef.current = false;
      proxy.px = posX;
      proxy.py = posY;
      proxy.pz = posZ;
      proxy.lx = lookX;
      proxy.ly = lookY;
      proxy.lz = lookZ;
      proxy.fov = targetFov;
      onTransitionComplete?.();
      return;
    }

    isTransitioningRef.current = true;
    const tween = gsap.to(proxy, {
      px: posX,
      py: posY,
      pz: posZ,
      lx: lookX,
      ly: lookY,
      lz: lookZ,
      fov: targetFov,
      duration: basePreset.transitionSeconds,
      ease: 'power2.inOut',
      onComplete: () => {
        isTransitioningRef.current = false;
        onTransitionComplete?.();
      },
    });

    return () => {
      tween.kill();
      isTransitioningRef.current = false;
    };
  }, [
    posX,
    posY,
    posZ,
    lookX,
    lookY,
    lookZ,
    targetFov,
    basePreset.transitionSeconds,
    reducedMotion,
    skipCinematic,
    onTransitionComplete,
  ]);

  useFrame((state) => {
    const proxy = tweenStateRef.current;
    const cam = state.camera;

    let driftX = 0;
    let driftY = 0;
    let driftZ = 0;
    if (!isTransitioningRef.current && !reducedMotion && !paused) {
      const t = state.clock.elapsedTime * basePreset.idleSpeed;
      const [ax, ay, az] = basePreset.idleAmplitude;
      driftX = Math.sin(t) * ax;
      driftY = Math.sin(t * 0.72 + 0.8) * ay;
      driftZ = Math.cos(t * 0.61) * az;
    }

    cam.position.set(proxy.px + driftX, proxy.py + driftY, proxy.pz + driftZ);
    lookAtVecRef.current.set(proxy.lx, proxy.ly, proxy.lz);
    cam.lookAt(lookAtVecRef.current);

    if (cam instanceof THREE.PerspectiveCamera && Math.abs(cam.fov - proxy.fov) > 0.01) {
      cam.fov = proxy.fov;
      cam.updateProjectionMatrix();
    }
  });

  return null;
}
