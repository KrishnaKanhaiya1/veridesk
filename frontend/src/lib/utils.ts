import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { DealState } from "@/types/veridesk";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function toNumber(
  val: string | number | null | undefined,
  fallback = 0
): number {
  if (val === null || val === undefined || val === "") return fallback;
  const parsed = Number(String(val).replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function formatInrCr(
  val: string | number | null | undefined,
  decimals = 2
): string {
  if (val === null || val === undefined || val === "") return "—";
  const num = Number(String(val).replace(/,/g, ""));
  if (!Number.isFinite(num)) return String(val);
  const absFormatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(num));
  return `${num < 0 ? "-" : ""}₹${absFormatted} Cr`;
}

export function formatIndianInt(
  val: string | number | null | undefined
): string {
  if (val === null || val === undefined || val === "") return "—";
  const num = Number(String(val).replace(/,/g, ""));
  if (!Number.isFinite(num)) return String(val);
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0,
  }).format(num);
}

export function getConclusionGateLabel(deal: DealState): {
  label: "READY" | "CONDITIONAL" | "HARD_BLOCK";
  fullLabel: "READY_FOR_IC" | "CONDITIONAL" | "HARD_BLOCK";
  tone: "emerald" | "amber" | "crimson";
} {
  if (deal.hard_block) {
    return { label: "HARD_BLOCK", fullLabel: "HARD_BLOCK", tone: "crimson" };
  }
  const hasConditional = deal.compliance_checks.some(
    (c) => c.status === "CONDITIONAL" || c.status === "MANUAL_REVIEW"
  );
  if (hasConditional) {
    return { label: "CONDITIONAL", fullLabel: "CONDITIONAL", tone: "amber" };
  }
  return { label: "READY", fullLabel: "READY_FOR_IC", tone: "emerald" };
}

function parseCapFromThreshold(threshold?: string | null): number | null {
  if (!threshold) return null;
  const m = threshold.match(/₹?\s*([\d,]+(?:\.\d+)?)\s*Cr/i);
  if (!m) return null;
  const val = Number(m[1].replace(/,/g, ""));
  return Number.isFinite(val) && val > 0 ? val : null;
}

export interface LiveExposureSnapshot {
  isSme: boolean;
  primaryCapCr: number;
  primaryExistingCr: number;
  primaryTotalUsedCr: number;
  primaryHeadroomCr: number;
  primaryUtilPct: number;
  pipelinePct: number;
  bidPct: number;
  maxSafeBidCr: number;
  isBreach: boolean;
  rbiCapCr: number;
  rbiUsedCr: number;
  rbiUtilPct: number;
  rbiHeadroomCr: number;
  scripCapCr: number;
  scripUtilPct: number;
  scripHeadroomCr: number;
  liveBidLots: number;
  live25xAllotCr: number;
  live25xHoldingPct: number;
  liveStopLossPrice: number;
}

/**
 * Dynamically derives ALL exposure caps, headroom, lot counts & 25x allotment
 * directly from backend `DealState` (zero hardcoded AU Bank constants!).
 */
