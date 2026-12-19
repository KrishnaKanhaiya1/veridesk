"use client";

import React, { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Pause,
  Play,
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
    title: "Dual-firewall interception",
    tab: "ingestion",
    summary: "Fires restricted T4 probe live against EgressGuard.",
    actionLabel: "Fire probe",
  },
  {
    step: 2,
    title: "Evidence X-Ray scan",
    tab: "facts",
    summary: "Steps verified RHP crops with brass scan-beam sweep.",
    actionLabel: "Inspect crops",
  },
  {
    step: 3,
    title: "Breach needle & aura",
    tab: "analytics",
    summary: "Sweeps bid to ₹700 Cr, breaching 15% cap live.",
    actionLabel: "Run sweep",
  },
  {
    step: 4,
    title: "Conflict resolution",
    tab: "conflicts",
    summary: "Compares T4 Booked CME vs T6 Tentative Pipeline.",
    actionLabel: "Open conflicts",
  },
  {
    step: 5,
    title: "Linter & audit chain",
    tab: "deliverables",
    summary: "Triggers bare-int attack + SHA-256 verification beam.",
    actionLabel: "Run audit",
  },
];

interface GuidedTourOverlayProps {
  open: boolean;
  stepIndex: number;
  demoPlaying: boolean;
  demoProgress: number;
  onToggleDemo: () => void;
  onStepChange: (idx: number) => void;
  onClose: () => void;
  onExecuteCheckpoint: (cp: TourCheckpoint) => void;
}

/**
 * Slim 48px bottom-center floating glass dock with built-in "Auto-play demo" Director Mode.
 * Never overlaps charts at 1366x768.
 */
export function GuidedTourOverlay({
  open,
  stepIndex,
  demoPlaying,
  demoProgress,
  onToggleDemo,
  onStepChange,
  onClose,
  onExecuteCheckpoint,
}: GuidedTourOverlayProps) {
  const prefersReduced = useReducedMotion();
  const [collapsed, setCollapsed] = useState(false);
  const cp = JUDGE_CHECKPOINTS[stepIndex] || JUDGE_CHECKPOINTS[0];

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          data-tour-dock="true"
          data-demo-playing={demoPlaying ? "true" : "false"}
          data-demo-act={cp.step}
          initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 12 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="fixed bottom-3 left-1/2 -translate-x-1/2 z-50 h-12 max-w-[calc(100vw-2rem)] rounded-md border desk-border-strong backdrop-blur-md bg-[var(--vd-surface)]/92 px-3.5 flex items-center overflow-hidden"
          style={{ boxShadow: "var(--vd-shadow-float)" }}
        >
          {/* Hairline brass progress rail along bottom edge during Auto-play */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[var(--vd-hairline)]"
          >
            <div
              className="h-full bg-[var(--vd-brass)] transition-[width] duration-100 ease-linear"
              style={{
                width: `${demoPlaying ? Math.min(100, Math.max(0, demoProgress * 100)) : ((stepIndex + 1) / JUDGE_CHECKPOINTS.length) * 100}%`,
                opacity: demoPlaying ? 1 : 0.45,
              }}
            />
          </div>

          {collapsed ? (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                className="text-xs font-medium ink hover:tone-brass whitespace-nowrap transition-colors"
              >
                Act {cp.step}/5 · {cp.title}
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
            <div className="flex flex-nowrap items-center gap-2.5">
              {/* Auto-play Director Mode Toggle */}
              <button
                type="button"
                data-autoplay-demo-btn="true"
                onClick={onToggleDemo}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors",
                  demoPlaying
                    ? "border border-[var(--vd-brass-border)] bg-[var(--vd-brass-soft)] tone-brass"
                    : "btn-primary"
                )}
              >
                {demoPlaying ? (
                  <>
                    <Pause className="h-3 w-3 stroke-[2]" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3 w-3 stroke-[2]" />
                    <span>Auto-play demo</span>
                  </>
                )}
              </button>

              <span className="h-4 w-px bg-[var(--vd-hairline)] shrink-0" />

              <span className="font-mono text-xs tone-brass font-medium whitespace-nowrap shrink-0">
                Act {cp.step}/5
              </span>

              <div className="min-w-0 flex items-center gap-2">
                <span className="text-xs font-medium ink whitespace-nowrap">
                  {cp.title}
                </span>
                <span className="hidden xl:inline text-xs ink-muted truncate max-w-[230px]">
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
                  className="btn-ghost rounded-sm px-2.5 h-7 text-xs font-medium whitespace-nowrap"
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
