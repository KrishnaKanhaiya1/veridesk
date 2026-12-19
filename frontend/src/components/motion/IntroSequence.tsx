"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

const INTRO_SESSION_KEY = "veridesk_intro_seen";
const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

const DETERMINISTIC_CHECKS = [
  "DECIMAL_DAG · 28-DIGIT PRECISION",
  "EGRESS_GUARD · 0B RESTRICTED EGRESS",
  "RHP_ROUTER · FOLIO OFFSET +5",
  "AUDIT_CHAIN · SHA-256 LOCKED",
];

interface IntroSequenceProps {
  /** Increment to manually replay the cinematic intro sequence. */
  replayCount?: number;
}

/**
 * 1.9s Institutional Vault Unlock sequence:
 * Beat 1 (0.00-0.55s): SVG architectural frame & central aperture reticle pathLength draw.
 * Beat 2 (0.35-0.90s): "VeriDesk DCM" in Instrument Serif rises out of clip-path mask.
 * Beat 3 (0.70-1.45s): 4 IBM Plex Mono deterministic checks tick in sequentially (110ms stagger).
 * Beat 4 (1.45-1.90s): Clean architectural vertical curtain lift (clipPath inset 0 0 100% 0).
 */
export function IntroSequence({ replayCount = 0 }: IntroSequenceProps) {
  const prefersReduced = useReducedMotion();
  const [phase, setPhase] = useState<"hidden" | "playing" | "lifting">("hidden");
  const [runId, setRunId] = useState(0);

  // Initial once-per-session playback
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (prefersReduced) return;
    if (window.sessionStorage.getItem(INTRO_SESSION_KEY) === "1") return;

    window.sessionStorage.setItem(INTRO_SESSION_KEY, "1");
    const showTimer = window.setTimeout(() => {
      setRunId((n) => n + 1);
      setPhase("playing");
    }, 0);

    return () => window.clearTimeout(showTimer);
  }, [prefersReduced]);

  // Manual replay trigger from top bar
  useEffect(() => {
    if (replayCount <= 0) return;
    if (typeof window === "undefined" || prefersReduced) return;
    const showTimer = window.setTimeout(() => {
      setRunId((n) => n + 1);
      setPhase("playing");
    }, 0);
    return () => window.clearTimeout(showTimer);
  }, [replayCount, prefersReduced]);

  // Beat timeline & instant skip listeners
  useEffect(() => {
    if (phase === "hidden") return;

    const dismiss = () => setPhase("hidden");
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key.length === 1 || e.key === "Enter" || e.key === " ") {
        dismiss();
      }
    };

    window.addEventListener("keydown", onKey);

    let liftTimer = 0;
    let endTimer = 0;
    if (phase === "playing") {
      liftTimer = window.setTimeout(() => setPhase("lifting"), 1450);
    } else if (phase === "lifting") {
      endTimer = window.setTimeout(() => setPhase("hidden"), 470);
    }

    return () => {
      window.removeEventListener("keydown", onKey);
      if (liftTimer) window.clearTimeout(liftTimer);
      if (endTimer) window.clearTimeout(endTimer);
    };
  }, [phase, runId]);

  return (
    <AnimatePresence>
      {phase !== "hidden" && (
        <motion.div
          key={`intro-run-${runId}`}
          data-intro-sequence="true"
          role="status"
          aria-live="polite"
          onClick={() => setPhase("hidden")}
          initial={{ clipPath: "inset(0% 0% 0% 0%)", opacity: 1 }}
          animate={{
            clipPath:
              phase === "lifting"
                ? "inset(0% 0% 100% 0%)"
                : "inset(0% 0% 0% 0%)",
            opacity: 1,
          }}
          exit={{ opacity: 0, transition: { duration: 0.16, ease: EASE_OUT_EXPO } }}
          transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0A0B0E] text-[#F2F0EA] cursor-pointer select-none px-6"
        >
          {/* Subtle architectural corner registration marks */}
          <div className="pointer-events-none absolute inset-6 sm:inset-10">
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
                stroke="#C99A5B"
                strokeOpacity="0.32"
                strokeWidth="1"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
              />
            </motion.svg>
          </div>

          <div className="relative flex flex-col items-center">
            {/* Beat 1: Central aperture reticle SVG */}
            <svg
              width="72"
              height="72"
              viewBox="0 0 72 72"
              fill="none"
              aria-hidden="true"
              className="mb-6"
            >
              {/* Outer square frame */}
              <motion.rect
                x="8"
                y="8"
                width="56"
                height="56"
                rx="6"
                stroke="#F2F0EA"
                strokeOpacity="0.88"
                strokeWidth="1.25"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
              />
              {/* Precision inner aperture circle */}
              <motion.circle
                cx="36"
                cy="36"
                r="19"
                stroke="#C99A5B"
                strokeWidth="1"
                strokeOpacity="0.72"
                initial={{ pathLength: 0, rotate: -90 }}
                animate={{ pathLength: 1, rotate: 0 }}
                transition={{ duration: 0.52, ease: EASE_OUT_EXPO, delay: 0.06 }}
              />
              {/* VeriDesk geometric V chevron */}
              <motion.path
                d="M25 27L36 47L47 27"
                stroke="#C99A5B"
                strokeWidth="2"
                strokeLinecap="square"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.45, ease: EASE_OUT_EXPO, delay: 0.14 }}
              />
              {/* Aperture cardinal ticks */}
              <motion.path
                d="M36 2V12M36 60V70M2 36H12M60 36H70"
                stroke="#F2F0EA"
                strokeOpacity="0.45"
                strokeWidth="1"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.4, ease: EASE_OUT_EXPO, delay: 0.1 }}
              />
            </svg>

            {/* Beat 2: Instrument Serif title rising from sharp clip-path mask */}
            <div className="overflow-hidden px-2">
              <motion.h1
                initial={{ clipPath: "inset(100% 0% 0% 0%)", y: 18 }}
                animate={{ clipPath: "inset(0% 0% 0% 0%)", y: 0 }}
                transition={{ duration: 0.55, ease: EASE_OUT_EXPO, delay: 0.35 }}
                className="font-display text-5xl sm:text-6xl font-normal tracking-[-0.02em] leading-[1.05] text-[#F2F0EA] text-center"
              >
                VeriDesk DCM
              </motion.h1>
            </div>

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.32, ease: EASE_OUT_EXPO, delay: 0.55 }}
              className="mt-2.5 text-xs tracking-[0.06em] text-[#9EA3AE] text-center"
            >
              Institutional IPO Due Diligence Desk
            </motion.p>

            {/* Hairline divider */}
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.45, ease: EASE_OUT_EXPO, delay: 0.6 }}
              className="my-6 h-px w-64 origin-center bg-[#C99A5B]/40"
            />

            {/* Beat 3: 4 IBM Plex Mono deterministic checks (110ms stagger) */}
            <ul className="space-y-2 font-mono text-xs tracking-[0.04em] text-[#9EA3AE]">
              {DETERMINISTIC_CHECKS.map((line, idx) => (
                <motion.li
                  key={line}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{
                    duration: 0.28,
                    ease: EASE_OUT_EXPO,
                    delay: 0.7 + idx * 0.11,
                  }}
                  className="flex items-center gap-2.5 whitespace-nowrap"
                >
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{
                      type: "spring",
                      stiffness: 320,
                      damping: 32,
                      mass: 0.9,
                      delay: 0.72 + idx * 0.11,
                    }}
                    className="h-1.5 w-1.5 rounded-full bg-[#3F9E72] shrink-0"
                  />
                  <span className="text-[#F2F0EA]/90">{line}</span>
                </motion.li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPhase("hidden");
            }}
            className="absolute bottom-8 right-10 text-xs font-mono text-[#7D8494] hover:text-[#F2F0EA] transition-colors"
          >
            Skip · Esc
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
