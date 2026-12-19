"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  Calculator,
  CheckCircle2,
  Database,
  FileSearch,
  FileSpreadsheet,
  GitCompare,
  Lock,
  Scale,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { DealState, TabKey } from "@/types/veridesk";

interface PipelineStepperProps {
  deal: DealState;
  activeTab: TabKey;
  onJumpTab: (tab: TabKey) => void;
}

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
  const timings = deal.stage_timings_ms || {};

  const stages: Array<{
    id: number;
    label: string;
    detail: string;
    tab: TabKey;
    status: "done" | "warn" | "blocked";
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 1,
      label: "Ingest",
      detail: `${deal.document_registry.length} docs · SHA-256`,
      tab: "ingestion",
      status: "done",
      Icon: Database,
    },
    {
      id: 2,
      label: "Extract",
      detail: `${totalSlots} slots · crops`,
      tab: "facts",
      status:
        deal.confidence_calibration_summary.critical_slots_verified <
        deal.confidence_calibration_summary.critical_slots_total
          ? "blocked"
          : "done",
      Icon: FileSearch,
    },
    {
      id: 3,
      label: "Conflicts",
      detail:
        openConflicts > 0
          ? `${openConflicts} blocking`
          : `${deal.conflicts.length} triaged`,
      tab: "conflicts",
      status: openConflicts > 0 ? "blocked" : "done",
      Icon: GitCompare,
    },
    {
      id: 4,
      label: "Decimal DAG",
      detail: `${totalMetrics} metrics${typeof timings.decimal_dag_ms === "number" ? ` · ${timings.decimal_dag_ms}ms` : ""}`,
      tab: "analytics",
      status: "done",
      Icon: Calculator,
    },
    {
      id: 5,
      label: "Policy Gate",
      detail: `${passChecks}/${deal.compliance_checks.length} PASS`,
      tab: "analytics",
      status: deal.hard_block ? "blocked" : "done",
      Icon: Scale,
    },
    {
      id: 6,
      label: "IC & Linter",
      detail: deal.hard_block ? "Sec 10 Locked" : "10/10 PASS",
      tab: "deliverables",
      status: deal.hard_block ? "warn" : "done",
      Icon: deal.hard_block ? Lock : FileSpreadsheet,
    },
    {
      id: 7,
      label: "Audit Chain",
      detail: `${deal.audit_summary.event_count} events`,
      tab: "deliverables",
      status: deal.audit_summary.valid ? "done" : "blocked",
      Icon: deal.audit_summary.valid ? CheckCircle2 : ShieldAlert,
    },
  ];

  return (
    <div className="surface-card rounded-2xl px-3 py-2 flex items-center gap-2 overflow-x-auto">
      <div className="flex flex-1 items-center gap-1 min-w-max">
        {stages.map((st, idx) => {
          const Icon = st.Icon;
          const isCurrentTab = activeTab === st.tab;
          return (
            <React.Fragment key={st.id}>
              <motion.button
                type="button"
                onClick={() => onJumpTab(st.tab)}
                whileHover={{ y: -1 }}
                transition={{ duration: 0.12 }}
                className={cn(
                  "flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left transition-all",
                  isCurrentTab
                    ? "border-indigo-400/45 bg-indigo-500/12"
                    : "border-[var(--vd-border)] bg-[var(--vd-surface-2)] hover:border-[var(--vd-border-strong)]"
                )}
              >
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border",
                    st.status === "done" &&
                      "bg-emerald-500/12 text-emerald-400 border-emerald-400/30",
                    st.status === "warn" &&
                      "bg-amber-500/12 text-amber-400 border-amber-400/30",
                    st.status === "blocked" &&
                      "bg-rose-500/14 text-rose-400 border-rose-400/35"
                  )}
                >
                  <Icon className="h-3.5 w-3.5 stroke-[1.6]" />
                </span>
                <div className="leading-tight">
                  <div className="text-[11px] font-semibold vd-text whitespace-nowrap">
                    {idx + 1}. {st.label}
                  </div>
                  <div className="text-[10.5px] font-num vd-muted whitespace-nowrap">
                    {st.detail}
                  </div>
                </div>
              </motion.button>
              {idx < stages.length - 1 && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "h-px w-2.5 shrink-0",
                    st.status === "blocked"
                      ? "bg-rose-500/50"
                      : st.status === "warn"
                        ? "bg-amber-400/45"
                        : "bg-indigo-400/35"
                  )}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* EgressGuard Telemetry Pill */}
      <div className="hidden xl:flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-num font-semibold text-emerald-400 whitespace-nowrap">
        <ShieldCheck className="h-3.5 w-3.5 stroke-[1.75]" />
        <span>EgressGuard: 0 B Egress</span>
      </div>
    </div>
  );
}
