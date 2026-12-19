"use client";

import React from "react";
import { AlertOctagon, ShieldCheck } from "lucide-react";
import { AnimatedNumber } from "@/components/common/AnimatedNumber";
import { cn, deriveLiveExposure } from "@/lib/utils";
import { DealState } from "@/types/veridesk";

interface HeadroomGaugeProps {
  deal: DealState;
  previewBidCr?: number;
  previewPriceHigh?: number;
}

const SEGMENTS = 24;

export function HeadroomGauge({
  deal,
  previewBidCr,
  previewPriceHigh,
}: HeadroomGaugeProps) {
  const snap = deriveLiveExposure(deal, previewBidCr, previewPriceHigh);
  const litCount = Math.min(
    SEGMENTS,
    Math.max(0, Math.round((snap.primaryUtilPct / 100) * SEGMENTS))
  );
  const pipelineSegs = Math.min(
    SEGMENTS,
    Math.max(0, Math.round((snap.pipelinePct / 100) * SEGMENTS))
  );

  return (
    <div
      data-headroom-gauge="true"
      className={cn(
        "rounded-2xl border p-4 transition-colors space-y-3.5",
        snap.isBreach
          ? "border-rose-500/50 bg-rose-950/35 shadow-[0_0_28px_-10px_rgba(244,63,94,0.55)]"
          : "surface-sub"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[10.5px] font-mono uppercase tracking-wider vd-muted">
            {snap.isSme ? "SME Envelope (1.5% NW)" : "Mainboard Cap (15% NW)"}
          </p>
          <p className="text-[12.5px] font-bold vd-text mt-0.5">
            {snap.isSme ? "Active SME Total Cap" : "Active Mainboard Exposure"}
          </p>
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10.5px] font-num font-bold whitespace-nowrap",
            snap.isBreach
              ? "bg-rose-600 text-white border-rose-400 led-breach-pulse"
              : "bg-emerald-500/15 text-emerald-400 border-emerald-400/35"
          )}
        >
          {snap.isBreach ? (
            <AlertOctagon className="h-3 w-3" />
          ) : (
            <ShieldCheck className="h-3 w-3" />
          )}
          {snap.isBreach ? "BREACH · HARD_BLOCK" : "WITHIN CAP"}
        </span>
      </div>

      {/* Hero Utilization Readout */}
      <div className="flex items-baseline justify-between gap-2">
        <div
          className={cn(
            "text-[32px] leading-none font-bold tracking-[-0.03em] font-num",
            snap.isBreach
              ? "text-rose-400"
              : snap.primaryUtilPct > 92
                ? "text-amber-400"
                : "text-emerald-400"
          )}
        >
          {snap.primaryUtilPct.toFixed(2)}%
        </div>
        <span className="text-[11px] font-num vd-muted">
          {snap.isBreach
            ? `Over ceiling by ₹${Math.abs(snap.primaryHeadroomCr).toFixed(2)} Cr`
            : `Max safe bid: ₹${snap.maxSafeBidCr.toFixed(2)} Cr`}
        </span>
      </div>

      {/* 24-Segment Glowing LED Utilization Bar */}
      <div
        className="grid gap-1"
        style={{ gridTemplateColumns: `repeat(${SEGMENTS}, minmax(0, 1fr))` }}
        aria-label={`Utilization ${snap.primaryUtilPct.toFixed(2)}%`}
      >
        {Array.from({ length: SEGMENTS }).map((_, idx) => {
          const isLit = idx < litCount;
          const isBidSegment = isLit && idx >= pipelineSegs;
          let cls = "bg-white/[0.08]";
          if (isLit) {
            if (snap.isBreach) {
              cls = isBidSegment
                ? "bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.85)] led-breach-pulse"
                : "bg-rose-400/75";
            } else if (idx >= 21) {
              cls = "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.65)]";
            } else if (isBidSegment) {
              cls = "bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.6)]";
            } else {
              cls = "bg-emerald-400 shadow-[0_0_7px_rgba(52,211,153,0.45)]";
            }
          }
          return (
            <div
              key={idx}
              className={cn(
                "h-5 rounded-[3px] transition-all duration-150",
                cls
              )}
            />
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] vd-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-xs bg-emerald-400" /> Pipeline
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className={cn(
              "h-2 w-2 rounded-xs",
              snap.isBreach ? "bg-rose-500" : "bg-indigo-400"
            )}
          />{" "}
          Proposed Bid
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-xs bg-amber-400" /> 90–100% Zone
        </span>
      </div>

      {/* Ceiling / Used / Headroom */}
      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--vd-border)] text-[11px]">
        <div>
          <p className="text-[10.5px] vd-muted">Cap Ceiling</p>
          <p className="font-num font-bold vd-text">
            ₹{snap.primaryCapCr.toLocaleString("en-IN", { maximumFractionDigits: 2 })} Cr
          </p>
        </div>
        <div>
          <p className="text-[10.5px] vd-muted">Pipeline + Bid</p>
          <p className="font-num font-bold vd-text">
            ₹{snap.primaryTotalUsedCr.toLocaleString("en-IN", { maximumFractionDigits: 2 })} Cr
          </p>
        </div>
        <div className="text-right">
          <p className="text-[10.5px] vd-muted">Headroom</p>
          <p
            className={cn(
              "font-num font-bold",
              snap.isBreach ? "text-rose-400" : "text-emerald-400"
            )}
          >
            <AnimatedNumber
              value={snap.primaryHeadroomCr}
              decimals={2}
              prefix="₹"
              suffix=" Cr"
            />
          </p>
        </div>
      </div>

      {/* Live-Recomputing Sub-Caps */}
      <div className="grid grid-cols-2 gap-2 text-[11px] font-num">
        <div className="rounded-xl border border-[var(--vd-border)] bg-black/20 px-2.5 py-2">
          <span className="vd-muted block font-sans text-[10.5px]">
            RBI Direct CME (20%)
          </span>
          <span
            className={cn(
              "font-bold",
              snap.rbiHeadroomCr < 0 ? "text-rose-400" : "vd-text"
            )}
          >
            {snap.rbiUtilPct.toFixed(2)}% · Hdrm ₹{snap.rbiHeadroomCr.toFixed(2)} Cr
          </span>
        </div>
        <div className="rounded-xl border border-[var(--vd-border)] bg-black/20 px-2.5 py-2">
          <span className="vd-muted block font-sans text-[10.5px]">
            Single Scrip (10% NW)
          </span>
          <span
            className={cn(
              "font-bold",
              snap.scripHeadroomCr < 0 ? "text-rose-400" : "vd-text"
            )}
          >
            {snap.scripUtilPct.toFixed(2)}% · Hdrm ₹{snap.scripHeadroomCr.toFixed(2)} Cr
          </span>
        </div>
      </div>
    </div>
  );
}
