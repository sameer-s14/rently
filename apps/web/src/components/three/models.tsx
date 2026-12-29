'use client';
import { RoundedBox } from '@react-three/drei';
import { useMemo } from 'react';
import { Quaternion, Vector3 } from 'three';

/** Built from primitives: a few thousand triangles in total and nothing to download. */
const INK = '#17251f';
const CREAM = '#f4f1e8';
const SUN = '#ffb930';
const LEAF = '#4fae86';
type V = [number, number, number];

const Mat = ({ color, metal = 0.1, rough = 0.42 }: { color: string; metal?: number; rough?: number }) => <meshStandardMaterial color={color} metalness={metal} roughness={rough} />;

function Tube({ from, to, r = 0.045, color = SUN }: { from: V; to: V; r?: number; color?: string }) {
  const { mid, quat, len } = useMemo(() => {
    const a = new Vector3(...from);
    const b = new Vector3(...to);
    const dir = b.clone().sub(a);
    return { mid: a.clone().add(b).multiplyScalar(0.5), len: dir.length(), quat: new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize()) };
  }, [from, to]);
  return <mesh position={mid} quaternion={quat}><cylinderGeometry args={[r, r, len, 10]} /><Mat color={color} metal={0.35} rough={0.3} /></mesh>;
}

export function CameraModel() {
  const front: V = [Math.PI / 2, 0, 0];
  return (
    <group>
      <RoundedBox args={[2, 1.25, 0.7]} radius={0.14} smoothness={3}><Mat color={INK} rough={0.6} /></RoundedBox>
      <RoundedBox args={[2.02, 0.34, 0.72]} radius={0.1} smoothness={2} position={[0, 0.42, 0]}><Mat color={CREAM} metal={0.4} rough={0.3} /></RoundedBox>
      <RoundedBox args={[0.7, 0.36, 0.56]} radius={0.1} smoothness={2} position={[0, 0.74, 0]}><Mat color={CREAM} metal={0.4} rough={0.3} /></RoundedBox>
      <mesh position={[0, -0.08, 0.5]} rotation={front}><cylinderGeometry args={[0.52, 0.56, 0.42, 40]} /><Mat color={INK} metal={0.5} rough={0.35} /></mesh>
      <mesh position={[0, -0.08, 0.73]}><torusGeometry args={[0.45, 0.05, 12, 40]} /><Mat color={SUN} metal={0.4} rough={0.3} /></mesh>
      <mesh position={[0, -0.08, 0.7]} rotation={front}><cylinderGeometry args={[0.41, 0.41, 0.06, 36]} /><meshStandardMaterial color="#1d4a5e" metalness={0.9} roughness={0.08} /></mesh>
      <mesh position={[0.72, 0.65, 0]}><cylinderGeometry args={[0.12, 0.12, 0.12, 20]} /><Mat color={SUN} /></mesh>
      <mesh position={[-0.7, 0.66, 0]}><cylinderGeometry args={[0.18, 0.18, 0.14, 24]} /><Mat color={INK} metal={0.5} /></mesh>
    </group>
  );
}

export function LaptopModel() {
  return (
    <group position={[0, -0.5, 0]}>
      <RoundedBox args={[2.3, 0.1, 1.5]} radius={0.045} smoothness={2}><Mat color={CREAM} metal={0.5} rough={0.3} /></RoundedBox>
      <mesh position={[0, 0.056, -0.14]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[1.95, 0.72]} /><Mat color={INK} rough={0.7} /></mesh>
      <mesh position={[0, 0.056, 0.47]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[0.7, 0.38]} /><Mat color="#d9d4c5" /></mesh>
      <group position={[0, 0.05, -0.74]} rotation={[-0.28, 0, 0]}>
        <RoundedBox args={[2.3, 1.5, 0.07]} radius={0.034} smoothness={2} position={[0, 0.75, 0]}><Mat color={CREAM} metal={0.5} rough={0.3} /></RoundedBox>
        <mesh position={[0, 0.76, 0.038]}><planeGeometry args={[2.14, 1.34]} /><meshStandardMaterial color="#0f4a39" emissive="#0f4a39" emissiveIntensity={0.7} /></mesh>
        <mesh position={[-0.5, 0.95, 0.042]}><planeGeometry args={[0.85, 0.12]} /><meshBasicMaterial color={SUN} /></mesh>
        <mesh position={[-0.35, 0.72, 0.042]}><planeGeometry args={[1.15, 0.07]} /><meshBasicMaterial color="#8fd0b4" /></mesh>
        <mesh position={[-0.45, 0.57, 0.042]}><planeGeometry args={[0.95, 0.07]} /><meshBasicMaterial color="#8fd0b4" /></mesh>
        <mesh position={[0.68, 0.74, 0.042]}><circleGeometry args={[0.24, 28]} /><meshBasicMaterial color={CREAM} /></mesh>
      </group>
    </group>
  );
}

