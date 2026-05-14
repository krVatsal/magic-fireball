"use client";

import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useHandTracking } from "../hooks/useHandTracking";
import Fireball3D, { type FireballHandle } from "./Fireball3D";
import FireballProjectile, { type ProjectileSpec } from "./FireballProjectile";
import Sparkles from "./Sparkles";

// Magical fire palette (cycles per throw): red, orange, gold, mystic blue,
// emerald, violet.
const MAGIC_HUES = [10, 28, 45, 200, 140, 285];

const MAX_PROJECTILES = 24;

export default function MagicalLotusScene() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const { hands, ready, error } = useHandTracking(videoRef);

  const [projectiles, setProjectiles] = useState<ProjectileSpec[]>([]);
  const lastTriggerRef = useRef(0);
  const projIdRef = useRef(0);

  // Throw on every left-hand pinch-spread.
  useEffect(() => {
    if (hands.pinchOpenTrigger === 0) return;
    if (hands.pinchOpenTrigger === lastTriggerRef.current) return;
    lastTriggerRef.current = hands.pinchOpenTrigger;

    // Need a right hand to throw from.
    const rh = hands.right;
    if (!rh) return;
    const palm = rh.landmarks[9]; // middle finger MCP ~ palm center
    if (!palm) return;

    // Convert palm (mediapipe normalized, mirrored display) to scene coords.
    // We compute these in screen-fraction space; FlowerRig uses viewport for
    // exact world coords. Here we approximate using the same conversion.
    const px = (1 - palm.x - 0.5) * 2; // -1..1
    const py = (0.5 - palm.y) * 2;
    // Convert -1..1 fractions to a rough world span. The Canvas viewport at
    // z=0 with fov=55, camera z=7 spans ~ tan(27.5deg)*7*2 ≈ 7.3 units high.
    // We use 7 to keep it simple; positions get refined visually.
    const wx = px * 6;
    const wy = py * 4;
    const wz = 0;

    // Hue cycles with each pinch-open trigger.
    const hue = MAGIC_HUES[hands.pinchOpenTrigger % MAGIC_HUES.length];

    const now = performance.now() / 1000;
    const id = ++projIdRef.current;

    // Throw direction: forward (+z toward camera at z=7) with some lateral
    // randomness; slight upward.
    const lateral = (Math.random() - 0.5) * 1.6;
    const upward = 1.4 + Math.random() * 0.8;
    const forward = 7.5 + Math.random() * 2.0;

    setProjectiles((prev) => {
      const next: ProjectileSpec = {
        id,
        origin: [wx, wy, wz],
        velocity: [lateral, upward, forward],
        hue,
        bornAt: now,
        lifetime: 2.4,
        scale: 1.5 + Math.random() * 0.4,
      };
      const merged = [...prev, next];
      return merged.slice(-MAX_PROJECTILES);
    });
  }, [hands.pinchOpenTrigger, hands.right]);

  const removeProjectile = (id: number) => {
    setProjectiles((prev) => prev.filter((p) => p.id !== id));
  };

  return (
    <div className="relative w-full h-screen bg-black overflow-hidden">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="absolute inset-0 w-full h-full object-cover scale-x-[-1]"
      />

      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(0,0,0,0) 30%, rgba(0,0,0,0.6) 100%)",
        }}
      />

      <Canvas
        className="absolute inset-0"
        camera={{ position: [0, 0, 7], fov: 55 }}
        gl={{ antialias: true, alpha: true, premultipliedAlpha: false }}
        onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
      >
        <ambientLight intensity={0.4} />
        <pointLight position={[0, 0, 4]} intensity={2.5} color="#ff9540" />
        <pointLight position={[-5, 3, 2]} intensity={1.2} color="#ff6020" />
        <pointLight position={[5, -3, 2]} intensity={1.2} color="#ffb060" />
        <directionalLight position={[0, 5, 5]} intensity={0.4} color="#ffe0a0" />

        <Sparkles count={350} radius={9} />

        <HandRig hands={hands} />

        {projectiles.map((p) => (
          <FireballProjectile
            key={p.id}
            spec={p}
            onExpired={removeProjectile}
          />
        ))}
      </Canvas>

      {/* HUD */}
      <div className="pointer-events-none absolute top-0 left-0 right-0 p-6 flex items-center justify-between text-white">
        <div>
          <h1
            className="text-2xl md:text-3xl font-light tracking-[0.25em] uppercase"
            style={{ textShadow: "0 0 24px rgba(255, 120, 40, 0.8)" }}
          >
            Pyromancer
          </h1>
          <p className="text-xs md:text-sm text-white/70 tracking-widest mt-1">
            Right hand: embers + palm flame · Left hand: pinch &amp; spread to hurl fire
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <div
            className={`w-2 h-2 rounded-full ${
              ready
                ? "bg-amber-300 shadow-[0_0_10px_rgba(255,200,100,0.8)]"
                : "bg-amber-500 animate-pulse"
            }`}
          />
          <span className="tracking-widest uppercase text-white/80">
            {ready ? "Tracking" : "Initializing…"}
          </span>
        </div>
      </div>

      {/* Bottom HUD */}
      <div className="pointer-events-none absolute bottom-6 left-6 right-6 flex items-end justify-between gap-6 text-white">
        <div className="flex-1 max-w-sm">
          <div className="text-[10px] tracking-widest uppercase text-white/60 mb-1">
            Left-hand pinch
          </div>
          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full transition-[width] duration-100"
              style={{
                width: `${Math.min(100, ((hands.left?.pinch ?? 0) / 1.2) * 100)}%`,
                background:
                  "linear-gradient(90deg, #ff5040 0%, #ffb347 35%, #ffd700 65%, #fff5b8 100%)",
                boxShadow: "0 0 12px rgba(255, 200, 80, 0.6)",
              }}
            />
          </div>
          <div className="text-[10px] text-white/50 tracking-widest mt-1">
            close → spread to hurl a fireball from your right palm
          </div>
        </div>
        <div className="text-right text-xs text-white/70 tracking-widest uppercase">
          <div>
            Projectiles{" "}
            <span className="text-white">{projectiles.length}</span>
          </div>
          <div className="mt-1">
            Next hue
            <span
              className="inline-block w-3 h-3 rounded-full ml-2 align-middle"
              style={{
                background: `hsl(${MAGIC_HUES[(hands.pinchOpenTrigger + 1) % MAGIC_HUES.length]}, 95%, 60%)`,
                boxShadow: `0 0 10px hsl(${MAGIC_HUES[(hands.pinchOpenTrigger + 1) % MAGIC_HUES.length]}, 95%, 55%)`,
              }}
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/80 text-white p-8">
          <div className="max-w-md text-center">
            <h2 className="text-xl font-light mb-2">Camera unavailable</h2>
            <p className="text-sm text-white/70">{error}</p>
            <p className="text-xs text-white/40 mt-4">
              Allow camera access and reload the page.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Renders the persistent fireballs anchored to the right hand:
 * - 5 small ember fireballs on each fingertip
 * - 1 large charged fireball on the palm (landmark 9)
 *
 * Updated every frame from the latest tracked landmarks (no React re-renders).
 */
