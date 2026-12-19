"use client";

import React, { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Pause,
  Play,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { TabKey } from "@/types/veridesk";

export interface TourCheckpoint {
  step: number;
  title: string;
  tab: TabKey;
  caption: string;
  actionLabel: string;
}

export const JUDGE_CHECKPOINTS: TourCheckpoint[] = [
  {
    step: 1,
    title: "Live Packet Firewall",
    tab: "ingestion",
    caption: "Firing restricted T4 probe into EgressGuard hexagonal barrier…",
    actionLabel: "Fire Probe",
  },
  {
    step: 2,
    title: "Optical X-Ray Studio",
    tab: "facts",
    caption: "Laser-scanning archival RHP folio crops with live 2.2x loupe…",
    actionLabel: "Inspect Crop",
  },
  {
    step: 3,
    title: "36-Bar Bid Reactor",
    tab: "analytics",
    caption: "Sweeping Proposed Bid to ₹700 Cr — shifting shader crimson…",
    actionLabel: "Run Sweep",
  },
  {
    step: 4,
    title: "Conflict Vault Theater",
    tab: "conflicts",
    caption: "Comparing T4 Booked CME vs T6 Tentative DCM Pipeline Working…",
    actionLabel: "Open Vault",
  },
  {
    step: 5,
    title: "Linter & SHA-256 Chain",
    tab: "deliverables",
    caption: "Laser-scanning bare-integer bypass & cascading SHA-256 blocks…",
    actionLabel: "Run Audit",
  },
];

interface GuidedTourOverlayProps {
  open: boolean;
  stepIndex: number;
  demoPlaying: boolean;
  demoProgress: number;
  onToggleDemo: () => void;
  onStepChange: (idx: number) => void;
  onExecuteCheckpoint: (cp: TourCheckpoint) => void;
}

/**
 * Sleek floating bottom-center frosted glass Director Dock (<= 48px height).
 * Never overlaps charts at 1366x768.
 */
export function GuidedTourOverlay({
  open,
  stepIndex,
  demoPlaying,
  demoProgress,
  onToggleDemo,
  onStepChange,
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
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="fixed bottom-3 left-1/2 -translate-x-1/2 z-50 h-12 max-w-[calc(100vw-2rem)] rounded-full glass-panel px-3.5 flex items-center overflow-hidden"
          style={{ boxShadow: "var(--vd-shadow-float)" }}
        >
          {/* Progress rail */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 bottom-0 h-[2px] rounded-full bg-white/[0.08] overflow-hidden"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#3B82F6] via-[#E5A952] to-[#34D399] transition-[width] duration-100 ease-linear"
              style={{
                width: `${
                  demoPlaying
                    ? Math.min(100, Math.max(0, demoProgress * 100))
                    : ((stepIndex + 1) / JUDGE_CHECKPOINTS.length) * 100
                }%`,
              }}
            />
          </div>

          {collapsed ? (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="inline-flex items-center gap-2 text-xs font-medium ink hover:tone-brass whitespace-nowrap px-1"
            >
              <Play className="h-3 w-3 tone-brass fill-current" />
              <span>Act {cp.step}/5 · {cp.title}</span>
            </button>
          ) : (
            <div className="flex flex-nowrap items-center gap-2.5">
              <button
                type="button"
                data-autoplay-demo-btn="true"
                onClick={onToggleDemo}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors",
                  demoPlaying
                    ? "border border-[var(--vd-brass-border)] bg-[var(--vd-brass-soft)] tone-brass"
                    : "btn-primary"
                )}
              >
                {demoPlaying ? (
                  <>
                    <Pause className="h-3 w-3 stroke-[2.2]" />
                    <span>Pause Demo</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3 w-3 fill-current" />
                    <span>Play 60s Live Demo</span>
                  </>
                )}
              </button>

              <span className="h-4 w-px bg-[var(--vd-hairline)] shrink-0" />

              <span className="font-mono text-[11px] tone-brass font-medium whitespace-nowrap shrink-0">
                Act {cp.step}/5
              </span>

              <div className="min-w-0 flex items-center gap-2">
                <span className="text-xs font-medium ink whitespace-nowrap">
                  {cp.title}
                </span>
                <span className="hidden xl:inline text-xs ink-muted truncate max-w-[260px]">
                  {cp.caption}
                </span>
              </div>

              <span className="h-4 w-px bg-[var(--vd-hairline)] shrink-0" />

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={stepIndex === 0}
                  onClick={() => {
                    const prevIdx = Math.max(0, stepIndex - 1);
                    onStepChange(prevIdx);
                    onExecuteCheckpoint(JUDGE_CHECKPOINTS[prevIdx]);
                  }}
                  aria-label="Previous act"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full btn-ghost disabled:opacity-35"
                >
                  <ArrowLeft className="h-3.5 w-3.5 stroke-[1.6]" />
                </button>

                <button
                  type="button"
                  disabled={stepIndex === JUDGE_CHECKPOINTS.length - 1}
                  onClick={() => {
                    const nextIdx = Math.min(JUDGE_CHECKPOINTS.length - 1, stepIndex + 1);
                    onStepChange(nextIdx);
                    onExecuteCheckpoint(JUDGE_CHECKPOINTS[nextIdx]);
                  }}
                  aria-label="Next act"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full btn-ghost disabled:opacity-35"
                >
                  <ArrowRight className="h-3.5 w-3.5 stroke-[1.6]" />
                </button>

                <button
                  type="button"
                  onClick={() => setCollapsed(true)}
                  aria-label="Minimize demo dock"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full ink-muted hover:ink transition-colors"
                >
                  <ChevronDown className="h-3.5 w-3.5 stroke-[1.6]" />
                </button>
              </div>
            </div>
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
