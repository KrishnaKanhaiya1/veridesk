"use client";

import React from "react";
import {
  ComplianceStatus,
  ConfidenceBucket,
  Confidentiality,
  SlotState,
  SourceTier,
} from "@/types/veridesk";

export function SlotStateBadge({ state }: { state: SlotState }) {
  const map: Record<SlotState, string> = {
    VALUE: "bg-emerald-500/12 text-emerald-300 border-emerald-400/25",
    NIL: "bg-indigo-500/15 text-indigo-200 border-indigo-400/30",
    NOT_APPLICABLE: "bg-white/[0.06] text-slate-400 border-white/10",
    NOT_FOUND: "bg-rose-500/15 text-rose-300 border-rose-400/35",
    REDACTED: "bg-amber-500/15 text-amber-300 border-amber-400/30",
    CONFLICT: "bg-rose-500/20 text-rose-200 border-rose-400/45 font-semibold",
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium tracking-tight ${map[state]}`}
    >
      {state}
    </span>
  );
}

export function ComplianceBadge({ status }: { status: ComplianceStatus }) {
  const map: Record<ComplianceStatus, string> = {
    PASS: "bg-emerald-500/12 text-emerald-300 border-emerald-400/30",
    CONDITIONAL: "bg-amber-500/12 text-amber-300 border-amber-400/30",
    MANUAL_REVIEW: "bg-amber-500/18 text-amber-200 border-amber-400/40",
    FAIL: "bg-rose-500/18 text-rose-200 border-rose-400/45",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${map[status]}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          status === "PASS"
            ? "bg-emerald-400"
            : status === "FAIL"
              ? "bg-rose-400 led-breach-pulse"
              : "bg-amber-400"
        }`}
      />
      {status}
    </span>
  );
}

export function TierBadge({ tier }: { tier: SourceTier }) {
  const map: Record<SourceTier, string> = {
    T1: "bg-indigo-500/25 text-indigo-100 border-indigo-400/40",
    T2: "bg-cyan-500/15 text-cyan-200 border-cyan-400/30",
    T3: "bg-violet-500/20 text-violet-200 border-violet-400/35",
    T4: "bg-rose-500/15 text-rose-200 border-rose-400/35",
    T5: "bg-amber-500/15 text-amber-200 border-amber-400/30",
    T6: "bg-white/[0.07] text-slate-300 border-white/15",
  };
  return (
    <span
      className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10.5px] font-mono font-semibold border ${map[tier]}`}
    >
      {tier}
    </span>
  );
}

export function ConfidentialityBadge({ level }: { level: Confidentiality }) {
  const isRestricted = level !== "PUBLIC";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold ${
        isRestricted
          ? "bg-rose-500/12 text-rose-300 border-rose-400/30"
          : "bg-emerald-500/12 text-emerald-300 border-emerald-400/25"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          isRestricted ? "bg-rose-400" : "bg-emerald-400"
        }`}
      />
      {level}
    </span>
  );
}

export function ConfidenceBucketBadge({
  bucket,
}: {
  bucket: ConfidenceBucket;
}) {
  const map: Record<ConfidenceBucket, string> = {
    HIGH: "bg-emerald-500/12 text-emerald-300 border-emerald-400/25",
    MEDIUM: "bg-amber-500/12 text-amber-300 border-amber-400/30",
    LOW_REVIEW: "bg-rose-500/15 text-rose-300 border-rose-400/35",
  };
  return (
    <span
      className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10.5px] font-semibold border ${map[bucket]}`}
    >
      {bucket}
    </span>
  );
}
