"use client";

import React, { useCallback, useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

const INTRO_KEY = "veridesk_intro_v3_seen";
const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

// Exact 2× proportionally re-paced engine rails (old 1.10/1.28/1.46/1.64s -> 2.20/2.56/2.92/3.28s)
const ENGINE_RAILS = [
  { label: "DecimalDAG 28-Digit", status: "EXACT", delay: 2.2 },
  { label: "EgressGuard 0B Leak", status: "LOCKED", delay: 2.56 },
  { label: "Folio Router +5", status: "CALIBRATED", delay: 2.92 },
  { label: "SHA-256 Audit Chain", status: "VERIFIED", delay: 3.28 },
];

interface IntroSequenceProps {
  replayCount?: number;
  theme?: "obsidian" | "light";
}

/**
 * Exact 2× proportionally re-paced 6.06s cinema opening curtain over the live WebGL liquid-silk shader.
 * 0.00-1.60s: Architectural diamond/vault reticle draws in gold/white (or obsidian/amber in Light Mode).
 * 1.00-2.80s: Instrument Serif "VeriDesk DCM" + subtitle rises from mask.
 * 2.20-4.74s: 4 deterministic engine rails fill smoothly + master timeline shimmer bar runs continuously.
 * 4.90-6.06s: Cinema lift/scale veil reveal (scale 1 -> 1.03, opacity 1 -> 0).
 * Pressing Escape or clicking Skip dismisses immediately (< 150ms).
 */
export function IntroSequence({
  replayCount = 0,
  theme = "obsidian",
}: IntroSequenceProps) {
  const prefersReduced = useReducedMotion();
  const [phase, setPhase] = useState<"hidden" | "playing" | "lifting">("hidden");
  const [runId, setRunId] = useState(0);
  const isLight = theme === "light";

  const dismissImmediately = useCallback(() => {
    setPhase("hidden");
  }, []);

  // Initial once-per-session reveal
  useEffect(() => {
    if (typeof window === "undefined" || prefersReduced) return;
    if (window.sessionStorage.getItem(INTRO_KEY) === "1") return;
    window.sessionStorage.setItem(INTRO_KEY, "1");
    const t = window.setTimeout(() => {
      setRunId((n) => n + 1);
      setPhase("playing");
    }, 0);
    return () => window.clearTimeout(t);
  }, [prefersReduced]);

  // Manual replay trigger from top bar
  useEffect(() => {
    if (replayCount <= 0 || typeof window === "undefined" || prefersReduced) return;
    const t = window.setTimeout(() => {
      setRunId((n) => n + 1);
      setPhase("playing");
    }, 0);
    return () => window.clearTimeout(t);
  }, [replayCount, prefersReduced]);

  // Clean chained phase timers (2× proportional: 2450ms -> 4900ms, 580ms -> 1160ms)
  useEffect(() => {
    if (phase === "hidden") return;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
        dismissImmediately();
      }
    };
    window.addEventListener("keydown", onKey);

    let timer = 0;
    if (phase === "playing") {
      timer = window.setTimeout(() => setPhase("lifting"), 4900);
    } else if (phase === "lifting") {
      timer = window.setTimeout(() => setPhase("hidden"), 1160);
    }

    return () => {
      window.removeEventListener("keydown", onKey);
      if (timer) window.clearTimeout(timer);
    };
  }, [phase, runId, dismissImmediately]);

  const frameStroke = isLight ? "#B45309" : "#E5A952";
  const reticlePrimary = isLight ? "#0F172A" : "#FFFFFF";

  return (
    <>
      {phase !== "hidden" && (
        <motion.div
          key={`cinema-intro-${runId}`}
          data-intro-sequence="true"
          data-intro-phase={phase}
          data-intro-theme={isLight ? "light" : "dark"}
          role="status"
          aria-live="polite"
          onClick={dismissImmediately}
          initial={{ opacity: 1, scale: 1 }}
          animate={
            phase === "lifting"
              ? { opacity: 0, scale: 1.03, transition: { duration: 1.1, ease: EASE_OUT_EXPO } }
              : { opacity: 1, scale: 1, transition: { duration: 0.3 } }
          }
          className={cn(
            "fixed inset-0 z-[100] flex flex-col items-center justify-center backdrop-blur-md cursor-pointer select-none px-6",
            isLight
              ? "bg-[#f1f5f9]/82 text-[#0f172a]"
              : "bg-[#030610]/78 text-white"
          )}
        >
          {/* Architectural outer frame */}
          <div
            className={cn(
              "pointer-events-none absolute inset-6 sm:inset-10 rounded-xl border",
              isLight ? "border-slate-900/10" : "border-white/[0.08]"
            )}
          >
            <motion.svg
              viewBox="0 0 1000 600"
              preserveAspectRatio="none"
              className="h-full w-full"
              fill="none"
              aria-hidden="true"
            >
              <motion.rect
                x="1"
                y="1"
                width="998"
                height="598"
                rx="10"
                stroke={frameStroke}
                strokeOpacity={isLight ? "0.42" : "0.34"}
                strokeWidth="1.2"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 1.6, ease: EASE_OUT_EXPO }}
              />
            </motion.svg>
          </div>

          <div className="relative flex flex-col items-center w-full max-w-md">
            {/* Stage 1 (0.00-1.60s): Architectural diamond / vault reticle */}
            <svg
              width="86"
              height="86"
              viewBox="0 0 86 86"
              fill="none"
              aria-hidden="true"
              className={cn(
                "mb-7",
                isLight
                  ? "drop-shadow-[0_0_20px_rgba(180,83,9,0.22)]"
                  : "drop-shadow-[0_0_24px_rgba(229,169,82,0.28)]"
              )}
            >
              <motion.polygon
                points="43,4 82,43 43,82 4,43"
                stroke={reticlePrimary}
                strokeOpacity={isLight ? "0.62" : "0.7"}
                strokeWidth="1.2"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 1.56, ease: EASE_OUT_EXPO }}
              />
              <motion.polygon
                points="43,14 72,43 43,72 14,43"
                stroke={frameStroke}
                strokeWidth="1.35"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 1.44, delay: 0.16, ease: EASE_OUT_EXPO }}
              />
              <motion.path
                d="M31 33L43 56L55 33"
                stroke={reticlePrimary}
                strokeWidth="2.1"
                strokeLinecap="square"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 1.24, delay: 0.36, ease: EASE_OUT_EXPO }}
              />
              <motion.circle
                cx="43"
                cy="43"
                r="2.8"
                fill={frameStroke}
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: [0, 1.35, 0.95, 1.2, 1], opacity: [0, 1, 0.72, 1, 0.9] }}
                transition={{ duration: 4.2, delay: 1.1, ease: "easeInOut" }}
              />
            </svg>

            {/* Stage 2 (1.00-2.80s): Instrument Serif headline rises from mask */}
            <div className="overflow-hidden px-2">
              <motion.h1
                initial={{ clipPath: "inset(100% 0% 0% 0%)", y: 24 }}
                animate={{ clipPath: "inset(0% 0% 0% 0%)", y: 0 }}
                transition={{ duration: 1.7, delay: 1.0, ease: EASE_OUT_EXPO }}
                className={cn(
                  "font-display text-5xl sm:text-6xl font-normal tracking-[-0.02em] leading-[1.06] text-center",
                  isLight ? "text-slate-900" : "text-white"
                )}
              >
                VeriDesk DCM
              </motion.h1>
            </div>

            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 1.1, delay: 1.7, ease: EASE_OUT_EXPO }}
              className={cn(
                "mt-3 text-xs sm:text-[13px] tracking-[0.06em] text-center",
                isLight ? "text-slate-600" : "text-slate-300/90"
              )}
            >
              Deterministic IPO Intelligence · Zero Hallucination
            </motion.p>

            {/* Stage 3 (2.20-4.74s): 4 Live Deterministic Engine Rails */}
            <div
              className={cn(
                "relative mt-8 w-full space-y-3 rounded-xl border backdrop-blur-xl px-5 py-4 overflow-hidden",
                isLight
                  ? "bg-white/75 border-slate-900/12 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_18px_40px_-18px_rgba(15,23,42,0.18)]"
                  : "bg-[#070C18]/65 border-white/[0.10] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
              )}
            >
              {ENGINE_RAILS.map((rail) => (
                <div key={rail.label} className="space-y-1.5">
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <motion.span
                      initial={{ opacity: 0.35 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.6, delay: rail.delay }}
                      className={isLight ? "text-slate-800" : "text-slate-200"}
                    >
                      {rail.label}
                    </motion.span>
                    <motion.span
                      initial={{ opacity: 0.2 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.56, delay: rail.delay + 0.9 }}
                      className={cn(
                        "tracking-wider font-medium",
                        isLight ? "text-emerald-700" : "text-emerald-400"
                      )}
                    >
                      {rail.status}
                    </motion.span>
                  </div>
                  <div
                    className={cn(
                      "h-[2.5px] w-full rounded-full overflow-hidden",
                      isLight ? "bg-slate-900/10" : "bg-white/[0.08]"
                    )}
                  >
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{
                        duration: 1.24,
                        delay: rail.delay,
                        ease: EASE_OUT_EXPO,
                      }}
                      className="h-full w-full origin-left rounded-full bg-gradient-to-r from-[#3B82F6] via-[#E5A952] to-[#34D399]"
                    />
                  </div>
                </div>
              ))}

              {/* Continuous 0.00 -> 4.90s master rail so zero frames freeze before curtain lift */}
              <div
                className={cn(
                  "pointer-events-none absolute inset-x-0 bottom-0 h-[2px]",
                  isLight ? "bg-slate-900/10" : "bg-white/[0.06]"
                )}
              >
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 4.9, ease: "linear" }}
                  className="h-full w-full origin-left bg-gradient-to-r from-[#1D4ED8] via-[#E5A952] to-[#34D399]"
                />
              </div>
            </div>
          </div>

          <button
            type="button"
            data-skip-intro-btn="true"
            onClick={(e) => {
              e.stopPropagation();
              dismissImmediately();
            }}
            className={cn(
              "absolute bottom-8 right-10 rounded-full border px-3.5 py-1.5 font-mono text-xs transition-colors",
              isLight
                ? "border-slate-900/15 bg-white/70 text-slate-700 hover:bg-white hover:text-slate-950"
                : "border-white/[0.12] bg-white/[0.04] text-slate-300 hover:bg-white/[0.09] hover:text-white"
            )}
          >
            Skip Intro · Esc
          </button>
        </motion.div>
      )}
    </>
  );
}
