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
      label: "Ingest & Firewall",
      detail: `${deal.document_registry.length} docs · SHA-256`,
      tab: "ingestion",
      status: "done",
      Icon: Database,
    },
    {
      id: 2,
      label: "Slot Extraction",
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
      label: "Conflict Triage",
      detail:
        openConflicts > 0
          ? `${openConflicts} blocking open`
          : `${deal.conflicts.length} triaged`,
      tab: "conflicts",
      status: openConflicts > 0 ? "blocked" : "done",
      Icon: GitCompare,
    },
    {
      id: 4,
      label: "28-Digit DAG",
      detail: `${totalMetrics} metrics · ${typeof timings.decimal_dag_ms === "number" ? `${timings.decimal_dag_ms}ms` : "0 drift"}`,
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
      detail: deal.hard_block ? "Sec 10 Suppressed" : "10/10 Linter PASS",
      tab: "deliverables",
      status: deal.hard_block ? "warn" : "done",
      Icon: deal.hard_block ? Lock : FileSpreadsheet,
    },
    {
      id: 7,
      label: "SHA-256 Audit",
      detail: `${deal.audit_summary.event_count} events · ${deal.audit_summary.valid ? "Valid" : "Alert"}`,
      tab: "deliverables",
      status: deal.audit_summary.valid ? "done" : "blocked",
      Icon: deal.audit_summary.valid ? CheckCircle2 : ShieldAlert,
    },
  ];

  return (
    <div className="surface-card rounded-xl p-2.5">
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
        {stages.map((st, idx) => {
          const Icon = st.Icon;
          const isCurrentTab = activeTab === st.tab;
          return (
            <motion.button
              key={st.id}
              type="button"
              onClick={() => onJumpTab(st.tab)}
              whileHover={{ y: -1 }}
              transition={{ duration: 0.14 }}
              className={cn(
                "group relative flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-all",
                isCurrentTab
                  ? "border-[#312E81]/40 bg-[#EFF6FF]/60"
                  : "border-slate-200/80 bg-slate-50/50 hover:bg-white hover:border-slate-300"
              )}
            >
              <div
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-md border",
                  st.status === "done" &&
                    "bg-[#ECFDF5] text-[#047857] border-emerald-200",
                  st.status === "warn" &&
                    "bg-[#FFFBEB] text-[#B45309] border-amber-200",
                  st.status === "blocked" &&
                    "bg-[#FFF1F2] text-[#BE123C] border-rose-200"
                )}
              >
                <Icon className="h-3.5 w-3.5 stroke-[1.75]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-[11px] font-semibold text-slate-900">
                    {idx + 1}. {st.label}
                  </span>
                </div>
                <p className="truncate text-[10px] font-num text-slate-500">
                  {st.detail}
                </p>
              </div>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
