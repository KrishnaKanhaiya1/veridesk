"use client";

import React from "react";
import { AnimatedNumber } from "@/components/common/AnimatedNumber";
import { cn, deriveLiveExposure, formatIndianInt } from "@/lib/utils";
import { DealState } from "@/types/veridesk";

interface HeadroomGaugeProps {
  deal: DealState;
  previewBidCr?: number;
  previewPriceHigh?: number;
}

// Calibrated scale covers 0% -> 115% so the 100% Limit notch sits inside the ruler
const SCALE_MAX = 115;
const TICKS = [0, 50, 85, 100];

export function HeadroomGauge({
  deal,
  previewBidCr,
  previewPriceHigh,
}: HeadroomGaugeProps) {
  const snap = deriveLiveExposure(deal, previewBidCr, previewPriceHigh);
  const fillPct = Math.min(100, Math.max(0, (snap.primaryUtilPct / SCALE_MAX) * 100));
  const pipelineWidthPct = Math.min(
    fillPct,
    Math.max(0, (snap.pipelinePct / SCALE_MAX) * 100)
  );
  const limitNotchPct = (100 / SCALE_MAX) * 100;

  const statusColor = snap.isBreach
    ? "var(--vd-vermilion)"
    : snap.primaryUtilPct > 90
      ? "var(--vd-ochre)"
      : "var(--vd-sage)";

  const statusLabel = snap.isBreach
    ? "Breach · blocked"
    : snap.primaryUtilPct > 90
      ? "Near ceiling"
      : "Within limit";

  return (
    <div
      data-headroom-gauge="true"
      className="flex flex-col justify-between gap-6 h-full"
    >
      {/* Sculptural Focal Readout */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="ink-muted">
            {snap.isSme
              ? "SME exposure envelope (1.5% net worth)"
              : "Mainboard exposure envelope (15% net worth)"}
          </span>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 font-medium whitespace-nowrap",
              snap.isBreach
                ? "tone-vermilion"
                : snap.primaryUtilPct > 90
                  ? "tone-ochre"
                  : "tone-sage"
            )}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: statusColor }}
            />
            {statusLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div
            className={cn(
              "text-5xl font-medium tracking-tight font-num leading-none",
              snap.isBreach
                ? "tone-vermilion"
                : snap.primaryUtilPct > 90
                  ? "tone-ochre"
                  : "ink"
            )}
          >
            {snap.primaryUtilPct.toFixed(2)}%
          </div>

          <div className="text-right text-xs font-num space-y-0.5">
            <div
              className={cn(
                "font-medium",
                snap.isBreach ? "tone-vermilion" : "tone-sage"
              )}
            >
              {snap.isBreach ? (
                <>Over limit by ₹{Math.abs(snap.primaryHeadroomCr).toFixed(2)} Cr</>
              ) : (
                <>
                  Headroom{" "}
                  <AnimatedNumber
                    value={snap.primaryHeadroomCr}
                    decimals={2}
                    prefix="₹"
                    suffix=" Cr"
                  />
                </>
              )}
            </div>
            <div className="ink-muted">
              Ceiling ₹
              {snap.primaryCapCr.toLocaleString("en-IN", {
                maximumFractionDigits: 2,
              })}{" "}
              Cr · Max bid ₹{snap.maxSafeBidCr.toFixed(2)} Cr
            </div>
          </div>
        </div>
      </div>

      {/* Precision Architectural Headroom Ruler (zero neon LED blocks) */}
      <div className="space-y-2">
        <div className="relative pt-5 pb-4">
          {/* 100% Limit Notch Label */}
          <div
            className="absolute top-0 -translate-x-1/2 text-xs font-mono tone-vermilion whitespace-nowrap"
            style={{ left: `${limitNotchPct}%` }}
          >
            100% limit
          </div>

          {/* Ruler Track */}
          <div className="relative h-2.5 w-full bg-[var(--vd-hairline)] overflow-visible">
            {/* Existing pipeline base */}
            <div
              className="absolute inset-y-0 left-0 opacity-60"
              style={{
                width: `${pipelineWidthPct}%`,
                backgroundColor: "var(--vd-steel)",
              }}
            />
            {/* Proposed bid increment */}
            <div
              className="absolute inset-y-0"
              style={{
                left: `${pipelineWidthPct}%`,
                width: `${Math.max(0, fillPct - pipelineWidthPct)}%`,
                backgroundColor: statusColor,
              }}
            />
            {/* Sharp vertical 100% notch */}
            <div
              aria-hidden="true"
              className="absolute -top-1.5 -bottom-1.5 w-[1.5px] bg-[var(--vd-vermilion)]"
              style={{ left: `${limitNotchPct}%` }}
            />
          </div>

          {/* Calibrated Tick Marks */}
          <div className="relative mt-2 h-4 text-xs font-num ink-muted">
            {TICKS.map((t) => {
              const left = (t / SCALE_MAX) * 100;
              return (
                <div
                  key={t}
                  className={cn(
                    "absolute top-0 flex flex-col",
                    t === 0 ? "items-start" : "-translate-x-1/2 items-center"
                  )}
                  style={{ left: `${left}%` }}
                >
                  <span className="h-1.5 w-px bg-[var(--vd-hairline-strong)] mb-0.5" />
                  <span className={t === 100 ? "tone-vermilion" : ""}>{t}%</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs ink-muted pt-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-3 bg-[var(--vd-steel)] opacity-70" />
            Existing pipeline
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-3" style={{ backgroundColor: statusColor }} />
            Proposed bid
          </span>
        </div>
      </div>

      {/* 4 Unboxed Hairline Sub-Metrics (all live-updating) */}
      <div className="grid grid-cols-2 gap-x-6 gap-y-4 border-t desk-border pt-4 text-xs">
        <div>
          <span className="ink-muted block">RBI direct 20%</span>
          <span
            data-live-metric="rbi-cme"
            className={cn(
              "mt-1 block text-sm font-num font-medium",
              snap.rbiHeadroomCr < 0 ? "tone-vermilion" : "ink"
            )}
          >
            {snap.rbiUtilPct.toFixed(1)}% · ₹{snap.rbiHeadroomCr.toFixed(1)} Cr
          </span>
        </div>

        <div>
          <span className="ink-muted block">Single scrip 10%</span>
          <span
            data-live-metric="single-scrip"
            className={cn(
              "mt-1 block text-sm font-num font-medium",
              snap.scripHeadroomCr < 0 ? "tone-vermilion" : "ink"
            )}
          >
            {snap.scripUtilPct.toFixed(1)}% · ₹{snap.scripHeadroomCr.toFixed(1)} Cr
          </span>
        </div>

        <div>
          <span className="ink-muted block">Bid lots &amp; stop-loss</span>
          <span
            data-live-metric="bid-lots"
            className="mt-1 block text-sm font-num font-medium ink"
          >
            {formatIndianInt(snap.liveBidLots)}{" "}
            <span
              data-live-metric="stop-loss"
              className="text-xs ink-muted ml-1"
            >
              SL ₹{snap.liveStopLossPrice.toFixed(0)}
            </span>
          </span>
        </div>

        <div>
          <span className="ink-muted block">25x QIB allotment</span>
          <span
            data-live-metric="qib-25x"
            className="mt-1 block text-sm font-num font-medium tone-brass"
          >
            ₹{snap.live25xAllotCr.toFixed(2)} Cr{" "}
            <span className="text-xs ink-muted">
              ({snap.live25xHoldingPct.toFixed(2)}%)
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}
