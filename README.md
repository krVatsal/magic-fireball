# Magical Lotus

An interactive Next.js + Three.js + MediaPipe experience. Open your hand in front of the webcam to bloom magical lotus flowers in 3D.

## Features

- **Real-time hand tracking** with [MediaPipe Hands](https://google.github.io/mediapipe/solutions/hands).
- **3D blooming lotus flowers** rendered with [Three.js](https://threejs.org/) via [React Three Fiber](https://docs.pmnd.rs/react-three-fiber).
- **Gesture detection**: closing your fist and opening your hand spawns a cluster of flowers at your palm.
- **Animation-heavy scene**: floating sparkle field, glowing emissive cores, halo rings, ambient drift, and graceful petal fade-out.
- **SVG cursor lotus** that blooms in sync with your hand openness.

## Run it

```bash
npm install
npm run dev
```

Open <http://localhost:3000>, allow camera access, and start blooming.

## Gestures

- **Closed fist → open hand** = spawn a cluster of lotus flowers at the palm position.
- The HUD bar at the bottom shows the live "openness" estimate.
- Up to 60 flowers are kept on screen; older flowers gracefully fade.

## Project structure

- `app/page.tsx` — entry; dynamically loads the scene client-side only.
- `app/components/MagicalLotusScene.tsx` — webcam + Three.js Canvas + HUD.
- `app/components/LotusFlower3D.tsx` — 3D lotus mesh built from layered Bezier petals.
- `app/components/Sparkles.tsx` — additive-blended drifting starfield.
- `app/components/LotusSvg.tsx` — SVG lotus used as the hand cursor.
- `app/hooks/useHandTracking.ts` — MediaPipe Hands integration, openness + bloom-trigger detection.

## Notes

- MediaPipe's WASM/model assets are loaded from a jsDelivr CDN (`@mediapipe/hands`).
- Browsers will only grant camera access on `localhost` or `https://`.
- All randomness in render is seeded (deterministic) to satisfy React 19's purity rules.
