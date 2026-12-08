import {
  Component,
  lazy,
  Suspense,
  useCallback,
  useMemo,
  useRef,
  useState,
  type ErrorInfo,
  type ReactNode,
} from 'react';
import { Camera, Eye, Lock, MapPin, Sparkles } from 'lucide-react';
import { detectWebGL2Support } from '../cinematic/webglCapability';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useGameStore } from '../stores/useGameStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { getQualityConfig } from './qualityConfig';
import { SceneFallback2D } from './SceneFallback2D';
import { buildHotspotsForScene, resolveSceneIdForLocation } from './sceneHotspots';
import type { SceneHotspot, SceneViewportProps } from './types';

const LazySceneCanvasRuntime = lazy(() => import('./SceneCanvasRuntime'));

interface BoundaryProps {
  onFallback: () => void;
  fallback: ReactNode;
  children: ReactNode;
}

interface BoundaryState {
  hasError: boolean;
}

class WebGLErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { hasError: false };

  static getDerivedStateFromError(): BoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    this.props.onFallback();
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export function SceneViewport({
  sceneId,
  activeCase: activeCaseProp,
  location: locationProp,
  hotspots: hotspotsProp,
  activeHotspotId: activeHotspotIdProp,
  discoveredEvidenceIds: discoveredEvidenceProp,
  inspectedEvidenceIds: inspectedEvidenceProp,
  unlockedLocationIds: unlockedLocationsProp,
  onSelectHotspot,
  onNavigateLocation,
  onInspectEvidence,
  suspect,
  suspectState,
  animationCue = 'idle_breathe',
  suggestedExpression = 'neutral',
  isSuspectSpeaking = false,
  cameraCut = 'detective_pov',
  observationAssist = false,
  paused = false,
  photoMode = false,
  onTogglePhotoMode,
  onCapturePhoto,
  force2D = false,
  qualityPreset: qualityProp,
  themePreset: themeProp,
  reducedMotion: reducedMotionProp,
  highContrast: highContrastProp,
  skipCinematic = false,
  interactive = true,
  showHotspotBar = true,
  className = '',
  ariaLabel,
  overlaySlot,
}: SceneViewportProps) {
  const storeQuality = useSettingsStore((s) => s.qualityPreset);
  const storeTheme = useSettingsStore((s) => s.themePreset);
  const storeReducedMotion = useSettingsStore((s) => s.reducedMotion);
  const storeHighContrast = useSettingsStore((s) => s.highContrast);

  const storeCase = useGameStore((s) => s.activeCase);
  const storeLocationId = useGameStore((s) => s.currentLocationId);
  const storeDiscoveredEvidenceIds = useGameStore((s) => s.discoveredEvidenceIds);
  const storeInspectedEvidenceIds = useGameStore((s) => s.inspectedEvidenceIds);
  const storeUnlockedLocationIds = useGameStore((s) => s.unlockedLocationIds);

  const discoveredEvidenceIds = discoveredEvidenceProp ?? storeDiscoveredEvidenceIds;
  const inspectedEvidenceIds = inspectedEvidenceProp ?? storeInspectedEvidenceIds;
  const unlockedLocationIds = unlockedLocationsProp ?? storeUnlockedLocationIds;

  const qualityPreset = qualityProp ?? storeQuality;
  const themePreset = themeProp ?? storeTheme;
  const { reducedMotion: effectiveReducedMotion } = useReducedMotion();
  const reducedMotion = reducedMotionProp ?? (effectiveReducedMotion || storeReducedMotion);
  const highContrast = highContrastProp ?? storeHighContrast;

  const activeCase = activeCaseProp !== undefined ? activeCaseProp : storeCase;
  const location =
    locationProp !== undefined
      ? locationProp
      : (activeCase?.locations.find((l) => l.id === storeLocationId) ?? null);

  const resolvedSceneId = sceneId ?? resolveSceneIdForLocation(location);
  const qualityConfig = getQualityConfig(qualityPreset, {
    reducedMotion,
    highContrast,
    paused,
  });

  const [webglAvailable] = useState(() => detectWebGL2Support());
  const [runtimeWebGLFailed, setRuntimeWebGLFailed] = useState(false);
  const [selectedHotspotId, setSelectedHotspotId] = useState<string | null>(null);
  const [interactiveStates, setInteractiveStates] = useState<
    Record<string, 'closed' | 'open' | 'active'>
  >({});
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewportRef = useRef<HTMLElement>(null);
  const handleCanvasReady = useCallback((canvas: HTMLCanvasElement | null) => {
    canvasRef.current = canvas;
  }, []);

  const activeHotspotId =
    activeHotspotIdProp !== undefined ? activeHotspotIdProp : selectedHotspotId;

  const hotspots = useMemo(() => {
    if (!interactive || photoMode) return [];
    if (hotspotsProp) return hotspotsProp;
    return buildHotspotsForScene({
      sceneId: resolvedSceneId,
      activeCase,
      location,
      discoveredEvidenceIds,
      inspectedEvidenceIds,
      unlockedLocationIds,
      interactiveStates,
    });
  }, [
    hotspotsProp,
    interactive,
    photoMode,
    resolvedSceneId,
    activeCase,
    location,
    discoveredEvidenceIds,
    inspectedEvidenceIds,
    unlockedLocationIds,
    interactiveStates,
  ]);

  const handleSelectHotspot = useCallback(
    (hotspot: SceneHotspot) => {
      setSelectedHotspotId(hotspot.id);
      if (
        hotspot.id === 'hs_study_desk_drawer' ||
        hotspot.id === 'hs_study_wall_safe' ||
        hotspot.id === 'hs_study_desk'
      ) {
        setInteractiveStates((prev) => ({
          ...prev,
          [hotspot.id]: prev[hotspot.id] === 'open' ? 'closed' : 'open',
        }));
      }
      if (hotspot.category === 'navigation' && hotspot.targetLocationId && !hotspot.locked) {
        onNavigateLocation?.(hotspot.targetLocationId);
      }
      if (hotspot.evidenceId && !hotspot.locked) {
        onInspectEvidence?.(hotspot.evidenceId);
      }
      onSelectHotspot?.(hotspot);
    },
    [onInspectEvidence, onNavigateLocation, onSelectHotspot],
  );

  const handleCapture = useCallback(async () => {
    if (!onCapturePhoto) return;
    try {
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.dispatchEvent(new Event('paradox-capture'));
        onCapturePhoto(canvas.toDataURL('image/png'));
        return;
      }
      const svg = viewportRef.current?.querySelector('[data-scene-backdrop] svg');
      if (!svg) {
        onCapturePhoto(null);
        return;
      }
      const clone = svg.cloneNode(true) as SVGElement;
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clone.setAttribute('width', '1600');
      clone.setAttribute('height', '900');
      const url = URL.createObjectURL(
        new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }),
      );
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        const output = document.createElement('canvas');
        output.width = 1600;
        output.height = 900;
        const context = output.getContext('2d');
        if (!context) {
          onCapturePhoto(null);
          return;
        }
        context.drawImage(img, 0, 0, 1600, 900);
        onCapturePhoto(output.toDataURL('image/png'));
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch {
      onCapturePhoto(null);
    }
  }, [onCapturePhoto]);

  const shouldUseFallback = force2D || !webglAvailable || runtimeWebGLFailed;
  const activeHotspot = hotspots.find((h) => h.id === activeHotspotId) ?? null;

  const fallbackElement = (
    <SceneFallback2D
      sceneId={resolvedSceneId}
      location={location}
      hotspots={hotspots}
      activeHotspotId={activeHotspotId}
      onSelectHotspot={handleSelectHotspot}
      onNavigateLocation={onNavigateLocation}
      suspect={suspect}
      observationAssist={observationAssist}
      themePreset={themePreset}
      photoMode={photoMode}
      onCapturePhoto={onCapturePhoto ? handleCapture : undefined}
      reason={force2D ? 'manual_2d' : 'webgl_unavailable'}
    />
  );

  return (
    <section
      ref={viewportRef}
      aria-label={ariaLabel ?? location?.name ?? `3D Scene: ${resolvedSceneId}`}
      data-testid="scene-viewport"
      data-scene-id={resolvedSceneId}
      data-quality-preset={qualityConfig.preset}
      data-postprocessing={qualityConfig.postprocessing ? 'enabled' : 'disabled'}
      data-render-mode={shouldUseFallback ? '2d' : 'webgl2'}
      className={`relative isolate z-0 flex h-full min-h-[360px] w-full flex-col overflow-hidden bg-[#0a0b0f] ${className}`}
    >
      <div className="relative flex-1 min-h-[280px] overflow-hidden">
        {shouldUseFallback ? (
          fallbackElement
        ) : (
          <WebGLErrorBoundary
            onFallback={() => setRuntimeWebGLFailed(true)}
            fallback={fallbackElement}
          >
            <Suspense fallback={fallbackElement}>
              <LazySceneCanvasRuntime
                sceneId={resolvedSceneId}
                activeCase={activeCase}
                location={location}
                hotspots={hotspots}
                activeHotspotId={activeHotspotId}
                onSelectHotspot={handleSelectHotspot}
                observationAssist={observationAssist}
                qualityPreset={qualityPreset}
                themePreset={themePreset}
                reducedMotion={reducedMotion}
                highContrast={highContrast}
                paused={paused}
                photoMode={photoMode}
                skipCinematic={skipCinematic}
                cameraCut={cameraCut}
                suspect={suspect}
                suspectState={suspectState}
                animationCue={animationCue}
                suggestedExpression={suggestedExpression}
                isSuspectSpeaking={isSuspectSpeaking}
                interactiveStates={interactiveStates}
                onCanvasReady={handleCanvasReady}
              />
            </Suspense>
          </WebGLErrorBoundary>
        )}

        {/* Photo Mode Controls Overlay */}
        {(onTogglePhotoMode || (photoMode && onCapturePhoto)) && (
          <div className="pointer-events-auto absolute right-3 top-3 z-20 flex items-center gap-2">
            {photoMode && onCapturePhoto && (
              <button
                type="button"
                onClick={() => void handleCapture()}
                data-scene-capture
                className="inline-flex items-center gap-1.5 rounded border border-[#b89b65]/70 bg-[#101218]/90 px-2.5 py-1 text-xs text-[#d7be91] hover:bg-[#b89b65]/20"
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                Capture Frame
              </button>
            )}
            {onTogglePhotoMode && (
              <button
                type="button"
                onClick={onTogglePhotoMode}
                aria-pressed={photoMode}
                className="inline-flex items-center gap-1.5 rounded border border-[#252c36] bg-[#101218]/90 px-2.5 py-1 text-xs text-[#e9e3d8] hover:border-[#b89b65]"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                {photoMode ? 'Exit Photo Mode' : 'Photo Mode'}
              </button>
            )}
          </div>
        )}

        {overlaySlot}
      </div>

      {/* Accessible Keyboard Hotspot Selector (Tab / Enter) */}
      {interactive && showHotspotBar && !photoMode && hotspots.length > 0 && (
        <div
          role="region"
          aria-label="Scene Interactive Hotspots"
          className="border-t border-[#252c36] bg-[#101218]/95 px-3 py-2.5"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono-code text-[10px] uppercase tracking-[0.2em] text-[#969ba8]">
              Hotspots ({hotspots.length})
            </span>
            {hotspots.map((spot) => {
              const isSelected = activeHotspotId === spot.id;
              return (
                <button
                  key={spot.id}
                  type="button"
                  onClick={() => handleSelectHotspot(spot)}
                  aria-pressed={isSelected}
                  className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs transition-colors ${
                    spot.locked
                      ? 'border-[#8f303b]/60 bg-[#171d29] text-[#969ba8]'
                      : isSelected
                        ? 'border-[#d7be91] bg-[#b89b65]/20 text-[#fff0b3]'
                        : 'border-[#252c36] bg-[#171d29] text-[#e9e3d8] hover:border-[#b89b65]/60'
                  }`}
                >
                  {spot.locked ? (
                    <Lock className="h-3 w-3 text-[#8f303b]" aria-hidden="true" />
                  ) : spot.category === 'navigation' ? (
                    <MapPin className="h-3 w-3 text-[#527d87]" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-3 w-3 text-[#b89b65]" aria-hidden="true" />
                  )}
                  <span>{spot.label}</span>
                  {spot.inspected && (
                    <span className="font-mono-code text-[10px] text-[#5d8a6b]">[Verified]</span>
                  )}
                </button>
              );
            })}
          </div>

          {activeHotspot && (
            <p className="mt-2 text-xs text-[#969ba8]" aria-live="polite">
              <strong className="text-[#d7be91]">{activeHotspot.label}:</strong>{' '}
              {activeHotspot.description}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
