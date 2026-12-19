"use client";

import React, { useCallback, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

interface SpotlightSurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
}

/**
 * Tactile cursor specular sheen wrapper.
 * Tracks pointer coordinates via CSS variables (--spot-x / --spot-y) with zero React re-renders.
 */
export function SpotlightSurface({
  children,
  className,
  onMouseMove,
  onMouseLeave,
  ...rest
}: SpotlightSurfaceProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const prefersReduced = useReducedMotion();

  const handleMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!prefersReduced && ref.current) {
        const rect = ref.current.getBoundingClientRect();
        ref.current.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
        ref.current.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
      }
      onMouseMove?.(e);
    },
    [onMouseMove, prefersReduced]
  );

  const handleLeave = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (ref.current) {
        ref.current.style.removeProperty("--spot-x");
        ref.current.style.removeProperty("--spot-y");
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
      data-spotlight-surface="true"
      className={cn("relative group/spot", className)}
      {...rest}
    >
      {!prefersReduced && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover/spot:opacity-100"
          style={{
            background:
              "radial-gradient(380px circle at var(--spot-x, 50%) var(--spot-y, 50%), var(--vd-spotlight-tint, rgba(242, 240, 234, 0.055)), transparent 65%)",
          }}
        />
      )}
      <div className="relative z-[1]">{children}</div>
    </div>
  );
}
