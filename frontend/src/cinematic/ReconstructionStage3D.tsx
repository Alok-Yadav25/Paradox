import type { ReconstructionBeat } from './reconstructionUtils';
import { Canvas } from '@react-three/fiber';
import type { GroundTruth } from '../game/core/types';
import { NoirCharacter3D } from '../characters';
import { WebGLResourceDisposer } from '../scenes/WebGLResourceDisposer';
import { CameraRig } from './CameraRig';

interface ReconstructionStage3DProps {
  caseDef: GroundTruth;
  beat: ReconstructionBeat | undefined;
  beatIndex: number;
  reducedMotion: boolean;
}

export default function ReconstructionStage3D({
  caseDef,
  beat,
  beatIndex,
  reducedMotion,
}: ReconstructionStage3DProps) {
  const participants = caseDef.characters.filter((c) => beat?.participantIds.includes(c.id));
  const cameraX = ((beatIndex % 3) - 1) * 1.1;

  return (
    <div className="h-[260px] w-full">
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 1.8, 3.6], fov: 42 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <color attach="background" args={['#0a0b0f']} />
        <fog attach="fog" args={['#0a0b0f', 3.5, 11]} />
        <ambientLight intensity={0.45} color="#7c8b99" />
        <spotLight
          position={[cameraX, 3.6, 2.2]}
          angle={0.55}
          penumbra={0.65}
          intensity={beat?.isKeyBeat ? 3.8 : 2.6}
          color={beat?.isKeyBeat ? '#d7be91' : '#8ab3bd'}
        />
        <CameraRig
          presetId="wide_shot"
          customTarget={{
            position: [cameraX, 1.75, 3.2],
            lookAt: [0, 1.05, 0],
            fov: beat?.isKeyBeat ? 36 : 44,
          }}
          reducedMotion={reducedMotion}
        />

        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
          <circleGeometry args={[3.2, 32]} />
          <meshStandardMaterial color="#101218" roughness={0.85} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
          <ringGeometry args={[1.45, 1.5, 40]} />
          <meshStandardMaterial color={beat?.isKeyBeat ? '#8f303b' : '#b89b65'} roughness={0.4} />
        </mesh>

        {participants.map((person, idx) => {
          const offsetX =
            participants.length === 1 ? 0 : (idx - (participants.length - 1) / 2) * 1.2;
          return (
            <NoirCharacter3D
              key={person.id}
              character={person}
              pose="standing"
              animationCue={person.id === caseDef.culpritId ? 'tense_posture' : 'idle_breathe'}
              suggestedExpression={person.id === caseDef.culpritId ? 'clenched' : 'wide_eyed'}
              reducedMotion={reducedMotion}
              position={[offsetX, 0, 0]}
              rotationY={offsetX * -0.25}
              highlighted={person.id === caseDef.culpritId && beat?.isKeyBeat}
            />
          );
        })}
        <WebGLResourceDisposer />
      </Canvas>
    </div>
  );
}
