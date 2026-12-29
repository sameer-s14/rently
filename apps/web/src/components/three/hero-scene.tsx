'use client';
import { Float } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useRef, useState } from 'react';
import { type Group, MathUtils } from 'three';
import { Lights } from './lights';
import { type ModelName, MODELS } from './models';

type Item = { name: ModelName; position: [number, number, number]; rotation: [number, number, number]; scale: number };
const ITEMS: Item[] = [
  { name: 'camera', position: [0.1, 0.35, 1], rotation: [0.12, -0.45, 0.06], scale: 1.02 },
  { name: 'laptop', position: [-2.05, 1.55, -0.8], rotation: [0.22, 0.55, -0.05], scale: 0.86 },
  { name: 'headphones', position: [2.15, 1.65, -0.5], rotation: [0.1, -0.5, -0.14], scale: 0.82 },
  { name: 'bicycle', position: [-1.6, -1.65, 0], rotation: [0.08, 0.42, 0.03], scale: 0.98 },
  { name: 'controller', position: [1.95, -1.45, 0.4], rotation: [0.25, -0.4, 0.12], scale: 0.84 },
];

function Piece({ item, still }: { item: Item; still: boolean }) {
  const ref = useRef<Group>(null);
  const [over, setOver] = useState(false);
  const Model = MODELS[item.name];
  useFrame((_, dt) => {
    if (!ref.current || still) return;
    ref.current.rotation.y = MathUtils.damp(ref.current.rotation.y, item.rotation[1] + (over ? 0.9 : 0), 4, dt);
    ref.current.scale.setScalar(MathUtils.damp(ref.current.scale.x, item.scale * (over ? 1.1 : 1), 6, dt));
  });
  return (
    <Float speed={still ? 0 : 1.5} rotationIntensity={0.22} floatIntensity={0.55} position={item.position}>
      <group ref={ref} rotation={item.rotation} scale={item.scale} onPointerOver={(e) => { e.stopPropagation(); setOver(true); }} onPointerOut={() => setOver(false)}><Model /></group>
    </Float>
  );
}
function Rig({ children, still }: { children: React.ReactNode; still: boolean }) {
  const ref = useRef<Group>(null);
  const { width, height } = useThree((s) => s.viewport);
  useFrame(({ pointer }, dt) => {
    if (!ref.current || still) return;
    ref.current.rotation.y = MathUtils.damp(ref.current.rotation.y, pointer.x * 0.16, 3, dt);
    ref.current.rotation.x = MathUtils.damp(ref.current.rotation.x, -pointer.y * 0.09, 3, dt);
  });
  return <group ref={ref} scale={Math.min(1.12, width / 7, height / 6.4)}>{children}</group>;
}
export default function HeroScene({ running, still, onReady }: { running: boolean; still: boolean; onReady: () => void }) {
  return (
    <Canvas dpr={[1, 1.5]} frameloop={still ? 'demand' : running ? 'always' : 'never'} camera={{ position: [0, 0, 9], fov: 40 }} gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }} onCreated={onReady}>
      <Lights /><Rig still={still}>{ITEMS.map((i) => <Piece key={i.name} item={i} still={still} />)}</Rig>
    </Canvas>
  );
}
