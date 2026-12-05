"use client";

import { useEffect, useRef } from "react";

/* ------------------------------------------------------------------ */
/* Tuning                                                              */
/* ------------------------------------------------------------------ */

/** Max distance (px) at which two stars of the same layer get a line. */
const LINK_DISTANCE = 130;
/** Max distance (px) at which the cursor pulls lines to nearby stars. */
const CURSOR_DISTANCE = 180;
/** How many light pulses travel the constellation at once. */
const PULSE_COUNT = 4;
/** Pulse speed in px per frame. */
const PULSE_SPEED = 1.6;
/** How many stars a pulse visits before fading out and respawning. */
const PULSE_HOPS = 7;

/**
 * Depth layers, far to near. `parallax` is how much of the page scroll the
 * layer follows (0 = fixed to the screen, 1 = scrolls with the page).
 */
const LAYERS = [
  { share: 0.45, parallax: 0.06, size: 0.7, alpha: 0.5 },
  { share: 0.35, parallax: 0.16, size: 1, alpha: 0.75 },
  { share: 0.2, parallax: 0.32, size: 1.4, alpha: 1 },
] as const;

/**
 * Sections where the stars dim so body text stays easy to read (by id).
 * Hero (#beranda) and Contact (#kontak) keep the full sky.
 */
const DIM_SECTIONS = ["tentang", "karya", "perjalanan", "keahlian", "sertifikasi"];
/** Star brightness inside a dimmed section, 0..1. */
const DIM_LEVEL = 0.4;

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

type Star = {
  /** Position in the star's own layer space (before scroll parallax). */
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  twinkle: number;
  layer: number;
};

/** A spark of light that hops along the lines from star to star. */
type Pulse = {
  from: number;
  to: number;
  /** 0..1 progress along the current line. */
  t: number;
  hopsLeft: number;
  /** Stars already visited, so it does not bounce back and forth. */
  visited: number[];
};

/** A streak that flies across the screen now and then. */
type Meteor = { x: number; y: number; vx: number; vy: number; life: number };

/**
 * Fixed starfield behind the whole site.
 * - Three depth layers that slide at different speeds as the page scrolls.
 * - Nearby stars in a layer are joined by faint lines, like a constellation.
 * - Sparks of light hop along those lines; a meteor streaks past now and then.
 * - The sky dims behind text-heavy sections and pauses when the tab is hidden.
 * - The cursor links to the stars around it.
 */
