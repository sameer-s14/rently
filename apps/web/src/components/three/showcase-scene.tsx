'use client';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Lights } from './lights';
import { type ModelName, MODELS } from './models';

export default function ShowcaseScene({ running, still, onReady, model = 'camera' }: { running: boolean; still: boolean; onReady: () => void; model?: ModelName }) {
  const Model = MODELS[model];
  return (
    <Canvas dpr={[1, 1.5]} frameloop={running ? (still ? 'demand' : 'always') : 'never'} camera={{ position: [1.6, 1.1, 4.6], fov: 38 }} gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }} onCreated={onReady}>
      <Lights /><Model />
      <ContactShadows key={model} position={[0, -1.25, 0]} opacity={0.35} scale={7} blur={2.4} far={3} frames={1} resolution={256} />
      <OrbitControls enableZoom={false} enablePan={false} autoRotate={!still} autoRotateSpeed={1.6} minPolarAngle={0.9} maxPolarAngle={1.75} />
    </Canvas>
  );
}
