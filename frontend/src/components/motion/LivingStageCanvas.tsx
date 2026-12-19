"use client";

import React, { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";

export type StageAuraVariant = "mainboard" | "sme" | "blocked";

interface LivingStageCanvasProps {
  variant: StageAuraVariant;
  theme: "obsidian" | "light";
}

interface RGB {
  r: number;
  g: number;
  b: number;
  a: number;
}

declare global {
  interface Window {
    __verideskCanvasTicks?: number;
  }
}

const TARGET_PALETTES: Record<StageAuraVariant, [RGB, RGB, RGB]> = {
  mainboard: [
    { r: 201, g: 154, b: 91, a: 0.155 }, // Burnished Brass
    { r: 71, g: 95, b: 138, a: 0.14 }, // Deep Slate
    { r: 164, g: 128, b: 84, a: 0.115 }, // Warm Brass undertone
  ],
  sme: [
    { r: 63, g: 158, b: 114, a: 0.155 }, // Sage Emerald
    { r: 56, g: 110, b: 128, a: 0.14 }, // Deep Slate Teal
    { r: 74, g: 148, b: 116, a: 0.115 }, // Quiet Sage undertone
  ],
  blocked: [
    { r: 217, g: 75, b: 87, a: 0.17 }, // Surgical Vermilion
    { r: 92, g: 62, b: 74, a: 0.125 }, // Cool Vermilion-Slate
    { r: 175, g: 70, b: 82, a: 0.115 }, // Muted Alert undertone
  ],
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * 60fps HTML5 atmospheric stage:
 * - Layer A: 3 drifting Lissajous radial plumes with live RGB lerp across deal / HARD_BLOCK states.
 * - Layer B: Cursor-reactive architectural crosshair matrix (72px grid, 240px highlight radius).
 */
export function LivingStageCanvas({ variant, theme }: LivingStageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const variantRef = useRef<StageAuraVariant>(variant);
  const themeRef = useRef<"obsidian" | "light">(theme);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    variantRef.current = variant;
  }, [variant]);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    if (typeof window !== "undefined") {
      window.__verideskCanvasTicks = window.__verideskCanvasTicks ?? 0;
    }

    const currentColors: [RGB, RGB, RGB] = [
      { ...TARGET_PALETTES[variantRef.current][0] },
      { ...TARGET_PALETTES[variantRef.current][1] },
      { ...TARGET_PALETTES[variantRef.current][2] },
    ];

    const currentCrosshairRgb = {
      r: variantRef.current === "blocked" ? 217 : 201,
      g: variantRef.current === "blocked" ? 75 : 154,
      b: variantRef.current === "blocked" ? 87 : 91,
    };

    const pointerTarget = { x: -1200, y: -1200, active: false };
    const pointerSmooth = { x: -1200, y: -1200 };

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let running = false;
    let startMs = performance.now();

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (nowMs: number) => {
      const elapsedSec = (nowMs - startMs) * 0.001;
      const activeVariant = variantRef.current;
      const isLight = themeRef.current === "light";
      const targets = TARGET_PALETTES[activeVariant];

      // Smooth RGB + alpha lerp (0.04/frame) so HARD_BLOCK flashes in and cools out visibly
      for (let i = 0; i < 3; i++) {
        currentColors[i].r = lerp(currentColors[i].r, targets[i].r, 0.04);
        currentColors[i].g = lerp(currentColors[i].g, targets[i].g, 0.04);
        currentColors[i].b = lerp(currentColors[i].b, targets[i].b, 0.04);
        currentColors[i].a = lerp(currentColors[i].a, targets[i].a, 0.04);
      }

      const targetCrossR = activeVariant === "blocked" ? 217 : 201;
      const targetCrossG = activeVariant === "blocked" ? 75 : 154;
      const targetCrossB = activeVariant === "blocked" ? 87 : 91;
      currentCrosshairRgb.r = lerp(currentCrosshairRgb.r, targetCrossR, 0.06);
      currentCrosshairRgb.g = lerp(currentCrosshairRgb.g, targetCrossG, 0.06);
      currentCrosshairRgb.b = lerp(currentCrosshairRgb.b, targetCrossB, 0.06);

      // Smooth mouse follow
      pointerSmooth.x = lerp(pointerSmooth.x, pointerTarget.x, 0.12);
      pointerSmooth.y = lerp(pointerSmooth.y, pointerTarget.y, 0.12);

      ctx.clearRect(0, 0, width, height);

      // Layer A — Slow Architectural Light Field (3 Lissajous radial plumes)
      const lightScale = isLight ? 0.36 : 1.0;
      const plumes = [
        {
          // Top-left hero plume (shifts Brass <-> Sage <-> Vermilion)
          cx: width * (0.2 + 0.11 * Math.sin(elapsedSec * 0.23)),
          cy: height * (0.2 + 0.09 * Math.cos(elapsedSec * 0.19)),
          radius: 580,
          color: currentColors[0],
        },
        {
          // Bottom-right counterweight plume
          cx: width * (0.8 + 0.1 * Math.cos(elapsedSec * 0.17 + 1.4)),
          cy: height * (0.76 + 0.11 * Math.sin(elapsedSec * 0.21 + 0.7)),
          radius: 620,
          color: currentColors[1],
        },
        {
          // Mid-upper drifting accent plume
          cx: width * (0.58 + 0.14 * Math.sin(elapsedSec * 0.29 + 2.6)),
          cy: height * (0.28 + 0.12 * Math.cos(elapsedSec * 0.25 + 1.1)),
          radius: 460,
          color: currentColors[2],
        },
      ];

      for (const p of plumes) {
        const grad = ctx.createRadialGradient(p.cx, p.cy, 0, p.cx, p.cy, p.radius);
        const r = Math.round(p.color.r);
        const g = Math.round(p.color.g);
        const b = Math.round(p.color.b);
        const alpha = p.color.a * lightScale;
        grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(4)})`);
        grad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${(alpha * 0.42).toFixed(4)})`);
        grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.cx, p.cy, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Layer B — Sparse Architectural Crosshair Matrix (72px spacing, 5px `+`)
      const spacing = 72;
      const half = 2.5;
      const radius = 240;
      const baseAlpha = isLight ? 0.055 : 0.045;
      const baseColor = isLight ? "20, 22, 27" : "242, 240, 234";
      const cr = Math.round(currentCrosshairRgb.r);
      const cg = Math.round(currentCrosshairRgb.g);
      const cb = Math.round(currentCrosshairRgb.b);

      const cols = Math.ceil(width / spacing) + 1;
      const rows = Math.ceil(height / spacing) + 1;
      const offsetX = (width % spacing) * 0.5;
      const offsetY = (height % spacing) * 0.5;

      // Subtle hairline links connecting illuminated nodes inside pointer radius
      if (pointerTarget.active && !isLight) {
        ctx.lineWidth = 0.5;
        for (let rIdx = 0; rIdx < rows; rIdx++) {
          const y = offsetY + rIdx * spacing;
          for (let cIdx = 0; cIdx < cols; cIdx++) {
            const x = offsetX + cIdx * spacing;
            const d = Math.hypot(x - pointerSmooth.x, y - pointerSmooth.y);
            if (d > radius) continue;
            const falloff = 1 - d / radius;

            // Connect right neighbor
            if (cIdx + 1 < cols) {
              const nx = x + spacing;
              const nd = Math.hypot(nx - pointerSmooth.x, y - pointerSmooth.y);
              if (nd < radius) {
                const nf = Math.min(falloff, 1 - nd / radius);
                const lineAlpha = Math.pow(nf, 1.35) * 0.16;
                if (lineAlpha > 0.008) {
                  ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${lineAlpha.toFixed(4)})`;
                  ctx.beginPath();
                  ctx.moveTo(x, y);
                  ctx.lineTo(nx, y);
                  ctx.stroke();
                }
              }
            }

            // Connect bottom neighbor
            if (rIdx + 1 < rows) {
              const ny = y + spacing;
              const nd = Math.hypot(x - pointerSmooth.x, ny - pointerSmooth.y);
              if (nd < radius) {
                const nf = Math.min(falloff, 1 - nd / radius);
                const lineAlpha = Math.pow(nf, 1.35) * 0.16;
                if (lineAlpha > 0.008) {
                  ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${lineAlpha.toFixed(4)})`;
                  ctx.beginPath();
                  ctx.moveTo(x, y);
                  ctx.lineTo(x, ny);
                  ctx.stroke();
                }
              }
            }
          }
        }
      }

      // Draw `+` crosshairs
      ctx.lineWidth = 1;
      for (let rIdx = 0; rIdx < rows; rIdx++) {
        const y = offsetY + rIdx * spacing;
        for (let cIdx = 0; cIdx < cols; cIdx++) {
          const x = offsetX + cIdx * spacing;
          let glow = 0;
          if (pointerTarget.active) {
            const d = Math.hypot(x - pointerSmooth.x, y - pointerSmooth.y);
            if (d < radius) {
              glow = Math.pow(1 - d / radius, 1.25);
            }
          }

          if (glow > 0.02) {
            const a = baseAlpha + glow * (isLight ? 0.18 : 0.235);
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${Math.min(0.28, a).toFixed(4)})`;
          } else {
            ctx.strokeStyle = `rgba(${baseColor}, ${baseAlpha})`;
          }

          ctx.beginPath();
          ctx.moveTo(x - half, y);
          ctx.lineTo(x + half, y);
          ctx.moveTo(x, y - half);
          ctx.lineTo(x, y + half);
          ctx.stroke();
        }
      }

      window.__verideskCanvasTicks = (window.__verideskCanvasTicks ?? 0) + 1;
    };

    const tick = (now: number) => {
      if (!running) return;
      drawFrame(now);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (running || document.hidden || prefersReduced) return;
      running = true;
      startMs = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      running = false;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      pointerTarget.x = e.clientX;
      pointerTarget.y = e.clientY;
      if (!pointerTarget.active) {
        pointerSmooth.x = e.clientX;
        pointerSmooth.y = e.clientY;
        pointerTarget.active = true;
      }
    };

    const onPointerLeave = () => {
      pointerTarget.active = false;
    };

    resize();
    drawFrame(performance.now());

    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    if (!prefersReduced) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      document.addEventListener("pointerleave", onPointerLeave);
      startLoop();
    }

    return () => {
      stopLoop();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [prefersReduced]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-canvas-active="true"
      data-canvas-variant={variant}
      className="pointer-events-none fixed inset-0 -z-10"
    />
  );
}
