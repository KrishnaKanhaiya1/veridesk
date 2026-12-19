"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Compass,
  Play,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { TabKey } from "@/types/veridesk";

export interface TourCheckpoint {
  step: number;
  title: string;
  sectionRef: string;
  tab: TabKey;
  summary: string;
  actionLabel: string;
}

export const JUDGE_CHECKPOINTS: TourCheckpoint[] = [
  {
    step: 1,
    title: "6-state slots & X-Ray crop",
    sectionRef: "Sec 11.1",
    tab: "facts",
    summary: "Fresh Issue = NIL (no #VALUE!) + live folio zoom.",
    actionLabel: "Inspect Crop",
  },
  {
    step: 2,
    title: "28-digit Decimal DAG & charts",
    sectionRef: "Sec 11.2",
    tab: "analytics",
    summary: "Exact P/E, OFS-safe P/B, 43-row Anchor & Q1 loss stub.",
    actionLabel: "Open Analytics",
  },
  {
    step: 3,
    title: "Live policy cap breach",
    sectionRef: "Sec 11.3",
    tab: "analytics",
    summary: "Simulate ₹700 Cr bid to trigger FAIL + HARD_BLOCK.",
    actionLabel: "Trigger Breach",
  },
  {
    step: 4,
    title: "Non-silent conflict triage",
    sectionRef: "Sec 11.4",
    tab: "conflicts",
    summary: "T4 Booked CME vs T6 Pipeline; Sec 10 stays locked.",
    actionLabel: "Open Conflicts",
  },
  {
    step: 5,
    title: "Linter attacks & SHA-256",
    sectionRef: "Sec 11.5",
    tab: "deliverables",
    summary: "Catch hallucinated tokens & verify immutable ledger.",
    actionLabel: "Open Audit",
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
 * 52px bottom-center collapsible floating glass dock guiding all 5 Section 11
 * checkpoints without overlapping charts at 1366x768.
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
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className={cn(
            "fixed bottom-3 left-1/2 -translate-x-1/2 z-50 h-[52px] max-w-[calc(100vw-2rem)] rounded-full border border-indigo-400/35 bg-[#090E1A]/94 px-3.5 text-slate-100 shadow-[0_20px_50px_-14px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.09)] backdrop-blur-2xl flex items-center"
          )}
        >
          {collapsed ? (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                className="inline-flex items-center gap-2 text-xs font-semibold text-indigo-200 hover:text-white transition-colors whitespace-nowrap"
              >
                <Compass className="h-4 w-4 text-indigo-400 stroke-[1.75]" />
                <span>
                  Tour {cp.step}/5 · {cp.title}
                </span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close walkthrough"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex flex-nowrap items-center gap-3">
              {/* Step progress */}
              <div className="flex items-center gap-2 shrink-0">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-500/20 border border-indigo-400/40 text-indigo-300">
                  <Compass className="h-3.5 w-3.5 stroke-[1.75]" />
                </span>
                <div className="flex items-center gap-1">
                  {JUDGE_CHECKPOINTS.map((item, idx) => (
                    <button
                      key={item.step}
                      type="button"
                      onClick={() => {
                        onStepChange(idx);
                        onExecuteCheckpoint(JUDGE_CHECKPOINTS[idx]);
                      }}
                      aria-label={`Jump to step ${item.step}`}
                      className={cn(
                        "h-1.5 rounded-full transition-all",
                        idx === stepIndex
                          ? "w-5 bg-indigo-400"
                          : idx < stepIndex
                            ? "w-1.5 bg-emerald-400"
                            : "w-1.5 bg-white/20 hover:bg-white/40"
                      )}
                    />
                  ))}
                </div>
                <span className="font-num text-xs font-semibold text-indigo-300 whitespace-nowrap">
                  {cp.step}/5
                </span>
              </div>

              <span className="h-4 w-px bg-white/15 shrink-0" />

              {/* Copy */}
              <div className="min-w-0 flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-50 whitespace-nowrap">
                  {cp.title}
                </span>
                <span className="hidden xl:inline text-xs text-slate-400 truncate max-w-[270px]">
                  {cp.summary}
                </span>
              </div>

              <span className="h-4 w-px bg-white/15 shrink-0" />

              {/* Controls */}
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
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/15 text-slate-200 hover:bg-white/10 disabled:opacity-35 transition-colors"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => onExecuteCheckpoint(cp)}
                  className="inline-flex items-center gap-1 rounded-full bg-indigo-500 px-3 h-7 text-xs font-semibold text-white hover:bg-indigo-400 transition-colors whitespace-nowrap"
                >
                  <Play className="h-3 w-3 fill-current" />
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
                    className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/15 text-slate-200 hover:bg-white/10 transition-colors"
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Finish tour"
                    className="inline-flex h-7 items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30 transition-colors"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Done
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setCollapsed(true)}
                  aria-label="Collapse walkthrough"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close walkthrough"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
