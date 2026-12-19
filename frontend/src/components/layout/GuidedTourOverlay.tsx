"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { TabKey } from "@/types/veridesk";

export interface TourCheckpoint {
  step: number;
  title: string;
  tab: TabKey;
  summary: string;
  actionLabel: string;
}

export const JUDGE_CHECKPOINTS: TourCheckpoint[] = [
  {
    step: 1,
    title: "Six-state slots & folio crop",
    tab: "facts",
    summary: "Fresh issue is NIL (no error) with live folio zoom.",
    actionLabel: "Inspect crop",
  },
  {
    step: 2,
    title: "Decimal valuation & anchor book",
    tab: "analytics",
    summary: "Exact P/E, OFS-safe P/B, 43 investors, and Q1 loss stub.",
    actionLabel: "Open valuation",
  },
  {
    step: 3,
    title: "Policy ceiling breach",
    tab: "analytics",
    summary: "Simulate a ₹700 Cr bid to exceed the 15% cap.",
    actionLabel: "Run breach",
  },
  {
    step: 4,
    title: "Conflict resolution",
    tab: "conflicts",
    summary: "Compare booked CME against tentative pipeline.",
    actionLabel: "Open conflicts",
  },
  {
    step: 5,
    title: "Linter & audit chain",
    tab: "deliverables",
    summary: "Flag uncited numbers and verify SHA-256 integrity.",
    actionLabel: "Open audit",
  },
];

interface GuidedTourOverlayProps {
  open: boolean;
  stepIndex: number;
  onStepChange: (idx: number) => void;
  onClose: () => void;
  onExecuteCheckpoint: (cp: TourCheckpoint) => void;
}

/**
 * Slim 48px bottom-center walkthrough dock — never overlaps charts at 1366x768.
 */
export function GuidedTourOverlay({
  open,
  stepIndex,
  onStepChange,
  onClose,
  onExecuteCheckpoint,
}: GuidedTourOverlayProps) {
  const [collapsed, setCollapsed] = useState(false);
  const cp = JUDGE_CHECKPOINTS[stepIndex] || JUDGE_CHECKPOINTS[0];

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          data-tour-dock="true"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="fixed bottom-3 left-1/2 -translate-x-1/2 z-50 h-12 max-w-[calc(100vw-2rem)] rounded-md border desk-border-strong desk-surface px-3.5 flex items-center"
          style={{ boxShadow: "var(--vd-shadow-float)" }}
        >
          {collapsed ? (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                className="text-xs font-medium ink hover:tone-brass whitespace-nowrap transition-colors"
              >
                Walkthrough {cp.step}/5 · {cp.title}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close walkthrough"
                className="p-1 ink-muted hover:ink transition-colors"
              >
                <X className="h-3.5 w-3.5 stroke-[1.5]" />
              </button>
            </div>
          ) : (
            <div className="flex flex-nowrap items-center gap-3">
              <span className="font-mono text-xs tone-brass font-medium whitespace-nowrap shrink-0">
                {cp.step} / 5
              </span>

              <span className="h-4 w-px bg-[var(--vd-hairline)] shrink-0" />

              <div className="min-w-0 flex items-center gap-2">
                <span className="text-xs font-medium ink whitespace-nowrap">
                  {cp.title}
                </span>
                <span className="hidden xl:inline text-xs ink-muted truncate max-w-[270px]">
                  {cp.summary}
                </span>
              </div>

              <span className="h-4 w-px bg-[var(--vd-hairline)] shrink-0" />

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={stepIndex === 0}
                  onClick={() => {
                    const prevIdx = Math.max(0, stepIndex - 1);
                    onStepChange(prevIdx);
                    onExecuteCheckpoint(JUDGE_CHECKPOINTS[prevIdx]);
                  }}
                  aria-label="Previous step"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-sm btn-ghost disabled:opacity-35"
                >
                  <ArrowLeft className="h-3.5 w-3.5 stroke-[1.5]" />
                </button>

                <button
                  type="button"
                  onClick={() => onExecuteCheckpoint(cp)}
                  className="btn-primary rounded-sm px-3 h-7 text-xs font-medium whitespace-nowrap"
                >
                  {cp.actionLabel}
                </button>

                {stepIndex < JUDGE_CHECKPOINTS.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      const nextIdx = stepIndex + 1;
                      onStepChange(nextIdx);
                      onExecuteCheckpoint(JUDGE_CHECKPOINTS[nextIdx]);
                    }}
                    aria-label="Next step"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-sm btn-ghost"
                  >
                    <ArrowRight className="h-3.5 w-3.5 stroke-[1.5]" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Finish tour"
                    className={cn(
                      "inline-flex h-7 items-center rounded-sm border px-2.5 text-xs font-medium",
                      "border-[var(--vd-sage-border)] bg-[var(--vd-sage-soft)] tone-sage"
                    )}
                  >
                    Done
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setCollapsed(true)}
                  aria-label="Collapse walkthrough"
                  className="inline-flex h-7 w-7 items-center justify-center ink-muted hover:ink transition-colors"
                >
                  <ChevronDown className="h-3.5 w-3.5 stroke-[1.5]" />
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close walkthrough"
                  className="inline-flex h-7 w-7 items-center justify-center ink-muted hover:ink transition-colors"
                >
                  <X className="h-3.5 w-3.5 stroke-[1.5]" />
                </button>
              </div>
            </div>
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
