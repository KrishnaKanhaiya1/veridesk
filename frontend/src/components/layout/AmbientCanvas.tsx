"use client";

import React from "react";

export type AuraVariant = "mainboard" | "sme" | "blocked";

interface AmbientCanvasProps {
  variant: AuraVariant;
  theme: "obsidian" | "light";
}

/**
 * Quiet top-edge architectural hairline indicator (zero glowing neon blobs).
 */
export function AmbientCanvas({ variant, theme }: AmbientCanvasProps) {
  const color =
    variant === "blocked"
      ? "var(--vd-vermilion)"
      : variant === "sme"
        ? "var(--vd-sage)"
        : "var(--vd-brass)";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2px] transition-colors duration-300"
      style={{
        backgroundColor: color,
        opacity: theme === "light" ? 0.72 : 0.82,
      }}
    />
  );
}