export default function Starfield() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mouse = { x: -9999, y: -9999 };

    let width = 0;
    let height = 0;
    /** Extra room above and below the screen so wrapping stars pop in off-screen. */
    const pad = LINK_DISTANCE;
    let stars: Star[] = [];
    /** Each star's on-screen position this frame. */
    let px: number[] = [];
    let py: number[] = [];
    let pulses: Pulse[] = [];
    let meteor: Meteor | null = null;
    let frame = 0;
    let running = false;

    let nextMeteorAt = performance.now() + 2500;

    let brightness = 1;
    let dimEls: HTMLElement[] = [];

    /* ---------------- setup ---------------- */

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      // Mobile browsers resize the viewport as the address bar slides in and
      // out while scrolling. Only resize the canvas then, so the sky does not
      // get rebuilt on every scroll.
      const minorChange =
        stars.length > 0 &&
        window.innerWidth === width &&
        Math.abs(window.innerHeight - height) < 160;
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (minorChange) return;

      // Density scales with screen area, capped so the O(n²) line pass stays cheap.
      const count = Math.min(150, Math.round((width * height) / 10000));
      stars = [];
      LAYERS.forEach((layer, li) => {
        const n = Math.round(count * layer.share);
        for (let i = 0; i < n; i++) {
          stars.push({
            x: Math.random() * width,
            y: Math.random() * (height + pad * 2),
            vx: (Math.random() - 0.5) * 0.25,
            vy: (Math.random() - 0.5) * 0.25,
            r: (Math.random() * 1.1 + 0.3) * layer.size,
            twinkle: Math.random() * Math.PI * 2,
            layer: li,
          });
        }
      });
      px = new Array(stars.length).fill(0);
      py = new Array(stars.length).fill(0);

      dimEls = DIM_SECTIONS.map((id) => document.getElementById(id)).filter(
        (el): el is HTMLElement => el !== null,
      );

      computePositions();
      pulses = Array.from({ length: PULSE_COUNT }, () => spawnPulse()).filter(
        (p): p is Pulse => p !== null,
      );
    };

    /* ---------------- positions ---------------- */

    const computePositions = () => {
      const scroll = reduced ? 0 : window.scrollY;
      const span = height + pad * 2;
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const y = s.y - scroll * LAYERS[s.layer].parallax;
        px[i] = s.x;
        py[i] = (((y % span) + span) % span) - pad;
      }
    };

    const dist = (i: number, j: number) => Math.hypot(px[i] - px[j], py[i] - py[j]);
    const linkable = (i: number, j: number) => stars[i].layer === stars[j].layer;

    /* ---------------- pulses ---------------- */

    /** A random linkable neighbour of star i, skipping visited ones. */
    const pickNeighbour = (i: number, visited: number[]) => {
      const options: number[] = [];
      for (let j = 0; j < stars.length; j++) {
        if (j !== i && !visited.includes(j) && linkable(i, j) && dist(i, j) < LINK_DISTANCE) {
          options.push(j);
        }
      }
      return options.length ? options[Math.floor(Math.random() * options.length)] : -1;
    };

    const spawnPulse = (): Pulse | null => {
      for (let tries = 0; tries < 20; tries++) {
        const from = Math.floor(Math.random() * stars.length);
        if (py[from] < 0 || py[from] > height) continue;
        const to = pickNeighbour(from, [from]);
        if (to !== -1) return { from, to, t: 0, hopsLeft: PULSE_HOPS, visited: [from, to] };
      }
      return null;
    };

    const stepPulses = () => {
      pulses = pulses.map((p) => {
        const len = dist(p.from, p.to);
        // A line that drifted or scrolled too far apart breaks the chain.
        if (len > LINK_DISTANCE * 1.4) return spawnPulse() ?? p;
        p.t += PULSE_SPEED / Math.max(len, 1);
        if (p.t < 1) return p;

        const next = p.hopsLeft > 0 ? pickNeighbour(p.to, p.visited) : -1;
        if (next === -1) return spawnPulse() ?? p;
        p.visited.push(next);
        return { from: p.to, to: next, t: 0, hopsLeft: p.hopsLeft - 1, visited: p.visited };
      });
    };

    const drawPulses = () => {
      for (const p of pulses) {
        const ax = px[p.from];
        const ay = py[p.from];
        const x = ax + (px[p.to] - ax) * p.t;
        const y = ay + (py[p.to] - ay) * p.t;

        // The line it is travelling lights up behind it.
        const grad = ctx.createLinearGradient(ax, ay, x, y);
        grad.addColorStop(0, "rgba(236, 233, 228, 0)");
        grad.addColorStop(1, `rgba(236, 233, 228, ${0.7 * brightness})`);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(x, y);
        ctx.stroke();

        // The spark itself, with a soft glow.
        const glow = ctx.createRadialGradient(x, y, 0, x, y, 8);
        glow.addColorStop(0, `rgba(255, 255, 255, ${0.9 * brightness})`);
        glow.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, 8, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    /* ---------------- meteor ---------------- */

    const stepAndDrawMeteor = (time: number) => {
      if (!meteor && time > nextMeteorAt) {
        // Enters from the top or left edge, heading down-right.
        const fromTop = Math.random() < 0.5;
        const speed = 9 + Math.random() * 5;
        const angle = Math.PI / 5 + Math.random() * 0.3;
        meteor = {
          x: fromTop ? Math.random() * width * 0.8 : -20,
          y: fromTop ? -20 : Math.random() * height * 0.5,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 1,
        };
      }
      if (!meteor) return;

      meteor.x += meteor.vx;
      meteor.y += meteor.vy;
      meteor.life -= 0.012;
      const tailX = meteor.x - meteor.vx * 12;
      const tailY = meteor.y - meteor.vy * 12;
      const grad = ctx.createLinearGradient(tailX, tailY, meteor.x, meteor.y);
      grad.addColorStop(0, "rgba(236, 233, 228, 0)");
      grad.addColorStop(1, `rgba(255, 255, 255, ${Math.max(meteor.life, 0) * 0.85 * brightness})`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(meteor.x, meteor.y);
      ctx.stroke();

      if (meteor.life <= 0 || meteor.x > width + 200 || meteor.y > height + 200) {
        meteor = null;
        nextMeteorAt = time + 4000 + Math.random() * 6000;
      }
    };

    /* ---------------- section dimming ---------------- */

    const stepBrightness = () => {
      // Dim when a text-heavy section covers the middle of the screen.
      const mid = height / 2;
      const dimmed = dimEls.some((el) => {
        const r = el.getBoundingClientRect();
        return r.top < mid && r.bottom > mid;
      });
      const target = dimmed ? DIM_LEVEL : 1;
      brightness += (target - brightness) * (reduced ? 1 : 0.04);
    };

    /* ---------------- frame ---------------- */

    const draw = (time: number) => {
      if (!reduced) {
        for (const s of stars) {
          s.x += s.vx;
          s.y += s.vy;
          if (s.x < 0) s.x += width;
          if (s.x > width) s.x -= width;
        }
      }
      stepBrightness();
      computePositions();

      ctx.clearRect(0, 0, width, height);

      // Constellation lines between nearby stars of the same layer.
      ctx.lineWidth = 0.6;
      for (let i = 0; i < stars.length; i++) {
        const layerAlpha = LAYERS[stars[i].layer].alpha;
        for (let j = i + 1; j < stars.length; j++) {
          if (!linkable(i, j)) continue;
          const d = dist(i, j);
          if (d < LINK_DISTANCE) {
            const a = (1 - d / LINK_DISTANCE) * 0.16 * layerAlpha * brightness;
            ctx.strokeStyle = `rgba(236, 233, 228, ${a})`;
            ctx.beginPath();
            ctx.moveTo(px[i], py[i]);
            ctx.lineTo(px[j], py[j]);
            ctx.stroke();
          }
        }

        // Lines from the cursor to the stars around it.
        const md = Math.hypot(px[i] - mouse.x, py[i] - mouse.y);
        if (md < CURSOR_DISTANCE) {
          ctx.strokeStyle = `rgba(236, 233, 228, ${(1 - md / CURSOR_DISTANCE) * 0.35 * brightness})`;
          ctx.beginPath();
          ctx.moveTo(px[i], py[i]);
          ctx.lineTo(mouse.x, mouse.y);
          ctx.stroke();
        }
      }

      if (!reduced) {
        stepPulses();
        drawPulses();
        stepAndDrawMeteor(time);
      }

      // Stars on top of the lines, with a gentle twinkle.
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        if (py[i] < -5 || py[i] > height + 5) continue;
        const twinkle = reduced ? 0.7 : 0.45 + 0.4 * Math.sin(time * 0.0015 + s.twinkle);
        ctx.fillStyle = `rgba(236, 233, 228, ${twinkle * LAYERS[s.layer].alpha * brightness})`;
        ctx.beginPath();
        ctx.arc(px[i], py[i], s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (running) frame = requestAnimationFrame(draw);
    };

    /* ---------------- run / pause ---------------- */

    let pausedAt = 0;
    const start = () => {
      if (running || reduced) return;
      // Push every timer forward by the time spent hidden, so nothing jumps.
      if (pausedAt) {
        const gap = performance.now() - pausedAt;
        nextMeteorAt += gap;
        pausedAt = 0;
      }
      running = true;
      frame = requestAnimationFrame(draw);
    };
    const stop = () => {
      if (!running) return;
      running = false;
      pausedAt = performance.now();
      cancelAnimationFrame(frame);
    };
    const onVisibility = () => (document.hidden ? stop() : start());

    /** In reduced-motion mode nothing loops, so redraw on demand. */
    const redrawStatic = () => {
      if (reduced) draw(0);
    };

    const onMove = (e: PointerEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      redrawStatic();
    };
    const onLeave = () => {
      mouse.x = -9999;
      mouse.y = -9999;
      redrawStatic();
    };
    const onResize = () => {
      resize();
      redrawStatic();
    };

    resize();
    if (reduced) draw(0);
    else if (!document.hidden) start();

    window.addEventListener("resize", onResize);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("scroll", redrawStatic, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stop();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("scroll", redrawStatic);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10"
    />
  );
}
