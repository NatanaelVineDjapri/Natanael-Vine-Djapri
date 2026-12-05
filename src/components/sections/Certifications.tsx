"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import Container from "@/components/layout/Container";
import SectionHeading from "@/components/ui/SectionHeading";
import Reveal from "@/components/motion/Reveal";
import CoverPlaceholder from "@/components/ui/CoverPlaceholder";
import CertificateLightbox from "@/components/ui/CertificateLightbox";
import { groupCertifications } from "@/lib/certifications";
import type { Certification } from "@/types";

/** Arc tuning, in "card widths" away from the centre of the strip. */
const ARC_TILT_DEG = 4.5; // rotation per card step
const ARC_DROP_PX = 18; // vertical drop, grows with the square of the distance
const ARC_MAX_STEPS = 3; // beyond this, cards stop changing (keeps edges sane)

function CertificationThumb({
  certification,
  sizes,
}: {
  certification: Certification;
  sizes: string;
}) {
  return (
    <div className="border-line bg-ink-2 relative aspect-[4/3] w-full overflow-hidden border">
      {certification.image ? (
        <Image
          src={certification.image}
          alt={`Certificate: ${certification.title}`}
          fill
          sizes={sizes}
          draggable={false}
          className="object-contain"
        />
      ) : (
        <CoverPlaceholder />
      )}
    </div>
  );
}

function CardMeta({ certification }: { certification: Certification }) {
  return (
    <>
      <div className="mt-4 flex items-start justify-between gap-4">
        <span className="text-mute font-mono text-[0.625rem] tracking-[0.2em] uppercase">
          {certification.issuer}
        </span>
        <span className="text-mute shrink-0 font-mono text-[0.625rem] tracking-[0.2em]">
          {certification.year}
        </span>
      </div>
      <h3 className="font-display text-paper group-hover:text-mute-2 mt-2 line-clamp-2 text-lg leading-snug transition-colors duration-500">
        {certification.title}
      </h3>
    </>
  );
}

/**
 * Horizontal strip whose cards sit on a gentle arc: the one in the middle is
 * upright and full size, the ones towards either edge tilt outwards, drop a
 * little and fade. Native horizontal scrolling (trackpad, touch, shift+wheel)
 * plus mouse drag and arrow buttons; the arc is recomputed from each card's
 * live position, so it follows every kind of scroll.
 */
