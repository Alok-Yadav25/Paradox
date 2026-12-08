import type {
  AnimationCue,
  Character,
  EmotionalTone,
  SuggestedExpression,
} from '../game/core/types';

export type OutfitSilhouette =
  'trench_coat' | 'gallery_blazer' | 'clockmaker_vest' | 'tailored_suit';

export type CharacterPoseMode = 'seated' | 'standing';

export interface CharacterPoseTransforms {
  rootY: number;
  torsoPitch: number;
  torsoYaw: number;
  breathScale: number;
  shoulderTenseY: number;
  headPitch: number;
  headYaw: number;
  headRoll: number;
  eyeScaleY: number;
  eyeGazeX: number;
  browTilt: number;
  mouthCurve: number;
  leftArmPitch: number;
  rightArmPitch: number;
  rightArmLift: number;
}

export interface ComputeCharacterPoseInput {
  animationCue?: AnimationCue;
  suggestedExpression?: SuggestedExpression;
  emotionalTone?: EmotionalTone;
  pose?: CharacterPoseMode;
  timeSeconds?: number;
  reducedMotion?: boolean;
  isSpeaking?: boolean;
}

/**
 * Infers a distinctive noir outfit silhouette from character metadata.
 */
export function inferOutfitSilhouette(
  character?: Pick<Character, 'id' | 'occupation' | 'background'> | null,
): OutfitSilhouette {
  if (!character) return 'tailored_suit';
  const haystack = `${character.id} ${character.occupation} ${character.background}`.toLowerCase();

  if (
    haystack.includes('clock') ||
    haystack.includes('horolog') ||
    haystack.includes('apprentice') ||
    haystack.includes('watch') ||
    haystack.includes('workshop')
  ) {
    return 'clockmaker_vest';
  }
  if (
    haystack.includes('archivist') ||
    haystack.includes('gallery') ||
    haystack.includes('curator') ||
    haystack.includes('artist') ||
    haystack.includes('restorer')
  ) {
    return 'gallery_blazer';
  }
  if (
    haystack.includes('financier') ||
    haystack.includes('banker') ||
    haystack.includes('executive') ||
    haystack.includes('attorney') ||
    haystack.includes('director')
  ) {
    return 'tailored_suit';
  }
  if (
    haystack.includes('detective') ||
    haystack.includes('inspector') ||
    haystack.includes('investigator') ||
    haystack.includes('journalist') ||
    haystack.includes('private eye') ||
    haystack.includes('courier')
  ) {
    return 'trench_coat';
  }
  return 'tailored_suit';
}

/**
 * Computes articulated bone/group transforms for a noir character.
 * Supports all AnimationCue & SuggestedExpression states and provides a
 * strictly static, accessible fallback when `reducedMotion` is enabled.
 */
