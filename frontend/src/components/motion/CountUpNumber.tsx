"use client";

import React, { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

interface CountUpNumberProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  indianFormat?: boolean;
  durationMs?: number;
  className?: string;
}

/**
 * Glitch-free cubic-out requestAnimationFrame numeric interpolator.
 * Preserves prefix, suffix, Indian comma grouping, and exact decimal places
 * with zero clipped or overlapping characters.
 */
export function CountUpNumber({
  value,
  decimals = 2,
  prefix = "",
  suffix = "",
  indianFormat = true,
  durationMs = 550,
  className,
}: CountUpNumberProps) {
  const prefersReduced = useReducedMotion();
  const [display, setDisplay] = useState<number>(value);
  const prevRef = useRef<number>(value);

  useEffect(() => {
    const start = prevRef.current;
    const end = value;
    if (!Number.isFinite(end)) return;

    if (prefersReduced || Math.abs(start - end) < 1e-9) {
      prevRef.current = end;
      const t = window.setTimeout(() => setDisplay(end), 0);
      return () => window.clearTimeout(t);
    }

    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = start + (end - start) * eased;
      setDisplay(next);
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        prevRef.current = end;
        setDisplay(end);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      prevRef.current = end;
    };
  }, [value, durationMs, prefersReduced]);

  const safe = Number.isFinite(display) ? display : 0;
  const formatted = new Intl.NumberFormat(indianFormat ? "en-IN" : "en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(safe));

  const sign = safe < -Math.pow(10, -(decimals + 1)) ? "−" : "";
  const fullText = `${sign}${prefix}${formatted}${suffix}`;

  return (
    <span
      data-countup-value={fullText}
      className={cn("inline-block font-num tabular-nums whitespace-nowrap", className)}
    >
      {fullText}
    </span>
  );
}
