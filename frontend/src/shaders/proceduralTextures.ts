import * as THREE from 'three';

export type ProceduralTextureKind = 'walnut' | 'brass' | 'parchment' | 'slate';

function seededUnit(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a lightweight CanvasTexture for procedural Three.js materials.
 * Returns null cleanly in headless/jsdom environments where Canvas 2D is absent.
 */
export function createProceduralTexture(
  kind: ProceduralTextureKind,
  size = 128,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const rand = seededUnit(
    kind === 'walnut' ? 101 : kind === 'brass' ? 202 : kind === 'parchment' ? 303 : 404,
  );

  if (kind === 'walnut') {
    ctx.fillStyle = '#241711';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y++) {
      const band = Math.sin(y * 0.22 + rand() * 0.6) * 12;
      const r = Math.max(18, Math.min(68, Math.round(38 + band)));
      const g = Math.max(10, Math.min(44, Math.round(23 + band * 0.65)));
      const b = Math.max(8, Math.min(34, Math.round(16 + band * 0.45)));
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.fillRect(0, y, size, 1);
    }
    ctx.strokeStyle = 'rgba(12, 8, 6, 0.25)';
    for (let i = 0; i < 24; i++) {
      const y = rand() * size;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(
        size * 0.3,
        y + (rand() - 0.5) * 6,
        size * 0.7,
        y + (rand() - 0.5) * 6,
        size,
        y,
      );
      ctx.stroke();
    }
  } else if (kind === 'brass') {
    ctx.fillStyle = '#b89b65';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 90; i++) {
      const y = rand() * size;
      const alpha = 0.04 + rand() * 0.1;
      ctx.fillStyle = rand() > 0.5 ? `rgba(233, 227, 216, ${alpha})` : `rgba(40, 30, 15, ${alpha})`;
      ctx.fillRect(0, y, size, 1);
    }
  } else if (kind === 'parchment') {
    ctx.fillStyle = '#dfd4be';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 220; i++) {
      const x = rand() * size;
      const y = rand() * size;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(120, 96, 62, 0.08)' : 'rgba(255, 248, 232, 0.12)';
      ctx.fillRect(x, y, 2, 1);
    }
  } else {
    ctx.fillStyle = '#12161f';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 160; i++) {
      const x = rand() * size;
      const y = rand() * size;
      ctx.fillStyle = 'rgba(150, 155, 168, 0.06)';
      ctx.fillRect(x, y, 3, 2);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}