export function computeCharacterPose({
  animationCue = 'idle_breathe',
  suggestedExpression = 'neutral',
  emotionalTone = 'calm',
  pose = 'seated',
  timeSeconds = 0,
  reducedMotion = false,
  isSpeaking = false,
}: ComputeCharacterPoseInput): CharacterPoseTransforms {
  const t = reducedMotion ? 0 : timeSeconds;
  const rootY = pose === 'seated' ? -0.34 : 0;

  let torsoPitch = 0;
  let torsoYaw = 0;
  let breathScale = reducedMotion ? 1.0 : 1.0 + Math.sin(t * 1.45) * 0.018;
  let shoulderTenseY = 0;
  let headPitch = 0;
  let headYaw = 0;
  let headRoll = 0;
  let leftArmPitch = pose === 'seated' ? -0.55 : -0.06;
  let rightArmPitch = pose === 'seated' ? -0.55 : -0.06;
  let rightArmLift = 0;

  // AnimationCue posture & gesture overrides
  switch (animationCue) {
    case 'lean_forward':
      torsoPitch = 0.16;
      headPitch = -0.08;
      leftArmPitch = pose === 'seated' ? -0.82 : -0.18;
      rightArmPitch = pose === 'seated' ? -0.82 : -0.18;
      break;
    case 'lean_back':
      torsoPitch = -0.14;
      headPitch = 0.07;
      leftArmPitch = pose === 'seated' ? -0.34 : 0.05;
      rightArmPitch = pose === 'seated' ? -0.34 : 0.05;
      break;
    case 'head_shake':
      headYaw = reducedMotion ? -0.18 : Math.sin(t * 5.2) * 0.24;
      break;
    case 'nod':
      headPitch = reducedMotion ? 0.12 : 0.08 + Math.sin(t * 4.2) * 0.14;
      break;
    case 'glances_away':
      headYaw = 0.32;
      headRoll = -0.06;
      torsoYaw = 0.08;
      break;
    case 'hand_gesture':
      rightArmPitch = pose === 'seated' ? -0.95 : -0.62;
      rightArmLift = reducedMotion ? 0.28 : 0.28 + Math.sin(t * 3.1) * 0.12;
      torsoPitch = 0.05;
      break;
    case 'tense_posture':
      shoulderTenseY = 0.045;
      torsoPitch = 0.04;
      breathScale = reducedMotion ? 1.0 : 1.0 + Math.sin(t * 2.4) * 0.01;
      leftArmPitch = pose === 'seated' ? -0.72 : -0.22;
      rightArmPitch = pose === 'seated' ? -0.72 : -0.22;
      break;
    case 'idle_breathe':
    default:
      if (!reducedMotion) {
        headYaw = Math.sin(t * 0.42) * 0.05;
        headPitch = Math.cos(t * 0.35) * 0.03;
      }
      break;
  }

  // Subtle conversational head cadence when speaking (no fake phoneme lip-sync)
  if (isSpeaking && !reducedMotion) {
    headPitch += Math.sin(t * 5.6) * 0.045;
    rightArmLift += Math.max(0, Math.sin(t * 3.2)) * 0.08;
  }

  // EmotionalTone subtle posture modifier
  if (emotionalTone === 'breaking' || emotionalTone === 'distressed') {
    torsoPitch += 0.06;
    headPitch += 0.09;
    shoulderTenseY += 0.02;
  } else if (emotionalTone === 'defensive' || emotionalTone === 'hostile') {
    torsoPitch -= 0.05;
    shoulderTenseY += 0.03;
  }

  // Periodic natural blink cycle (disabled in reducedMotion)
  let eyeScaleY = 1.0;
  if (!reducedMotion) {
    const blinkCycle = t % 4.6;
    if (blinkCycle > 4.44) {
      eyeScaleY = 0.14;
    }
  }

  // Subtle ambient eye glance
  let eyeGazeX = reducedMotion ? 0 : Math.sin(t * 0.55) * 0.012;
  let browTilt = 0;
  let mouthCurve = 0;

  switch (suggestedExpression) {
    case 'frown':
      browTilt = 0.24;
      mouthCurve = -0.18;
      break;
    case 'wide_eyed':
      eyeScaleY = Math.max(eyeScaleY, 1.28);
      browTilt = -0.18;
      break;
    case 'clenched':
      browTilt = 0.28;
      mouthCurve = -0.08;
      shoulderTenseY += 0.02;
      break;
    case 'averted_gaze':
      eyeGazeX = 0.045;
      headYaw += 0.12;
      break;
    case 'relieved':
      browTilt = -0.12;
      mouthCurve = 0.18;
      break;
    case 'smirk':
      browTilt = -0.08;
      mouthCurve = 0.22;
      headRoll += 0.05;
      break;
    case 'trembling':
      browTilt = 0.16;
      mouthCurve = -0.14;
      if (!reducedMotion) {
        headRoll += Math.sin(t * 14.0) * 0.015;
      }
      break;
    case 'neutral':
    default:
      break;
  }

  return {
    rootY,
    torsoPitch,
    torsoYaw,
    breathScale,
    shoulderTenseY,
    headPitch,
    headYaw,
    headRoll,
    eyeScaleY,
    eyeGazeX,
    browTilt,
    mouthCurve,
    leftArmPitch,
    rightArmPitch,
    rightArmLift,
  };
}
