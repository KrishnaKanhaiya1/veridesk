"use client";

import React from "react";
import { AlertOctagon, ShieldCheck } from "lucide-react";
import { AnimatedNumber } from "@/components/common/AnimatedNumber";
import { cn, deriveLiveExposure, formatIndianInt } from "@/lib/utils";
import { DealState } from "@/types/veridesk";

interface HeadroomGaugeProps {
  deal: DealState;
  previewBidCr?: number;
  previewPriceHigh?: number;
}

const SEGMENTS = 32;
// Scale spans 0% -> 115% so the 100% cap line sits cleanly inside the LED bar
const SCALE_MAX_PCT = 115;
const THRESHOLD_LEFT_PCT = (100 / SCALE_MAX_PCT) * 100;
const THRESHOLD_SEG_INDEX = Math.floor((100 / SCALE_MAX_PCT) * SEGMENTS); // ~27

export function HeadroomGauge({
  deal,
  previewBidCr,
  previewPriceHigh,
}: HeadroomGaugeProps) {
  const snap = deriveLiveExposure(deal, previewBidCr, previewPriceHigh);
  const litCount = Math.min(
    SEGMENTS,
    Math.max(0, Math.round((snap.primaryUtilPct / SCALE_MAX_PCT) * SEGMENTS))
  );
  const pipelineSegs = Math.min(
    SEGMENTS,
    Math.max(0, Math.round((snap.pipelinePct / SCALE_MAX_PCT) * SEGMENTS))
  );

  return (
    <div
      data-headroom-gauge="true"
      className={cn(
        "rounded-2xl border p-4.5 transition-all space-y-4 h-full flex flex-col justify-between",
        snap.isBreach
          ? "border-[var(--vd-rose-border)] bg-[var(--vd-rose-soft)] shadow-[0_0_32px_-12px_rgba(244,63,94,0.5)]"
          : "surface-sub"
      )}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium vd-muted">
            {snap.isSme ? "SME Envelope (1.5% NW)" : "Mainboard Cap (15% NW)"}
          </p>
          <p className="text-sm font-semibold vd-text mt-0.5">
            {snap.isSme ? "Active SME Utilization" : "32-Segment Headroom Reactor"}
          </p>
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
            snap.isBreach
              ? "bg-rose-600 text-white border-rose-400 led-breach-pulse"
              : "bg-[var(--vd-emerald-soft)] vd-emerald border-[var(--vd-emerald-border)]"
          )}
        >
          {snap.isBreach ? (
            <AlertOctagon className="h-3.5 w-3.5" />
          ) : (
            <ShieldCheck className="h-3.5 w-3.5" />
          )}
          {snap.isBreach ? "BREACH" : "WITHIN CAP"}
        </span>
      </div>

      {/* Hero Readout */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div
          className={cn(
            "text-4xl leading-none font-bold font-num tracking-tight",
            snap.isBreach
              ? "vd-rose"
              : snap.primaryUtilPct > 92
                ? "vd-amber"
                : "vd-emerald"
          )}
        >
          {snap.primaryUtilPct.toFixed(2)}%
        </div>
        <div className="text-right text-xs font-num">
          <span
            className={cn(
              "font-semibold block",
              snap.isBreach ? "vd-rose" : "vd-emerald"
            )}
          >
            {snap.isBreach ? (
              <>Over by ₹{Math.abs(snap.primaryHeadroomCr).toFixed(2)} Cr</>
            ) : (
              <>
                Hdrm{" "}
                <AnimatedNumber
                  value={snap.primaryHeadroomCr}
                  decimals={2}
                  prefix="₹"
                  suffix=" Cr"
                />
              </>
            )}
          </span>
          <span className="vd-muted">
            Ceiling ₹
            {snap.primaryCapCr.toLocaleString("en-IN", {
              maximumFractionDigits: 2,
            })}{" "}
            Cr · Max Bid ₹{snap.maxSafeBidCr.toFixed(2)} Cr
          </span>
        </div>
      </div>

      {/* 32-Segment h-8 Luminous LED Bar + 100% Dashed Threshold Marker */}
      <div className="space-y-1.5">
        <div className="relative pt-3 pb-1">
          {/* 100% Dashed Threshold Marker */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 bottom-0 z-10 border-l-2 border-dashed border-rose-400/80"
            style={{ left: `${THRESHOLD_LEFT_PCT}%` }}
          >
            <span className="absolute -top-2 -translate-x-1/2 rounded bg-rose-600 px-1.5 py-0 text-[10px] font-mono font-bold text-white whitespace-nowrap leading-tight">
              100%
            </span>
          </div>

          <div
            className="grid gap-[3px]"
            style={{ gridTemplateColumns: `repeat(${SEGMENTS}, minmax(0, 1fr))` }}
            aria-label={`Utilization ${snap.primaryUtilPct.toFixed(2)}%`}
          >
            {Array.from({ length: SEGMENTS }).map((_, idx) => {
              const isLit = idx < litCount;
              const isOverThreshold = idx >= THRESHOLD_SEG_INDEX;
              const isBidSegment = isLit && idx >= pipelineSegs;
              let cls = "bg-slate-500/18";
              if (isLit) {
                if (snap.isBreach && isOverThreshold) {
                  cls =
                    "bg-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.9)] led-breach-pulse";
                } else if (snap.isBreach) {
                  cls = isBidSegment
                    ? "bg-rose-500/90 shadow-[0_0_8px_rgba(244,63,94,0.6)]"
                    : "bg-amber-400/85";
                } else if (idx >= THRESHOLD_SEG_INDEX - 3) {
                  cls = "bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.65)]";
                } else if (isBidSegment) {
                  cls = "bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.6)]";
                } else {
                  cls = "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.45)]";
                }
              }
              return (
                <div
                  key={idx}
                  className={cn(
                    "h-8 rounded-[3px] transition-all duration-150",
                    cls
                  )}
                />
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs vd-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-emerald-400" /> Pipeline
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-indigo-400" /> Bid
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-amber-400" /> 90–100%
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-rose-500" /> Breach
          </span>
        </div>
      </div>

      {/* 4 Live-Updating Sub-Cap Mini-Tiles */}
      <div className="grid grid-cols-2 gap-2.5 text-xs">
        <div className="rounded-xl surface-inset px-3 py-2">
          <span className="vd-muted block">RBI Direct 20%</span>
          <span
            data-live-metric="rbi-cme"
            className={cn(
              "font-num font-bold mt-0.5 block",
              snap.rbiHeadroomCr < 0 ? "vd-rose" : "vd-text"
            )}
          >
            {snap.rbiUtilPct.toFixed(1)}% · ₹{snap.rbiHeadroomCr.toFixed(1)} Cr
          </span>
        </div>

        <div className="rounded-xl surface-inset px-3 py-2">
          <span className="vd-muted block">Single Scrip 10%</span>
          <span
            data-live-metric="single-scrip"
            className={cn(
              "font-num font-bold mt-0.5 block",
              snap.scripHeadroomCr < 0 ? "vd-rose" : "vd-text"
            )}
          >
            {snap.scripUtilPct.toFixed(1)}% · ₹{snap.scripHeadroomCr.toFixed(1)} Cr
          </span>
        </div>

        <div className="rounded-xl surface-inset px-3 py-2">
          <span className="vd-muted block">Bid Lots</span>
          <span
            data-live-metric="bid-lots"
            className="font-num font-bold vd-text mt-0.5 block"
          >
            {formatIndianInt(snap.liveBidLots)}{" "}
            <span
              data-live-metric="stop-loss"
              className="font-normal vd-rose ml-1"
            >
              SL ₹{snap.liveStopLossPrice.toFixed(0)}
            </span>
          </span>
        </div>

        <div className="rounded-xl surface-inset px-3 py-2">
          <span className="vd-muted block">25x QIB Allot.</span>
          <span
            data-live-metric="qib-25x"
            className="font-num font-bold vd-accent mt-0.5 block"
          >
            ₹{snap.live25xAllotCr.toFixed(2)} Cr{" "}
            <span className="font-normal vd-muted">
              ({snap.live25xHoldingPct.toFixed(2)}%)
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}
