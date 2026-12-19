"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

const BOOT_KEY = "veridesk_boot_reveal_v2";

/**
 * Restraint-first 0.7s skippable editorial reveal gated by sessionStorage.
 * Honors prefers-reduced-motion automatically.
 */
export function BootReveal() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (window.sessionStorage.getItem(BOOT_KEY) === "done") return;

    window.sessionStorage.setItem(BOOT_KEY, "done");
    const showTimer = window.setTimeout(() => setVisible(true), 0);
    const hideTimer = window.setTimeout(() => setVisible(false), 700);
    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          onClick={() => setVisible(false)}
          className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-[var(--vd-canvas)] cursor-pointer"
        >
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col items-center gap-3"
          >
            <svg
              width="32"
              height="32"
              viewBox="0 0 32 32"
              fill="none"
              aria-hidden="true"
              className="ink"
            >
              <rect
                x="3"
                y="3"
                width="26"
                height="26"
                rx="4"
                stroke="currentColor"
                strokeWidth="1.5"
              />
              <path
                d="M10 11L16 22L22 11"
                stroke="var(--vd-brass)"
                strokeWidth="1.75"
                strokeLinecap="square"
              />
            </svg>
            <div className="text-center">
              <p className="font-display text-2xl ink leading-none">
                VeriDesk DCM
              </p>
              <p className="mt-1.5 text-xs ink-muted">
                28-digit decimal engine · dual-firewall governance
              </p>
            </div>
            <div className="mt-1 h-px w-36 overflow-hidden bg-[var(--vd-hairline)]">
              <motion.div
                initial={{ x: "-100%" }}
                animate={{ x: "0%" }}
                transition={{ duration: 0.58, ease: [0.22, 1, 0.36, 1] }}
                className="h-full w-full bg-[var(--vd-brass)]"
              />
            </div>
          </motion.div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setVisible(false);
            }}
            className="mt-6 text-xs ink-muted hover:ink transition-colors"
          >
            Skip
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
