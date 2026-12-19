"use client";

import React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { DealState, TabKey } from "@/types/veridesk";

interface PipelineStepperProps {
  deal: DealState;
  activeTab: TabKey;
  onJumpTab: (tab: TabKey) => void;
  onClose: () => void;
}

/**
 * Compact dropdown pipeline summary drawer anchored beneath the tab underline.
 */
export function PipelineStepper({
  deal,
  activeTab,
  onJumpTab,
  onClose,
}: PipelineStepperProps) {
  const openConflicts = deal.conflicts.filter(
    (c) => c.is_blocking || c.resolution_status === "OPEN"
  ).length;
  const totalSlots = deal.confidence_calibration_summary.total_slots;
  const totalMetrics = Object.keys(deal.metrics).length;
  const passChecks = deal.compliance_checks.filter(
    (c) => c.status === "PASS"
  ).length;
  const criticalVerified =
    deal.confidence_calibration_summary.critical_slots_verified >=
    deal.confidence_calibration_summary.critical_slots_total;

  const stages: Array<{
    id: number;
    label: string;
    detail: string;
    tab: TabKey;
    status: "done" | "warn" | "blocked";
  }> = [
    {
      id: 1,
      label: "Document ingestion",
      detail: `${deal.document_registry.length} sources hashed`,
      tab: "ingestion",
      status: "done",
    },
    {
      id: 2,
      label: "Slot extraction",
      detail: `${totalSlots} slots mapped`,
      tab: "facts",
      status: criticalVerified ? "done" : "blocked",
    },
    {
      id: 3,
      label: "Conflict triage",
      detail: openConflicts > 0 ? `${openConflicts} blocking` : "No blockers",
      tab: "conflicts",
      status: openConflicts > 0 ? "blocked" : "done",
    },
    {
      id: 4,
      label: "Decimal engine",
      detail: `${totalMetrics} formulas evaluated`,
      tab: "analytics",
      status: "done",
    },
    {
      id: 5,
      label: "Policy gate",
      detail: `${passChecks}/${deal.compliance_checks.length} checks pass`,
      tab: "analytics",
      status: deal.hard_block ? "blocked" : "done",
    },
    {
      id: 6,
      label: "IC recommendation",
      detail: deal.hard_block ? "Section 10 locked" : "Ready for sign-off",
      tab: "deliverables",
      status: deal.hard_block ? "warn" : "done",
    },
    {
      id: 7,
      label: "Audit chain",
      detail: `${deal.audit_summary.event_count} SHA-256 events`,
      tab: "deliverables",
      status: deal.audit_summary.valid ? "done" : "blocked",
    },
  ];

  return (
    <motion.div
      data-pipeline-drawer="true"
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
      className="absolute right-0 top-[calc(100%+1px)] z-30 w-[340px] rounded-b-md border-x border-b desk-border-strong desk-surface py-1.5"
      style={{ boxShadow: "var(--vd-shadow-float)" }}
    >
      <div className="divide-y divide-[var(--vd-hairline)]">
        {stages.map((st) => (
          <button
            key={st.id}
            type="button"
            onClick={() => onJumpTab(st.tab)}
            className={cn(
              "w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left text-xs row-hover",
              activeTab === st.tab && "bg-[var(--vd-surface-hover)]"
            )}
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full shrink-0",
                  st.status === "done" && "bg-[var(--vd-sage)]",
                  st.status === "warn" && "bg-[var(--vd-ochre)]",
                  st.status === "blocked" && "bg-[var(--vd-vermilion)]"
                )}
              />
              <span className="ink font-medium truncate">{st.label}</span>
            </span>
            <span className="ink-muted font-num whitespace-nowrap shrink-0">
              {st.detail}
            </span>
          </button>
        ))}
      </div>
      <div className="border-t desk-border px-4 py-2 flex items-center justify-between text-xs">
        <span className="tone-sage">EgressGuard: 0 bytes transmitted</span>
        <button
          type="button"
          onClick={onClose}
          className="ink-muted hover:ink transition-colors"
        >
          Close
        </button>
      </div>
    </motion.div>
  );
}
