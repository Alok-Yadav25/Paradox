import type { ReactNode } from 'react';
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
import type { InterrogationCameraCut } from '../cinematic';

export type SceneId =
  | 'hero_desk'
  | 'bureau_hq'
  | 'mansion_study'
  | 'interrogation_room'
  | 'forensic_lab'
  | 'city_location';

export type CityScenePreset =
  | 'luxury_hotel'
  | 'railway_station'
  | 'art_gallery'
  | 'corporate_office'
  | 'rain_alley'
  | 'underground_archive'
  | 'conservatory'
  | 'workshop';

export interface SceneHotspot {
  id: string;
  label: string;
  description: string;
  category: 'evidence' | 'navigation' | 'inspectable' | 'character';
  position: [number, number, number];
  fallbackPos: { x: number; y: number };
  evidenceId?: string;
  targetLocationId?: string;
  characterId?: string;
  discovered?: boolean;
  inspected?: boolean;
  locked?: boolean;
  interactiveState?: 'closed' | 'open' | 'active';
}

export interface Scene3DContentProps {
  activeCase?: GroundTruth | null;
  location?: Location | null;
  hotspots: SceneHotspot[];
  activeHotspotId?: string | null;
  onSelectHotspot: (hotspot: SceneHotspot) => void;
  observationAssist?: boolean;
  reducedMotion?: boolean;
  highContrast?: boolean;
  qualityPreset: QualityPreset;
  themePreset: ThemePreset;
  paused?: boolean;
  suspect?: Character | null;
  suspectState?: CharacterSaveState | null;
  animationCue?: AnimationCue;
  suggestedExpression?: SuggestedExpression;
  isSuspectSpeaking?: boolean;
  interactiveStates?: Record<string, 'closed' | 'open' | 'active'>;
}

export interface SceneViewportProps {
  sceneId?: SceneId;
  activeCase?: GroundTruth | null;
  location?: Location | null;
  hotspots?: SceneHotspot[];
  activeHotspotId?: string | null;
  discoveredEvidenceIds?: string[];
  inspectedEvidenceIds?: string[];
  unlockedLocationIds?: string[];
  onSelectHotspot?: (hotspot: SceneHotspot) => void;
  onNavigateLocation?: (locationId: string) => void;
  onInspectEvidence?: (evidenceId: string) => void;
  suspect?: Character | null;
  suspectState?: CharacterSaveState | null;
  animationCue?: AnimationCue;
  suggestedExpression?: SuggestedExpression;
  isSuspectSpeaking?: boolean;
  cameraCut?: InterrogationCameraCut;
  observationAssist?: boolean;
  paused?: boolean;
  photoMode?: boolean;
  onTogglePhotoMode?: () => void;
  onCapturePhoto?: (dataUrl: string | null) => void;
  force2D?: boolean;
  qualityPreset?: QualityPreset;
  themePreset?: ThemePreset;
  reducedMotion?: boolean;
  highContrast?: boolean;
  skipCinematic?: boolean;
  interactive?: boolean;
  showHotspotBar?: boolean;
  className?: string;
  ariaLabel?: string;
  overlaySlot?: ReactNode;
}
