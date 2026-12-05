"use client";

import { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { Physics } from "@react-three/rapier";
import Band from "./Band";

/**
 * `active` is driven by whether the hero is on screen. Without it the physics
 * loop and WebGL redraw keep running at full rate for the whole page, which
 * shows up as scroll jank far below the hero.
 */
export default function LanyardScene({
  active = true,
  photoUrl,
  onReady,
}: {
  active?: boolean;
  photoUrl: string;
  onReady?: () => void;
}) {
  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      // No tone mapping: ACES (the default) flattens contrast and greys the
      // photo out. Colours on the badge should match the source image.
      flat
      // Fixed framing: the scene only renders on desktop, and the static poster
      // in Lanyard.tsx is measured against exactly this camera.
      camera={{ position: [0, 0, 15.5], fov: 25 }}
      gl={{ alpha: true, antialias: true }}
      dpr={[1, 1.5]}
      // pan-y keeps vertical page scrolling alive over the canvas on touch
      // devices while still letting the card be flung sideways.
      style={{ background: "transparent", touchAction: "pan-y" }}
    >
      <ambientLight intensity={Math.PI * 0.6} />
      <Suspense fallback={null}>
        <Physics interpolate gravity={[0, -40, 0]} timeStep={1 / 60}>
          <Band photoUrl={photoUrl} onReady={onReady} />
        </Physics>
      </Suspense>
      <Environment blur={0.75}>
        <Lightformer
          intensity={2}
          color="white"
          position={[0, -1, 5]}
          rotation={[0, 0, Math.PI / 3]}
          scale={[100, 0.1, 1]}
        />
        <Lightformer
          intensity={3}
          color="white"
          position={[-1, -1, 1]}
          rotation={[0, 0, Math.PI / 3]}
          scale={[100, 0.1, 1]}
        />
        <Lightformer
          intensity={3}
          color="white"
          position={[1, 1, 1]}
          rotation={[0, 0, Math.PI / 3]}
          scale={[100, 0.1, 1]}
        />
        <Lightformer
          intensity={10}
          color="white"
          position={[-10, 0, 14]}
          rotation={[0, Math.PI / 2, Math.PI / 3]}
          scale={[100, 10, 1]}
        />
      </Environment>
    </Canvas>
  );
}
