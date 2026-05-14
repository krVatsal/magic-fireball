"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

/**
 * A drifting starfield of additive sparkles to give the scene
 * a magical ambient feel.
 */
export default function Sparkles({
  count = 250,
  radius = 8,
}: {
  count?: number;
  radius?: number;
}) {
  const pointsRef = useRef<THREE.Points>(null);

  const { geometry, velocities } = useMemo(() => {
    // Mulberry32 deterministic PRNG (no Math.random in render).
    let s = 0x9e3779b9 ^ count ^ Math.floor(radius * 1000);
    const rand = () => {
      s |= 0;
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const positions = new Float32Array(count * 3);
    const vels = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = Math.cbrt(rand()) * radius;
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi) * 0.4;
      vels[i * 3] = (rand() - 0.5) * 0.04;
      vels[i * 3 + 1] = 0.02 + rand() * 0.04;
      vels[i * 3 + 2] = (rand() - 0.5) * 0.02;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return { geometry: g, velocities: vels };
  }, [count, radius]);

  useFrame((_, dt) => {
    const pts = pointsRef.current;
    if (!pts) return;
    const pos = pts.geometry.getAttribute("position") as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    for (let i = 0; i < count; i++) {
      arr[i * 3] += velocities[i * 3] * dt * 60;
      arr[i * 3 + 1] += velocities[i * 3 + 1] * dt * 60;
      arr[i * 3 + 2] += velocities[i * 3 + 2] * dt * 60;
      // wrap around
      if (arr[i * 3 + 1] > radius) {
        arr[i * 3] = (Math.random() - 0.5) * radius * 2;
        arr[i * 3 + 1] = -radius;
        arr[i * 3 + 2] = (Math.random() - 0.5) * radius * 0.4;
      }
    }
    pos.needsUpdate = true;
  });

  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial
        size={0.06}
        color={"#ffb070"}
        transparent
        opacity={0.85}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        sizeAttenuation
      />
    </points>
  );
}
