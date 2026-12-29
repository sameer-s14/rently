'use client';
import { Environment, Lightformer } from '@react-three/drei';

/** Reflections come from drawn light panels, so no HDR image is fetched. */
export const Lights = () => (
  <>
    <ambientLight intensity={0.55} /><directionalLight position={[4, 6, 5]} intensity={2.1} /><directionalLight position={[-5, 1, 3]} intensity={0.6} color="#9fe0c4" />
    <Environment resolution={64} frames={1}>
      <Lightformer intensity={2.2} position={[0, 4, 4]} scale={[8, 3, 1]} /><Lightformer intensity={1.2} position={[-5, 1, 2]} rotation-y={Math.PI / 2} scale={[5, 3, 1]} color="#ffd98a" /><Lightformer intensity={1} position={[5, 0, 2]} rotation-y={-Math.PI / 2} scale={[5, 3, 1]} />
    </Environment>
  </>
);
