import { DustMotes3D, FlickeringLamp3D } from './SceneAtmosphere3D';
import { useProceduralMaterialTexture } from './useProceduralMaterialTexture';
import { getThemeLightingPalette } from './qualityConfig';
import { SceneHotspotMarker3D } from './SceneHotspotMarker3D';
import { SceneViewport } from './SceneViewport';
import type { Scene3DContentProps, SceneViewportProps } from './types';

export function ForensicLabScene3D({
  hotspots,
  activeHotspotId,
  onSelectHotspot,
  observationAssist = false,
  reducedMotion = false,
  highContrast = false,
  themePreset,
}: Scene3DContentProps) {
  const palette = getThemeLightingPalette(themePreset);
  const slateTex = useProceduralMaterialTexture('slate');

  return (
    <group>
      {/* Tile Floor & Lab Walls */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[10, 10]} />
        <meshStandardMaterial map={slateTex ?? undefined} color="#10151d" roughness={0.75} />
      </mesh>
      <mesh position={[0, 1.85, -2.3]}>
        <planeGeometry args={[10, 4]} />
        <meshStandardMaterial color="#121821" roughness={0.85} />
      </mesh>

      {/* Center UV Examination Table */}
      <group position={[0, 0, -0.25]}>
        <mesh position={[0, 0.78, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.9, 0.08, 0.95]} />
          <meshStandardMaterial color="#1e2531" metalness={0.55} roughness={0.35} />
        </mesh>
        {/* Glowing UV Surface Grid */}
        <mesh position={[0, 0.825, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.25, 0.62]} />
          <meshStandardMaterial color="#2b4560" emissive="#527d87" emissiveIntensity={0.65} />
        </mesh>
        {/* Overhead UV Lamp Bar */}
        <mesh position={[0, 1.48, -0.2]}>
          <boxGeometry args={[1.2, 0.06, 0.14]} />
          <meshStandardMaterial color="#252c36" emissive="#6d8fd8" emissiveIntensity={0.45} />
        </mesh>
      </group>

      {/* Optical Microscope & Vial Rack on Left */}
      <group position={[-1.25, 0.82, -0.75]}>
        <mesh position={[0, 0.15, 0]} castShadow>
          <cylinderGeometry args={[0.08, 0.12, 0.3, 12]} />
          <meshStandardMaterial color="#252c36" metalness={0.7} roughness={0.3} />
        </mesh>
        <mesh position={[0.25, 0.08, 0.1]}>
          <boxGeometry args={[0.28, 0.1, 0.1]} />
          <meshStandardMaterial color="#527d87" transparent opacity={0.75} />
        </mesh>
      </group>

      {/* Digital & Audio Archive Rack on Right */}
      <group position={[1.38, 1.0, -1.05]} rotation={[0, -0.32, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.72, 1.85, 0.45]} />
          <meshStandardMaterial color="#171d29" metalness={0.45} roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.32, 0.23]}>
          <planeGeometry args={[0.52, 0.26]} />
          <meshBasicMaterial color="#527d87" />
        </mesh>
      </group>

      <FlickeringLamp3D
        mode="cold_fluorescent"
        position={[0, 2.4, -0.3]}
        color="#96c3cd"
        baseIntensity={3.4}
        reducedMotion={reducedMotion}
        highContrast={highContrast}
        castShadow
      />
      <DustMotes3D count={50} color={palette.fillColor} reducedMotion={reducedMotion} />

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

export type ForensicLabSceneProps = Omit<SceneViewportProps, 'sceneId'>;

export function ForensicLabScene(props: ForensicLabSceneProps) {
  return (
    <SceneViewport
      {...props}
      sceneId="forensic_lab"
      ariaLabel={props.ariaLabel ?? 'Forensic Evidence Archive & Laboratory'}
    />
  );
}
