"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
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
    title: "6-state slots & archival crop zoom",
    sectionRef: "Sec 11.1",
    tab: "facts",
    summary: "Fresh Issue = NIL (no #VALUE!) + bounding-box crop viewer.",
    actionLabel: "Inspect Crop",
  },
  {
    step: 2,
    title: "28-digit Decimal DAG & charts",
    sectionRef: "Sec 11.2",
    tab: "analytics",
    summary: "Exact P/E, OFS-safe P/B, 43-row Anchor book & Q1 loss stub.",
    actionLabel: "Open Analytics",
  },
  {
    step: 3,
    title: "Live policy cap breach",
    sectionRef: "Sec 11.3",
    tab: "analytics",
    summary: "Trigger a ₹700 Cr bid to flip 15% cap to FAIL + HARD_BLOCK.",
    actionLabel: "Trigger Breach",
  },
  {
    step: 4,
    title: "Non-silent conflict triage",
    sectionRef: "Sec 11.4",
    tab: "conflicts",
    summary: "Compare T4 Booked CME vs T6 Pipeline; lock Sec 10 until resolved.",
    actionLabel: "Open Conflicts",
  },
  {
    step: 5,
    title: "Linter attacks & SHA-256 chain",
    sectionRef: "Sec 11.5",
    tab: "deliverables",
    summary: "Catch hallucinated digits inline & verify tamper-evident ledger.",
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

export function GuidedTourOverlay({
  open,
  stepIndex,
  onStepChange,
  onClose,
  onExecuteCheckpoint,
}: GuidedTourOverlayProps) {
  const cp = JUDGE_CHECKPOINTS[stepIndex] || JUDGE_CHECKPOINTS[0];

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          data-tour-dock="true"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-2rem)] rounded-full border border-indigo-400/30 bg-[#0B1120]/95 px-4 py-2 text-slate-100 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-2xl"
        >
          <div className="flex flex-nowrap items-center gap-3">
            {/* Step badge */}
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
              <span className="font-num text-[11px] font-semibold text-indigo-300 whitespace-nowrap">
                {cp.step}/5
              </span>
            </div>

            <span className="h-4 w-px bg-white/15 shrink-0" />

            {/* 1-Line Judge Prompt */}
            <div className="min-w-0 flex items-center gap-2">
              <span className="text-[12px] font-semibold text-white whitespace-nowrap">
                {cp.title}
              </span>
              <span className="hidden lg:inline text-[11.5px] text-slate-400 truncate max-w-[290px]">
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
                className="inline-flex items-center gap-1 rounded-full bg-indigo-500 px-3 py-1 text-[11.5px] font-semibold text-white hover:bg-indigo-400 transition-colors whitespace-nowrap"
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
                  className="inline-flex h-7 items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/30 transition-colors"
                >
                  <CheckCircle2 className="h-3 w-3" />
                  Done
                </button>
              )}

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
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
