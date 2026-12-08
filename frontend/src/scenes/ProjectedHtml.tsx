import { type CSSProperties, type ReactNode, useCallback, useEffect, useRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

export interface ProjectedHtmlProps {
  children: ReactNode;
  center?: boolean;
  distanceFactor?: number;
  zIndex?: number;
  style?: CSSProperties;
}

const WORLD_POS = new THREE.Vector3();
const CAM_POS = new THREE.Vector3();
const TO_OBJ = new THREE.Vector3();
const CAM_FWD = new THREE.Vector3();
const PROJECTED = new THREE.Vector3();

/**
 * React 19-safe 3D-to-screen HTML label overlay for R3F scenes.
 * Defers nested root unmount with queueMicrotask to avoid synchronous unmount
 * errors during React commit or R3F insertion-effect teardown.
 */
export function ProjectedHtml({
  children,
  center = true,
  distanceFactor,
  zIndex = 10,
  style,
}: ProjectedHtmlProps) {
  const { gl, camera, scene, size } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<Root | null>(null);
  const lastTransformRef = useRef<{ x: number; y: number; scale: number; visible: boolean } | null>(
    null,
  );
  const pointerEvents = style?.pointerEvents ?? 'auto';
  const parentEl = gl.domElement.parentElement;

  const updateScreenPosition = useCallback(
    (forceMatrixUpdate: boolean) => {
      const group = groupRef.current;
      const container = containerRef.current;
      if (!group || !container) return;

      if (forceMatrixUpdate) {
        scene.updateMatrixWorld();
        camera.updateMatrixWorld();
      } else {
        camera.updateMatrixWorld();
        group.updateWorldMatrix(true, false);
      }

      WORLD_POS.setFromMatrixPosition(group.matrixWorld);
      CAM_POS.setFromMatrixPosition(camera.matrixWorld);
      TO_OBJ.copy(WORLD_POS).sub(CAM_POS);
      camera.getWorldDirection(CAM_FWD);

      const visible = TO_OBJ.dot(CAM_FWD) > 0;
      PROJECTED.copy(WORLD_POS).project(camera);

      const x = Math.round((PROJECTED.x * 0.5 + 0.5) * size.width * 10) / 10;
      const y = Math.round((-PROJECTED.y * 0.5 + 0.5) * size.height * 10) / 10;
      const dist = Math.max(0.5, WORLD_POS.distanceTo(CAM_POS));
      const rawScale = distanceFactor ? distanceFactor / Math.max(1.5, dist) : 1;
      const scale = Math.round(Math.min(1.15, Math.max(0.8, rawScale)) * 100) / 100;

      const prev = lastTransformRef.current;
      if (
        prev &&
        prev.visible === visible &&
        Math.abs(prev.x - x) < 0.25 &&
        Math.abs(prev.y - y) < 0.25 &&
        Math.abs(prev.scale - scale) < 0.02
      ) {
        return;
      }

      lastTransformRef.current = { x, y, scale, visible };
      container.style.display = visible ? 'block' : 'none';
      container.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
    },
    [camera, distanceFactor, scene, size.height, size.width],
  );

  useEffect(() => {
    if (!parentEl) return;

    const el = document.createElement('div');
    el.style.position = 'absolute';
    el.style.top = '0';
    el.style.left = '0';
    el.style.transformOrigin = '0 0';
    el.style.zIndex = String(zIndex);
    el.style.pointerEvents = pointerEvents;

    parentEl.appendChild(el);
    const root = createRoot(el);
    containerRef.current = el;
    rootRef.current = root;
    lastTransformRef.current = null;

    return () => {
      rootRef.current = null;
      containerRef.current = null;
      lastTransformRef.current = null;
      el.remove();
      queueMicrotask(() => {
        root.unmount();
      });
    };
  }, [parentEl, pointerEvents, zIndex]);

  useEffect(() => {
    updateScreenPosition(true);
  }, [updateScreenPosition]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    root.render(
      <div
        style={{
          ...style,
          transform: center ? 'translate3d(-50%, -50%, 0)' : undefined,
        }}
      >
        {children}
      </div>,
    );
  }, [center, children, style]);

  useFrame(() => {
    updateScreenPosition(false);
  });

  return <group ref={groupRef} />;
}
