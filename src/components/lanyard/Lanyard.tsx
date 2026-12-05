"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/** Kept in sync with CARD_MODEL in Band.tsx and the loader in textures.ts. */
const CARD_MODEL_URL = "/assets/kartu.glb";
const CARD_BACK_URL = "/images/hxh.jpg";

/**
 * WebGL, physics and the GLB together are far too heavy to ship with the first
 * paint, and none of it can render on the server. The scene is code-split and
 * only mounted once the hero is actually on screen.
 */
const LanyardScene = dynamic(() => import("./LanyardScene"), { ssr: false });

/** Below this the badge is dropped entirely — see `Lanyard`. */
const DESKTOP = "(min-width: 1024px)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(DESKTOP);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * Static stand-in for the 3D badge, server-rendered so something is on screen
 * from the very first paint. The layers under public/assets/lanyard/ were
 * captured from the real scene at rest (the bodies start already hanging, see
 * Band.tsx) with this exact camera, in a 524 x 680 box centred like the canvas:
 *   overlay.png        strap, clip, hook and card rim, face cut out
 *   face-mask.png      the printable face (rounded corners, punch hole)
 *   face-multiply/screen.png  the scene's lighting on that face, so the photo
 *                      gets the same shading and clearcoat sheen:
 *                      result = photo * multiply + screen
 * Only the photo is live, so swapping it in the dashboard still just works.
 * If the camera, card model or rest pose change, re-capture these layers.
 */
const POSTER = "/assets/lanyard";

function Poster({ photoUrl }: { photoUrl: string }) {
  return (
    <div className="absolute top-0 left-1/2 h-[680px] w-[524px] -translate-x-1/2">
      <div
        className="absolute inset-0 isolate"
        style={{
          maskImage: `url(${POSTER}/face-mask.png)`,
          WebkitMaskImage: `url(${POSTER}/face-mask.png)`,
          maskSize: "100% 100%",
          WebkitMaskSize: "100% 100%",
        }}
      >
        {/* Card face as paintCardAtlas draws it: panel, frame, contain-fit photo */}
        <div className="absolute top-[184.5px] left-[125px] h-[381px] w-[274px] bg-gradient-to-br from-[#121216] via-[#0b0b0e] to-[#08080a]">
          <div className="absolute inset-[10px] border border-[rgba(236,233,228,0.16)]" />
          <Image src={photoUrl} alt="" fill unoptimized sizes="274px" className="object-contain" />
        </div>
        <Image src={`${POSTER}/face-multiply.png`} alt="" fill unoptimized className="mix-blend-multiply" />
        <Image src={`${POSTER}/face-screen.png`} alt="" fill unoptimized className="mix-blend-screen" />
      </div>
      <Image src={`${POSTER}/overlay.png`} alt="" fill unoptimized />
    </div>
  );
}

export default function Lanyard({ photoUrl }: { photoUrl: string }) {
  const ref = useRef<HTMLDivElement>(null);
  // Latched: once the scene has been paid for, keep it mounted.
  const [mounted, setMounted] = useState(false);
  // Live: drives the render loop, so the canvas costs nothing once scrolled past.
  const [onScreen, setOnScreen] = useState(false);
  const desktop = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(DESKTOP).matches,
    () => false,
  );

  // Flips once the badge has been painted and its shaders compiled; until then
  // the canvas stays transparent over the placeholder, so the setup hitch
  // (WASM init, shader compile, texture upload) is never seen as a stutter.
  const [ready, setReady] = useState(false);
  const handleReady = useCallback(() => setReady(true), []);

  // Start every download the scene needs right away, in parallel, instead of
  // one after another once the scene mounts: the JS chunk (three, Rapier),
  // the card model, and both images (same CORS mode the loader uses, so the
  // cached copy is reused).
  useEffect(() => {
    if (!desktop) return;
    void import("./LanyardScene");
    void fetch(CARD_MODEL_URL).catch(() => undefined);
    for (const src of [photoUrl, CARD_BACK_URL]) {
      const image = new window.Image();
      image.crossOrigin = "anonymous";
      image.src = src;
    }
  }, [desktop, photoUrl]);

  useEffect(() => {
    if (!desktop) return;
    const node = ref.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setOnScreen(entry.isIntersecting);
        if (entry.isIntersecting) setMounted(true);
      },
      { rootMargin: "200px" },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [desktop]);

  // Phones get nothing at all: the wrapper is display:none below lg (so no
  // reserved height), and the three.js/Rapier chunks are never requested,
  // since `desktop` stays false there. The poster is server-rendered on
  // purpose: it must not wait for hydration.
  return (
    <div ref={ref} className="relative hidden h-[680px] w-full lg:block" aria-hidden="true">
      <div
        className="transition-opacity duration-700 ease-out"
        style={{ opacity: ready ? 0 : 1 }}
      >
        <Poster photoUrl={photoUrl} />
      </div>
      {desktop && mounted ? (
        <div
          className="absolute inset-0 transition-opacity duration-700 ease-out"
          style={{ opacity: ready ? 1 : 0 }}
        >
          <LanyardScene active={onScreen} photoUrl={photoUrl} onReady={handleReady} />
        </div>
      ) : null}
    </div>
  );
}