export function HeadphonesModel() {
  return (
    <group position={[0, -0.2, 0]}>
      <mesh><torusGeometry args={[0.95, 0.085, 12, 44, Math.PI]} /><Mat color={INK} metal={0.4} rough={0.35} /></mesh>
      <mesh rotation={[0, 0, Math.PI * 0.27]}><torusGeometry args={[0.93, 0.135, 12, 30, Math.PI * 0.46]} /><Mat color={SUN} rough={0.6} /></mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.95, -0.24, 0]} rotation={[0, 0, Math.PI / 2]}>
          <mesh><cylinderGeometry args={[0.44, 0.44, 0.22, 36]} /><Mat color={SUN} metal={0.2} rough={0.35} /></mesh>
          <mesh position={[0, s * 0.18, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.31, 0.12, 12, 32]} /><Mat color={INK} rough={0.8} /></mesh>
          <mesh position={[0, -s * 0.12, 0]}><cylinderGeometry args={[0.27, 0.27, 0.04, 32]} /><Mat color={CREAM} metal={0.6} rough={0.25} /></mesh>
        </group>
      ))}
    </group>
  );
}

const Wheel = ({ x }: { x: number }) => (
  <group position={[x, -0.5, 0]}>
    <mesh><torusGeometry args={[0.66, 0.05, 10, 44]} /><Mat color={INK} rough={0.8} /></mesh>
    <mesh><torusGeometry args={[0.59, 0.022, 8, 44]} /><Mat color={CREAM} metal={0.7} rough={0.2} /></mesh>
    <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.06, 0.06, 0.16, 12]} /><Mat color={CREAM} metal={0.7} /></mesh>
    {[0, 1, 2, 3, 4].map((i) => <mesh key={i} rotation={[0, 0, (i * Math.PI) / 5]}><cylinderGeometry args={[0.007, 0.007, 1.18, 4]} /><Mat color={CREAM} metal={0.6} /></mesh>)}
  </group>
);
export function BicycleModel() {
  const rear: V = [-1, -0.5, 0], front: V = [1, -0.5, 0], crank: V = [-0.12, -0.5, 0], seat: V = [-0.42, 0.42, 0], head: V = [0.68, 0.42, 0], low: V = [0.74, 0.22, 0];
  return (
    <group>
      <Wheel x={-1} /><Wheel x={1} />
      <Tube from={seat} to={head} /><Tube from={crank} to={low} /><Tube from={crank} to={seat} /><Tube from={rear} to={crank} r={0.03} /><Tube from={rear} to={seat} r={0.03} />
      <Tube from={front} to={[0.62, 0.62, 0]} color={CREAM} /><Tube from={seat} to={[-0.48, 0.6, 0]} r={0.03} color={CREAM} />
      <RoundedBox args={[0.46, 0.09, 0.2]} radius={0.04} smoothness={2} position={[-0.48, 0.64, 0]}><Mat color={INK} rough={0.7} /></RoundedBox>
      <Tube from={[0.62, 0.64, -0.32]} to={[0.62, 0.64, 0.32]} r={0.03} color={INK} /><Tube from={[0.62, 0.64, -0.32]} to={[0.84, 0.6, -0.32]} r={0.035} color={INK} /><Tube from={[0.62, 0.64, 0.32]} to={[0.84, 0.6, 0.32]} r={0.035} color={INK} />
      <mesh position={[-0.12, -0.5, 0.06]}><torusGeometry args={[0.17, 0.026, 8, 24]} /><Mat color={CREAM} metal={0.7} /></mesh>
      <Tube from={[-0.12, -0.5, 0.1]} to={[0.04, -0.72, 0.12]} r={0.022} color={INK} /><Tube from={[-0.12, -0.5, -0.1]} to={[-0.28, -0.28, -0.12]} r={0.022} color={INK} />
    </group>
  );
}

export function ControllerModel() {
  const face: V = [Math.PI / 2, 0, 0];
  return (
    <group rotation={[-0.35, 0, 0]}>
      <RoundedBox args={[1.7, 0.85, 0.36]} radius={0.17} smoothness={3}><Mat color={CREAM} rough={0.35} /></RoundedBox>
      {[-1, 1].map((s) => <mesh key={s} position={[s * 0.76, -0.38, 0]} rotation={[0, 0, s * 0.34]}><capsuleGeometry args={[0.23, 0.55, 6, 18]} /><Mat color={CREAM} rough={0.35} /></mesh>)}
      {[-0.34, 0.34].map((x) => <mesh key={x} position={[x, -0.2, 0.23]} rotation={face}><cylinderGeometry args={[0.15, 0.12, 0.16, 24]} /><Mat color={INK} rough={0.7} /></mesh>)}
      <RoundedBox args={[0.32, 0.1, 0.06]} radius={0.02} position={[-0.62, 0.12, 0.2]}><Mat color={INK} /></RoundedBox><RoundedBox args={[0.1, 0.32, 0.06]} radius={0.02} position={[-0.62, 0.12, 0.2]}><Mat color={INK} /></RoundedBox>
      {([[0.62, 0.25, SUN], [0.62, -0.01, LEAF], [0.49, 0.12, '#e8694f'], [0.75, 0.12, '#5b9bd0']] as const).map(([x, y, c]) => <mesh key={c} position={[x, y, 0.2]} rotation={face}><cylinderGeometry args={[0.062, 0.062, 0.07, 18]} /><Mat color={c} /></mesh>)}
      <RoundedBox args={[0.52, 0.3, 0.04]} radius={0.02} position={[0, 0.17, 0.18]}><Mat color={INK} rough={0.3} /></RoundedBox>
    </group>
  );
}

export const MODELS = { camera: CameraModel, laptop: LaptopModel, headphones: HeadphonesModel, bicycle: BicycleModel, controller: ControllerModel };
export type ModelName = keyof typeof MODELS;
