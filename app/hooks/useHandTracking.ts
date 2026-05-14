"use client";

import { useEffect, useRef, useState, useCallback } from "react";

export type HandLandmark = { x: number; y: number; z: number };

export type SingleHand = {
  // 21 MediaPipe landmarks (normalized, 0..1).
  // x is from the raw (non-mirrored) camera frame.
  landmarks: HandLandmark[];
  // Convenience: fingertip indices [thumb,index,middle,ring,pinky] = [4,8,12,16,20]
  fingertips: HandLandmark[];
  // Wrist (landmark 0)
  wrist: HandLandmark;
  // Normalized pinch (distance between thumb tip 4 and index tip 8) divided by
  // hand size (wrist -> mcp 9). 0 = touching, ~1+ = fully apart.
  pinch: number;
  // Hand size in normalized image units (used to scale-invariant computations)
  size: number;
};

export type HandsState = {
  // Distinguished by horizontal position in the MIRRORED display:
  // - right = the hand that appears on the user's right (i.e. their right hand)
  // - left  = the hand that appears on the user's left  (i.e. their left hand)
  // Determined by MediaPipe x: smaller raw-x => appears on the right after mirror.
  right: SingleHand | null;
  left: SingleHand | null;
  // Increments each time the LEFT hand transitions from a "closed pinch" to
  // an "open pinch" (thumb-index spread) — used as a bloom trigger.
  pinchOpenTrigger: number;
};

const initialState: HandsState = {
  right: null,
  left: null,
  pinchOpenTrigger: 0,
};

const PINCH_CLOSED_THRESHOLD = 0.45; // normalized distance considered "closed"
const PINCH_OPEN_THRESHOLD = 0.95; // normalized distance considered "open"

export function useHandTracking(
  videoRef: React.RefObject<HTMLVideoElement | null>
) {
  const [hands, setHands] = useState<HandsState>(initialState);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stateRef = useRef<HandsState>(initialState);
  const leftWasClosedRef = useRef<boolean>(false);
  const triggerCountRef = useRef(0);

  const setHandsSafe = useCallback((next: HandsState) => {
    stateRef.current = next;
    setHands(next);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let camera: { stop?: () => void; start?: () => void } | null = null;
    let mp: {
      close?: () => void;
      onResults: (cb: (r: unknown) => void) => void;
      send: (p: { image: HTMLVideoElement }) => Promise<void>;
      setOptions: (o: Record<string, unknown>) => void;
    } | null = null;

    async function setup() {
      try {
        const video = videoRef.current;
        if (!video) return;

        const handsMod = await import("@mediapipe/hands");
        const camMod = await import("@mediapipe/camera_utils");

        const HandsCtor = handsMod.Hands as unknown as new (
          opts: { locateFile: (f: string) => string }
        ) => NonNullable<typeof mp>;
        const CameraCtor = camMod.Camera as unknown as new (
          v: HTMLVideoElement,
          o: { onFrame: () => Promise<void>; width: number; height: number }
        ) => NonNullable<typeof camera>;

        mp = new HandsCtor({
          locateFile: (file) =>
            `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
        });
        mp.setOptions({
          maxNumHands: 2,
          modelComplexity: 1,
          minDetectionConfidence: 0.6,
          minTrackingConfidence: 0.6,
        });

        mp.onResults((results: unknown) => {
          if (cancelled) return;
          const r = results as {
            multiHandLandmarks?: HandLandmark[][];
          };
          const all = r.multiHandLandmarks ?? [];

          // Build SingleHand for each detection
          const singles = all
            .filter((lm) => lm && lm.length >= 21)
            .map(buildSingleHand);

          // Sort by x ascending — smallest x in the raw camera frame
          // corresponds to the right side of the mirrored display.
          singles.sort((a, b) => a.wrist.x - b.wrist.x);

          let right: SingleHand | null = null;
          let left: SingleHand | null = null;
          if (singles.length === 1) {
            // With one hand, treat the one nearer the right of the screen
            // (smaller raw x) as the user's right hand by default.
            right = singles[0];
          } else if (singles.length >= 2) {
            right = singles[0];
            left = singles[1];
          }

          // Detect left-hand pinch-open transition (closed -> open).
          let triggerCount = stateRef.current.pinchOpenTrigger;
          if (left) {
            const wasClosed = leftWasClosedRef.current;
            if (wasClosed && left.pinch >= PINCH_OPEN_THRESHOLD) {
              triggerCountRef.current += 1;
              triggerCount = triggerCountRef.current;
              leftWasClosedRef.current = false;
            } else if (left.pinch <= PINCH_CLOSED_THRESHOLD) {
              leftWasClosedRef.current = true;
            }
          }

          setHandsSafe({ right, left, pinchOpenTrigger: triggerCount });
        });

        camera = new CameraCtor(video, {
          onFrame: async () => {
            if (mp && video.readyState >= 2) {
              await mp.send({ image: video });
            }
          },
          width: 1280,
          height: 720,
        });
        camera.start?.();
        setReady(true);
      } catch (e) {
        console.error(e);
        setError(
          e instanceof Error ? e.message : "Failed to initialise hand tracking"
        );
      }
    }

    setup();

    return () => {
      cancelled = true;
      try {
        camera?.stop?.();
      } catch {}
      try {
        mp?.close?.();
      } catch {}
    };
  }, [videoRef, setHandsSafe]);

  return { hands, ready, error };
}

function buildSingleHand(lms: HandLandmark[]): SingleHand {
  const wrist = lms[0];
  const mcp = lms[9];
  const size = dist(wrist, mcp) || 1e-6;
  const pinch = dist(lms[4], lms[8]) / size;
  return {
    landmarks: lms,
    fingertips: [lms[4], lms[8], lms[12], lms[16], lms[20]],
    wrist,
    pinch,
    size,
  };
}

function dist(a: HandLandmark, b: HandLandmark) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}
