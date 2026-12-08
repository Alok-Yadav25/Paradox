import { NoirCharacter3D } from '../characters';
import { DustMotes3D, FlickeringLamp3D } from './SceneAtmosphere3D';
import { useProceduralMaterialTexture } from './useProceduralMaterialTexture';
import { getThemeLightingPalette } from './qualityConfig';
import { SceneHotspotMarker3D } from './SceneHotspotMarker3D';
import { SceneViewport } from './SceneViewport';
import type { Scene3DContentProps, SceneViewportProps } from './types';

export function InterrogationRoomScene3D({
  hotspots,
  activeHotspotId,
  onSelectHotspot,
  observationAssist = false,
  reducedMotion = false,
  highContrast = false,
  themePreset,
  suspect = null,
  animationCue = 'idle_breathe',
  suggestedExpression = 'neutral',
  isSuspectSpeaking = false,
}: Scene3DContentProps) {
  const palette = getThemeLightingPalette(themePreset);
  const parchmentTex = useProceduralMaterialTexture('parchment');

  return (
    <group>
      {/* Concrete Floor & Chamber Walls */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[9, 9]} />
        <meshStandardMaterial color="#101319" roughness={0.86} />
      </mesh>
      <mesh position={[0, 1.75, -2.25]}>
        <planeGeometry args={[9, 3.8]} />
        <meshStandardMaterial color="#141922" roughness={0.85} />
      </mesh>

      {/* Two-Way Observation Mirror */}
      <group position={[0, 1.65, -2.2]}>
        <mesh>
          <boxGeometry args={[2.8, 1.25, 0.06]} />
          <meshStandardMaterial color="#252c36" metalness={0.5} roughness={0.45} />
        </mesh>
        <mesh position={[0, 0, 0.036]}>
          <planeGeometry args={[2.64, 1.1]} />
          <meshStandardMaterial
            color="#15242e"
            metalness={0.88}
            roughness={0.14}
            emissive="#527d87"
            emissiveIntensity={0.08}
          />
        </mesh>
      </group>

      {/* Overhead Fluorescent Housing & Cold Flicker Light */}
      <mesh position={[0, 2.48, -0.35]}>
        <boxGeometry args={[1.65, 0.08, 0.24]} />
        <meshStandardMaterial color="#252c36" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 2.43, -0.35]}>
        <boxGeometry args={[1.5, 0.025, 0.14]} />
        <meshBasicMaterial color="#d8ebef" />
      </mesh>
      <FlickeringLamp3D
        mode="cold_fluorescent"
        position={[0, 2.38, -0.35]}
        color="#a4cad3"
        baseIntensity={3.6}
        reducedMotion={reducedMotion}
        highContrast={highContrast}
        castShadow
      />

      {/* Steel Interrogation Table */}
      <group position={[0, 0, 0.05]}>
        <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.85, 0.06, 0.95]} />
          <meshStandardMaterial color="#222833" metalness={0.65} roughness={0.38} />
        </mesh>
        {[
          [-0.82, -0.38],
          [0.82, -0.38],
          [-0.82, 0.38],
          [0.82, 0.38],
        ].map(([x, z], idx) => (
          <mesh key={idx} position={[x, 0.36, z]} castShadow>
            <cylinderGeometry args={[0.035, 0.035, 0.72, 8]} />
            <meshStandardMaterial color="#1a1f27" metalness={0.7} roughness={0.4} />
          </mesh>
        ))}

        {/* Evidence Folder & Tape Recorder Prop on Table */}
        <mesh position={[-0.22, 0.78, 0.06]} rotation={[0, 0.15, 0]} castShadow>
          <boxGeometry args={[0.38, 0.02, 0.28]} />
          <meshStandardMaterial map={parchmentTex ?? undefined} color="#d6c5a3" roughness={0.82} />
        </mesh>
        <mesh position={[0.32, 0.8, 0.08]} rotation={[0, -0.2, 0]} castShadow>
          <boxGeometry args={[0.24, 0.06, 0.16]} />
          <meshStandardMaterial color="#1a1d24" metalness={0.45} roughness={0.45} />
        </mesh>
      </group>

      {/* Suspect Chair */}
      <group position={[0, 0, -0.88]}>
        <mesh position={[0, 0.46, 0]} castShadow>
          <boxGeometry args={[0.48, 0.05, 0.46]} />
          <meshStandardMaterial color="#1a1f27" roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.82, -0.21]} castShadow>
          <boxGeometry args={[0.46, 0.68, 0.05]} />
          <meshStandardMaterial color="#1a1f27" roughness={0.7} />
        </mesh>
      </group>

      {/* Articulated 3D Suspect Seated Across the Table */}
      <NoirCharacter3D
        character={suspect}
        pose="seated"
        animationCue={animationCue}
        suggestedExpression={suggestedExpression}
        isSpeaking={isSuspectSpeaking}
        listenToSpeechProgress
        reducedMotion={reducedMotion}
        position={[0, 0.16, -0.85]}
        rotationY={0}
        onClick={() => {
          const spot = hotspots.find((h) => h.id === 'hs_interrogation_suspect');
          if (spot) onSelectHotspot(spot);
        }}
      />

      <DustMotes3D count={45} color={palette.fillColor} reducedMotion={reducedMotion} />

      {hotspots.map((spot) => (
        <SceneHotspotMarker3D
          key={spot.id}
          hotspot={spot}
          active={activeHotspotId === spot.id}
          observationAssist={observationAssist}
          reducedMotion={reducedMotion}
          onSelect={onSelectHotspot}
        />
      ))}
    </group>
  );
}

export type InterrogationRoomSceneProps = Omit<SceneViewportProps, 'sceneId'>;

export function InterrogationRoomScene(props: InterrogationRoomSceneProps) {
  return (
    <SceneViewport
      {...props}
      sceneId="interrogation_room"
      ariaLabel={props.ariaLabel ?? 'Two-Way Mirror Interrogation Chamber'}
    />
  );
}
