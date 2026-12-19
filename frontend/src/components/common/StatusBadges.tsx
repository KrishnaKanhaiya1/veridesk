"use client";

import React from "react";
import {
  ComplianceStatus,
  ConfidenceBucket,
  Confidentiality,
  SlotState,
  SourceTier,
} from "@/types/veridesk";

function dotColor(kind: "sage" | "ochre" | "vermilion" | "brass" | "muted") {
  switch (kind) {
    case "sage":
      return "bg-[var(--vd-sage)]";
    case "ochre":
      return "bg-[var(--vd-ochre)]";
    case "vermilion":
      return "bg-[var(--vd-vermilion)]";
    case "brass":
      return "bg-[var(--vd-brass)]";
    default:
      return "bg-[var(--vd-ink-muted)]";
  }
}

export function SlotStateBadge({ state }: { state: SlotState }) {
  const cfg: Record<
    SlotState,
    { label: string; dot: "sage" | "ochre" | "vermilion" | "brass" | "muted"; cls: string }
  > = {
    VALUE: { label: "Value", dot: "sage", cls: "ink-2" },
    NIL: { label: "Nil", dot: "brass", cls: "tone-brass" },
    NOT_APPLICABLE: { label: "N/A", dot: "muted", cls: "ink-muted" },
    NOT_FOUND: { label: "Missing", dot: "vermilion", cls: "tone-vermilion font-medium" },
    REDACTED: { label: "Redacted", dot: "ochre", cls: "tone-ochre" },
    CONFLICT: { label: "Conflict", dot: "vermilion", cls: "tone-vermilion font-medium" },
  };
  const item = cfg[state];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap ${item.cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${dotColor(item.dot)}`} />
      <span>{item.label}</span>
    </span>
  );
}

export function ComplianceBadge({ status }: { status: ComplianceStatus }) {
  const cfg: Record<
    ComplianceStatus,
    { label: string; dot: "sage" | "ochre" | "vermilion"; cls: string }
  > = {
    PASS: { label: "Pass", dot: "sage", cls: "tone-sage" },
    CONDITIONAL: { label: "Conditional", dot: "ochre", cls: "tone-ochre" },
    MANUAL_REVIEW: { label: "Review", dot: "ochre", cls: "tone-ochre" },
    FAIL: { label: "Fail", dot: "vermilion", cls: "tone-vermilion" },
  };
  const item = cfg[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${item.cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${dotColor(item.dot)}`} />
      <span>{item.label}</span>
    </span>
  );
}

export function TierBadge({ tier }: { tier: SourceTier }) {
  return (
    <span
      className={`inline-flex items-center font-mono text-xs whitespace-nowrap ${
        tier === "T1"
          ? "tone-brass font-medium"
          : tier === "T4"
            ? "tone-vermilion font-medium"
            : tier === "T5"
              ? "tone-ochre"
              : "ink-muted"
      }`}
    >
      {tier}
    </span>
  );
}

export function ConfidentialityBadge({ level }: { level: Confidentiality }) {
  const isRestricted = level !== "PUBLIC";
  const label =
    level === "PUBLIC"
      ? "Public"
      : level === "RESTRICTED"
        ? "Restricted"
        : level === "CONFIDENTIAL"
          ? "Confidential"
          : "Internal";
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap ${
        isRestricted ? "tone-vermilion" : "tone-sage"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full shrink-0 ${
          isRestricted ? "bg-[var(--vd-vermilion)]" : "bg-[var(--vd-sage)]"
        }`}
      />
      <span>{label}</span>
    </span>
  );
}

export function ConfidenceBucketBadge({
  bucket,
}: {
  bucket: ConfidenceBucket;
}) {
  const cfg: Record<ConfidenceBucket, { label: string; cls: string }> = {
    HIGH: { label: "High", cls: "tone-sage" },
    MEDIUM: { label: "Medium", cls: "tone-ochre" },
    LOW_REVIEW: { label: "Needs review", cls: "tone-vermilion" },
  };
  return (
    <span className={`text-xs font-medium whitespace-nowrap ${cfg[bucket].cls}`}>
      {cfg[bucket].label}
    </span>
  );
}
