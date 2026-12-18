"use client";

import React from "react";
import { motion } from "framer-motion";
import { AlertOctagon, ShieldCheck } from "lucide-react";
import { AnimatedNumber } from "@/components/common/AnimatedNumber";
import { cn, toNumber } from "@/lib/utils";
import { DealState } from "@/types/veridesk";

interface HeadroomGaugeProps {
  deal: DealState;
  previewBidCr?: number;
}

export function HeadroomGauge({ deal, previewBidCr }: HeadroomGaugeProps) {
  const isSme = deal.deal_profile === "SME";
  const primaryLimitId = isSme ? "LIM_SME_1_5" : "LIM_MAINBOARD_15";
  const primaryCheck = deal.compliance_checks.find(
    (c) => c.rule_id === primaryLimitId
  );
  const regCheck = deal.compliance_checks.find(
    (c) => c.rule_id === "LIM_REG_CME_20"
  );
  const scripCheck = deal.compliance_checks.find(
    (c) => c.rule_id === "LIM_SINGLE_SCRIP_10"
  );

  // Extract cap from threshold or fallback to known AU Bank config
  const capCr = isSme ? 294.40425 : 2944.0425;
  const existingPipelineCr = isSme
    ? toNumber(deal.exposure_params.existing_sme_exposure_cr, 0)
    : toNumber(deal.exposure_params.existing_mainboard_pipeline_cr, 0);
  const bidCr =
    previewBidCr !== undefined
      ? previewBidCr
      : toNumber(deal.bid_params.proposed_bid_cr, 0);

  const totalUsedCr = existingPipelineCr + bidCr;
  const headroomCr = capCr - totalUsedCr;
  const utilPct = capCr > 0 ? (totalUsedCr / capCr) * 100 : 0;
  const pipelinePct = capCr > 0 ? (existingPipelineCr / capCr) * 100 : 0;
  const bidPct = Math.max(0, utilPct - pipelinePct);
  const isBreach = headroomCr < 0 || primaryCheck?.status === "FAIL";

  const clampedFillPct = Math.min(100, Math.max(0, utilPct));
  // Semicircle path math (radius 76)
  const radius = 74;
  const circumference = Math.PI * radius;
  const strokeOffset = circumference * (1 - clampedFillPct / 100);

  return (
    <div
      className={cn(
        "rounded-xl border p-4 transition-colors",
        isBreach
          ? "border-rose-300 bg-[#FFF1F2]/70"
          : "border-slate-200 bg-slate-50/70"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
            {isSme ? "SME Envelope (1.5% NW)" : "Mainboard Cap (15% NW)"}
          </p>
          <p className="text-xs font-bold text-slate-900">
            {isSme
              ? "Internal SME Total Cap"
              : "Internal Mainboard Total Exposure"}
          </p>
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-mono font-bold",
            isBreach
              ? "bg-[#BE123C] text-white border-[#BE123C]"
              : "bg-[#ECFDF5] text-[#047857] border-emerald-200"
          )}
        >
          {isBreach ? (
            <AlertOctagon className="h-3 w-3" />
          ) : (
            <ShieldCheck className="h-3 w-3" />
          )}
          {isBreach ? "LIMIT BREACH · HARD_BLOCK" : "WITHIN CAP"}
        </span>
      </div>

      {/* Semicircular SVG Gauge */}
      <div className="mt-2 flex flex-col items-center">
        <svg viewBox="0 0 180 102" className="w-52 h-28 overflow-visible">
          {/* Background arc */}
          <path
            d="M 16 90 A 74 74 0 0 1 164 90"
            fill="none"
            stroke="#E2E8F0"
            strokeWidth="12"
            strokeLinecap="round"
          />
          {/* Animated utilization arc */}
          <motion.path
            d="M 16 90 A 74 74 0 0 1 164 90"
            fill="none"
            stroke={
              isBreach
                ? "#BE123C"
                : utilPct > 92
                  ? "#B45309"
                  : "#047857"
            }
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={circumference}
            animate={{ strokeDashoffset: strokeOffset }}
            transition={{ type: "spring", stiffness: 120, damping: 20 }}
          />
          <text
            x="90"
            y="68"
            textAnchor="middle"
            className="fill-slate-900 text-[18px] font-bold font-mono"
          >
            {utilPct.toFixed(2)}%
          </text>
          <text
            x="90"
            y="84"
            textAnchor="middle"
            className="fill-slate-500 text-[9px] font-mono uppercase"
          >
            Cap Utilization
          </text>
        </svg>
      </div>

      {/* Stacked Breakdown Bar */}
      <div className="mt-1 space-y-1.5">
        <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden flex">
          <div
            className="h-full bg-[#312E81]"
            style={{ width: `${Math.min(100, pipelinePct)}%` }}
            title={`Pipeline: ₹${existingPipelineCr.toFixed(2)} Cr`}
          />
          <div
            className={cn(
              "h-full transition-all",
              isBreach ? "bg-[#BE123C]" : "bg-[#1D4ED8]"
            )}
            style={{
              width: `${Math.min(Math.max(0, 100 - pipelinePct), bidPct)}%`,
            }}
            title={`Proposed Bid: ₹${bidCr.toFixed(2)} Cr`}
          />
        </div>
        <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
          <div>
            <p className="text-[10px] text-slate-500">Cap Ceiling</p>
            <p className="font-num font-bold text-slate-900">
              ₹{capCr.toLocaleString("en-IN", { maximumFractionDigits: 2 })} Cr
            </p>
          </div>
          <div>
            <p className="text-[10px] text-slate-500">Pipeline + Bid</p>
            <p className="font-num font-bold text-slate-900">
              ₹{totalUsedCr.toLocaleString("en-IN", { maximumFractionDigits: 2 })} Cr
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] text-slate-500">Headroom</p>
            <p
              className={cn(
                "font-num font-bold",
                isBreach ? "text-[#BE123C]" : "text-[#047857]"
              )}
            >
              <AnimatedNumber
                value={headroomCr}
                decimals={2}
                prefix="₹"
                suffix=" Cr"
              />
            </p>
          </div>
        </div>
      </div>

      {/* Sub-Caps */}
      <div className="mt-3 pt-2.5 border-t border-slate-200/80 grid grid-cols-2 gap-2 text-[10px] font-num">
        <div className="rounded-md bg-white border border-slate-200 px-2 py-1.5">
          <span className="text-slate-500 block font-sans">
            RBI Direct CME (20%)
          </span>
          <span className="font-bold text-slate-900">
            {regCheck?.utilization_pct ?? "—"}% · Hdrm ₹{regCheck?.headroom ?? "—"} Cr
          </span>
        </div>
        <div className="rounded-md bg-white border border-slate-200 px-2 py-1.5">
          <span className="text-slate-500 block font-sans">
            Single Scrip (10% NW)
          </span>
          <span className="font-bold text-slate-900">
            {scripCheck?.utilization_pct ?? "—"}% · Hdrm ₹{scripCheck?.headroom ?? "—"} Cr
          </span>
        </div>
      </div>
    </div>
  );
}
