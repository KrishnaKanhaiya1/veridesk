"use client";

import React, { useMemo, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  Calculator,
  ChevronDown,
  ChevronRight,
  GitBranch,
  Lock,
  RotateCcw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Zap,
} from "lucide-react";
import { AnchorDonutChart } from "@/components/charts/AnchorDonutChart";
import { FinancialsChart } from "@/components/charts/FinancialsChart";
import { HeadroomGauge } from "@/components/charts/HeadroomGauge";
import { CustomRangeSlider } from "@/components/common/CustomRangeSlider";
import { ComplianceBadge } from "@/components/common/StatusBadges";
import { useToast } from "@/components/common/ToastProvider";
import { simulateBid } from "@/lib/api";
import { cn, formatIndianInt, toNumber } from "@/lib/utils";
import { DealState, UserRole } from "@/types/veridesk";

interface AnalyticsPolicyTabProps {
  deal: DealState;
  role: UserRole;
  onDealUpdated: (nextDeal: DealState) => void;
}

export function AnalyticsPolicyTab({
  deal,
  role,
  onDealUpdated,
}: AnalyticsPolicyTabProps) {
  const { pushToast } = useToast();
  const isSme = deal.deal_profile === "SME";
  const versionKey = `${deal.deal_id}:${deal.calc_version}`;

  const baseBidCr = toNumber(deal.bid_params.proposed_bid_cr, isSme ? 15 : 595);
  const basePriceHigh = toNumber(
    deal.slots.upper_price_band?.decimal_value,
    isSme ? 150 : 700
  );
  const baseGmpInr = toNumber(deal.gmp_info?.gmp_inr, isSme ? 30 : 495);

  const [bidDraft, setBidDraft] = useState<{ key: string; value: number } | null>(null);
  const [priceDraft, setPriceDraft] = useState<{ key: string; value: number } | null>(null);
  const [gmpDraft, setGmpDraft] = useState<{ key: string; value: number } | null>(null);

  const bidCr = bidDraft?.key === versionKey ? bidDraft.value : baseBidCr;
  const priceHigh = priceDraft?.key === versionKey ? priceDraft.value : basePriceHigh;
  const gmpInr = gmpDraft?.key === versionKey ? gmpDraft.value : baseGmpInr;

  const setBidCr = (value: number) => setBidDraft({ key: versionKey, value });
  const setPriceHigh = (value: number) => setPriceDraft({ key: versionKey, value });
  const setGmpInr = (value: number) => setGmpDraft({ key: versionKey, value });

  const [simulating, setSimulating] = useState(false);
  const [expandedMetricId, setExpandedMetricId] = useState<string | null>(
    "fy26_pat_margin_rev_pct"
  );

  const canSimulate = deal.role_context.permissions.can_simulate_bid;

  const runLiveSimulation = async (
    nextBid: number,
    nextPrice: number,
    nextGmp: number,
    label?: string
  ) => {
    if (!canSimulate) {
      pushToast({
        tone: "warning",
        title: "Read-only role",
        description: `${role} cannot trigger live bid simulations.`,
      });
      return;
    }
    setSimulating(true);
    try {
      const updated = await simulateBid(
        deal.deal_id,
        {
          proposed_bid_cr: nextBid.toFixed(2),
          price_band_high: String(nextPrice),
          gmp_inr: String(nextGmp),
        },
        role
      );
      onDealUpdated(updated);
      pushToast({
        tone: updated.hard_block ? "warning" : "success",
        title: label || `Simulated ₹${nextBid.toFixed(2)} Cr @ ₹${nextPrice}`,
        description: updated.hard_block
          ? `HARD_BLOCK active (${updated.hard_block_reasons[0] || "Policy/Conflict"})`
          : `Calc v${updated.calc_version} updated cleanly via DecimalDAG.`,
        hash: updated.audit_summary.chain_head_hash,
      });
    } catch (err) {
      pushToast({
        tone: "error",
        title: "Simulation failed",
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSimulating(false);
    }
  };

  const metricsList = useMemo(
    () => Object.values(deal.metrics),
    [deal.metrics]
  );

  const bidMin = isSme ? 5 : 50;
  const bidMax = isSme ? 350 : 800;
  const priceMin = isSme ? 100 : 600;
  const priceMax = isSme ? 250 : 800;

  return (
    <div className="space-y-4">
      {/* Row 1: Financial Trajectory Chart & Anchor Donut */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7">
          <FinancialsChart series={deal.financial_timeseries} />
        </div>
        <div className="xl:col-span-5">
          <AnchorDonutChart anchor={deal.anchor_category_breakdown} />
        </div>
      </div>

      {/* Row 2: Live What-If Bid Simulator & Headroom Gauge + QIB Sensitivity */}
      <div className="surface-card rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Sliders className="h-4 w-4 text-[#5B2C6F]" />
              Interactive What-If Bid &amp; Price-Band Simulator (Live FastAPI DecimalDAG)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Drag sliders or trigger quick stress scenarios to recompute multiples, allotment, and policy headroom in real time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(bidCr !== baseBidCr ||
              priceHigh !== basePriceHigh ||
              gmpInr !== baseGmpInr) && (
              <button
                type="button"
                disabled={!canSimulate || simulating}
                onClick={() => runLiveSimulation(bidCr, priceHigh, gmpInr)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#0F1429] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#312E81] disabled:opacity-50"
              >
                Apply Simulation
              </button>
            )}
            {!isSme && (
              <>
                <button
                  type="button"
                  disabled={!canSimulate || simulating}
                  onClick={() => {
                    setBidCr(595);
                    setPriceHigh(700);
                    setGmpInr(495);
                    runLiveSimulation(
                      595,
                      700,
                      495,
                      "Reset Baseline (₹595 Cr @ ₹700)"
                    );
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset ₹595 Cr
                </button>
                <button
                  type="button"
                  disabled={!canSimulate || simulating}
                  onClick={() => {
                    setBidCr(700);
                    runLiveSimulation(
                      700,
                      priceHigh,
                      gmpInr,
                      "Stress Test: ₹700 Cr Breach"
                    );
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-[#FFF1F2] px-2.5 py-1.5 text-[11px] font-semibold text-[#BE123C] hover:bg-rose-100/70 disabled:opacity-50"
                >
                  <Zap className="h-3 w-3" />
                  Breach Cap (₹700 Cr)
                </button>
                <button
                  type="button"
                  disabled={!canSimulate || simulating}
                  onClick={() => {
                    setPriceHigh(750);
                    runLiveSimulation(
                      bidCr,
                      750,
                      gmpInr,
                      "Amended Price Band ₹750"
                    );
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-[#EFF6FF] px-2.5 py-1.5 text-[11px] font-semibold text-[#1D4ED8] hover:bg-blue-100/70 disabled:opacity-50"
                >
                  Band ₹750
                </button>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Sliders & GMP Non-Reliance Caveat */}
          <div className="lg:col-span-7 space-y-5">
            <CustomRangeSlider
              label="Proposed QIB Bid Amount (₹ Cr)"
              value={bidCr}
              min={bidMin}
              max={bidMax}
              step={isSme ? 5 : 5}
              unitPrefix="₹"
              unitSuffix=" Cr"
              accent={
                (!isSme && bidCr > 615.2) || (isSme && bidCr > 294.4)
                  ? "crimson"
                  : "indigo"
              }
              disabled={!canSimulate || simulating}
              onChange={(v) => setBidCr(v)}
              onCommit={(v) => runLiveSimulation(v, priceHigh, gmpInr)}
              helperText={
                isSme
                  ? "SME 1.5% NW Cap: ₹294.40 Cr"
                  : "Breaches 15% Cap above ₹615.20 Cr"
              }
            />

            <CustomRangeSlider
              label="Upper Price Band (₹ / Share)"
              value={priceHigh}
              min={priceMin}
              max={priceMax}
              step={5}
              unitPrefix="₹"
              accent="plum"
              disabled={!canSimulate || simulating}
              onChange={(v) => setPriceHigh(v)}
              onCommit={(v) => runLiveSimulation(bidCr, v, gmpInr)}
              helperText="Drives Gross Size, MCap, P/E, EV/EBITDA & 5% Stop-Loss"
            />

            <CustomRangeSlider
              label="Grey Market Premium — GMP (T5 Unregulated, ₹ / Share)"
              value={gmpInr}
              min={0}
              max={700}
              step={5}
              unitPrefix="₹"
              accent="amber"
              disabled={!canSimulate || simulating}
              onChange={(v) => setGmpInr(v)}
              onCommit={(v) => runLiveSimulation(bidCr, priceHigh, v)}
              helperText={`Implied Listing Gain: ${priceHigh > 0 ? ((gmpInr / priceHigh) * 100).toFixed(2) : "0.00"}%`}
            />

            {/* Mandatory Non-Reliance Caveat Strip */}
            <div className="rounded-xl border border-amber-300 bg-[#FFFBEB] px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-950">
              <AlertTriangle className="h-4 w-4 text-[#B45309] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[11px] uppercase tracking-wide text-[#B45309]">
                  Mandatory T5 Non-Reliance Caveat
                </p>
                <p className="mt-0.5 text-[11px] text-amber-900 leading-relaxed">
                  {deal.gmp_info?.caveat ||
                    "NON-RELIANCE CAVEAT: Unregulated T5 grey market indicator used strictly for sensitivity return modeling; excluded from policy valuation and suitability."}
                </p>
              </div>
            </div>
          </div>

          {/* Live Animated Headroom Gauge */}
          <div className="lg:col-span-5 space-y-3">
            <HeadroomGauge deal={deal} previewBidCr={bidCr} />

            {/* Key Bid Metrics Pills */}
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                <span className="text-[10px] text-slate-500 block">
                  Bid Lots
                </span>
                <span className="font-num font-bold text-slate-900">
                  {deal.metrics.proposed_bid_lots?.result_decimal
                    ? formatIndianInt(deal.metrics.proposed_bid_lots.result_decimal)
                    : "—"}
                </span>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                <span className="text-[10px] text-slate-500 block">
                  25x QIB Allot.
                </span>
                <span className="font-num font-bold text-[#1D4ED8]">
                  {deal.metrics.qib_25x_allotment_cr?.display_value || "—"}
                </span>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                <span className="text-[10px] text-slate-500 block">
                  5% Stop-Loss
                </span>
                <span className="font-num font-bold text-[#BE123C]">
                  {deal.metrics.stop_loss_trigger_price?.display_value || "—"}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 25x-200x QIB Sensitivity Table */}
        <div className="pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              25x–200x QIB Pro-Rata Allotment &amp; TREPS/FD Net Annualized Return Sensitivity
            </h3>
            <span className="text-[11px] font-num text-slate-500">
              TREPS: {deal.bid_params.treps_rate_pct}% · FD Offset (95%):{" "}
              {deal.bid_params.fd_rate_pct}% · Blocked:{" "}
              {deal.bid_params.blocked_days}d
            </span>
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-mono uppercase text-slate-500">
                  <th className="py-2 px-3">QIB Multiple</th>
                  <th className="py-2 px-3 text-right">Allotment (₹ Cr)</th>
                  <th className="py-2 px-3 text-right">Allotted Shares</th>
                  <th className="py-2 px-3 text-right">Post-Issue Holding</th>
                  <th className="py-2 px-3 text-right">Net Funding Cost</th>
                  <th className="py-2 px-3 text-right">Est. Listing Gain</th>
                  <th className="py-2 px-3 text-right">Net Return</th>
                  <th className="py-2 px-3 text-right">Annualized ROE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-num">
                {deal.sensitivity_table.map((row) => {
                  const isBase = row.oversubscription_x === "25";
                  const holdNum = toNumber(row.post_issue_holding_pct, 0);
                  const allotCrNum = toNumber(row.expected_allotment_cr, 0);
                  return (
                    <tr
                      key={row.oversubscription_x}
                      className={cn(
                        "hover:bg-slate-50",
                        isBase && "bg-[#EFF6FF]/60 font-semibold"
                      )}
                    >
                      <td className="py-2 px-3 text-slate-900">
                        {row.oversubscription_x}x{" "}
                        {isBase && (
                          <span className="ml-1 rounded bg-[#1D4ED8] px-1.5 py-0.2 text-[9px] font-mono text-white">
                            BASE
                          </span>
                        )}
                      </td>
                      <td
                        className={cn(
                          "py-2 px-3 text-right",
                          allotCrNum > 50 ? "text-[#BE123C]" : "text-slate-800"
                        )}
                      >
                        ₹{toNumber(row.expected_allotment_cr, 0).toFixed(2)} Cr
                      </td>
                      <td className="py-2 px-3 text-right text-slate-700">
                        {formatIndianInt(row.expected_allotment_shares)}
                      </td>
                      <td
                        className={cn(
                          "py-2 px-3 text-right",
                          holdNum >= 1 ? "text-[#BE123C]" : "text-[#047857]"
                        )}
                      >
                        {toNumber(row.post_issue_holding_pct, 0).toFixed(4)}%
                      </td>
                      <td className="py-2 px-3 text-right text-slate-600">
                        ₹{toNumber(row.net_funding_cost_cr, 0).toFixed(4)} Cr
                      </td>
                      <td className="py-2 px-3 text-right text-slate-800">
                        ₹{toNumber(row.expected_listing_gain_cr, 0).toFixed(2)} Cr
                      </td>
                      <td className="py-2 px-3 text-right text-[#047857]">
                        ₹{toNumber(row.net_return_cr, 0).toFixed(2)} Cr
                      </td>
                      <td className="py-2 px-3 text-right font-bold text-[#1D4ED8]">
                        {toNumber(row.annualized_return_pct, 0).toFixed(2)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Row 3: 7 Mandatory Policy Checks Matrix + Manual Risk Traps */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Compliance Matrix */}
        <div className="surface-card rounded-xl overflow-hidden xl:col-span-7">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Scale className="h-4 w-4 text-[#047857]" />
                7 Mandatory Policy Checks &amp; Regulatory Limit Gates
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                4-state deterministic engine (`PASS | FAIL | CONDITIONAL | MANUAL_REVIEW`) with exact clause citations.
              </p>
            </div>
            {deal.role_context.capital_base.masked && (
              <span className="inline-flex items-center gap-1 rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-mono font-semibold text-amber-800">
                <Lock className="h-3 w-3" />
                Capital Base Masked
              </span>
            )}
          </div>

          <div className="divide-y divide-slate-100">
            {deal.compliance_checks.map((chk) => {
              const util = chk.utilization_pct
                ? toNumber(chk.utilization_pct, 0)
                : null;
              return (
                <div
                  key={chk.rule_id}
                  className={cn(
                    "p-3.5 transition-colors hover:bg-slate-50/80",
                    chk.status === "FAIL" && "bg-rose-50/45"
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[10px] font-semibold text-slate-500">
                          {chk.rule_id}
                        </span>
                        <span className="text-xs font-bold text-slate-900">
                          {chk.rule}
                        </span>
                        {chk.blocks_conclusion && (
                          <span className="rounded bg-[#BE123C] px-1.5 py-0.2 text-[9px] font-mono font-bold text-white">
                            BLOCKS_IC
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {chk.policy_clause}
                      </p>
                    </div>
                    <ComplianceBadge status={chk.status} />
                  </div>

                  <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                    <div className="rounded bg-slate-50 border border-slate-200/80 px-2.5 py-1">
                      <span className="text-[10px] text-slate-400 block">
                        Threshold
                      </span>
                      <span className="font-num font-semibold text-slate-700">
                        {chk.threshold}
                      </span>
                    </div>
                    <div className="rounded bg-slate-50 border border-slate-200/80 px-2.5 py-1">
                      <span className="text-[10px] text-slate-400 block">
                        Actual Value
                      </span>
                      <span className="font-num font-semibold text-slate-900">
                        {chk.actual_value}
                      </span>
                    </div>
                    <div className="rounded bg-slate-50 border border-slate-200/80 px-2.5 py-1">
                      <span className="text-[10px] text-slate-400 block">
                        Utilization / Headroom
                      </span>
                      <span className="font-num font-semibold text-slate-800">
                        {util !== null ? `${util.toFixed(2)}%` : "—"}
                        {chk.headroom !== null
                          ? ` · Hdrm ${chk.headroom}`
                          : ""}
                      </span>
                    </div>
                  </div>

                  {util !== null && (
                    <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={cn(
                          "h-full rounded-full",
                          chk.status === "FAIL" || util > 100
                            ? "bg-[#BE123C]"
                            : util > 90
                              ? "bg-amber-500"
                              : "bg-[#047857]"
                        )}
                        style={{ width: `${Math.min(100, Math.max(2, util))}%` }}
                      />
                    </div>
                  )}

                  {chk.reviewer_note && (
                    <p className="mt-1.5 text-[11px] text-slate-600">
                      {chk.reviewer_note}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Manual Risk Prevention Audit + Peer Comparison */}
        <div className="xl:col-span-5 space-y-4">
          {/* Manual Drafting Risks Prevented */}
          <div className="surface-card rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#5B2C6F]" />
                  Manual Drafting Risks Prevented
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Real analyst traps caught against expected reference spreadsheets &amp; notes.
                </p>
              </div>
              <span className="rounded-md bg-[#5B2C6F]/10 border border-[#5B2C6F]/25 px-2.5 py-0.5 text-[10px] font-mono font-bold text-[#5B2C6F] whitespace-nowrap shrink-0">
                {deal.manual_risk_audit_items.length} Traps Audited
              </span>
            </div>

            {deal.manual_risk_audit_items.length > 0 ? (
              <div className="space-y-1.5">
                {deal.manual_risk_audit_items.map((trap) => (
                  <div
                    key={trap.finding_id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-2 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">
                        {trap.title}
                      </span>
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 text-[10px] font-mono font-semibold border whitespace-nowrap shrink-0",
                          trap.severity === "CRITICAL"
                            ? "bg-[#FFF1F2] text-[#BE123C] border-rose-200"
                            : "bg-[#FFFBEB] text-[#B45309] border-amber-200"
                        )}
                      >
                        {trap.severity}
                      </span>
                    </div>
                    <p className="text-[10.5px] text-slate-600 leading-snug">
                      {trap.detail}
                    </p>
                    <div className="grid grid-cols-1 gap-1 text-[10px] font-mono">
                      <div className="rounded bg-[#ECFDF5] border border-emerald-200 px-2 py-0.5 text-[#047857]">
                        <strong>Verified:</strong> {trap.expected_value}
                      </div>
                      <div className="rounded bg-[#FFF1F2] border border-rose-200 px-2 py-0.5 text-[#BE123C]">
                        <strong>Manual Error:</strong> {trap.manual_error_value}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 flex items-start gap-2">
                <ShieldAlert className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  OFS-safe Networth logic, zero `#REF!` formulas, and unrounded Decimal P/E guards are active automatically on this profile.
                </span>
              </div>
            )}
          </div>

          {/* Peer Comparison Table (RHP Folio 141) */}
          {deal.peer_comparison_table.length > 0 && (
            <div className="surface-card rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold text-slate-900">
                    Peer Comparison (RHP Folio 141 Verified)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Preserves exact `NA` RoNW values (blocks EPS copy-paste trap).
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[9px] font-mono uppercase text-slate-500">
                      <th className="py-2 px-3">Company</th>
                      <th className="py-2 px-2 text-right">P/E</th>
                      <th className="py-2 px-2 text-right">EPS(B)</th>
                      <th className="py-2 px-2 text-right">RoNW %</th>
                      <th className="py-2 px-3 text-right">NAV</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-num">
                    {deal.peer_comparison_table.map((p) => (
                      <tr
                        key={p.company}
                        className={cn(
                          p.is_issuer
                            ? "bg-[#EFF6FF]/70 font-semibold text-slate-900"
                            : "text-slate-700"
                        )}
                      >
                        <td className="py-2 px-3 font-sans">{p.company}</td>
                        <td className="py-2 px-2 text-right">{p.pe ?? "—"}</td>
                        <td className="py-2 px-2 text-right">
                          {p.eps_basic ?? "—"}
                        </td>
                        <td className="py-2 px-2 text-right">
                          {p.ronw_pct === "NA" ? (
                            <span className="rounded bg-slate-100 px-1.5 py-0.2 text-[10px] font-mono text-slate-500">
                              NA
                            </span>
                          ) : (
                            <span className="text-[#047857] font-semibold">
                              {p.ronw_pct}%
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right">{p.nav ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Row 4: Expandable Formula Lineage Inspector (DecimalDAG) */}
      <div className="surface-card rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Calculator className="h-4 w-4 text-[#1D4ED8]" />
              28-Digit DecimalDAG &amp; Formula Lineage Inspector
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any calculated metric to inspect its Python Decimal expression, whitelisted Excel formula, exception status, and input slot lineage.
            </p>
          </div>
          <span className="rounded-md bg-slate-100 border border-slate-200 px-2.5 py-1 text-xs font-num font-semibold text-slate-700">
            {metricsList.length} Deterministic Metrics
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {metricsList.map((m) => {
            const expanded = expandedMetricId === m.metric_id;
            const isException = m.exception_status !== "OK";
            return (
              <div key={m.metric_id} className="bg-white">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedMetricId(expanded ? null : m.metric_id)
                  }
                  className="w-full px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-slate-50/90 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {expanded ? (
                      <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900">
                        {m.metric}
                      </p>
                      <p className="text-[10px] font-mono text-slate-500 truncate">
                        {m.metric_id} · {m.period} · {m.formula_expr}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {isException && (
                      <span
                        className={cn(
                          "rounded-md border px-2 py-0.5 text-[10px] font-mono font-semibold",
                          m.exception_status === "DEFINITION_VARIANCE"
                            ? "bg-[#FFFBEB] text-[#B45309] border-amber-200"
                            : "bg-[#FFF1F2] text-[#BE123C] border-rose-200"
                        )}
                      >
                        {m.exception_status}
                      </span>
                    )}
                    <span className="font-num text-xs font-bold text-[#0F1429] bg-slate-100 border border-slate-200 rounded-md px-2.5 py-1">
                      {m.display_value}
                    </span>
                  </div>
                </button>

                {expanded && (
                  <div className="px-5 pb-4 pt-1 bg-slate-50/80 border-t border-slate-100 space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="rounded-lg border border-slate-200 bg-white p-3">
                        <p className="text-[10px] font-mono uppercase text-slate-400">
                          Python 28-Digit Decimal Expression
                        </p>
                        <p className="mt-1 font-mono text-[11px] text-slate-800 break-all">
                          {m.formula_expr}
                        </p>
                        <p className="mt-1.5 text-[10px] font-num text-slate-500">
                          Unrounded Result:{" "}
                          <strong className="text-slate-900">
                            {m.result_decimal ?? "BLOCKED / NA"}
                          </strong>
                        </p>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-white p-3">
                        <p className="text-[10px] font-mono uppercase text-slate-400">
                          Whitelisted Excel Workbook Formula
                        </p>
                        <p className="mt-1 font-mono text-[11px] text-[#1D4ED8] break-all">
                          {m.excel_formula}
                        </p>
                        {m.exception_detail && (
                          <p className="mt-1.5 text-[11px] text-amber-800 flex items-center gap-1">
                            <AlertOctagon className="h-3 w-3 shrink-0" />
                            <span>{m.exception_detail}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    {Object.keys(m.inputs_lineage).length > 0 && (
                      <div>
                        <p className="text-[10px] font-mono uppercase text-slate-500 mb-1.5 flex items-center gap-1">
                          <GitBranch className="h-3 w-3" />
                          Upstream Input Lineage
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {Object.entries(m.inputs_lineage).map(([key, info]) => (
                            <div
                              key={key}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[10px] font-mono"
                            >
                              <span className="font-bold text-slate-800">
                                {key}
                              </span>
                              : <span className="text-[#1D4ED8]">{info.value ?? info.state}</span>{" "}
                              {info.source_file && (
                                <span className="text-slate-400">
                                  ({info.source_file}
                                  {info.pdf_page ? ` p.${info.pdf_page}` : ""})
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
