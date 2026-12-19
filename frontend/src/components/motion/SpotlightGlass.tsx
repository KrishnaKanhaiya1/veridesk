"use client";

import React, { useCallback, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

interface SpotlightGlassProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  noPad?: boolean;
}

/**
 * True translucent frosted-glass container allowing the live WebGL liquid-silk shader
 * to glow through every panel, with zero-rerender CSS-variable pointer specular sheen.
 */
export function SpotlightGlass({
  children,
  className,
  onMouseMove,
  onMouseLeave,
  ...rest
}: SpotlightGlassProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const prefersReduced = useReducedMotion();

  const handleMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!prefersReduced && ref.current) {
        const rect = ref.current.getBoundingClientRect();
        ref.current.style.setProperty("--mx", `${e.clientX - rect.left}px`);
        ref.current.style.setProperty("--my", `${e.clientY - rect.top}px`);
      }
      onMouseMove?.(e);
    },
    [onMouseMove, prefersReduced]
  );

  const handleLeave = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (ref.current) {
        ref.current.style.removeProperty("--mx");
        ref.current.style.removeProperty("--my");
      }
      onMouseLeave?.(e);
    },
    [onMouseLeave]
  );

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      data-spotlight-glass="true"
      className={cn("glass-panel relative overflow-hidden group/glass", className)}
      {...rest}
    >
      {/* Subtle top-edge glass bevel highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent opacity-60"
      />
      {/* Pointer-tracking radial specular sheen */}
      {!prefersReduced && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover/glass:opacity-100"
          style={{
            background:
              "radial-gradient(460px circle at var(--mx, 50%) var(--my, 50%), var(--vd-glass-spot, rgba(255, 255, 255, 0.085)), transparent 65%)",
          }}
        />
      )}
      <div className="relative z-[1]">{children}</div>
    </div>
  );
}
