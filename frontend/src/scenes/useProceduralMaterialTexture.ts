import { useEffect, useMemo } from 'react';
import { createProceduralTexture, type ProceduralTextureKind } from '../shaders';

export function useProceduralMaterialTexture(kind: ProceduralTextureKind) {
  const texture = useMemo(() => createProceduralTexture(kind, 128), [kind]);
  useEffect(() => {
    return () => {
      texture?.dispose();
    };
  }, [texture]);
  return texture;
}
