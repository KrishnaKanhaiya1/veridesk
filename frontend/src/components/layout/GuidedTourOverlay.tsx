"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  Minimize2,
  Sparkles,
  X,
} from "lucide-react";
import { TabKey } from "@/types/veridesk";

export interface TourCheckpoint {
  step: number;
  title: string;
  sectionRef: string;
  tab: TabKey;
  summary: string;
  actionHint: string;
  actionLabel?: string;
}

export const JUDGE_CHECKPOINTS: TourCheckpoint[] = [
  {
    step: 1,
    title: "Table Validation & Crop Verifier",
    sectionRef: "Sec 11.1",
    tab: "facts",
    summary:
      "Inspect 6-state slot semantics: Fresh Issue = NIL (not #VALUE!), Q1 FY27 loss guard, and empirical confidence calibration.",
    actionHint: "Click any slot row (e.g., fy26_pat_cr) to zoom its PDF PNG crop.",
    actionLabel: "Open Facts & Sample Crop",
  },
  {
    step: 2,
    title: "Valuation DAG & What-If Bid Simulator",
    sectionRef: "Sec 11.2",
    tab: "analytics",
    summary:
      "Verify 28-digit Decimal math (78.81x P/E, OFS-safe 7.25x P/B), Q1 FY27 stub chart, Anchor Donut, and Formula Lineage.",
    actionHint:
      "Move Upper Price Band to ₹750 or adjust Proposed Bid to watch live recalculation.",
    actionLabel: "Jump to Analytics Simulator",
  },
  {
    step: 3,
    title: "Policy Limit Breach Check (15% Cap)",
    sectionRef: "Sec 11.3",
    tab: "analytics",
    summary:
      "Current Mainboard headroom at ₹595 Cr bid is ₹20.20 Cr. Pushing bid above ₹615.20 Cr breaches the 15% Networth cap.",
    actionHint:
      "Trigger a ₹700 Cr bid simulation to flip LIM_MAINBOARD_15 to FAIL + HARD_BLOCK.",
    actionLabel: "Simulate ₹700 Cr Breach",
  },
  {
    step: 4,
    title: "Non-Silent Source Conflict & Lock",
    sectionRef: "Sec 11.4",
    tab: "conflicts",
    summary:
      "Disagreements between Booked CME (₹902.71 Cr) and DCM Pipeline (₹2,345.66 Cr) or injected T5 conflicts trigger HARD_BLOCK.",
    actionHint:
      "Review side-by-side Tier candidates or inject an adversarial conflict.",
    actionLabel: "Inspect Conflict Queue",
  },
  {
    step: 5,
    title: "Override, Numeric Linter & SHA-256 Chain",
    sectionRef: "Sec 11.5",
    tab: "deliverables",
    summary:
      "Unlock HARD_BLOCK with rationale, inject a ₹855 Cr / 78.83x hallucination in the Linter Playground, and verify the SHA-256 ledger.",
    actionHint:
      "Open Tab 5 for IC Note preview, Linter Playground, Benchmark & Audit Chain.",
    actionLabel: "Open Deliverables & Audit",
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
  const [minimized, setMinimized] = React.useState(false);
  const cp = JUDGE_CHECKPOINTS[stepIndex] || JUDGE_CHECKPOINTS[0];

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.96 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          className="fixed bottom-5 left-5 z-50 w-[360px] max-w-[calc(100vw-2rem)] rounded-2xl border border-[#312E81]/30 bg-[#0F1429] text-white shadow-[0_24px_48px_-16px_rgba(15,20,41,0.55)]"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10">
            <div className="flex items-center gap-2">
              <div className="flex h-6 w-6 items-center justify-center rounded-md bg-gradient-to-br from-[#5B2C6F] to-[#4338CA]">
                <Compass className="h-3.5 w-3.5 text-white" />
              </div>
              <div>
                <p className="text-xs font-bold tracking-tight">
                  90s Judge Walkthrough
                </p>
                <p className="text-[10px] font-mono text-indigo-200">
                  Checkpoint {cp.step}/5 · {cp.sectionRef}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setMinimized((m) => !m)}
                className="rounded-md p-1 text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
                aria-label="Minimize walkthrough"
              >
                <Minimize2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-md p-1 text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
                aria-label="Close walkthrough"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {!minimized && (
            <div className="p-4 space-y-3">
              {/* Progress Dots */}
              <div className="flex items-center gap-1.5">
                {JUDGE_CHECKPOINTS.map((item, idx) => (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => onStepChange(idx)}
                    className={`h-1.5 flex-1 rounded-full transition-all ${
                      idx === stepIndex
                        ? "bg-amber-400"
                        : idx < stepIndex
                          ? "bg-emerald-400"
                          : "bg-white/20 hover:bg-white/35"
                    }`}
                    aria-label={`Jump to checkpoint ${item.step}`}
                  />
                ))}
              </div>

              <div>
                <h3 className="text-sm font-bold text-white">{cp.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  {cp.summary}
                </p>
              </div>

              <div className="rounded-lg bg-white/[0.06] border border-white/10 p-2.5 text-[11px] text-indigo-100 flex items-start gap-2">
                <Sparkles className="h-3.5 w-3.5 text-amber-300 shrink-0 mt-0.5" />
                <span>{cp.actionHint}</span>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={stepIndex === 0}
                    onClick={() => onStepChange(Math.max(0, stepIndex - 1))}
                    className="rounded-lg border border-white/15 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 disabled:opacity-40 transition-colors inline-flex items-center gap-1"
                  >
                    <ArrowLeft className="h-3 w-3" />
                    Prev
                  </button>
                  {stepIndex < JUDGE_CHECKPOINTS.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => {
                        const nextIdx = stepIndex + 1;
                        onStepChange(nextIdx);
                        onExecuteCheckpoint(JUDGE_CHECKPOINTS[nextIdx]);
                      }}
                      className="rounded-lg border border-white/15 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors inline-flex items-center gap-1"
                    >
                      Next
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onClose}
                      className="rounded-lg bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30 transition-colors inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      Done
                    </button>
                  )}
                </div>

                {cp.actionLabel && (
                  <button
                    type="button"
                    onClick={() => onExecuteCheckpoint(cp)}
                    className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-[#0F1429] hover:bg-amber-300 transition-colors"
                  >
                    {cp.actionLabel}
                  </button>
                )}
              </div>
            </div>
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
