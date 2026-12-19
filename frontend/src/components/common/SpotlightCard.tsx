"use client";

import React, { useCallback } from "react";
import { cn } from "@/lib/utils";

interface SpotlightCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
}

/**
 * Lightweight GPU-friendly radial spotlight sheen container.
 * Uses CSS variables only — zero React re-renders on mouse move.
 */
export function SpotlightCard({
  children,
  className,
  onMouseMove,
  ...rest
}: SpotlightCardProps) {
  const handleMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      e.currentTarget.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
      e.currentTarget.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
      onMouseMove?.(e);
    },
    [onMouseMove]
  );

  return (
    <div
      onMouseMove={handleMove}
      className={cn("spotlight-surface", className)}
      {...rest}
    >
      {children}
    </div>
  );
}