function HandRig({
  hands,
}: {
  hands: ReturnType<typeof useHandTracking>["hands"];
}) {
  const fingerHandles = useRef<(FireballHandle | null)[]>([]);
  const palmHandleRef = useRef<FireballHandle | null>(null);
  const handsRef = useRef(hands);
  useEffect(() => {
    handsRef.current = hands;
  }, [hands]);

  const { viewport } = useThree();

  useFrame(() => {
    const h = handsRef.current;
    const rh = h.right;
    if (!rh) return;
    const w = viewport.width;
    const vh = viewport.height;

    for (let i = 0; i < 5; i++) {
      const handle = fingerHandles.current[i];
      const tip = rh.fingertips[i];
      if (!handle || !tip) continue;
      const wx = (1 - tip.x - 0.5) * w;
      const wy = (0.5 - tip.y) * vh;
      const wz = -tip.z * 4;
      handle.setPosition(wx, wy, wz);
    }

    // Palm = landmark 9 (middle finger MCP)
    const palm = rh.landmarks[9];
    if (palmHandleRef.current && palm) {
      const wx = (1 - palm.x - 0.5) * w;
      const wy = (0.5 - palm.y) * vh;
      const wz = -palm.z * 4;
      palmHandleRef.current.setPosition(wx, wy, wz);
    }
  });

  // Persistent ember hues per finger (subtle warm variation)
  const FINGER_HUES = [10, 22, 35, 18, 28];

  return (
    <>
      {Array.from({ length: 5 }).map((_, i) => (
        <Fireball3D
          key={`tip-${i}`}
          ref={(el) => {
            fingerHandles.current[i] = el;
          }}
          // Always lit (idle ember). Started "long ago" so it's at full burn.
          bloomStartedAt={0}
          bloomDuration={0.5}
          hue={FINGER_HUES[i]}
          scale={0.55}
          seed={i + 1}
        />
      ))}

      {/* Big charged fireball on the palm */}
      <Fireball3D
        ref={(el) => {
          palmHandleRef.current = el;
        }}
        bloomStartedAt={0}
        bloomDuration={0.6}
        hue={32}
        scale={2.2}
        seed={42}
      />
    </>
  );
}