function ArcCarousel({
  items,
  onOpen,
}: {
  items: Certification[];
  onOpen: (id: string) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const drag = useRef({ active: false, startX: 0, startScroll: 0, moved: false });
  const centred = useRef(false);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);

  const layout = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const box = el.getBoundingClientRect();
    const centre = box.left + box.width / 2;

    for (const card of cards.current) {
      if (!card) continue;
      const rect = card.getBoundingClientRect();
      const raw = (rect.left + rect.width / 2 - centre) / rect.width;
      const d = Math.max(-ARC_MAX_STEPS, Math.min(ARC_MAX_STEPS, raw));
      const abs = Math.abs(d);
      card.style.transform = reduced
        ? ""
        : `translateY(${d * d * ARC_DROP_PX}px) rotate(${d * ARC_TILT_DEG}deg) scale(${1 - abs * 0.06})`;
      card.style.opacity = String(1 - Math.min(abs, 2.5) * 0.22);
      card.style.zIndex = String(100 - Math.round(abs * 10));
    }

    setAtStart(el.scrollLeft <= 4);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(layout);
    };
    // Open on the middle card, so the arc has cards on both sides from the start.
    const middle = cards.current[Math.floor(items.length / 2)];
    if (middle && !centred.current) {
      centred.current = true;
      el.scrollLeft = middle.offsetLeft - (el.clientWidth - middle.offsetWidth) / 2;
    }
    layout();
    el.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [layout, items]);

  const step = (direction: 1 | -1) => {
    const el = scroller.current;
    const card = cards.current[0];
    if (!el || !card) return;
    el.scrollBy({ left: direction * (card.offsetWidth + 24), behavior: "smooth" });
  };

  // Mouse drag-to-scroll. Touch and trackpads already scroll natively.
  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    const el = scroller.current;
    if (!el) return;
    drag.current = { active: true, startX: event.clientX, startScroll: el.scrollLeft, moved: false };
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const el = scroller.current;
    const state = drag.current;
    if (!el || !state.active) return;
    const dx = event.clientX - state.startX;
    if (!state.moved && Math.abs(dx) > 6) {
      state.moved = true;
      el.setPointerCapture(event.pointerId);
      el.style.scrollSnapType = "none";
      el.style.cursor = "grabbing";
    }
    if (state.moved) el.scrollLeft = state.startScroll - dx;
  };
  const endDrag = () => {
    const el = scroller.current;
    if (!el || !drag.current.active) return;
    drag.current.active = false;
    if (drag.current.moved) {
      el.style.cursor = "";
      // Restoring snap makes the browser settle on the nearest card.
      el.style.scrollSnapType = "";
    }
  };

  return (
    // `isolate` keeps the per-card z-index below inside this strip, so the
    // centre card can never stack above the fixed navbar.
    <div className="relative isolate">
      <div
        ref={scroller}
        role="region"
        aria-roledescription="carousel"
        aria-label="Certificates"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") step(1);
          if (event.key === "ArrowLeft") step(-1);
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={(event) => {
          // A drag that ends over a card must not also open it.
          if (drag.current.moved) {
            event.preventDefault();
            event.stopPropagation();
            drag.current.moved = false;
          }
        }}
        className="flex cursor-grab snap-x snap-mandatory gap-6 overflow-x-auto overscroll-x-contain pt-8 pb-28 outline-none select-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{
          paddingInline: "calc(50% - var(--cert-card) / 2)",
          ["--cert-card" as string]: "clamp(240px, 70vw, 340px)",
        }}
      >
        {items.map((certification, index) => (
          <div
            key={certification.id}
            ref={(node) => {
              cards.current[index] = node;
            }}
            className="shrink-0 snap-center will-change-transform"
            style={{ width: "var(--cert-card)", transformOrigin: "50% 100%" }}
          >
            <button
              type="button"
              onClick={() => onOpen(certification.id)}
              className="group block w-full text-left"
            >
              <CertificationThumb certification={certification} sizes="340px" />
              <CardMeta certification={certification} />
            </button>
          </div>
        ))}
      </div>

      {/* Soft fade at both edges so the strip dissolves instead of being cut */}
      <div className="from-ink pointer-events-none absolute inset-y-0 left-0 z-[200] w-16 bg-gradient-to-r to-transparent md:w-40" />
      <div className="from-ink pointer-events-none absolute inset-y-0 right-0 z-[200] w-16 bg-gradient-to-l to-transparent md:w-40" />

      <div className="absolute bottom-6 left-1/2 z-[201] flex -translate-x-1/2 items-center gap-3">
        {[
          { dir: -1 as const, label: "Previous certificate", disabled: atStart, path: "M14 5l-6 6 6 6" },
          { dir: 1 as const, label: "Next certificate", disabled: atEnd, path: "M8 5l6 6-6 6" },
        ].map((button) => (
          <button
            key={button.dir}
            type="button"
            aria-label={button.label}
            disabled={button.disabled}
            onClick={() => step(button.dir)}
            className="border-line text-paper hover:bg-paper hover:text-ink flex size-11 items-center justify-center rounded-full border transition-colors duration-300 disabled:pointer-events-none disabled:opacity-30"
          >
            <svg width="18" height="18" viewBox="0 0 22 22" fill="none" aria-hidden="true">
              <path d={button.path} stroke="currentColor" strokeWidth="1.3" />
            </svg>
          </button>
        ))}
      </div>
    </div>
  );
}

export default function Certifications({
  certifications,
}: {
  certifications: Certification[];
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const active = certifications.find((item) => item.id === openId) ?? null;
  const close = useCallback(() => setOpenId(null), []);

  // The strip follows the archive's order: grouped, then by sort order.
  const groups = groupCertifications(certifications);
  const ordered = groups.flatMap((group) => group.items);

  return (
    <section id="sertifikasi" className="border-line/60 border-t pt-28 pb-12 md:pt-40 md:pb-16">
      <Container>
        <SectionHeading
          index="05"
          label="Certifications"
          title="Certificates and awards."
          description="Courses, volunteer roles, and awards. Drag or use the arrows to browse, click one to see it in full."
        />

        <Reveal delay={0.1}>
          <div className="mt-14 flex items-center justify-between gap-6">
            <p className="eyebrow">
              {groups.map((group) => `${group.group} ${group.items.length}`).join("  /  ")}
            </p>
            <Link
              href="/certifications"
              className="bg-paper text-ink shrink-0 rounded-full px-5 py-2.5 font-mono text-[0.625rem] tracking-[0.2em] uppercase transition-transform duration-500 hover:scale-[1.04]"
            >
              All ({certifications.length})
            </Link>
          </div>
        </Reveal>
      </Container>

      <Reveal delay={0.15}>
        <div className="mt-16 md:mt-20">
          <ArcCarousel items={ordered} onOpen={setOpenId} />
        </div>
      </Reveal>

      <CertificateLightbox certification={active} onClose={close} />
    </section>
  );
}
