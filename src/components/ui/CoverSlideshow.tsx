"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import CoverPlaceholder from "./CoverPlaceholder";

/** How long each documentation photo stays before sliding to the next. */
const HOLD_MS = 2000;
const SLIDE_MS = 700;

/**
 * Project cover that, while a mouse pointer rests over it, slides through the
 * project's documentation photos: it moves off the cover immediately, then
 * holds each photo for two seconds before the next, and loops. Moving the
 * pointer away slides back to the cover.
 *
 * The extra photos are only mounted on the first hover, so the archive page
 * downloads nothing beyond the covers until someone actually asks for them.
 * Touch devices and reduced-motion users just get the static cover.
 */
export default function CoverSlideshow({
  cover,
  gallery,
  className,
}: {
  cover?: string;
  gallery?: string[];
  className?: string;
}) {
  const photos = [cover, ...(gallery ?? [])].filter(
    (src, index, all): src is string => Boolean(src) && all.indexOf(src) === index,
  );

  const [armed, setArmed] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [index, setIndex] = useState(0);
  // Off while snapping from the looped clone back to the first slide.
  const [animate, setAnimate] = useState(true);
  const interval = useRef<ReturnType<typeof setInterval> | null>(null);

  const count = photos.length;
  const canSlide = count > 1;
  // A copy of the first photo sits after the last one, so looping keeps
  // sliding forward instead of whipping back across the whole strip.
  const slides = armed && canSlide ? [...photos, photos[0]] : photos.slice(0, 1);

  useEffect(() => {
    if (!hovering || !canSlide) return;
    interval.current = setInterval(() => {
      setAnimate(true);
      setIndex((current) => Math.min(current + 1, count));
    }, HOLD_MS);
    return () => {
      if (interval.current) clearInterval(interval.current);
    };
  }, [hovering, canSlide, count]);

  const onEnter = (event: React.PointerEvent) => {
    if (event.pointerType !== "mouse" || !canSlide) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setArmed(true);
    setHovering(true);
    // Leave the cover straight away; the 2 s hold only applies between photos.
    setAnimate(true);
    setIndex(1);
  };

  const onLeave = () => {
    setHovering(false);
    setAnimate(true);
    setIndex(0);
  };

  const onTransitionEnd = (event: React.TransitionEvent) => {
    if (event.target !== event.currentTarget || index !== count) return;
    // Landed on the clone: jump (without animating) to the real first slide.
    setAnimate(false);
    setIndex(0);
  };

  const active = index % Math.max(count, 1);

  return (
    <div
      onPointerEnter={onEnter}
      onPointerLeave={onLeave}
      className={className}
    >
      {photos.length === 0 ? (
        <CoverPlaceholder />
      ) : (
        <div
          onTransitionEnd={onTransitionEnd}
          className="flex h-full w-full ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform"
          style={{
            transform: `translate3d(-${index * 100}%, 0, 0)`,
            transitionProperty: animate ? "transform" : "none",
            transitionDuration: `${SLIDE_MS}ms`,
          }}
        >
          {slides.map((src, position) => (
            <div key={`${position}-${src}`} className="relative h-full w-full shrink-0">
              <Image
                src={src}
                alt=""
                fill
                sizes="(min-width: 1024px) 45vw, 100vw"
                // The cover is art-directed for this frame, so it fills it.
                // Documentation photos come in all proportions: show them
                // whole rather than cutting off the edges.
                className={src === photos[0] ? "object-cover" : "object-contain"}
              />
            </div>
          ))}
        </div>
      )}

      {hovering && canSlide ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-1.5"
        >
          {photos.map((src, position) => (
            <span
              key={src}
              className={`h-[3px] rounded-full transition-all duration-500 ${
                position === active ? "bg-paper w-5" : "bg-paper/35 w-2"
              }`}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
