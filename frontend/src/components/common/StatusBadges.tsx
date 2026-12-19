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
    VALUE:
      "bg-[var(--vd-emerald-soft)] vd-emerald border-[var(--vd-emerald-border)]",
    NIL: "bg-[var(--vd-accent-soft)] vd-accent border-[var(--vd-accent-border)]",
    NOT_APPLICABLE: "surface-sub vd-muted border-[var(--vd-border)]",
    NOT_FOUND:
      "bg-[var(--vd-rose-soft)] vd-rose border-[var(--vd-rose-border)]",
    REDACTED:
      "bg-[var(--vd-amber-soft)] vd-amber border-[var(--vd-amber-border)]",
    CONFLICT:
      "bg-[var(--vd-rose-soft)] vd-rose border-[var(--vd-rose-border)] font-semibold",
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${map[state]}`}
    >
      {state}
    </span>
  );
}

export function ComplianceBadge({ status }: { status: ComplianceStatus }) {
  const map: Record<ComplianceStatus, string> = {
    PASS: "bg-[var(--vd-emerald-soft)] vd-emerald border-[var(--vd-emerald-border)]",
    CONDITIONAL:
      "bg-[var(--vd-amber-soft)] vd-amber border-[var(--vd-amber-border)]",
    MANUAL_REVIEW:
      "bg-[var(--vd-amber-soft)] vd-amber border-[var(--vd-amber-border)]",
    FAIL: "bg-[var(--vd-rose-soft)] vd-rose border-[var(--vd-rose-border)]",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${map[status]}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full shrink-0 ${
          status === "PASS"
            ? "bg-emerald-400"
            : status === "FAIL"
              ? "bg-rose-500 led-breach-pulse"
              : "bg-amber-400"
        }`}
      />
      {status}
    </span>
  );
}

export function TierBadge({ tier }: { tier: SourceTier }) {
  const map: Record<SourceTier, string> = {
    T1: "bg-[var(--vd-accent-soft)] vd-accent border-[var(--vd-accent-border)]",
    T2: "bg-cyan-500/12 vd-cyan border-cyan-500/30",
    T3: "bg-violet-500/12 vd-violet border-violet-500/30",
    T4: "bg-[var(--vd-rose-soft)] vd-rose border-[var(--vd-rose-border)]",
    T5: "bg-[var(--vd-amber-soft)] vd-amber border-[var(--vd-amber-border)]",
    T6: "surface-sub vd-muted border-[var(--vd-border)]",
  };
  return (
    <span
      className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-mono font-semibold border whitespace-nowrap ${map[tier]}`}
    >
      {tier}
    </span>
  );
}

export function ConfidentialityBadge({ level }: { level: Confidentiality }) {
  const isRestricted = level !== "PUBLIC";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${
        isRestricted
          ? "bg-[var(--vd-rose-soft)] vd-rose border-[var(--vd-rose-border)]"
          : "bg-[var(--vd-emerald-soft)] vd-emerald border-[var(--vd-emerald-border)]"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full shrink-0 ${
          isRestricted ? "bg-rose-500" : "bg-emerald-500"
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
    HIGH: "bg-[var(--vd-emerald-soft)] vd-emerald border-[var(--vd-emerald-border)]",
    MEDIUM:
      "bg-[var(--vd-amber-soft)] vd-amber border-[var(--vd-amber-border)]",
    LOW_REVIEW:
      "bg-[var(--vd-rose-soft)] vd-rose border-[var(--vd-rose-border)]",
  };
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium border whitespace-nowrap ${map[bucket]}`}
    >
      {bucket}
    </span>
  );
}
