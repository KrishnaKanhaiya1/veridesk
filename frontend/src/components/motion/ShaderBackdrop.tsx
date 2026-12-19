"use client";

import React, { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";

export type ShaderVariant = "mainboard" | "sme" | "blocked";

interface ShaderBackdropProps {
  variant: ShaderVariant;
  theme: "obsidian" | "light";
}

declare global {
  interface Window {
    __verideskShaderFrames?: number;
  }
}

type Vec3 = [number, number, number];

interface PaletteSpec {
  base: Vec3;
  colorA: Vec3;
  colorB: Vec3;
  colorC: Vec3;
  intensity: number;
}

function hex(h: string): Vec3 {
  const n = parseInt(h.replace("#", ""), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const DARK_PALETTES: Record<ShaderVariant, PaletteSpec> = {
  mainboard: {
    base: hex("#030610"),
    colorA: hex("#1D4ED8"), // Deep Midnight Sapphire
    colorB: hex("#6D28D9"), // Imperial Plum
    colorC: hex("#D97706"), // Burnished Gold crest
    intensity: 1.0,
  },
  sme: {
    base: hex("#030A09"),
    colorA: hex("#047857"), // Deep Forest Emerald
    colorB: hex("#0D9488"), // Luminous Teal
    colorC: hex("#34D399"), // Ice Mint crest
    intensity: 1.0,
  },
  blocked: {
    base: hex("#0B0306"),
    colorA: hex("#DC2626"), // Molten Crimson
    colorB: hex("#881337"), // Deep Ruby
    colorC: hex("#F59E0B"), // Ember Amber crest
    intensity: 1.12,
  },
};

const LIGHT_PALETTES: Record<ShaderVariant, PaletteSpec> = {
  mainboard: {
    base: hex("#F1F5F9"),
    colorA: hex("#C7D2FE"), // Alabaster Indigo mist
    colorB: hex("#E0E7FF"), // Periwinkle mist
    colorC: hex("#FEF3C7"), // Warm champagne crest
    intensity: 0.72,
  },
  sme: {
    base: hex("#F0F7F4"),
    colorA: hex("#A7F3D0"),
    colorB: hex("#CCFBF1"),
    colorC: hex("#FEF3C7"),
    intensity: 0.65,
  },
  blocked: {
    base: hex("#F8F1F2"),
    colorA: hex("#FECDD3"),
    colorB: hex("#FFE4E6"),
    colorC: hex("#FDE68A"),
    intensity: 0.72,
  },
};

const VERT_SRC = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision mediump float;
uniform vec2 u_resolution;
uniform vec2 u_mouse;
uniform float u_time;
uniform vec3 u_base;
uniform vec3 u_colorA;
uniform vec3 u_colorB;
uniform vec3 u_colorC;
uniform float u_intensity;
uniform float u_isLight;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    value += amp * noise(p);
    p = rot * p * 2.05;
    amp *= 0.5;
  }
  return value;
}

void main() {
  vec2 uv = gl_FragCoord.xy / max(u_resolution.xy, vec2(1.0));
  vec2 aspect = vec2(u_resolution.x / max(u_resolution.y, 1.0), 1.0);
  vec2 p = (uv - 0.5) * aspect * 2.05 + (u_mouse - 0.5) * 0.14;
  float t = u_time;

  vec2 q = vec2(
    fbm(p + 0.15 * t),
    fbm(p + vec2(5.2, 1.3) - 0.12 * t)
  );
  vec2 r = vec2(
    fbm(p + 3.2 * q + vec2(1.7, 9.2) + 0.10 * t),
    fbm(p + 3.2 * q + vec2(8.3, 2.8) - 0.08 * t)
  );
  float f = fbm(p + 2.8 * r);

  float ribbonA = smoothstep(0.18, 0.82, f);
  float ribbonB = smoothstep(0.28, 0.92, clamp(length(q) * 0.88, 0.0, 1.0));
  float ridge = smoothstep(0.45, 0.90, clamp(abs(r.x - r.y) * 1.45, 0.0, 1.0));
  float crest = pow(clamp(f, 0.0, 1.0), 2.2);

  // Subtle flowing diagonal light band
  float sweep = 0.5 + 0.5 * sin((uv.x * 1.8 - uv.y * 1.2) * 3.14159 + f * 3.4 - t * 0.45);
  float silkGlow = pow(clamp(sweep, 0.0, 1.0), 3.0);

  vec3 col = u_base;
  if (u_isLight < 0.5) {
    col = mix(col, u_colorA, ribbonA * 0.62 * u_intensity);
    col = mix(col, u_colorB, ribbonB * 0.48 * u_intensity);
    col += u_colorA * ridge * 0.18 * u_intensity;
    col += u_colorC * (crest * 0.34 + silkGlow * 0.16) * u_intensity;
    // Gentle atmospheric vignette keeps edges moody without hiding silk waves
    float vig = smoothstep(1.38, 0.25, length((uv - 0.5) * vec2(1.15, 1.05)));
    col *= mix(0.68, 1.08, vig);
  } else {
    col = mix(col, u_colorA, ribbonA * 0.48 * u_intensity);
    col = mix(col, u_colorB, ribbonB * 0.44 * u_intensity);
    col = mix(col, u_colorC, (crest * 0.36 + silkGlow * 0.2) * u_intensity);
  }

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

function lerpVec3(cur: Vec3, target: Vec3, t: number) {
  cur[0] += (target[0] - cur[0]) * t;
  cur[1] += (target[1] - cur[1]) * t;
  cur[2] += (target[2] - cur[2]) * t;
}

/**
 * 60fps WebGL1 3-octave domain-warped FBM liquid-silk backdrop.
 * Smoothly morphs uniforms across Mainboard (Sapphire/Plum/Gold), SME (Emerald/Teal),
 * and HARD_BLOCK / Breach (Molten Crimson/Ruby/Amber), with 2D radial fallback.
 */
export function ShaderBackdrop({ variant, theme }: ShaderBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const variantRef = useRef<ShaderVariant>(variant);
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

    window.__verideskShaderFrames = window.__verideskShaderFrames ?? 0;

    const initialPal =
      themeRef.current === "light"
        ? LIGHT_PALETTES[variantRef.current]
        : DARK_PALETTES[variantRef.current];

    const curBase: Vec3 = [...initialPal.base];
    const curA: Vec3 = [...initialPal.colorA];
    const curB: Vec3 = [...initialPal.colorB];
    const curC: Vec3 = [...initialPal.colorC];
    let curIntensity = initialPal.intensity;
    let curIsLight = themeRef.current === "light" ? 1 : 0;

    const mouseTarget = { x: 0.5, y: 0.5 };
    const mouseSmooth = { x: 0.5, y: 0.5 };

    const gl =
      (canvas.getContext("webgl", {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: true,
      }) as WebGLRenderingContext | null) ||
      (canvas.getContext("experimental-webgl", {
        alpha: false,
        preserveDrawingBuffer: true,
      }) as WebGLRenderingContext | null);

    let rafId = 0;
    let running = false;
    let width = 1;
    let height = 1;
    const startTime = performance.now();

    const resize = () => {
      let maxDpr = 1.25;
      if (gl && !gl.isContextLost()) {
        try {
          const r = String(gl.getParameter(gl.RENDERER) || "").toLowerCase();
          if (r.includes("swiftshader") || r.includes("software") || r.includes("llvmpipe")) {
            maxDpr = 0.75;
          }
        } catch {}
      }
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      if (gl && !gl.isContextLost()) {
        gl.viewport(0, 0, canvas.width, canvas.height);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      mouseTarget.x = e.clientX / Math.max(1, window.innerWidth);
      mouseTarget.y = 1 - e.clientY / Math.max(1, window.innerHeight);
    };

    const toCss = (c: Vec3, a: number) =>
      `rgba(${Math.round(c[0] * 255)}, ${Math.round(c[1] * 255)}, ${Math.round(c[2] * 255)}, ${a.toFixed(3)})`;

    let contextLost = false;

    if (gl) {
      const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
      const prog = gl.createProgram();
      if (vs && fs && prog) {
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
          gl.useProgram(prog);
          const buf = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, buf);
          gl.bufferData(
            gl.ARRAY_BUFFER,
            new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
            gl.STATIC_DRAW
          );
          const aPos = gl.getAttribLocation(prog, "a_pos");
          gl.enableVertexAttribArray(aPos);
          gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

          const uRes = gl.getUniformLocation(prog, "u_resolution");
          const uMouse = gl.getUniformLocation(prog, "u_mouse");
          const uTime = gl.getUniformLocation(prog, "u_time");
          const uBase = gl.getUniformLocation(prog, "u_base");
          const uColA = gl.getUniformLocation(prog, "u_colorA");
          const uColB = gl.getUniformLocation(prog, "u_colorB");
          const uColC = gl.getUniformLocation(prog, "u_colorC");
          const uInt = gl.getUniformLocation(prog, "u_intensity");
          const uLight = gl.getUniformLocation(prog, "u_isLight");

          canvas.dataset.shaderReady = "true";
          canvas.dataset.shaderMode = "webgl";

          let lastIsLight = themeRef.current === "light";

          const drawGL = (nowMs: number) => {
            if (contextLost || gl.isContextLost()) return;
            const nowIsLight = themeRef.current === "light";
            const targetPal = nowIsLight
              ? LIGHT_PALETTES[variantRef.current]
              : DARK_PALETTES[variantRef.current];

            // Snap palette immediately on theme polarity switch (no murky grey mid-lerp!)
            if (nowIsLight !== lastIsLight) {
              lastIsLight = nowIsLight;
              curBase[0] = targetPal.base[0];
              curBase[1] = targetPal.base[1];
              curBase[2] = targetPal.base[2];
              curA[0] = targetPal.colorA[0];
              curA[1] = targetPal.colorA[1];
              curA[2] = targetPal.colorA[2];
              curB[0] = targetPal.colorB[0];
              curB[1] = targetPal.colorB[1];
              curB[2] = targetPal.colorB[2];
              curC[0] = targetPal.colorC[0];
              curC[1] = targetPal.colorC[1];
              curC[2] = targetPal.colorC[2];
              curIntensity = targetPal.intensity;
              curIsLight = nowIsLight ? 1 : 0;
            } else {
              lerpVec3(curBase, targetPal.base, 0.045);
              lerpVec3(curA, targetPal.colorA, 0.045);
              lerpVec3(curB, targetPal.colorB, 0.045);
              lerpVec3(curC, targetPal.colorC, 0.045);
              curIntensity += (targetPal.intensity - curIntensity) * 0.045;
              curIsLight += ((nowIsLight ? 1 : 0) - curIsLight) * 0.15;
            }

            mouseSmooth.x += (mouseTarget.x - mouseSmooth.x) * 0.08;
            mouseSmooth.y += (mouseTarget.y - mouseSmooth.y) * 0.08;

            const t = (nowMs - startTime) * 0.001;
            gl.uniform2f(uRes, canvas.width, canvas.height);
            gl.uniform2f(uMouse, mouseSmooth.x, mouseSmooth.y);
            gl.uniform1f(uTime, prefersReduced ? 1.2 : t);
            gl.uniform3f(uBase, curBase[0], curBase[1], curBase[2]);
            gl.uniform3f(uColA, curA[0], curA[1], curA[2]);
            gl.uniform3f(uColB, curB[0], curB[1], curB[2]);
            gl.uniform3f(uColC, curC[0], curC[1], curC[2]);
            gl.uniform1f(uInt, curIntensity);
            gl.uniform1f(uLight, curIsLight);
            gl.drawArrays(gl.TRIANGLES, 0, 6);

            window.__verideskShaderFrames = (window.__verideskShaderFrames ?? 0) + 1;
          };

          const loop = (now: number) => {
            if (!running) return;
            drawGL(now);
            rafId = window.requestAnimationFrame(loop);
          };

          const start = () => {
            if (running || document.hidden || prefersReduced || contextLost) return;
            running = true;
            rafId = window.requestAnimationFrame(loop);
          };
          const stop = () => {
            running = false;
            if (rafId) {
              window.cancelAnimationFrame(rafId);
              rafId = 0;
            }
          };
          const onVis = () => (document.hidden ? stop() : start());
          const onContextLost = (e: Event) => {
            e.preventDefault();
            contextLost = true;
            canvas.dataset.shaderMode = "css-silk-fallback";
            canvas.style.opacity = "0";
            stop();
          };
          const onContextRestored = () => {
            contextLost = false;
            canvas.dataset.shaderMode = "webgl";
            canvas.style.opacity = "1";
            resize();
            drawGL(performance.now());
            start();
          };

          resize();
          drawGL(performance.now());
          window.addEventListener("resize", resize, { passive: true });
          window.addEventListener("pointermove", onPointerMove, { passive: true });
          document.addEventListener("visibilitychange", onVis);
          canvas.addEventListener("webglcontextlost", onContextLost);
          canvas.addEventListener("webglcontextrestored", onContextRestored);
          start();

          return () => {
            stop();
            window.removeEventListener("resize", resize);
            window.removeEventListener("pointermove", onPointerMove);
            document.removeEventListener("visibilitychange", onVis);
            canvas.removeEventListener("webglcontextlost", onContextLost);
            canvas.removeEventListener("webglcontextrestored", onContextRestored);
            if (!gl.isContextLost()) {
              gl.deleteProgram(prog);
              gl.deleteShader(vs);
              gl.deleteShader(fs);
              gl.deleteBuffer(buf);
            }
          };
        }
      }
    }

    // Animated 2D canvas radial fallback ONLY if WebGL context is unavailable
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.dataset.shaderReady = "true";
    canvas.dataset.shaderMode = "fallback-2d";

    const draw2D = (nowMs: number) => {
      const targetPal =
        themeRef.current === "light"
          ? LIGHT_PALETTES[variantRef.current]
          : DARK_PALETTES[variantRef.current];
      lerpVec3(curBase, targetPal.base, 0.035);
      lerpVec3(curA, targetPal.colorA, 0.035);
      lerpVec3(curB, targetPal.colorB, 0.035);
      lerpVec3(curC, targetPal.colorC, 0.035);

      const t = prefersReduced ? 0.8 : (nowMs - startTime) * 0.001;
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = toCss(curBase, 1);
      ctx.fillRect(0, 0, w, h);

      const blobs: Array<{ x: number; y: number; r: number; c: Vec3; a: number }> = [
        { x: w * (0.28 + 0.14 * Math.sin(t * 0.35)), y: h * (0.3 + 0.12 * Math.cos(t * 0.27)), r: Math.max(w, h) * 0.55, c: curA, a: 0.45 },
        { x: w * (0.76 + 0.12 * Math.cos(t * 0.29)), y: h * (0.68 + 0.14 * Math.sin(t * 0.31)), r: Math.max(w, h) * 0.52, c: curB, a: 0.4 },
        { x: w * (0.55 + 0.18 * Math.sin(t * 0.4 + 1.5)), y: h * (0.22 + 0.12 * Math.cos(t * 0.33)), r: Math.max(w, h) * 0.38, c: curC, a: 0.22 },
      ];
      for (const b of blobs) {
        const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        g.addColorStop(0, toCss(b.c, b.a));
        g.addColorStop(1, toCss(b.c, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
      }
      window.__verideskShaderFrames = (window.__verideskShaderFrames ?? 0) + 1;
    };

    const loop = (now: number) => {
      if (!running) return;
      draw2D(now);
      rafId = window.requestAnimationFrame(loop);
    };
    const start = () => {
      if (running || document.hidden || prefersReduced) return;
      running = true;
      rafId = window.requestAnimationFrame(loop);
    };
    const stop = () => {
      running = false;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
    const onVis = () => (document.hidden ? stop() : start());

    resize();
    draw2D(performance.now());
    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", onVis);
    start();

    return () => {
      stop();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [prefersReduced]);

  const cssFallbackBg =
    theme === "light"
      ? variant === "blocked"
        ? "radial-gradient(ellipse 65% 55% at 22% 28%, rgba(254,205,211,0.72), transparent 70%), radial-gradient(ellipse 60% 55% at 78% 72%, rgba(253,230,138,0.45), transparent 72%), #F8F1F2"
        : variant === "sme"
          ? "radial-gradient(ellipse 65% 55% at 22% 28%, rgba(167,243,208,0.65), transparent 70%), radial-gradient(ellipse 60% 55% at 78% 72%, rgba(204,251,241,0.6), transparent 72%), #F0F7F4"
          : "radial-gradient(ellipse 65% 55% at 22% 28%, rgba(199,210,254,0.7), transparent 70%), radial-gradient(ellipse 60% 55% at 78% 72%, rgba(254,243,199,0.5), transparent 72%), #F1F5F9"
      : variant === "blocked"
        ? "radial-gradient(ellipse 65% 55% at 22% 28%, rgba(220,38,38,0.48), transparent 70%), radial-gradient(ellipse 60% 55% at 78% 68%, rgba(136,19,55,0.55), transparent 72%), radial-gradient(ellipse 45% 40% at 55% 18%, rgba(245,158,11,0.22), transparent 68%), #0B0306"
        : variant === "sme"
          ? "radial-gradient(ellipse 65% 55% at 22% 28%, rgba(4,120,87,0.48), transparent 70%), radial-gradient(ellipse 60% 55% at 78% 68%, rgba(13,148,136,0.42), transparent 72%), radial-gradient(ellipse 45% 40% at 55% 18%, rgba(52,211,153,0.2), transparent 68%), #030A09"
          : "radial-gradient(ellipse 65% 55% at 24% 30%, rgba(29,78,216,0.5), transparent 70%), radial-gradient(ellipse 60% 55% at 76% 68%, rgba(109,40,217,0.46), transparent 72%), radial-gradient(ellipse 42% 38% at 56% 18%, rgba(217,119,6,0.24), transparent 68%), #030610";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full transition-[background] duration-700"
      style={{ background: cssFallbackBg }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        data-shader-backdrop="true"
        data-shader-variant={variant}
        className="pointer-events-none fixed inset-0 h-full w-full transition-opacity duration-500"
      />
    </div>
  );
}
