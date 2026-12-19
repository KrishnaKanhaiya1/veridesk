"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

const INTRO_KEY = "veridesk_intro_v3_seen";
const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

const ENGINE_RAILS = [
  { label: "DecimalDAG 28-Digit", status: "EXACT", delay: 1.1 },
  { label: "EgressGuard 0B Leak", status: "LOCKED", delay: 1.28 },
  { label: "Folio Router +5", status: "CALIBRATED", delay: 1.46 },
  { label: "SHA-256 Audit Chain", status: "VERIFIED", delay: 1.64 },
];

interface IntroSequenceProps {
  replayCount?: number;
}

/**
 * Properly paced 3.0s cinema opening curtain over the live WebGL liquid-silk shader.
 * 0.0-0.8s: Architectural diamond/vault reticle draws in gold/white.
 * 0.5-1.4s: Instrument Serif "VeriDesk DCM" + subtitle rises from mask.
 * 1.1-2.3s: 4 deterministic engine rails fill smoothly with animated progress bars.
 * 2.45-3.0s: Cinema lift/scale veil reveal (scale 1 -> 1.03, opacity 1 -> 0).
 */
export function IntroSequence({ replayCount = 0 }: IntroSequenceProps) {
  const prefersReduced = useReducedMotion();
  const [phase, setPhase] = useState<"hidden" | "playing" | "lifting">("hidden");
  const [runId, setRunId] = useState(0);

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

  // Clean chained phase timers (never cancel endTimer on phase transition!)
  useEffect(() => {
    if (phase === "hidden") return;

    const dismiss = () => setPhase("hidden");
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
        dismiss();
      }
    };
    window.addEventListener("keydown", onKey);

    let timer = 0;
    if (phase === "playing") {
      timer = window.setTimeout(() => setPhase("lifting"), 2450);
    } else if (phase === "lifting") {
      timer = window.setTimeout(() => setPhase("hidden"), 580);
    }

    return () => {
      window.removeEventListener("keydown", onKey);
      if (timer) window.clearTimeout(timer);
    };
  }, [phase, runId]);

  return (
    <AnimatePresence>
      {phase !== "hidden" && (
        <motion.div
          key={`cinema-intro-${runId}`}
          data-intro-sequence="true"
          data-intro-phase={phase}
          role="status"
          aria-live="polite"
          onClick={() => setPhase("hidden")}
          initial={{ opacity: 1, scale: 1 }}
          animate={
            phase === "lifting"
              ? { opacity: 0, scale: 1.03 }
              : { opacity: 1, scale: 1 }
          }
          exit={{ opacity: 0 }}
          transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#030610]/78 backdrop-blur-md text-white cursor-pointer select-none px-6"
        >
          {/* Architectural outer frame */}
          <div className="pointer-events-none absolute inset-6 sm:inset-10 rounded-xl border border-white/[0.08]">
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
                stroke="#E5A952"
                strokeOpacity="0.34"
                strokeWidth="1.2"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.8, ease: EASE_OUT_EXPO }}
              />
            </motion.svg>
          </div>

          <div className="relative flex flex-col items-center w-full max-w-md">
            {/* Stage 1 (0.0-0.8s): Architectural diamond / vault reticle */}
            <svg
              width="86"
              height="86"
              viewBox="0 0 86 86"
              fill="none"
              aria-hidden="true"
              className="mb-7 drop-shadow-[0_0_24px_rgba(229,169,82,0.28)]"
            >
              <motion.polygon
                points="43,4 82,43 43,82 4,43"
                stroke="#FFFFFF"
                strokeOpacity="0.7"
                strokeWidth="1.2"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.78, ease: EASE_OUT_EXPO }}
              />
              <motion.polygon
                points="43,14 72,43 43,72 14,43"
                stroke="#E5A952"
                strokeWidth="1.35"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.72, delay: 0.08, ease: EASE_OUT_EXPO }}
              />
              <motion.path
                d="M31 33L43 56L55 33"
                stroke="#FFFFFF"
                strokeWidth="2.1"
                strokeLinecap="square"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.62, delay: 0.18, ease: EASE_OUT_EXPO }}
              />
              <motion.circle
                cx="43"
                cy="43"
                r="2.5"
                fill="#E5A952"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.35, delay: 0.55, ease: EASE_OUT_EXPO }}
              />
            </svg>

            {/* Stage 2 (0.5-1.4s): Instrument Serif headline rises from mask */}
            <div className="overflow-hidden px-2">
              <motion.h1
                initial={{ clipPath: "inset(100% 0% 0% 0%)", y: 24 }}
                animate={{ clipPath: "inset(0% 0% 0% 0%)", y: 0 }}
                transition={{ duration: 0.85, delay: 0.5, ease: EASE_OUT_EXPO }}
                className="font-display text-5xl sm:text-6xl font-normal tracking-[-0.02em] leading-[1.06] text-white text-center"
              >
                VeriDesk DCM
              </motion.h1>
            </div>

            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.85, ease: EASE_OUT_EXPO }}
              className="mt-3 text-xs sm:text-[13px] tracking-[0.06em] text-slate-300/90 text-center"
            >
              Deterministic IPO Intelligence · Zero Hallucination
            </motion.p>

            {/* Stage 3 (1.1-2.3s): 4 Live Deterministic Engine Rails */}
            <div className="mt-8 w-full space-y-3 rounded-xl bg-[#070C18]/65 border border-white/[0.10] backdrop-blur-xl px-5 py-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
              {ENGINE_RAILS.map((rail) => (
                <div key={rail.label} className="space-y-1.5">
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <motion.span
                      initial={{ opacity: 0.35 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.3, delay: rail.delay }}
                      className="text-slate-200"
                    >
                      {rail.label}
                    </motion.span>
                    <motion.span
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.28, delay: rail.delay + 0.45 }}
                      className="text-emerald-400 tracking-wider"
                    >
                      {rail.status}
                    </motion.span>
                  </div>
                  <div className="h-[2.5px] w-full rounded-full bg-white/[0.08] overflow-hidden">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{
                        duration: 0.62,
                        delay: rail.delay,
                        ease: EASE_OUT_EXPO,
                      }}
                      className="h-full w-full origin-left rounded-full bg-gradient-to-r from-[#3B82F6] via-[#E5A952] to-[#34D399]"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPhase("hidden");
            }}
            className="absolute bottom-8 right-10 rounded-full border border-white/[0.12] bg-white/[0.04] px-3.5 py-1.5 font-mono text-xs text-slate-300 hover:bg-white/[0.09] hover:text-white transition-colors"
          >
            Skip Intro · Esc
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
