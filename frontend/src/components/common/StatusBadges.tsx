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
    VALUE: "bg-[#ECFDF5] text-[#047857] border-emerald-200",
    NIL: "bg-[#EFF6FF] text-[#1D4ED8] border-blue-200",
    NOT_APPLICABLE: "bg-slate-100 text-slate-600 border-slate-200",
    NOT_FOUND: "bg-[#FFF1F2] text-[#BE123C] border-rose-200",
    REDACTED: "bg-[#FFFBEB] text-[#B45309] border-amber-200",
    CONFLICT: "bg-[#FFF1F2] text-[#BE123C] border-rose-300 font-semibold",
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-mono font-medium tracking-tight ${map[state]}`}
    >
      {state}
    </span>
  );
}

export function ComplianceBadge({ status }: { status: ComplianceStatus }) {
  const map: Record<ComplianceStatus, string> = {
    PASS: "bg-[#ECFDF5] text-[#047857] border-emerald-200",
    CONDITIONAL: "bg-[#FFFBEB] text-[#B45309] border-amber-200",
    MANUAL_REVIEW: "bg-amber-50 text-amber-800 border-amber-300",
    FAIL: "bg-[#FFF1F2] text-[#BE123C] border-rose-300",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-[11px] font-mono font-semibold ${map[status]}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          status === "PASS"
            ? "bg-emerald-600"
            : status === "FAIL"
              ? "bg-rose-600"
              : "bg-amber-600"
        }`}
      />
      {status}
    </span>
  );
}

export function TierBadge({ tier }: { tier: SourceTier }) {
  const map: Record<SourceTier, string> = {
    T1: "bg-[#0F1429] text-white border-[#0F1429]",
    T2: "bg-[#EFF6FF] text-[#1D4ED8] border-blue-200",
    T3: "bg-indigo-50 text-indigo-700 border-indigo-200",
    T4: "bg-[#5B2C6F]/10 text-[#5B2C6F] border-[#5B2C6F]/25",
    T5: "bg-[#FFFBEB] text-[#B45309] border-amber-200",
    T6: "bg-slate-100 text-slate-600 border-slate-200",
  };
  return (
    <span
      className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-mono font-semibold border ${map[tier]}`}
    >
      {tier}
    </span>
  );
}

export function ConfidentialityBadge({ level }: { level: Confidentiality }) {
  const isRestricted = level !== "PUBLIC";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-mono font-semibold ${
        isRestricted
          ? "bg-[#FFF1F2] text-[#BE123C] border-rose-200"
          : "bg-[#ECFDF5] text-[#047857] border-emerald-200"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          isRestricted ? "bg-rose-600" : "bg-emerald-600"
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
    HIGH: "bg-emerald-50 text-emerald-700 border-emerald-200",
    MEDIUM: "bg-amber-50 text-amber-700 border-amber-200",
    LOW_REVIEW: "bg-rose-50 text-rose-700 border-rose-200",
  };
  return (
    <span
      className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-mono font-semibold border ${map[bucket]}`}
    >
      {bucket}
    </span>
  );
}
