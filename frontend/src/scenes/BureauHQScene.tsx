import { DustMotes3D, FlickeringLamp3D, RainWindow3D } from './SceneAtmosphere3D';
import { useProceduralMaterialTexture } from './useProceduralMaterialTexture';
import { getThemeLightingPalette } from './qualityConfig';
import { SceneHotspotMarker3D } from './SceneHotspotMarker3D';
import { SceneViewport } from './SceneViewport';
import type { Scene3DContentProps, SceneViewportProps } from './types';

export function BureauHQScene3D({
  hotspots,
  activeHotspotId,
  onSelectHotspot,
  observationAssist = false,
  reducedMotion = false,
  highContrast = false,
  themePreset,
}: Scene3DContentProps) {
  const palette = getThemeLightingPalette(themePreset);
  const walnutTex = useProceduralMaterialTexture('walnut');
  const brassTex = useProceduralMaterialTexture('brass');

  return (
    <group>
      {/* Hardwood Floor & Bureau Walls */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[10, 10]} />
        <meshStandardMaterial color="#11141c" roughness={0.85} />
      </mesh>
      <mesh position={[0, 1.8, -2.4]}>
        <planeGeometry args={[10, 4]} />
        <meshStandardMaterial color="#141822" roughness={0.9} />
      </mesh>

      <RainWindow3D
        position={[-0.2, 1.68, -2.35]}
        size={[2.2, 1.65]}
        tint={palette.fillColor}
        cityGlow={palette.accent}
        reducedMotion={reducedMotion}
      />

      {/* Cold Case Filing Cabinets */}
      {[-1.85, -1.35].map((xPos, idx) => (
        <mesh key={idx} position={[xPos, 0.85, -1.65]} castShadow receiveShadow>
          <boxGeometry args={[0.45, 1.7, 0.55]} />
          <meshStandardMaterial color="#1f2530" roughness={0.62} metalness={0.35} />
        </mesh>
      ))}

      {/* Lead Detective Bureau Desk */}
      <mesh position={[0.1, 0.76, -0.25]} castShadow receiveShadow>
        <boxGeometry args={[2.1, 0.08, 1.05]} />
        <meshStandardMaterial map={walnutTex ?? undefined} color="#281a13" roughness={0.58} />
      </mesh>
      <mesh position={[0.1, 0.37, -0.25]} castShadow>
        <boxGeometry args={[1.8, 0.72, 0.9]} />
        <meshStandardMaterial color="#18120e" roughness={0.78} />
      </mesh>

      {/* Brass Intercom & Case Folder */}
      <mesh position={[-0.45, 0.85, -0.25]} castShadow>
        <boxGeometry args={[0.24, 0.1, 0.2]} />
        <meshStandardMaterial
          map={brassTex ?? undefined}
          color="#b89b65"
          metalness={0.7}
          roughness={0.35}
        />
      </mesh>
      <mesh position={[0.28, 0.81, -0.15]}>
        <boxGeometry args={[0.38, 0.02, 0.28]} />
        <meshStandardMaterial color="#d7be91" roughness={0.8} />
      </mesh>

      {/* Vesper City Map Board */}
      <group position={[1.55, 1.48, -1.85]} rotation={[0, -0.35, 0]}>
        <mesh castShadow>
          <boxGeometry args={[1.5, 1.05, 0.06]} />
          <meshStandardMaterial color="#18202b" roughness={0.75} />
        </mesh>
        <mesh position={[0, 0, 0.035]}>
          <planeGeometry args={[1.38, 0.92]} />
          <meshStandardMaterial color="#1d2734" roughness={0.85} />
        </mesh>
      </group>

      <FlickeringLamp3D
        mode="warm_lamp"
        position={[0.1, 2.35, -0.2]}
        color={palette.keyColor}
        baseIntensity={3.1}
        reducedMotion={reducedMotion}
        highContrast={highContrast}
        castShadow
      />
      <DustMotes3D count={70} color={palette.keyColor} reducedMotion={reducedMotion} />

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

export type BureauHQSceneProps = Omit<SceneViewportProps, 'sceneId'>;

export function BureauHQScene(props: BureauHQSceneProps) {
  return (
    <SceneViewport
      {...props}
      sceneId="bureau_hq"
      ariaLabel={props.ariaLabel ?? 'The Bureau Detective Headquarters'}
    />
  );
}
