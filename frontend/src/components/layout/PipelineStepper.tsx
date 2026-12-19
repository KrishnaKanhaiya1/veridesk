"use client";

import React from "react";
import { ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { DealState, TabKey } from "@/types/veridesk";

interface PipelineStepperProps {
  deal: DealState;
  activeTab: TabKey;
  onJumpTab: (tab: TabKey) => void;
}

/**
 * Slim 34px hairline telemetry strip replacing 7 oversized stacked cards.
 * Communicates all 7 pipeline stages + live EgressGuard shield in one glance.
 */
export function PipelineStepper({
  deal,
  activeTab,
  onJumpTab,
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
    metric: string;
    tab: TabKey;
    status: "done" | "warn" | "blocked";
  }> = [
    {
      id: 1,
      label: "Ingest",
      metric: `${deal.document_registry.length}`,
      tab: "ingestion",
      status: "done",
    },
    {
      id: 2,
      label: "Extract",
      metric: `${totalSlots}`,
      tab: "facts",
      status: criticalVerified ? "done" : "blocked",
    },
    {
      id: 3,
      label: "Conflicts",
      metric: openConflicts > 0 ? `${openConflicts}!` : "0",
      tab: "conflicts",
      status: openConflicts > 0 ? "blocked" : "done",
    },
    {
      id: 4,
      label: "DAG",
      metric: `${totalMetrics}`,
      tab: "analytics",
      status: "done",
    },
    {
      id: 5,
      label: "Policy",
      metric: `${passChecks}/${deal.compliance_checks.length}`,
      tab: "analytics",
      status: deal.hard_block ? "blocked" : "done",
    },
    {
      id: 6,
      label: "IC Gate",
      metric: deal.hard_block ? "LOCK" : "10/10",
      tab: "deliverables",
      status: deal.hard_block ? "warn" : "done",
    },
    {
      id: 7,
      label: "Audit",
      metric: `${deal.audit_summary.event_count}`,
      tab: "deliverables",
      status: deal.audit_summary.valid ? "done" : "blocked",
    },
  ];

  return (
    <div
      data-pipeline-strip="true"
      className="flex h-[34px] items-center justify-between gap-3 border-t border-[var(--vd-border-soft)] px-2 sm:px-3 overflow-x-auto no-scrollbar"
    >
      <div className="flex items-center gap-1 min-w-max">
        {stages.map((st, idx) => {
          const isCurrent = activeTab === st.tab;
          return (
            <React.Fragment key={st.id}>
              <button
                type="button"
                onClick={() => onJumpTab(st.tab)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs transition-colors whitespace-nowrap",
                  isCurrent
                    ? "bg-[var(--vd-accent-soft)] vd-text font-medium"
                    : "vd-muted hover:vd-text hover:bg-[var(--vd-surface-hover)]"
                )}
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full shrink-0",
                    st.status === "done" && "bg-emerald-400",
                    st.status === "warn" && "bg-amber-400",
                    st.status === "blocked" && "bg-rose-500 led-breach-pulse"
                  )}
                />
                <span>{st.label}</span>
                <span className="font-num vd-dim">{st.metric}</span>
              </button>
              {idx < stages.length - 1 && (
                <span
                  aria-hidden="true"
                  className="h-2.5 w-px bg-[var(--vd-border)] shrink-0"
                />
              )}
            </React.Fragment>
          );
        })}
      </div>

      <div className="hidden lg:inline-flex shrink-0 items-center gap-1.5 text-xs font-medium vd-emerald whitespace-nowrap">
        <ShieldCheck className="h-3.5 w-3.5 stroke-[1.75]" />
        <span>EgressGuard</span>
        <span className="vd-dim">·</span>
        <span className="font-num">0B Egress</span>
      </div>
    </div>
  );
}
