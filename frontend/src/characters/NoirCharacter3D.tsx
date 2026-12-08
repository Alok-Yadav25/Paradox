import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type {
  AnimationCue,
  Character,
  EmotionalTone,
  SuggestedExpression,
} from '../game/core/types';
import { audioEngine } from '../audio';
import {
  computeCharacterPose,
  inferOutfitSilhouette,
  type CharacterPoseMode,
  type OutfitSilhouette,
} from './characterAnimation';

export interface NoirCharacter3DProps {
  character?: Character | null;
  silhouette?: OutfitSilhouette;
  pose?: CharacterPoseMode;
  animationCue?: AnimationCue;
  suggestedExpression?: SuggestedExpression;
  emotionalTone?: EmotionalTone;
  isSpeaking?: boolean;
  listenToSpeechProgress?: boolean;
  reducedMotion?: boolean;
  position?: [number, number, number];
  rotationY?: number;
  scale?: number;
  highlighted?: boolean;
  onClick?: () => void;
}

const DEFAULT_PALETTE = {
  primary: '#171D29',
  secondary: '#252C36',
  accent: '#B89B65',
};

function damp(current: number, target: number, lambda: number, delta: number): number {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * delta));
}

export function NoirCharacter3D({
  character,
  silhouette,
  pose = 'seated',
  animationCue = 'idle_breathe',
  suggestedExpression = 'neutral',
  emotionalTone,
  isSpeaking = false,
  listenToSpeechProgress = false,
  reducedMotion = false,
  position = [0, 0, 0],
  rotationY = 0,
  scale = 1,
  highlighted = false,
  onClick,
}: NoirCharacter3DProps) {
  const palette = character?.outfitPalette ?? DEFAULT_PALETTE;
  const resolvedSilhouette = silhouette ?? inferOutfitSilhouette(character);
  const resolvedEmotion: EmotionalTone =
    emotionalTone ??
    (character?.emotionalState.primary === 'calculating'
      ? 'guarded'
      : (character?.emotionalState.primary ?? 'calm'));

  const [speechActive, setSpeechActive] = useState(false);

  useEffect(() => {
    if (!listenToSpeechProgress) return;
    return audioEngine.onSpeechProgress((evt) => {
      if (character && evt.characterId && evt.characterId !== character.id) return;
      if (evt.state === 'start' || evt.state === 'boundary') {
        setSpeechActive(true);
      } else {
        setSpeechActive(false);
      }
    });
  }, [listenToSpeechProgress, character]);

  const effectiveSpeaking = isSpeaking || speechActive;

  const rootRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const shouldersRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftEyeRef = useRef<THREE.Mesh>(null);
  const rightEyeRef = useRef<THREE.Mesh>(null);
  const leftBrowRef = useRef<THREE.Mesh>(null);
  const rightBrowRef = useRef<THREE.Mesh>(null);
  const mouthRef = useRef<THREE.Mesh>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);

  const skinColor = useMemo(() => new THREE.Color('#c8b49b'), []);
  const eyeColor = useMemo(() => new THREE.Color('#e9e3d8'), []);
  const irisColor = useMemo(() => new THREE.Color('#12161f'), []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const target = computeCharacterPose({
      animationCue,
      suggestedExpression,
      emotionalTone: resolvedEmotion,
      pose,
      timeSeconds: state.clock.elapsedTime,
      reducedMotion,
      isSpeaking: effectiveSpeaking,
    });

    const snap = reducedMotion;

    if (rootRef.current) {
      rootRef.current.position.y = snap
        ? position[1] + target.rootY
        : damp(rootRef.current.position.y, position[1] + target.rootY, 8, dt);
    }

    if (torsoRef.current) {
      torsoRef.current.rotation.x = snap
        ? target.torsoPitch
        : damp(torsoRef.current.rotation.x, target.torsoPitch, 6, dt);
      torsoRef.current.rotation.y = snap
        ? target.torsoYaw
        : damp(torsoRef.current.rotation.y, target.torsoYaw, 6, dt);
      torsoRef.current.scale.set(target.breathScale, 1, target.breathScale);
    }

    if (shouldersRef.current) {
      shouldersRef.current.position.y = snap
        ? 0.42 + target.shoulderTenseY
        : damp(shouldersRef.current.position.y, 0.42 + target.shoulderTenseY, 7, dt);
    }

    if (headRef.current) {
      headRef.current.rotation.x = snap
        ? target.headPitch
        : damp(headRef.current.rotation.x, target.headPitch, 8, dt);
      headRef.current.rotation.y = snap
        ? target.headYaw
        : damp(headRef.current.rotation.y, target.headYaw, 8, dt);
      headRef.current.rotation.z = snap
        ? target.headRoll
        : damp(headRef.current.rotation.z, target.headRoll, 8, dt);
    }

    if (leftEyeRef.current && rightEyeRef.current) {
      leftEyeRef.current.scale.y = target.eyeScaleY;
      rightEyeRef.current.scale.y = target.eyeScaleY;
      leftEyeRef.current.position.x = -0.055 + target.eyeGazeX;
      rightEyeRef.current.position.x = 0.055 + target.eyeGazeX;
    }

    if (leftBrowRef.current && rightBrowRef.current) {
      leftBrowRef.current.rotation.z = -target.browTilt;
      rightBrowRef.current.rotation.z = target.browTilt;
    }

    if (mouthRef.current) {
      mouthRef.current.rotation.z = target.mouthCurve * 0.25;
      mouthRef.current.scale.x = 1 + Math.abs(target.mouthCurve) * 0.35;
    }

    if (leftArmRef.current) {
      leftArmRef.current.rotation.x = snap
        ? target.leftArmPitch
        : damp(leftArmRef.current.rotation.x, target.leftArmPitch, 7, dt);
    }

    if (rightArmRef.current) {
      rightArmRef.current.rotation.x = snap
        ? target.rightArmPitch
        : damp(rightArmRef.current.rotation.x, target.rightArmPitch, 7, dt);
      rightArmRef.current.rotation.z = snap
        ? -target.rightArmLift
        : damp(rightArmRef.current.rotation.z, -target.rightArmLift, 7, dt);
    }
  });

  const sleeveColor = resolvedSilhouette === 'clockmaker_vest' ? '#d9d0be' : palette.primary;

  return (
    <group
      ref={rootRef}
      position={position}
      rotation={[0, rotationY, 0]}
      scale={scale}
      onClick={(e) => {
        if (!onClick) return;
        e.stopPropagation();
        onClick();
      }}
    >
      {/* Pelvis / Lower Body */}
      <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.38, 0.22, 0.24]} />
        <meshStandardMaterial color={palette.secondary} roughness={0.78} />
      </mesh>

      {/* Legs (seated bent forward or standing) */}
      {pose === 'seated' ? (
        <group position={[0, 0.66, 0.18]}>
          <mesh position={[-0.1, 0, 0.14]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.068, 0.06, 0.42, 8]} />
            <meshStandardMaterial color={palette.secondary} roughness={0.82} />
          </mesh>
          <mesh position={[0.1, 0, 0.14]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.068, 0.06, 0.42, 8]} />
            <meshStandardMaterial color={palette.secondary} roughness={0.82} />
          </mesh>
        </group>
      ) : (
        <group position={[0, 0.35, 0]}>
          <mesh position={[-0.1, 0, 0]} castShadow>
            <cylinderGeometry args={[0.068, 0.055, 0.68, 8]} />
            <meshStandardMaterial color={palette.secondary} roughness={0.82} />
          </mesh>
          <mesh position={[0.1, 0, 0]} castShadow>
            <cylinderGeometry args={[0.068, 0.055, 0.68, 8]} />
            <meshStandardMaterial color={palette.secondary} roughness={0.82} />
          </mesh>
        </group>
      )}

      {/* Trench Coat Skirt Flare */}
      {resolvedSilhouette === 'trench_coat' && (
        <group position={[0, pose === 'seated' ? 0.72 : 0.56, 0]}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.22, 0.32, 0.48, 8]} />
            <meshStandardMaterial color={palette.primary} roughness={0.72} />
          </mesh>
          <mesh position={[0, 0.16, 0.01]}>
            <boxGeometry args={[0.42, 0.05, 0.27]} />
            <meshStandardMaterial color={palette.accent} metalness={0.45} roughness={0.4} />
          </mesh>
        </group>
      )}

      {/* Articulated Torso */}
      <group ref={torsoRef} position={[0, 0.84, 0]}>
        <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.21, 0.17, 0.52, 8]} />
          <meshStandardMaterial
            color={palette.primary}
            roughness={0.68}
            emissive={highlighted ? palette.accent : '#000000'}
            emissiveIntensity={highlighted ? 0.15 : 0}
          />
        </mesh>

        {/* Crisp Shirt Front V */}
        <mesh position={[0, 0.31, 0.13]} rotation={[0.12, 0, 0]}>
          <boxGeometry args={[0.12, 0.28, 0.05]} />
          <meshStandardMaterial color="#dfd8ca" roughness={0.75} />
        </mesh>

        {/* Silhouette-specific torso tailoring */}
        {resolvedSilhouette === 'clockmaker_vest' && (
          <group>
            {/* Brass pocket-watch chain arc */}
            <mesh position={[0.06, 0.18, 0.17]} rotation={[0, 0, -0.35]}>
              <torusGeometry args={[0.065, 0.008, 6, 16, Math.PI * 0.8]} />
              <meshStandardMaterial color={palette.accent} metalness={0.8} roughness={0.28} />
            </mesh>
            {[0.28, 0.2, 0.12].map((yPos, idx) => (
              <mesh key={idx} position={[0, yPos, 0.18]}>
                <sphereGeometry args={[0.013, 8, 8]} />
                <meshStandardMaterial color={palette.accent} metalness={0.8} roughness={0.25} />
              </mesh>
            ))}
          </group>
        )}

        {resolvedSilhouette === 'gallery_blazer' && (
          <group>
            {/* Asymmetric silk scarf drape */}
            <mesh position={[-0.07, 0.36, 0.15]} rotation={[0.2, 0.1, 0.25]}>
              <boxGeometry args={[0.08, 0.24, 0.035]} />
              <meshStandardMaterial color={palette.accent} roughness={0.5} />
            </mesh>
          </group>
        )}

        {resolvedSilhouette === 'tailored_suit' && (
          <group>
            {/* Tie & Lapels */}
            <mesh position={[0, 0.26, 0.165]}>
              <boxGeometry args={[0.042, 0.26, 0.025]} />
              <meshStandardMaterial color={palette.accent} roughness={0.55} />
            </mesh>
            <mesh position={[-0.08, 0.34, 0.15]} rotation={[0, 0, -0.22]}>
              <boxGeometry args={[0.05, 0.24, 0.03]} />
              <meshStandardMaterial color={palette.secondary} roughness={0.62} />
            </mesh>
            <mesh position={[0.08, 0.34, 0.15]} rotation={[0, 0, 0.22]}>
              <boxGeometry args={[0.05, 0.24, 0.03]} />
              <meshStandardMaterial color={palette.secondary} roughness={0.62} />
            </mesh>
          </group>
        )}

        {resolvedSilhouette === 'trench_coat' && (
          <group>
            {/* Upturned Noir Collar */}
            <mesh position={[0, 0.49, -0.04]}>
              <cylinderGeometry
                args={[0.14, 0.16, 0.11, 8, 1, true, Math.PI * 0.25, Math.PI * 1.5]}
              />
              <meshStandardMaterial
                color={palette.primary}
                side={THREE.DoubleSide}
                roughness={0.72}
              />
            </mesh>
          </group>
        )}

        {/* Shoulders + Articulated Arms */}
        <group ref={shouldersRef} position={[0, 0.42, 0]}>
          <mesh castShadow>
            <boxGeometry
              args={[resolvedSilhouette === 'gallery_blazer' ? 0.54 : 0.48, 0.11, 0.23]}
            />
            <meshStandardMaterial color={palette.primary} roughness={0.68} />
          </mesh>

          <group ref={leftArmRef} position={[-0.27, 0, 0]}>
            <mesh position={[0, -0.18, 0]} castShadow>
              <cylinderGeometry args={[0.052, 0.044, 0.38, 8]} />
              <meshStandardMaterial color={sleeveColor} roughness={0.72} />
            </mesh>
            <mesh position={[0, -0.39, 0]} castShadow>
              <sphereGeometry args={[0.042, 8, 8]} />
              <meshStandardMaterial color={skinColor} roughness={0.65} />
            </mesh>
          </group>

          <group ref={rightArmRef} position={[0.27, 0, 0]}>
            <mesh position={[0, -0.18, 0]} castShadow>
              <cylinderGeometry args={[0.052, 0.044, 0.38, 8]} />
              <meshStandardMaterial color={sleeveColor} roughness={0.72} />
            </mesh>
            <mesh position={[0, -0.39, 0]} castShadow>
              <sphereGeometry args={[0.042, 8, 8]} />
              <meshStandardMaterial color={skinColor} roughness={0.65} />
            </mesh>
          </group>
        </group>

        {/* Neck & Articulated Head */}
        <mesh position={[0, 0.54, 0]}>
          <cylinderGeometry args={[0.055, 0.065, 0.1, 8]} />
          <meshStandardMaterial color={skinColor} roughness={0.65} />
        </mesh>

        <group ref={headRef} position={[0, 0.69, 0.01]}>
          {/* Stylized Faceted Noir Head */}
          <mesh castShadow>
            <dodecahedronGeometry args={[0.145, 0]} />
            <meshStandardMaterial color={skinColor} roughness={0.62} />
          </mesh>

          {/* Hair / Hat Silhouette */}
          <mesh position={[0, 0.075, -0.015]} castShadow>
            <boxGeometry args={[0.24, 0.1, 0.25]} />
            <meshStandardMaterial color={palette.secondary} roughness={0.78} />
          </mesh>
          {resolvedSilhouette === 'trench_coat' && (
            <group position={[0, 0.125, 0]}>
              {/* Fedora brim & crown */}
              <mesh>
                <cylinderGeometry args={[0.23, 0.24, 0.018, 12]} />
                <meshStandardMaterial color={palette.secondary} roughness={0.72} />
              </mesh>
              <mesh position={[0, 0.055, 0]}>
                <cylinderGeometry args={[0.115, 0.135, 0.1, 10]} />
                <meshStandardMaterial color={palette.secondary} roughness={0.72} />
              </mesh>
              <mesh position={[0, 0.02, 0]}>
                <cylinderGeometry args={[0.137, 0.137, 0.02, 10]} />
                <meshStandardMaterial color={palette.accent} roughness={0.5} />
              </mesh>
            </group>
          )}

          {/* Expressive Eyes & Brows */}
          <mesh ref={leftEyeRef} position={[-0.055, 0.018, 0.128]}>
            <boxGeometry args={[0.032, 0.018, 0.016]} />
            <meshStandardMaterial color={eyeColor} roughness={0.3} />
          </mesh>
          <mesh position={[-0.055, 0.018, 0.137]}>
            <boxGeometry args={[0.014, 0.014, 0.008]} />
            <meshStandardMaterial color={irisColor} roughness={0.2} />
          </mesh>

          <mesh ref={rightEyeRef} position={[0.055, 0.018, 0.128]}>
            <boxGeometry args={[0.032, 0.018, 0.016]} />
            <meshStandardMaterial color={eyeColor} roughness={0.3} />
          </mesh>
          <mesh position={[0.055, 0.018, 0.137]}>
            <boxGeometry args={[0.014, 0.014, 0.008]} />
            <meshStandardMaterial color={irisColor} roughness={0.2} />
          </mesh>

          <mesh ref={leftBrowRef} position={[-0.055, 0.044, 0.132]}>
            <boxGeometry args={[0.044, 0.012, 0.014]} />
            <meshStandardMaterial color={palette.secondary} roughness={0.8} />
          </mesh>
          <mesh ref={rightBrowRef} position={[0.055, 0.044, 0.132]}>
            <boxGeometry args={[0.044, 0.012, 0.014]} />
            <meshStandardMaterial color={palette.secondary} roughness={0.8} />
          </mesh>

          {/* Nose Ridge */}
          <mesh position={[0, -0.006, 0.145]}>
            <boxGeometry args={[0.022, 0.048, 0.025]} />
            <meshStandardMaterial color={skinColor} roughness={0.62} />
          </mesh>

          {/* Subtle Mouth Bar */}
          <mesh ref={mouthRef} position={[0, -0.062, 0.132]}>
            <boxGeometry args={[0.048, 0.012, 0.012]} />
            <meshStandardMaterial color="#7a4c47" roughness={0.6} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
