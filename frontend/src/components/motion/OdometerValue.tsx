"use client";

import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

interface OdometerValueProps {
  /** Formatted string such as "₹852.09 Cr", "99.31%", "4,93,197", or "431". */
  value: string;
  className?: string;
}

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/**
 * Vertical digit-slot roller odometer.
 * Digits 0-9 slide inside overflow-hidden columns with critically damped non-bounce spring.
 * Right-anchored keys keep decimal columns steady when integer length changes.
 */
export function OdometerValue({ value, className }: OdometerValueProps) {
  const prefersReduced = useReducedMotion();
  const chars = Array.from(value);

  return (
    <span
      className={cn(
        "inline-flex items-baseline font-num tabular-nums leading-[1.15]",
        className
      )}
      aria-label={value}
      data-odometer-value={value}
    >
      <span className="sr-only">{value}</span>
      <span aria-hidden="true" className="inline-flex items-baseline">
        {chars.map((ch, idx) => {
          const rightKey = chars.length - 1 - idx;
          const isDigit = ch >= "0" && ch <= "9";

          if (!isDigit) {
            return (
              <span
                key={`s-${rightKey}-${ch}`}
                className="inline-block whitespace-pre h-[1.15em] leading-[1.15em]"
              >
                {ch}
              </span>
            );
          }

          const digit = ch.charCodeAt(0) - 48;
          return (
            <span
              key={`d-${rightKey}`}
              className="relative inline-flex items-start overflow-hidden h-[1.15em] leading-[1.15em]"
            >
              <motion.span
                initial={false}
                animate={{ y: `-${digit * 10}%` }}
                transition={
                  prefersReduced
                    ? { duration: 0 }
                    : {
                        type: "spring",
                        stiffness: 300,
                        damping: 32,
                        mass: 0.9,
                      }
                }
                className="flex flex-col will-change-transform"
              >
                {DIGITS.map((d) => (
                  <span
                    key={d}
                    className="block h-[1.15em] leading-[1.15em] text-center"
                  >
                    {d}
                  </span>
                ))}
              </motion.span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
