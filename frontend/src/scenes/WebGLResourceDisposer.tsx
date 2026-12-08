import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

function disposeMaterialTextures(mat: THREE.Material) {
  const record = mat as unknown as Record<string, unknown>;
  for (const val of Object.values(record)) {
    if (val instanceof THREE.Texture) {
      val.dispose();
    }
  }
}

/**
 * Traverses the active Three.js scene on unmount and disposes all geometries,
 * materials, textures, and the underlying WebGLRenderer state to prevent leaks
 * across repeated scene switches and modal inspections.
 */
export function WebGLResourceDisposer() {
  const { gl, scene } = useThree();

  useEffect(() => {
    return () => {
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
          mesh.geometry.dispose();
        }
        const mat = mesh.material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => {
            disposeMaterialTextures(m);
            m.dispose();
          });
        } else if (mat && typeof mat.dispose === 'function') {
          disposeMaterialTextures(mat);
          mat.dispose();
        }
      });
      if (typeof gl.dispose === 'function') {
        gl.dispose();
      }
    };
  }, [gl, scene]);

  return null;
}
