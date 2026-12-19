"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ShieldCheck } from "lucide-react";

const BOOT_KEY = "veridesk_boot_reveal_v1";

/**
 * Tasteful 0.8s skippable first-visit reveal gated by sessionStorage so refresh
 * never replays it. Respects prefers-reduced-motion automatically.
 */
export function BootReveal() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (window.sessionStorage.getItem(BOOT_KEY) === "done") return;

    window.sessionStorage.setItem(BOOT_KEY, "done");
    const showTimer = window.setTimeout(() => setVisible(true), 0);
    const hideTimer = window.setTimeout(() => setVisible(false), 820);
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
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          onClick={() => setVisible(false)}
          className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-[#04070E] cursor-pointer"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center gap-3"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 border border-white/20 shadow-[0_0_36px_rgba(99,102,241,0.45)]">
              <ShieldCheck className="h-5 w-5 text-white stroke-[1.5]" />
            </div>
            <div className="text-center">
              <p className="text-base font-semibold tracking-tight text-slate-50">
                VeriDesk DCM
              </p>
              <p className="mt-0.5 text-xs text-slate-400">
                28-Digit Decimal Core · Dual-Firewall Governance
              </p>
            </div>
            <div className="mt-1 h-[2px] w-40 overflow-hidden rounded-full bg-white/[0.08]">
              <motion.div
                initial={{ x: "-100%" }}
                animate={{ x: "0%" }}
                transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                className="h-full w-full bg-gradient-to-r from-indigo-500 via-cyan-400 to-emerald-400"
              />
            </div>
          </motion.div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setVisible(false);
            }}
            className="mt-6 text-xs text-slate-500 hover:text-slate-200 transition-colors"
          >
            Skip
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
