"use client";

import { useImperativeHandle, useMemo, useRef, forwardRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

export type FireballHandle = {
  setPosition: (x: number, y: number, z: number) => void;
};

export type FireballProps = {
  bloomStartedAt: number | null; // when ignited
  bloomDuration?: number; // seconds to fully ignite
  hue?: number; // base flame hue (0=red, 30=orange, 45=gold)
  scale?: number;
  seed?: number;
};

function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

// Simple seedable PRNG for deterministic per-fireball randomness.
function mulberry32(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const Fireball3D = forwardRef<FireballHandle, FireballProps>(function Fireball3D(
  { bloomStartedAt, bloomDuration = 1.2, hue = 25, scale = 1.4, seed = 1 },
  ref
) {
  const groupRef = useRef<THREE.Group>(null);
  const coreRef = useRef<THREE.Mesh>(null);
  const innerRef = useRef<THREE.Mesh>(null);
  const midRef = useRef<THREE.Mesh>(null);
  const outerRef = useRef<THREE.Mesh>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  const sparksRef = useRef<THREE.Points>(null);
  const sparkVelRef = useRef<Float32Array | null>(null);
  const sparkLifeRef = useRef<Float32Array | null>(null);

  useImperativeHandle(
    ref,
    () => ({
      setPosition(x, y, z) {
        if (groupRef.current) groupRef.current.position.set(x, y, z);
      },
    }),
    []
  );

  // Deterministic per-instance jitter
  const phase = useMemo(() => {
    const r = mulberry32(seed * 9973 + 1);
    return r() * Math.PI * 2;
  }, [seed]);

  // Color stops (cool ember -> hot fire)
  const colors = useMemo(() => {
    const core = new THREE.Color().setHSL(((hue + 35) % 360) / 360, 1, 0.85); // near-white hot
    const inner = new THREE.Color().setHSL(((hue + 20) % 360) / 360, 1, 0.65); // yellow
    const mid = new THREE.Color().setHSL(hue / 360, 1, 0.5); // orange
    const outer = new THREE.Color().setHSL(((hue + 350) % 360) / 360, 1, 0.4); // red
    return { core, inner, mid, outer };
  }, [hue]);

  // Spark particles
  const sparkGeom = useMemo(() => {
    const COUNT = 80;
    const positions = new Float32Array(COUNT * 3);
    const velocities = new Float32Array(COUNT * 3);
    const life = new Float32Array(COUNT);
    const rand = mulberry32(seed * 4243 + 7);
    for (let i = 0; i < COUNT; i++) {
      positions[i * 3] = 0;
      positions[i * 3 + 1] = 0;
      positions[i * 3 + 2] = 0;
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      const speed = 0.6 + rand() * 1.4;
      velocities[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
      velocities[i * 3 + 1] = Math.abs(Math.cos(phi)) * speed * 1.2; // bias upward
      velocities[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed * 0.4;
      life[i] = rand(); // staggered lifetimes
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    sparkVelRef.current = velocities;
    sparkLifeRef.current = life;
    return g;
  }, [seed]);

  useFrame(({ clock }) => {
    const root = groupRef.current;
    if (!root) return;
    const now = clock.getElapsedTime();

    // Bloom progress
    let t = 0;
    if (bloomStartedAt != null) {
      t = Math.min(1, Math.max(0, (now - bloomStartedAt) / bloomDuration));
    }
    const e = easeOutCubic(t);

    // Ember (pre-ignition) breathes; ignited fireball is full-size + flickers.
    const flicker = 1 + Math.sin(now * 14 + phase) * 0.06 + Math.sin(now * 23 + phase * 1.7) * 0.04;
    const emberPulse = 0.85 + Math.sin(now * 2.4 + phase) * 0.1;
    const baseScale = bloomStartedAt == null
      ? 0.35 * emberPulse
      : (0.4 + e * 0.7) * flicker;
    root.scale.setScalar(scale * baseScale);

    // Spin
    root.rotation.y += 0.012 + e * 0.02;
    root.rotation.x = Math.sin(now * 1.1 + phase) * 0.15;

    // Core (white-hot)
    if (coreRef.current) {
      const m = coreRef.current.material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = 3 + e * 4 + Math.sin(now * 9) * 0.6;
      coreRef.current.scale.setScalar(0.55 + e * 0.45 + Math.sin(now * 11) * 0.04);
    }

    // Inner (yellow)
    if (innerRef.current) {
      innerRef.current.rotation.x += 0.02;
      innerRef.current.rotation.y -= 0.025;
      innerRef.current.scale.setScalar(0.85 + e * 0.4 + Math.sin(now * 6 + phase) * 0.06);
      const m = innerRef.current.material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = 2 + e * 2.5;
      m.opacity = 0.85;
    }

    // Mid (orange)
    if (midRef.current) {
      midRef.current.rotation.x -= 0.018;
      midRef.current.rotation.z += 0.022;
      midRef.current.scale.setScalar(1.05 + e * 0.55 + Math.sin(now * 5 - phase) * 0.08);
      const m = midRef.current.material as THREE.MeshStandardMaterial;
      m.opacity = 0.55 + e * 0.25;
      m.emissiveIntensity = 1.5 + e * 2;
    }

    // Outer (red, additive)
    if (outerRef.current) {
      outerRef.current.rotation.y += 0.015;
      outerRef.current.rotation.z -= 0.017;
      const breath = 1.25 + e * 0.8 + Math.sin(now * 3.5 + phase) * 0.12;
      outerRef.current.scale.setScalar(breath);
      const m = outerRef.current.material as THREE.MeshBasicMaterial;
      m.opacity = 0.18 + e * 0.35;
    }

    // Halo ring
    if (haloRef.current) {
      haloRef.current.rotation.z += 0.01;
      const s = 1.4 + e * 1.0 + Math.sin(now * 2 + phase) * 0.08;
      haloRef.current.scale.setScalar(s);
      const m = haloRef.current.material as THREE.MeshBasicMaterial;
      m.opacity = 0.12 + e * 0.3;
    }

    // Sparks
    const sparks = sparksRef.current;
    const vels = sparkVelRef.current;
    const life = sparkLifeRef.current;
    if (sparks && vels && life) {
      const pos = sparks.geometry.getAttribute("position") as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      const dt = 0.016; // approx; useFrame's delta would be more accurate
      const energy = bloomStartedAt == null ? 0.2 : 0.6 + e * 0.4;
      for (let i = 0; i < life.length; i++) {
        life[i] += dt * (0.5 + energy);
        if (life[i] > 1) {
          // Respawn at center
          life[i] = 0;
          arr[i * 3] = 0;
          arr[i * 3 + 1] = 0;
          arr[i * 3 + 2] = 0;
        } else {
          const speedScale = energy * dt * 60;
          arr[i * 3] += vels[i * 3] * dt * speedScale;
          arr[i * 3 + 1] += vels[i * 3 + 1] * dt * speedScale;
          arr[i * 3 + 2] += vels[i * 3 + 2] * dt * speedScale;
          // gravity-like upward decay
          vels[i * 3 + 1] += dt * 0.05;
        }
      }
      pos.needsUpdate = true;
      const mat = sparks.material as THREE.PointsMaterial;
      mat.opacity = 0.5 + e * 0.4;
      mat.size = 0.06 + e * 0.05;
    }
  });

  return (
    <group ref={groupRef}>
      {/* Outer red glow (additive) */}
      <mesh ref={outerRef}>
        <sphereGeometry args={[0.5, 32, 32]} />
        <meshBasicMaterial
          color={colors.outer}
          transparent
          opacity={0.25}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* Mid orange shell */}
      <mesh ref={midRef}>
        <icosahedronGeometry args={[0.4, 2]} />
        <meshStandardMaterial
          color={colors.mid}
          emissive={colors.mid}
          emissiveIntensity={1.8}
          transparent
          opacity={0.7}
          roughness={0.4}
          metalness={0}
          toneMapped={false}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* Inner yellow shell */}
      <mesh ref={innerRef}>
        <icosahedronGeometry args={[0.3, 3]} />
        <meshStandardMaterial
          color={colors.inner}
          emissive={colors.inner}
          emissiveIntensity={2.5}
          transparent
          opacity={0.9}
          roughness={0.3}
          toneMapped={false}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* White-hot core */}
      <mesh ref={coreRef}>
        <sphereGeometry args={[0.18, 24, 24]} />
        <meshStandardMaterial
          color={colors.core}
          emissive={colors.core}
          emissiveIntensity={4}
          toneMapped={false}
        />
      </mesh>

      {/* Ground/halo flat ring (gives a magical floor glow) */}
      <mesh ref={haloRef} rotation={[Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
        <ringGeometry args={[0.35, 0.7, 64]} />
        <meshBasicMaterial
          color={colors.mid}
          transparent
          opacity={0.2}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* Spark particles */}
      <points ref={sparksRef} geometry={sparkGeom}>
        <pointsMaterial
          size={0.08}
          color={colors.inner}
          transparent
          opacity={0.8}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          sizeAttenuation
          toneMapped={false}
        />
      </points>
    </group>
  );
});

export default Fireball3D;