export function deriveLiveExposure(
  deal: DealState,
  previewBidCr?: number,
  previewPriceHigh?: number
): LiveExposureSnapshot {
  const isSme = deal.deal_profile === "SME";
  const primaryId = isSme ? "LIM_SME_1_5" : "LIM_MAINBOARD_15";
  const primaryCheck = deal.compliance_checks.find((c) => c.rule_id === primaryId);
  const regCheck = deal.compliance_checks.find((c) => c.rule_id === "LIM_REG_CME_20");
  const scripCheck = deal.compliance_checks.find((c) => c.rule_id === "LIM_SINGLE_SCRIP_10");

  const baseBid = toNumber(deal.bid_params.proposed_bid_cr, 0);
  const bid = previewBidCr !== undefined ? previewBidCr : baseBid;
  const exEq = toNumber(deal.exposure_params.existing_equity_cr, 0);
  const exMb = toNumber(deal.exposure_params.existing_mainboard_pipeline_cr, 0);
  const exSme = toNumber(deal.exposure_params.existing_sme_exposure_cr, 0);
  const primaryExisting = isSme ? exSme : exMb;
  const totalExistingAll = exEq + exMb + exSme;

  const cb = deal.role_context.capital_base;
  const unmaskedNw = !cb.masked ? toNumber(cb.networth_cr, 0) : 0;
  const unmaskedPaidup = !cb.masked ? toNumber(cb.paidup_capital_and_reserves_cr, 0) : 0;

  // Derive cap cleanly: unmasked capital base -> threshold text -> actual + headroom invariant
  const primaryCapFromCheck =
    primaryCheck?.actual_decimal !== null &&
    primaryCheck?.actual_decimal !== undefined &&
    primaryCheck?.headroom !== null &&
    primaryCheck?.headroom !== undefined
      ? toNumber(primaryCheck.actual_decimal, 0) + toNumber(primaryCheck.headroom, 0)
      : primaryExisting + baseBid + toNumber(primaryCheck?.headroom, 0);

  const primaryCapCr =
    unmaskedNw > 0
      ? unmaskedNw * (isSme ? 0.015 : 0.15)
      : parseCapFromThreshold(primaryCheck?.threshold) ?? Math.max(0, primaryCapFromCheck);

  const rbiCapFromCheck =
    regCheck?.actual_decimal !== null &&
    regCheck?.actual_decimal !== undefined &&
    regCheck?.headroom !== null &&
    regCheck?.headroom !== undefined
      ? toNumber(regCheck.actual_decimal, 0) + toNumber(regCheck.headroom, 0)
      : totalExistingAll + baseBid + toNumber(regCheck?.headroom, 0);

  const rbiCapCr =
    unmaskedPaidup > 0
      ? unmaskedPaidup * 0.2
      : parseCapFromThreshold(regCheck?.threshold) ?? Math.max(0, rbiCapFromCheck);

  const scripCapFromCheck =
    scripCheck?.actual_decimal !== null &&
    scripCheck?.actual_decimal !== undefined &&
    scripCheck?.headroom !== null &&
    scripCheck?.headroom !== undefined
      ? toNumber(scripCheck.actual_decimal, 0) + toNumber(scripCheck.headroom, 0)
      : baseBid + toNumber(scripCheck?.headroom, 0);

  const scripCapCr =
    unmaskedNw > 0
      ? unmaskedNw * 0.1
      : parseCapFromThreshold(scripCheck?.threshold) ?? Math.max(0, scripCapFromCheck);

  const primaryTotalUsedCr = primaryExisting + bid;
  const primaryHeadroomCr = primaryCapCr - primaryTotalUsedCr;
  const primaryUtilPct = primaryCapCr > 0 ? (primaryTotalUsedCr / primaryCapCr) * 100 : 0;
  const pipelinePct = primaryCapCr > 0 ? (primaryExisting / primaryCapCr) * 100 : 0;
  const bidPct = Math.max(0, primaryUtilPct - pipelinePct);
  const maxSafeBidCr = Math.max(0, primaryCapCr - primaryExisting);

  const rbiUsedCr = totalExistingAll + bid;
  const rbiHeadroomCr = rbiCapCr - rbiUsedCr;
  const rbiUtilPct = rbiCapCr > 0 ? (rbiUsedCr / rbiCapCr) * 100 : 0;

  const scripHeadroomCr = scripCapCr - bid;
  const scripUtilPct = scripCapCr > 0 ? (bid / scripCapCr) * 100 : 0;

  const isBreach =
    primaryHeadroomCr < 0 || rbiHeadroomCr < 0 || scripHeadroomCr < 0;

  const priceHigh =
    previewPriceHigh !== undefined
      ? previewPriceHigh
      : toNumber(deal.slots.upper_price_band?.decimal_value, 0);
  const lotSize = Math.max(1, toNumber(deal.slots.lot_size?.decimal_value, 1));
  const postShares = toNumber(deal.slots.post_issue_shares?.decimal_value, 0);

  const liveBidLots =
    priceHigh > 0 ? Math.floor((bid * 1e7) / (priceHigh * lotSize)) : 0;
  const live25xAllotCr = bid / 25;
  const live25xShares = priceHigh > 0 ? (live25xAllotCr * 1e7) / priceHigh : 0;
  const live25xHoldingPct = postShares > 0 ? (live25xShares / postShares) * 100 : 0;
  const liveStopLossPrice = priceHigh * 0.95;

  return {
    isSme,
    primaryCapCr,
    primaryExistingCr: primaryExisting,
    primaryTotalUsedCr,
    primaryHeadroomCr,
    primaryUtilPct,
    pipelinePct,
    bidPct,
    maxSafeBidCr,
    isBreach,
    rbiCapCr,
    rbiUsedCr,
    rbiUtilPct,
    rbiHeadroomCr,
    scripCapCr,
    scripUtilPct,
    scripHeadroomCr,
    liveBidLots,
    live25xAllotCr,
    live25xHoldingPct,
    liveStopLossPrice,
  };
}
