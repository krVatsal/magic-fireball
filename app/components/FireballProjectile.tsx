"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import Fireball3D from "./Fireball3D";

export type ProjectileSpec = {
  id: number;
  origin: [number, number, number];
  velocity: [number, number, number];
  hue: number;
  bornAt: number; // seconds (clock-relative)
  lifetime: number;
  scale: number;
};

/**
 * A flying fireball: starts at `origin`, integrates velocity + slight gravity,
 * leaves a trail, and despawns via `onExpired` after `lifetime` seconds.
 */
export default function FireballProjectile({
  spec,
  onExpired,
}: {
  spec: ProjectileSpec;
  onExpired: (id: number) => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const trailRef = useRef<THREE.Points>(null);
  const trailGeomRef = useRef<THREE.BufferGeometry | null>(null);
  const trailIdxRef = useRef(0);
  const TRAIL_LEN = 40;
  const expiredRef = useRef(false);
  const velRef = useRef<[number, number, number]>([...spec.velocity]);

  // Lazy-init trail geometry on first frame
  useFrame((state, delta) => {
    const { clock } = state;
    const dt = Math.min(0.05, delta || 0.016);
    const root = groupRef.current;
    if (!root) return;
    const now = clock.getElapsedTime();
    const age = now - spec.bornAt;

    // Initialize trail geometry once
    if (!trailGeomRef.current && trailRef.current) {
      const g = new THREE.BufferGeometry();
      const positions = new Float32Array(TRAIL_LEN * 3);
      for (let i = 0; i < TRAIL_LEN; i++) {
        positions[i * 3] = spec.origin[0];
        positions[i * 3 + 1] = spec.origin[1];
        positions[i * 3 + 2] = spec.origin[2];
      }
      g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      trailRef.current.geometry = g;
      trailGeomRef.current = g;
    }

    // Integrate physics
    const v = velRef.current;
    // Gravity (mild, since this is mostly Z-direction throw)
    v[1] -= 2.0 * dt;
    // Slight drag
    v[0] *= 0.995;
    v[1] *= 0.995;
    v[2] *= 0.995;
    root.position.x += v[0] * dt;
    root.position.y += v[1] * dt;
    root.position.z += v[2] * dt;

    // Update trail
    const tg = trailGeomRef.current;
    if (tg) {
      const pos = tg.getAttribute("position") as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      const i = trailIdxRef.current;
      arr[i * 3] = root.position.x;
      arr[i * 3 + 1] = root.position.y;
      arr[i * 3 + 2] = root.position.z;
      trailIdxRef.current = (i + 1) % TRAIL_LEN;
      pos.needsUpdate = true;
    }

    // Lifetime / fade
    const lifeT = age / spec.lifetime;
    const fade = lifeT > 0.7 ? Math.max(0, 1 - (lifeT - 0.7) / 0.3) : 1;
    root.scale.setScalar(spec.scale * fade);

    if (trailRef.current) {
      const m = trailRef.current.material as THREE.PointsMaterial;
      m.opacity = 0.7 * fade;
    }

    if (lifeT >= 1 && !expiredRef.current) {
      expiredRef.current = true;
      onExpired(spec.id);
    }
  });

  return (
    <>
      <group ref={groupRef} position={spec.origin}>
        <Fireball3D
          bloomStartedAt={spec.bornAt}
          bloomDuration={0.25}
          hue={spec.hue}
          scale={1}
          seed={spec.id}
        />
      </group>
      <points ref={trailRef}>
        <bufferGeometry />
        <pointsMaterial
          size={0.18}
          color={new THREE.Color().setHSL((spec.hue % 360) / 360, 1, 0.65)}
          transparent
          opacity={0.7}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          sizeAttenuation
          toneMapped={false}
        />
      </points>
    </>
  );
}
