import { useEffect, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { Bloom, EffectComposer, Noise, Vignette } from '@react-three/postprocessing';
import { BlendFunction } from 'postprocessing';
import type {
  AnimationCue,
  Character,
  CharacterSaveState,
  GroundTruth,
  Location,
  QualityPreset,
  SuggestedExpression,
  ThemePreset,
} from '../game/core/types';
import { CameraRig, type InterrogationCameraCut, type SceneCameraPresetId } from '../cinematic';
import { BureauHQScene3D } from './BureauHQScene';
import { CityLocationScene3D } from './CityLocationScene';
import { ForensicLabScene3D } from './ForensicLabScene';
import { HeroDeskScene3D } from './HeroDeskScene';
import { InterrogationRoomScene3D } from './InterrogationRoomScene';
import { MansionStudyScene3D } from './MansionStudyScene';
import { getQualityConfig, getThemeLightingPalette } from './qualityConfig';
import type { SceneHotspot, SceneId } from './types';
import { WebGLResourceDisposer } from './WebGLResourceDisposer';

export interface SceneCanvasRuntimeProps {
  sceneId: SceneId;
  activeCase?: GroundTruth | null;
  location?: Location | null;
  hotspots: SceneHotspot[];
  activeHotspotId?: string | null;
  onSelectHotspot: (hotspot: SceneHotspot) => void;
  observationAssist: boolean;
  qualityPreset: QualityPreset;
  themePreset: ThemePreset;
  reducedMotion: boolean;
  highContrast: boolean;
  paused: boolean;
  photoMode: boolean;
  skipCinematic: boolean;
  cameraCut?: InterrogationCameraCut;
  suspect?: Character | null;
  suspectState?: CharacterSaveState | null;
  animationCue?: AnimationCue;
  suggestedExpression?: SuggestedExpression;
  isSuspectSpeaking?: boolean;
  interactiveStates: Record<string, 'closed' | 'open' | 'active'>;
  onCanvasReady?: (canvas: HTMLCanvasElement | null) => void;
}

export default function SceneCanvasRuntime({
  sceneId,
  activeCase,
  location,
  hotspots,
  activeHotspotId,
  onSelectHotspot,
  observationAssist,
  qualityPreset,
  themePreset,
  reducedMotion,
  highContrast,
  paused,
  photoMode,
  skipCinematic,
  cameraCut = 'detective_pov',
  suspect,
  suspectState,
  animationCue,
  suggestedExpression,
  isSuspectSpeaking,
  interactiveStates,
  onCanvasReady,
}: SceneCanvasRuntimeProps) {
  const quality = getQualityConfig(qualityPreset, {
    reducedMotion,
    highContrast,
    paused,
  });
  const palette = getThemeLightingPalette(themePreset);
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const captureCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      captureCleanupRef.current?.();
      onCanvasReady?.(null);
    };
  }, [onCanvasReady]);

  const cameraPreset: SceneCameraPresetId = sceneId === 'interrogation_room' ? cameraCut : sceneId;

  const contentProps = {
    activeCase,
    location,
    hotspots,
    activeHotspotId,
    onSelectHotspot,
    observationAssist,
    reducedMotion,
    highContrast,
    qualityPreset,
    themePreset,
    paused,
    suspect,
    suspectState,
    animationCue,
    suggestedExpression,
    isSuspectSpeaking,
    interactiveStates,
  };

  return (
    <Canvas
      dpr={quality.dpr}
      shadows={quality.shadows}
      frameloop={quality.frameloop}
      camera={{ position: [0.25, 1.6, 2.5], fov: 42, near: 0.1, far: 40 }}
      gl={{
        antialias: quality.antialias,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: photoMode,
      }}
      onCreated={({ gl, scene, camera }) => {
        canvasElRef.current = gl.domElement;
        const capture = () => gl.render(scene, camera);
        gl.domElement.addEventListener('paradox-capture', capture);
        captureCleanupRef.current = () =>
          gl.domElement.removeEventListener('paradox-capture', capture);
        onCanvasReady?.(gl.domElement);
      }}
    >
      <color attach="background" args={[palette.bg]} />
      {!highContrast && <fog attach="fog" args={[palette.fog, 3.2, 12.5]} />}

      <ambientLight intensity={highContrast ? 0.85 : 0.42} color={palette.fillColor} />
      <directionalLight
        position={[2.8, 4.2, 3.1]}
        intensity={highContrast ? 1.55 : 1.05}
        color={palette.keyColor}
        castShadow={quality.shadows}
      />

      <CameraRig
        presetId={cameraPreset}
        reducedMotion={reducedMotion}
        paused={paused}
        skipCinematic={skipCinematic}
      />

      {sceneId === 'hero_desk' && <HeroDeskScene3D {...contentProps} />}
      {sceneId === 'bureau_hq' && <BureauHQScene3D {...contentProps} />}
      {sceneId === 'mansion_study' && <MansionStudyScene3D {...contentProps} />}
      {sceneId === 'interrogation_room' && <InterrogationRoomScene3D {...contentProps} />}
      {sceneId === 'forensic_lab' && <ForensicLabScene3D {...contentProps} />}
      {sceneId === 'city_location' && <CityLocationScene3D {...contentProps} />}

      {quality.postprocessing && (
        <EffectComposer multisampling={0}>
          <Bloom
            intensity={qualityPreset === 'cinematic' ? 0.42 : 0.28}
            luminanceThreshold={0.78}
            luminanceSmoothing={0.35}
            mipmapBlur
          />
          <Noise
            premultiply
            blendFunction={BlendFunction.SOFT_LIGHT}
            opacity={qualityPreset === 'cinematic' ? 0.18 : 0.1}
          />
          <Vignette eskil={false} offset={0.22} darkness={0.62} />
        </EffectComposer>
      )}

      <WebGLResourceDisposer />
    </Canvas>
  );
}
