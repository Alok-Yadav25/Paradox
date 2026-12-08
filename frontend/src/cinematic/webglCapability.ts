/**
 * Detects whether WebGL2 context creation is available in the current environment.
 * Returns false cleanly in headless/jsdom or WebGL-disabled browsers.
 */
export function detectWebGL2Support(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    if (typeof canvas.getContext !== 'function') {
      return false;
    }
    const gl = canvas.getContext('webgl2', {
      failIfMajorPerformanceCaveat: false,
      antialias: false,
    });
    if (!gl) {
      return false;
    }
    const loseExt =
      typeof (gl as WebGL2RenderingContext).getExtension === 'function'
        ? (gl as WebGL2RenderingContext).getExtension('WEBGL_lose_context')
        : null;
    if (loseExt && typeof loseExt.loseContext === 'function') {
      loseExt.loseContext();
    }
    return true;
  } catch {
    return false;
  }
}
