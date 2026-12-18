import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { DealState } from "@/types/veridesk";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function toNumber(val: string | number | null | undefined, fallback = 0): number {
  if (val === null || val === undefined || val === "") return fallback;
  const parsed = Number(String(val).replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function formatInrCr(val: string | number | null | undefined, decimals = 2): string {
  if (val === null || val === undefined || val === "") return "—";
  const num = Number(String(val).replace(/,/g, ""));
  if (!Number.isFinite(num)) return String(val);
  const absFormatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(num));
  return `${num < 0 ? "-" : ""}₹${absFormatted} Cr`;
}

export function formatIndianInt(val: string | number | null | undefined): string {
  if (val === null || val === undefined || val === "") return "—";
  const num = Number(String(val).replace(/,/g, ""));
  if (!Number.isFinite(num)) return String(val);
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0,
  }).format(num);
}

export function getConclusionGateLabel(deal: DealState): {
  label: "READY_FOR_IC" | "CONDITIONAL" | "HARD_BLOCK";
  tone: "emerald" | "amber" | "crimson";
} {
  if (deal.hard_block) {
    return { label: "HARD_BLOCK", tone: "crimson" };
  }
  const hasConditional = deal.compliance_checks.some(
    (c) => c.status === "CONDITIONAL" || c.status === "MANUAL_REVIEW"
  );
  if (hasConditional) {
    return { label: "CONDITIONAL", tone: "amber" };
  }
  return { label: "READY_FOR_IC", tone: "emerald" };
}
