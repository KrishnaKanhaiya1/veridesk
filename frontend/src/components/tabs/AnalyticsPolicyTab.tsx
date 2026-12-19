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
import {
  cn,
  deriveLiveExposure,
  formatIndianInt,
  toNumber,
} from "@/lib/utils";
import { DealState, UserRole } from "@/types/veridesk";

interface AnalyticsPolicyTabProps {
  deal: DealState;
  role: UserRole;
  theme?: "obsidian" | "light";
  onDealUpdated: (nextDeal: DealState) => void;
}

export function AnalyticsPolicyTab({
  deal,
  role,
  theme = "obsidian",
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
  const snap = deriveLiveExposure(deal, bidCr, priceHigh);
  const ronwBasisNote = deal.peer_comparison_table.find(
    (p) => p.is_issuer && p.ronw_basis_note
  )?.ronw_basis_note;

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
          : `Calc v${updated.calc_version} updated via 28-digit DecimalDAG.`,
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

  const metricsList = useMemo(() => Object.values(deal.metrics), [deal.metrics]);

  const bidMin = isSme ? 5 : 50;
  const bidMax = Math.max(
    isSme ? 200 : 800,
    Math.ceil((snap.maxSafeBidCr * 1.25) / 10) * 10
  );
  const priceMin = isSme ? 100 : 600;
  const priceMax = isSme ? 250 : 800;

  return (
    <div className="space-y-4">
      {/* Row 1: Financial Trajectory Chart & Anchor Donut / SME Market-Maker Card */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7">
          <FinancialsChart series={deal.financial_timeseries} theme={theme} />
        </div>
        <div className="xl:col-span-5">
          <AnchorDonutChart
            anchor={deal.anchor_category_breakdown}
            deal={deal}
            theme={theme}
          />
        </div>
      </div>

      {/* Row 2: Live What-If Bid Simulator & 24-Segment LED Headroom Gauge */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--vd-border)] pb-3.5">
          <div>
            <h2 className="text-[13.5px] font-bold vd-text flex items-center gap-2">
              <Sliders className="h-4 w-4 text-indigo-400" />
              Interactive What-If Bid &amp; Price-Band Simulator
            </h2>
            <p className="text-[11.5px] vd-muted mt-0.5">
              Drag sliders for instant live preview across all caps &amp; lots, then commit to FastAPI DecimalDAG.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!canSimulate || simulating}
              onClick={() => runLiveSimulation(bidCr, priceHigh, gmpInr)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-[11.5px] font-semibold text-white shadow-[0_6px_18px_-6px_rgba(99,102,241,0.7)] hover:bg-indigo-500 disabled:opacity-50 transition-colors"
            >
              {simulating ? "Syncing..." : "Commit Simulation"}
            </button>

            {!isSme ? (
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
                  className="inline-flex items-center gap-1 rounded-xl surface-sub px-2.5 py-1.5 text-[11px] font-semibold vd-text-2 hover:border-indigo-400/45 disabled:opacity-50"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset ₹595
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
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-400/40 bg-rose-500/12 px-2.5 py-1.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/22 disabled:opacity-50"
                >
                  <Zap className="h-3 w-3" />
                  Breach ₹700 Cr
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
                  className="inline-flex items-center gap-1 rounded-xl border border-violet-400/35 bg-violet-500/12 px-2.5 py-1.5 text-[11px] font-semibold text-violet-300 hover:bg-violet-500/22 disabled:opacity-50"
                >
                  Band ₹750
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={!canSimulate || simulating}
                onClick={() => {
                  const breachAmt = Math.ceil(snap.maxSafeBidCr + 20);
                  setBidCr(breachAmt);
                  runLiveSimulation(
                    breachAmt,
                    priceHigh,
                    gmpInr,
                    `SME Stress Test: ₹${breachAmt} Cr Breach`
                  );
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-rose-400/40 bg-rose-500/12 px-2.5 py-1.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/22 disabled:opacity-50"
              >
                <Zap className="h-3 w-3" />
                Breach Cap
              </button>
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
              step={5}
              unitPrefix="₹"
              unitSuffix=" Cr"
              accent={snap.isBreach ? "crimson" : "indigo"}
              disabled={!canSimulate || simulating}
              onChange={(v) => setBidCr(v)}
              onCommit={(v) => runLiveSimulation(v, priceHigh, gmpInr)}
              helperText={`Breaches cap above ₹${snap.maxSafeBidCr.toFixed(2)} Cr`}
            />

            <CustomRangeSlider
              label="Upper Price Band (₹ / Share)"
              value={priceHigh}
              min={priceMin}
              max={priceMax}
              step={5}
              unitPrefix="₹"
              accent="violet"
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

            <div className="rounded-xl border border-amber-400/30 bg-amber-500/[0.08] px-3.5 py-2.5 flex items-start gap-2.5 text-xs">
              <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[11px] uppercase tracking-wide text-amber-400">
                  Mandatory T5 Non-Reliance Caveat
                </p>
                <p className="mt-0.5 text-[11.5px] vd-text-2 leading-relaxed">
                  {deal.gmp_info?.caveat ||
                    "NON-RELIANCE CAVEAT: Unregulated T5 grey market indicator used strictly for sensitivity return modeling; excluded from policy valuation and suitability."}
                </p>
              </div>
            </div>
          </div>

          {/* 24-Segment LED Gauge & Live Derived Metrics */}
          <div className="lg:col-span-5 space-y-2.5">
            <HeadroomGauge
              deal={deal}
              previewBidCr={bidCr}
              previewPriceHigh={priceHigh}
            />

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-xl surface-sub p-2.5">
                <span className="text-[10.5px] vd-muted block">Bid Lots</span>
                <span
                  data-live-metric="bid-lots"
                  className="font-num text-[13.5px] font-bold vd-text"
                >
                  {formatIndianInt(snap.liveBidLots)}
                </span>
              </div>
              <div className="rounded-xl surface-sub p-2.5">
                <span className="text-[10.5px] vd-muted block">
                  25x QIB Allot.
                </span>
                <span
                  data-live-metric="qib-25x"
                  className="font-num text-[13.5px] font-bold text-indigo-400"
                >
                  ₹{snap.live25xAllotCr.toFixed(2)} Cr
                </span>
              </div>
              <div className="rounded-xl surface-sub p-2.5">
                <span className="text-[10.5px] vd-muted block">
                  5% Stop-Loss
                </span>
                <span
                  data-live-metric="stop-loss"
                  className="font-num text-[13.5px] font-bold text-rose-400"
                >
                  ₹{snap.liveStopLossPrice.toFixed(2)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 25x–200x QIB Sensitivity Table */}
        <div className="pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider vd-muted">
              25x–200x QIB Pro-Rata Allotment &amp; TREPS/FD Net Annualized Return
            </h3>
            <span className="text-[11.5px] font-num vd-muted">
              TREPS {deal.bid_params.treps_rate_pct}% · FD Offset (95%){" "}
              {deal.bid_params.fd_rate_pct}% · Blocked{" "}
              {deal.bid_params.blocked_days}d
            </span>
          </div>
          <div className="overflow-x-auto rounded-xl border border-[var(--vd-border)]">
            <table className="w-full text-left border-collapse text-[12px]">
              <thead>
                <tr className="surface-sub border-b border-[var(--vd-border)] text-[10.5px] font-mono uppercase vd-muted">
                  <th className="py-2 px-3">QIB Mult</th>
                  <th className="py-2 px-3 text-right">Allotment (₹ Cr)</th>
                  <th className="py-2 px-3 text-right">Allotted Shares</th>
                  <th className="py-2 px-3 text-right">Post-Issue %</th>
                  <th className="py-2 px-3 text-right">Net Fund Cost</th>
                  <th className="py-2 px-3 text-right">Est. Gain</th>
                  <th className="py-2 px-3 text-right">Net Return</th>
                  <th className="py-2 px-3 text-right">Annualized ROE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--vd-border)] font-num">
                {deal.sensitivity_table.map((row) => {
                  const isBase = row.oversubscription_x === "25";
                  const holdNum = toNumber(row.post_issue_holding_pct, 0);
                  const allotCrNum = toNumber(row.expected_allotment_cr, 0);
                  return (
                    <tr
                      key={row.oversubscription_x}
                      className={cn(
                        "hover:bg-[var(--vd-surface-hover)]",
                        isBase && "bg-indigo-500/[0.09] font-semibold"
                      )}
                    >
                      <td className="py-2 px-3 vd-text">
                        {row.oversubscription_x}x{" "}
                        {isBase && (
                          <span className="ml-1 rounded bg-indigo-500 px-1.5 py-0 text-[9.5px] font-mono text-white">
                            BASE
                          </span>
                        )}
                      </td>
                      <td
                        className={cn(
                          "py-2 px-3 text-right",
                          allotCrNum > 50 ? "text-rose-400" : "vd-text-2"
                        )}
                      >
                        ₹{toNumber(row.expected_allotment_cr, 0).toFixed(2)} Cr
                      </td>
                      <td className="py-2 px-3 text-right vd-text-2">
                        {formatIndianInt(row.expected_allotment_shares)}
                      </td>
                      <td
                        className={cn(
                          "py-2 px-3 text-right",
                          holdNum >= 1 ? "text-rose-400" : "text-emerald-400"
                        )}
                      >
                        {toNumber(row.post_issue_holding_pct, 0).toFixed(4)}%
                      </td>
                      <td className="py-2 px-3 text-right vd-muted">
                        ₹{toNumber(row.net_funding_cost_cr, 0).toFixed(4)} Cr
                      </td>
                      <td className="py-2 px-3 text-right vd-text-2">
                        ₹{toNumber(row.expected_listing_gain_cr, 0).toFixed(2)} Cr
                      </td>
                      <td className="py-2 px-3 text-right text-emerald-400">
                        ₹{toNumber(row.net_return_cr, 0).toFixed(2)} Cr
                      </td>
                      <td className="py-2 px-3 text-right font-bold text-indigo-400">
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

      {/* Row 3: 7 Mandatory Policy Checks + Manual Risk Traps & Verified Folio 141 Peers */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Compliance Matrix */}
        <div className="surface-card rounded-2xl overflow-hidden xl:col-span-7">
          <div className="px-5 py-3.5 border-b border-[var(--vd-border)] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[13.5px] font-bold vd-text flex items-center gap-2">
                <Scale className="h-4 w-4 text-emerald-400" />
                7 Mandatory Policy Checks &amp; Limit Gates
              </h2>
              <p className="text-[11.5px] vd-muted mt-0.5">
                4-state deterministic engine (
                <code className="font-mono text-[10.5px]">
                  PASS | FAIL | CONDITIONAL | MANUAL_REVIEW
                </code>
                )
              </p>
            </div>
            {deal.role_context.capital_base.masked && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 border border-amber-400/35 px-2 py-0.5 text-[10.5px] font-mono font-semibold text-amber-300">
                <Lock className="h-3 w-3" />
                Capital Masked
              </span>
            )}
          </div>

          <div className="divide-y divide-[var(--vd-border)]">
            {deal.compliance_checks.map((chk) => {
              const util = chk.utilization_pct
                ? toNumber(chk.utilization_pct, 0)
                : null;
              return (
                <div
                  key={chk.rule_id}
                  className={cn(
                    "p-3.5 transition-colors hover:bg-[var(--vd-surface-hover)]",
                    chk.status === "FAIL" && "bg-rose-500/[0.08]"
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[10.5px] vd-muted">
                          {chk.rule_id}
                        </span>
                        <span className="text-[12.5px] font-bold vd-text">
                          {chk.rule}
                        </span>
                        {chk.blocks_conclusion && (
                          <span className="rounded bg-rose-600 px-1.5 py-0 text-[9.5px] font-mono font-bold text-white">
                            BLOCKS_IC
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] vd-muted">
                        {chk.policy_clause}
                      </p>
                    </div>
                    <ComplianceBadge status={chk.status} />
                  </div>

                  <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                    <div className="rounded-lg surface-sub px-2.5 py-1.5">
                      <span className="text-[10px] vd-dim block">Threshold</span>
                      <span className="font-num font-semibold vd-text-2">
                        {chk.threshold}
                      </span>
                    </div>
                    <div className="rounded-lg surface-sub px-2.5 py-1.5">
                      <span className="text-[10px] vd-dim block">Actual</span>
                      <span className="font-num font-semibold vd-text">
                        {chk.actual_value}
                      </span>
                    </div>
                    <div className="rounded-lg surface-sub px-2.5 py-1.5">
                      <span className="text-[10px] vd-dim block">
                        Util / Headroom
                      </span>
                      <span className="font-num font-semibold vd-text-2">
                        {util !== null ? `${util.toFixed(2)}%` : "—"}
                        {chk.headroom !== null
                          ? chk.rule_id === "CHK_05_BANK_HOLDING" ||
                            chk.threshold.includes("%")
                            ? ` · ${chk.headroom}% left`
                            : ` · ₹${chk.headroom} Cr`
                          : ""}
                      </span>
                    </div>
                  </div>

                  {util !== null && (
                    <div className="mt-2 h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                      <div
                        className={cn(
                          "h-full rounded-full",
                          chk.status === "FAIL" || util > 100
                            ? "bg-rose-500"
                            : util > 90
                              ? "bg-amber-400"
                              : "bg-emerald-400"
                        )}
                        style={{ width: `${Math.min(100, Math.max(2, util))}%` }}
                      />
                    </div>
                  )}

                  {chk.reviewer_note && (
                    <p className="mt-1.5 text-[11px] vd-muted">
                      {chk.reviewer_note}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Manual Traps + Verified Folio 141 Peer Table */}
        <div className="xl:col-span-5 space-y-4">
          <div className="surface-card rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[13.5px] font-bold vd-text flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-violet-400" />
                  Manual Drafting Risks Prevented
                </h2>
                <p className="text-[11px] vd-muted mt-0.5">
                  Structural spreadsheet &amp; drafting traps neutralized by DecimalDAG.
                </p>
              </div>
              <span className="rounded-lg bg-violet-500/15 border border-violet-400/30 px-2.5 py-0.5 text-[10.5px] font-num font-bold text-violet-300 whitespace-nowrap shrink-0">
                {deal.manual_risk_audit_items.length} Audited
              </span>
            </div>

            {deal.manual_risk_audit_items.length > 0 ? (
              <div className="space-y-2">
                {deal.manual_risk_audit_items.map((trap) => (
                  <div
                    key={trap.finding_id}
                    className="rounded-xl surface-sub p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-bold vd-text">
                        {trap.title}
                      </span>
                      <span
                        className={cn(
                          "rounded-md px-1.5 py-0.5 text-[10px] font-mono font-semibold border whitespace-nowrap shrink-0",
                          trap.severity === "CRITICAL"
                            ? "bg-rose-500/15 text-rose-400 border-rose-400/35"
                            : "bg-amber-500/15 text-amber-400 border-amber-400/35"
                        )}
                      >
                        {trap.severity}
                      </span>
                    </div>
                    <p className="text-[11px] vd-muted leading-snug">
                      {trap.detail}
                    </p>
                    <div className="grid grid-cols-1 gap-1 text-[10.5px] font-num">
                      <div className="rounded-lg bg-emerald-500/10 border border-emerald-400/25 px-2.5 py-1 text-emerald-300">
                        <strong>Verified:</strong> {trap.expected_value}
                      </div>
                      <div className="rounded-lg bg-rose-500/10 border border-rose-400/25 px-2.5 py-1 text-rose-300">
                        <strong>Manual Trap:</strong> {trap.manual_error_value}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl surface-sub p-4 text-xs vd-text-2 flex items-start gap-2">
                <ShieldAlert className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  OFS-safe Networth logic, zero{" "}
                  <code className="font-mono text-[10.5px]">#REF!</code>{" "}
                  formulas, and unrounded Decimal P/E guards are active automatically on this profile.
                </span>
              </div>
            )}
          </div>

          {/* Verified RHP Folio 141 Peer Table */}
          {deal.peer_comparison_table.length > 0 && (
            <div className="surface-card rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--vd-border)]">
                <h3 className="text-[12.5px] font-bold vd-text">
                  Peer Comparison (RHP Folio 141 Verified)
                </h3>
                <p className="text-[11px] vd-muted mt-0.5">
                  Preserves exact{" "}
                  <code className="font-mono text-[10.5px] rounded surface-sub px-1 py-0.2 vd-text-2">
                    NA
                  </code>{" "}
                  RoNW values (blocks EPS copy-paste trap).
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[11.5px]">
                  <thead>
                    <tr className="surface-sub border-b border-[var(--vd-border)] text-[10px] font-mono uppercase vd-muted">
                      <th className="py-2 px-3">Company</th>
                      <th className="py-2 px-2 text-right">P/E</th>
                      <th className="py-2 px-2 text-right">EPS(B)</th>
                      <th className="py-2 px-2 text-right">RoNW</th>
                      <th className="py-2 px-3 text-right">NAV</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--vd-border)] font-num">
                    {deal.peer_comparison_table.map((p) => (
                      <tr
                        key={p.company}
                        className={cn(
                          p.is_issuer
                            ? "bg-indigo-500/[0.12] font-semibold vd-text"
                            : "vd-text-2 hover:bg-[var(--vd-surface-hover)]"
                        )}
                      >
                        <td className="py-2 px-3 font-sans">{p.company}</td>
                        <td className="py-2 px-2 text-right">{p.pe ?? "—"}</td>
                        <td className="py-2 px-2 text-right">
                          {p.eps_basic ?? "—"}
                        </td>
                        <td className="py-2 px-2 text-right">
                          {p.ronw_pct === "NA" ? (
                            <code className="rounded surface-sub px-1.5 py-0.2 text-[10px] font-mono vd-muted">
                              NA
                            </code>
                          ) : (
                            <span className="text-emerald-400 font-semibold">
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
              {ronwBasisNote && (
                <div className="px-4 py-2.5 border-t border-[var(--vd-border)] bg-indigo-500/[0.06] text-[11px] vd-muted">
                  <strong className="text-indigo-300 font-semibold">
                    RoNW Basis Disclosure:
                  </strong>{" "}
                  {ronwBasisNote}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Row 4: Expandable DecimalDAG Formula Lineage Inspector */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--vd-border)] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[13.5px] font-bold vd-text flex items-center gap-2">
              <Calculator className="h-4 w-4 text-indigo-400" />
              28-Digit DecimalDAG &amp; Formula Lineage Inspector
            </h2>
            <p className="text-[11.5px] vd-muted mt-0.5">
              Expand any metric to inspect its Python Decimal expression, Excel formula, and upstream slots.
            </p>
          </div>
          <span className="rounded-lg surface-sub px-2.5 py-1 text-[11.5px] font-num font-semibold vd-text-2">
            {metricsList.length} Deterministic Metrics
          </span>
        </div>

        <div className="divide-y divide-[var(--vd-border)]">
          {metricsList.map((m) => {
            const expanded = expandedMetricId === m.metric_id;
            const isException = m.exception_status !== "OK";
            return (
              <div key={m.metric_id}>
                <button
                  type="button"
                  onClick={() =>
                    setExpandedMetricId(expanded ? null : m.metric_id)
                  }
                  className="w-full px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-[var(--vd-surface-hover)] transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {expanded ? (
                      <ChevronDown className="h-4 w-4 vd-dim shrink-0" />
                    ) : (
                      <ChevronRight className="h-4 w-4 vd-dim shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-bold vd-text">
                        {m.metric}
                      </p>
                      <p className="text-[10.5px] font-mono vd-muted truncate">
                        {m.metric_id} · {m.period} · {m.formula_expr}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {isException && (
                      <span
                        className={cn(
                          "rounded-md border px-2 py-0.5 text-[10px] font-mono font-semibold",
                          m.exception_status === "DEFINITION_VARIANCE"
                            ? "bg-amber-500/15 text-amber-300 border-amber-400/35"
                            : "bg-rose-500/15 text-rose-300 border-rose-400/35"
                        )}
                      >
                        {m.exception_status}
                      </span>
                    )}
                    <span className="font-num text-[12px] font-bold vd-text surface-sub rounded-lg px-2.5 py-1">
                      {m.display_value}
                    </span>
                  </div>
                </button>

                {expanded && (
                  <div className="px-5 pb-4 pt-2 border-t border-[var(--vd-border)] bg-black/20 space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="rounded-xl surface-sub p-3">
                        <p className="text-[10px] font-mono uppercase vd-muted">
                          Python 28-Digit Decimal Expression
                        </p>
                        <p className="mt-1 font-mono text-[11px] vd-text break-all">
                          {m.formula_expr}
                        </p>
                        <p className="mt-1.5 text-[11px] font-num vd-muted">
                          Unrounded:{" "}
                          <strong className="vd-text">
                            {m.result_decimal ?? "BLOCKED / NA"}
                          </strong>
                        </p>
                      </div>
                      <div className="rounded-xl surface-sub p-3">
                        <p className="text-[10px] font-mono uppercase vd-muted">
                          Whitelisted Excel Formula
                        </p>
                        <p className="mt-1 font-mono text-[11px] text-indigo-300 break-all">
                          {m.excel_formula}
                        </p>
                        {m.exception_detail && (
                          <p className="mt-1.5 text-[11px] text-amber-300 flex items-center gap-1">
                            <AlertOctagon className="h-3 w-3 shrink-0" />
                            <span>{m.exception_detail}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    {Object.keys(m.inputs_lineage).length > 0 && (
                      <div>
                        <p className="text-[10px] font-mono uppercase vd-muted mb-1.5 flex items-center gap-1">
                          <GitBranch className="h-3 w-3" />
                          Upstream Input Lineage
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {Object.entries(m.inputs_lineage).map(([key, info]) => (
                            <div
                              key={key}
                              className="rounded-lg surface-sub px-2.5 py-1.5 text-[10.5px] font-mono"
                            >
                              <span className="font-bold vd-text">{key}</span>:{" "}
                              <span className="text-indigo-300">
                                {info.value ?? info.state}
                              </span>{" "}
                              {info.source_file && (
                                <span className="vd-muted">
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
