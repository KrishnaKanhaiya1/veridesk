"use client";

import React from "react";
import { motion } from "framer-motion";

export type AuraVariant = "mainboard" | "sme" | "blocked";

interface AmbientCanvasProps {
  variant: AuraVariant;
  theme: "obsidian" | "light";
}

/**
 * GPU-composited contextual atmospheric aura along the top edge of Surface-0.
 * Cross-fades smoothly by deal state without layout thrash.
 */
export function AmbientCanvas({ variant, theme }: AmbientCanvasProps) {
  const opacityScale = theme === "light" ? 0.34 : 1;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Tonbo Mainboard: Sapphire-Indigo + AU Royal Plum */}
      <motion.div
        initial={false}
        animate={{ opacity: variant === "mainboard" ? opacityScale : 0 }}
        transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
        className="ambient-layer absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 68% 44% at 14% -8%, rgba(59,130,246,0.13), transparent 64%), radial-gradient(ellipse 56% 40% at 86% -4%, rgba(126,34,206,0.10), transparent 62%)",
        }}
      />

      {/* Precision Aero SME: Emerald-Teal */}
      <motion.div
        initial={false}
        animate={{ opacity: variant === "sme" ? opacityScale : 0 }}
        transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
        className="ambient-layer absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 70% 44% at 16% -8%, rgba(16,185,129,0.12), transparent 64%), radial-gradient(ellipse 52% 38% at 84% -4%, rgba(20,184,166,0.09), transparent 62%)",
        }}
      />

      {/* Active HARD_BLOCK: Controlled Crimson Beacon */}
      <motion.div
        initial={false}
        animate={{ opacity: variant === "blocked" ? opacityScale : 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="ambient-layer absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 72% 46% at 18% -8%, rgba(225,29,72,0.14), transparent 65%), radial-gradient(ellipse 54% 38% at 84% -4%, rgba(159,18,57,0.10), transparent 62%)",
        }}
      />

      {/* Top architectural hairline light beam */}
      <div
        className="absolute inset-x-0 top-0 h-px transition-colors duration-500"
        style={{
          background:
            variant === "blocked"
              ? "linear-gradient(90deg, transparent, rgba(244,63,94,0.55), transparent)"
              : variant === "sme"
                ? "linear-gradient(90deg, transparent, rgba(16,185,129,0.48), transparent)"
                : "linear-gradient(90deg, transparent, rgba(99,102,241,0.52), transparent)",
        }}
      />
    </div>
  );
}
