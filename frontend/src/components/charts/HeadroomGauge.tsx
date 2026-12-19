"use client";

import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { CountUpNumber } from "@/components/motion/CountUpNumber";
import { cn, deriveLiveExposure } from "@/lib/utils";
import { DealState } from "@/types/veridesk";

interface HeadroomGaugeProps {
  deal: DealState;
  previewBidCr?: number;
  previewPriceHigh?: number;
}

const SCALE_MAX = 115;
const BAR_COUNT = 36;
const LIMIT_BAR_INDEX = Math.floor((100 / SCALE_MAX) * BAR_COUNT); // Bar #31 = 100% Limit

const SPRING_CRISP = {
  type: "spring" as const,
  stiffness: 320,
  damping: 32,
  mass: 0.9,
};

/**
 * 36-Bar Dynamic Luminous Vertical Spectrum Visualizer ("Smart Incentive" craft).
 * Physically illuminates bars across Cobalt/Emerald (<85%) -> Gold (85-100%) ->
 * pulsing Molten Crimson (>100%) with a glowing 100% LIMIT laser divider.
 */
export function HeadroomGauge({
  deal,
  previewBidCr,
  previewPriceHigh,
}: HeadroomGaugeProps) {
  const prefersReduced = useReducedMotion();
  const snap = deriveLiveExposure(deal, previewBidCr, previewPriceHigh);

  const filledBars = Math.min(
    BAR_COUNT,
    Math.max(0, Math.round((snap.primaryUtilPct / SCALE_MAX) * BAR_COUNT))
  );
  const pipelineBars = Math.min(
    filledBars,
    Math.max(0, Math.round((snap.pipelinePct / SCALE_MAX) * BAR_COUNT))
  );
  const limitPctPos = (LIMIT_BAR_INDEX / BAR_COUNT) * 100;

  const statusTone = snap.isBreach
    ? "tone-vermilion"
    : snap.primaryUtilPct > 90
      ? "tone-ochre"
      : "tone-sage";

  const statusLabel = snap.isBreach
    ? "BREACH · BLOCKED"
    : snap.primaryUtilPct > 90
      ? "NEAR CEILING"
      : "WITHIN LIMIT";

  return (
    <div
      data-headroom-gauge="true"
      data-breach-active={snap.isBreach ? "true" : "false"}
      className="flex flex-col justify-between gap-6 h-full"
    >
      {/* Sculptural Hero Utilization Readout */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="ink-muted">
            {snap.isSme
              ? "SME exposure envelope (1.5% net worth)"
              : "Mainboard exposure envelope (15% net worth)"}
          </span>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap",
              snap.isBreach
                ? "border-[var(--vd-vermilion-border)] bg-[var(--vd-vermilion-soft)] tone-vermilion"
                : snap.primaryUtilPct > 90
                  ? "border-[var(--vd-ochre-border)] bg-[var(--vd-ochre-soft)] tone-ochre"
                  : "border-[var(--vd-sage-border)] bg-[var(--vd-sage-soft)] tone-sage"
            )}
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                snap.isBreach
                  ? "bg-[var(--vd-vermilion)] vd-pulse-dot"
                  : snap.primaryUtilPct > 90
                    ? "bg-[var(--vd-ochre)]"
                    : "bg-[var(--vd-sage)]"
              )}
            />
            {statusLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div
            data-live-metric="primary-util"
            className={cn(
              "text-5xl xl:text-6xl font-semibold tracking-tight leading-none",
              statusTone
            )}
          >
            <CountUpNumber
              value={snap.primaryUtilPct}
              decimals={2}
              suffix="%"
              indianFormat={false}
              durationMs={420}
            />
          </div>

          <div className="text-right text-xs font-num space-y-1">
            <div
              className={cn(
                "font-semibold",
                snap.isBreach ? "tone-vermilion" : "tone-sage"
              )}
            >
              {snap.isBreach ? (
                <>
                  Over limit by{" "}
                  <CountUpNumber
                    value={Math.abs(snap.primaryHeadroomCr)}
                    decimals={2}
                    prefix="₹"
                    suffix=" Cr"
                    durationMs={380}
                  />
                </>
              ) : (
                <>
                  Headroom{" "}
                  <CountUpNumber
                    value={snap.primaryHeadroomCr}
                    decimals={2}
                    prefix="₹"
                    suffix=" Cr"
                    durationMs={380}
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

      {/* 36-Bar Dynamic Luminous Vertical Spectrum Visualizer */}
      <div className="space-y-2.5">
        <div className="relative pt-6 pb-2">
          {/* 100% Limit Laser Label */}
          <div
            className="absolute top-0 -translate-x-1/2 font-mono text-[11px] font-semibold tone-vermilion whitespace-nowrap"
            style={{ left: `${limitPctPos}%` }}
          >
            100% LIMIT
          </div>

          <div
            data-spectrum-reactor="true"
            className="relative flex h-16 items-end gap-[3px] rounded-lg px-0.5"
          >
            {Array.from({ length: BAR_COUNT }).map((_, i) => {
              const norm = i / (BAR_COUNT - 1);
              // Precision equalizer wave curve rising gently into peak zone
              const baseH = 0.56 + 0.44 * Math.sin(norm * Math.PI * 0.88 + 0.15);
              const isLit = i < filledBars;
              const isPipeline = i < pipelineBars;
              const isOver = i >= LIMIT_BAR_INDEX;

              let barColor = "var(--vd-rail-track)";
              let barGlow = "none";

              if (isLit) {
                if (snap.isBreach && isOver) {
                  barColor = "#F43F5E";
                  barGlow = "0 0 12px rgba(244,63,94,0.85)";
                } else if (isPipeline) {
                  barColor = snap.isBreach ? "#818CF8" : "#60A5FA";
                  barGlow = snap.isBreach
                    ? "0 0 8px rgba(129,140,248,0.4)"
                    : "0 0 6px rgba(96,165,250,0.35)";
                } else if (snap.isBreach) {
                  barColor = "#DC2626";
                  barGlow = "0 0 8px rgba(220,38,38,0.5)";
                } else if (snap.primaryUtilPct > 90) {
                  barColor = "#E5A952";
                  barGlow = "0 0 10px rgba(229,169,82,0.65)";
                } else {
                  barColor = "#34D399";
                  barGlow = "0 0 9px rgba(52,211,153,0.55)";
                }
              }

              return (
                <motion.div
                  key={i}
                  initial={false}
                  animate={{
                    height: isLit ? `${Math.round(baseH * 100)}%` : "38%",
                    opacity: isLit ? 1 : 0.45,
                  }}
                  transition={
                    prefersReduced
                      ? { duration: 0 }
                      : {
                          ...SPRING_CRISP,
                          delay: isLit ? Math.min(0.18, i * 0.004) : 0,
                        }
                  }
                  className={cn(
                    "flex-1 rounded-[2px]",
                    isLit && snap.isBreach && isOver && "vd-breach-pulse"
                  )}
                  style={{
                    backgroundColor: barColor,
                    boxShadow: barGlow,
                  }}
                />
              );
            })}

            {/* Glowing 100% LIMIT Vertical Laser Divider */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-1.5 -bottom-1.5 w-[2px] rounded-full bg-[#F43F5E]"
              style={{
                left: `${limitPctPos}%`,
                boxShadow: "0 0 12px rgba(244,63,94,0.95)",
              }}
            />
          </div>

          <div className="relative mt-2 flex items-center justify-between font-mono text-[11px] ink-muted">
            <span>0%</span>
            <span>50%</span>
            <span className="invisible">100%</span>
            <span
              className="absolute -translate-x-1/2 tone-vermilion font-medium"
              style={{ left: `${limitPctPos}%` }}
            >
              100%
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[11px] ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: snap.isBreach ? "#818CF8" : "#60A5FA" }}
            />
            Existing pipeline
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-2 rounded-full"
              style={{
                backgroundColor: snap.isBreach
                  ? "#F43F5E"
                  : snap.primaryUtilPct > 90
                    ? "#E5A952"
                    : "#34D399",
              }}
            />
            Proposed bid
          </span>
        </div>
      </div>

      {/* 4 Live-Recalculating Frosted-Glass Sub-Metrics */}
      <div className="grid grid-cols-2 gap-3 border-t desk-border pt-4 text-xs">
        <div className="glass-tile rounded-xl px-3.5 py-3">
          <span className="ink-muted block text-[11px]">RBI Direct 20%</span>
          <span
            data-live-metric="rbi-cme"
            className={cn(
              "mt-1 inline-flex items-baseline gap-1.5 text-sm font-semibold",
              snap.rbiHeadroomCr < 0 ? "tone-vermilion" : "ink"
            )}
          >
            <CountUpNumber
              value={snap.rbiUtilPct}
              decimals={1}
              suffix="%"
              indianFormat={false}
              durationMs={380}
            />
            <span className="ink-muted text-[11px]">·</span>
            <CountUpNumber
              value={snap.rbiHeadroomCr}
              decimals={1}
              prefix="₹"
              suffix=" Cr"
              durationMs={380}
              className="text-xs"
            />
          </span>
        </div>

        <div className="glass-tile rounded-xl px-3.5 py-3">
          <span className="ink-muted block text-[11px]">Single Scrip 10%</span>
          <span
            data-live-metric="single-scrip"
            className={cn(
              "mt-1 inline-flex items-baseline gap-1.5 text-sm font-semibold",
              snap.scripHeadroomCr < 0 ? "tone-vermilion" : "ink"
            )}
          >
            <CountUpNumber
              value={snap.scripUtilPct}
              decimals={1}
              suffix="%"
              indianFormat={false}
              durationMs={380}
            />
            <span className="ink-muted text-[11px]">·</span>
            <CountUpNumber
              value={snap.scripHeadroomCr}
              decimals={1}
              prefix="₹"
              suffix=" Cr"
              durationMs={380}
              className="text-xs"
            />
          </span>
        </div>

        <div className="glass-tile rounded-xl px-3.5 py-3">
          <span className="ink-muted block text-[11px]">Bid Lots &amp; Stop-Loss</span>
          <span
            data-live-metric="bid-lots"
            className="mt-1 inline-flex items-baseline gap-2 text-sm font-semibold ink"
          >
            <CountUpNumber value={snap.liveBidLots} decimals={0} durationMs={380} />
            <span data-live-metric="stop-loss" className="text-[11px] ink-muted font-num">
              SL ₹{snap.liveStopLossPrice.toFixed(0)}
            </span>
          </span>
        </div>

        <div className="glass-tile rounded-xl px-3.5 py-3">
          <span className="ink-muted block text-[11px]">25x QIB Allotment</span>
          <span
            data-live-metric="qib-25x"
            className="mt-1 inline-flex items-baseline gap-1.5 text-sm font-semibold tone-brass"
          >
            <CountUpNumber
              value={snap.live25xAllotCr}
              decimals={2}
              prefix="₹"
              suffix=" Cr"
              durationMs={380}
            />
            <span className="text-[11px] ink-muted font-num">
              ({snap.live25xHoldingPct.toFixed(2)}%)
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}
