"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  Calculator,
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
  toNumber,
} from "@/lib/utils";
import {
  CalculatedMetricRecord,
  DealState,
  UserRole,
} from "@/types/veridesk";

interface AnalyticsPolicyTabProps {
  deal: DealState;
  role: UserRole;
  theme?: "obsidian" | "light";
  onDealUpdated: (nextDeal: DealState) => void;
}

type DagCategory = "offer" | "valuation" | "profitability" | "guards";

const DAG_TABS: Array<{ id: DagCategory; label: string }> = [
  { id: "offer", label: "Offer & Capital" },
  { id: "valuation", label: "Valuation & Multiples" },
  { id: "profitability", label: "Profitability & Leverage" },
  { id: "guards", label: "Stub & Risk Guards" },
];

function classifyMetric(m: CalculatedMetricRecord): DagCategory {
  const hay = `${m.metric_id} ${m.metric}`.toLowerCase();
  if (
    m.exception_status !== "OK" ||
    /stub|guard|q1|annual|variance|drift|trap|loss|non_comp/.test(hay)
  ) {
    return "guards";
  }
  if (/pe_|_pe|pb_|_pb|ev_ebitda|eps|multiple|stop_loss|listing|allot/.test(hay)) {
    return "valuation";
  }
  if (
    /margin|ebitda|pat_|_pat|roe|ronw|roce|debt|cash|ocf|cagr|wc_|leverage/.test(
      hay
    )
  ) {
    return "profitability";
  }
  return "offer";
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
  const [hoveredMult, setHoveredMult] = useState<string | null>("25");
  const [dagTab, setDagTab] = useState<DagCategory>("valuation");
  const [selectedMetricId, setSelectedMetricId] = useState<string | null>(null);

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

  const categorizedMetrics = useMemo(() => {
    const groups: Record<DagCategory, CalculatedMetricRecord[]> = {
      offer: [],
      valuation: [],
      profitability: [],
      guards: [],
    };
    for (const m of Object.values(deal.metrics)) {
      groups[classifyMetric(m)].push(m);
    }
    return groups;
  }, [deal.metrics]);

  const activeDagMetrics =
    categorizedMetrics[dagTab].length > 0
      ? categorizedMetrics[dagTab]
      : categorizedMetrics.offer;

  const bidMin = isSme ? 5 : 50;
  const bidMax = Math.max(
    isSme ? 200 : 800,
    Math.ceil((snap.maxSafeBidCr * 1.25) / 10) * 10
  );
  const priceMin = isSme ? 100 : 600;
  const priceMax = isSme ? 250 : 800;

  const passCount = deal.compliance_checks.filter((c) => c.status === "PASS").length;
  const failCount = deal.compliance_checks.filter((c) => c.status === "FAIL").length;
  const condCount = deal.compliance_checks.filter(
    (c) => c.status === "CONDITIONAL" || c.status === "MANUAL_REVIEW"
  ).length;

  return (
    <div className="space-y-4">
      {/* Row 1: Balanced 12-Col Visual Telemetry */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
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

      {/* Row 2: Hero Interactive Cockpit — What-If Simulator (6) + 32-Seg LED Reactor (6) */}
      <div
        id="section-simulator"
        className="surface-card rounded-2xl p-5 space-y-4 scroll-mt-20"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--vd-border)] pb-3.5">
          <div>
            <h2 className="text-sm font-semibold vd-text flex items-center gap-2">
              <Sliders className="h-4 w-4 vd-accent stroke-[1.6]" />
              Interactive Valuation &amp; Limit Cockpit
            </h2>
            <p className="text-xs vd-muted mt-0.5">
              Zero-latency client preview across all caps &amp; lots; commit persists to FastAPI DecimalDAG.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isSme ? (
              <>
                <button
                  type="button"
                  disabled={!canSimulate || simulating}
                  onClick={() => {
                    setBidCr(595);
                    setPriceHigh(700);
                    setGmpInr(495);
                    runLiveSimulation(595, 700, 495, "Base ₹595 Cr @ ₹700");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg surface-sub-interactive px-2.5 py-1.5 text-xs font-medium vd-text-2 disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Base ₹595 Cr
                </button>
                <button
                  type="button"
                  disabled={!canSimulate || simulating}
                  onClick={() => {
                    setBidCr(700);
                    runLiveSimulation(700, priceHigh, gmpInr, "Breach ₹700 Cr");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--vd-rose-border)] bg-[var(--vd-rose-soft)] px-2.5 py-1.5 text-xs font-semibold vd-rose hover:brightness-110 disabled:opacity-50"
                >
                  <Zap className="h-3.5 w-3.5" />
                  Breach ₹700 Cr
                </button>
                <button
                  type="button"
                  disabled={!canSimulate || simulating}
                  onClick={() => {
                    setPriceHigh(750);
                    runLiveSimulation(bidCr, 750, gmpInr, "Amended Band ₹750");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-violet-400/35 bg-violet-500/12 px-2.5 py-1.5 text-xs font-medium vd-violet hover:brightness-110 disabled:opacity-50"
                >
                  Amended Band ₹750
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--vd-rose-border)] bg-[var(--vd-rose-soft)] px-2.5 py-1.5 text-xs font-semibold vd-rose hover:brightness-110 disabled:opacity-50"
              >
                <Zap className="h-3.5 w-3.5" />
                Breach Cap
              </button>
            )}

            <button
              type="button"
              disabled={!canSimulate || simulating}
              onClick={() => runLiveSimulation(bidCr, priceHigh, gmpInr)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-1.5 text-xs font-semibold text-white shadow-[0_8px_20px_-8px_rgba(99,102,241,0.75)] hover:brightness-110 disabled:opacity-50 transition-all"
            >
              {simulating ? "Syncing..." : "Commit Simulation"}
            </button>
          </div>
        </div>

        {/* Balanced 6 / 6 Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <CustomRangeSlider
                label="Proposed QIB Bid Amount"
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
                helperText={`Cap ceiling breached above ₹${snap.maxSafeBidCr.toFixed(2)} Cr`}
              />

              <CustomRangeSlider
                label="Upper Price Band"
                value={priceHigh}
                min={priceMin}
                max={priceMax}
                step={5}
                unitPrefix="₹"
                accent="violet"
                disabled={!canSimulate || simulating}
                onChange={(v) => setPriceHigh(v)}
                onCommit={(v) => runLiveSimulation(bidCr, v, gmpInr)}
                helperText="Recomputes MCap, P/E, EV/EBITDA & 5% Stop-Loss"
              />

              <CustomRangeSlider
                label="Grey Market Premium (T5 Unregulated)"
                value={gmpInr}
                min={0}
                max={700}
                step={5}
                unitPrefix="₹"
                accent="amber"
                disabled={!canSimulate || simulating}
                onChange={(v) => setGmpInr(v)}
                onCommit={(v) => runLiveSimulation(bidCr, priceHigh, v)}
                helperText={`Implied gain ${priceHigh > 0 ? ((gmpInr / priceHigh) * 100).toFixed(2) : "0.00"}%`}
              />
            </div>

            <div className="rounded-xl border border-[var(--vd-amber-border)] bg-[var(--vd-amber-soft)] px-3.5 py-2.5 flex items-start gap-2.5 text-xs">
              <AlertTriangle className="h-4 w-4 vd-amber shrink-0 mt-0.5" />
              <p className="vd-text-2 leading-relaxed">
                <strong className="font-semibold vd-amber">Non-Reliance Notice:</strong>{" "}
                {deal.gmp_info?.caveat ||
                  "Unregulated T5 grey market indicator used strictly for sensitivity return modeling; excluded from policy valuation and suitability."}
              </p>
            </div>
          </div>

          <div className="lg:col-span-6">
            <HeadroomGauge
              deal={deal}
              previewBidCr={bidCr}
              previewPriceHigh={priceHigh}
            />
          </div>
        </div>

        {/* Sleek Interactive 25x–200x QIB Pro-Rata Sensitivity Strip */}
        <div className="pt-2 border-t border-[var(--vd-border)] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <h3 className="font-semibold vd-text">
              25x–200x QIB Pro-Rata Sensitivity Strip
            </h3>
            <span className="font-num vd-muted">
              TREPS {deal.bid_params.treps_rate_pct}% · FD Offset{" "}
              {deal.bid_params.fd_rate_pct}% · Blocked {deal.bid_params.blocked_days}d
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {deal.sensitivity_table.map((row) => {
              const isBase = row.oversubscription_x === "25";
              const isActive =
                hoveredMult === row.oversubscription_x ||
                (hoveredMult === null && isBase);
              const holdNum = toNumber(row.post_issue_holding_pct, 0);
              const allotCrNum = toNumber(row.expected_allotment_cr, 0);
              return (
                <div
                  key={row.oversubscription_x}
                  onMouseEnter={() => setHoveredMult(row.oversubscription_x)}
                  onMouseLeave={() => setHoveredMult("25")}
                  className={cn(
                    "rounded-xl border p-3 transition-all cursor-default font-num",
                    isActive
                      ? "border-[var(--vd-accent-border)] bg-[var(--vd-accent-soft)] shadow-[0_8px_24px_-12px_rgba(99,102,241,0.5)]"
                      : "surface-sub hover:border-[var(--vd-border-strong)]"
                  )}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-sm font-bold vd-text">
                      {row.oversubscription_x}x
                    </span>
                    {isBase && (
                      <span className="rounded bg-indigo-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white leading-none">
                        BASE
                      </span>
                    )}
                  </div>
                  <div className="mt-2 space-y-1 text-xs">
                    <div className="flex justify-between gap-1">
                      <span className="vd-muted font-sans">Allot.</span>
                      <span
                        className={cn(
                          "font-semibold",
                          allotCrNum > 50 ? "vd-rose" : "vd-text"
                        )}
                      >
                        ₹{allotCrNum.toFixed(2)} Cr
                      </span>
                    </div>
                    <div className="flex justify-between gap-1">
                      <span className="vd-muted font-sans">Holding</span>
                      <span
                        className={cn(
                          "font-medium",
                          holdNum >= 1 ? "vd-rose" : "vd-emerald"
                        )}
                      >
                        {holdNum.toFixed(3)}%
                      </span>
                    </div>
                    <div className="flex justify-between gap-1">
                      <span className="vd-muted font-sans">Net Ret.</span>
                      <span className="font-semibold vd-emerald">
                        ₹{toNumber(row.net_return_cr, 0).toFixed(2)} Cr
                      </span>
                    </div>
                    <div className="pt-1.5 mt-1 border-t border-[var(--vd-border-soft)] flex justify-between gap-1">
                      <span className="vd-dim font-sans">Ann. ROE</span>
                      <span className="font-bold vd-accent">
                        {toNumber(row.annualized_return_pct, 0).toFixed(1)}%
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 3: Policy Checks (Left 7) + Manual Error Autopsy & Folio 141 Peers (Right 5 — Zero Dead Void!) */}
      <div id="section-policy" className="grid grid-cols-1 xl:grid-cols-12 gap-4 scroll-mt-20 items-start">
        {/* 2-Column Compact Policy Bento Grid */}
        <div className="surface-card rounded-2xl p-5 xl:col-span-7 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold vd-text flex items-center gap-2">
                <Scale className="h-4 w-4 vd-emerald stroke-[1.6]" />
                {deal.compliance_checks.length} Policy &amp; Regulatory Checks
              </h2>
              <p className="text-xs vd-muted mt-0.5">
                4-state deterministic engine enforcing statutory &amp; internal bank caps.
              </p>
            </div>
            {deal.role_context.capital_base.masked && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--vd-amber-border)] bg-[var(--vd-amber-soft)] px-2.5 py-1 text-xs font-medium vd-amber">
                <Lock className="h-3.5 w-3.5" />
                Capital Masked
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 items-start">
            {deal.compliance_checks.map((chk) => {
              const util = chk.utilization_pct
                ? toNumber(chk.utilization_pct, 0)
                : null;
              const accentBorder =
                chk.status === "FAIL"
                  ? "border-l-rose-500 bg-[var(--vd-rose-soft)] border-[var(--vd-rose-border)]"
                  : chk.status === "PASS"
                    ? "border-l-emerald-400"
                    : "border-l-amber-400";
              return (
                <div
                  key={chk.rule_id}
                  className={cn(
                    "rounded-xl surface-sub border-l-[3px] p-3 flex flex-col gap-2",
                    accentBorder
                  )}
                >
                  <div className="space-y-0.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold vd-text leading-snug">
                        {chk.rule}
                      </span>
                      <ComplianceBadge status={chk.status} />
                    </div>
                    <p className="font-mono text-[11px] vd-dim leading-snug">
                      {chk.policy_clause}
                    </p>
                  </div>

                  <div className="rounded-lg surface-inset px-2.5 py-2 text-xs font-num space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-sans vd-dim shrink-0">Actual</span>
                      <span className="font-semibold vd-text text-right break-words min-w-0">
                        {chk.actual_value}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2 pt-1 border-t border-[var(--vd-border-soft)]">
                      <span className="font-sans vd-dim shrink-0">Limit</span>
                      <span className="font-medium vd-text-2 text-right break-words min-w-0">
                        {chk.threshold}
                      </span>
                    </div>
                  </div>

                  {util !== null && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-num vd-muted">
                        <span>{util.toFixed(2)}% used</span>
                        {chk.headroom !== null && (
                          <span>
                            {chk.rule_id === "CHK_05_BANK_HOLDING" ||
                            chk.threshold.includes("%")
                              ? `${chk.headroom}% left`
                              : `₹${chk.headroom} Cr`}
                          </span>
                        )}
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-500/20 overflow-hidden">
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
                    </div>
                  )}
                </div>
              );
            })}

            {/* Symmetrical Gate Summary & Capital Base Audit Tile */}
            <div className="rounded-xl border border-[var(--vd-accent-border)] bg-[var(--vd-accent-soft)] p-3.5 flex flex-col gap-2.5">
              <div>
                <p className="text-xs font-semibold vd-accent">
                  Policy Gate Summary
                </p>
                <p className="mt-0.5 text-lg font-bold font-num vd-text">
                  {passCount}/{deal.compliance_checks.length} Checks PASS
                </p>
                <p className="text-xs font-num vd-muted mt-0.5">
                  {failCount} Fail · {condCount} Conditional / Review
                </p>
              </div>
              <div className="rounded-lg surface-inset px-2.5 py-2 text-xs font-num space-y-1">
                <div className="flex justify-between gap-2">
                  <span className="vd-muted font-sans">Bank Networth</span>
                  <span className="font-semibold vd-text">
                    {deal.role_context.capital_base.masked
                      ? "MASKED"
                      : `₹${deal.role_context.capital_base.networth_cr} Cr`}
                  </span>
                </div>
                <div className="flex justify-between gap-2 pt-1 border-t border-[var(--vd-border-soft)]">
                  <span className="vd-muted font-sans">CME Lag</span>
                  <span className="font-semibold vd-text">
                    {deal.cme_lag_days !== null ? `${deal.cme_lag_days} days` : "N/A"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Stacked Manual Error Autopsy + Verified Folio 141 Peer Table */}
        <div className="xl:col-span-5 space-y-4">
          <div className="surface-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold vd-text flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 vd-violet stroke-[1.6]" />
                  Manual Error Autopsy
                </h2>
                <p className="text-xs vd-muted mt-0.5">
                  Drafting &amp; spreadsheet traps neutralized by DecimalDAG.
                </p>
              </div>
              <span className="rounded-lg border border-violet-400/30 bg-violet-500/12 px-2.5 py-0.5 text-xs font-num font-semibold vd-violet shrink-0">
                {deal.manual_risk_audit_items.length} Traps
              </span>
            </div>

            {deal.manual_risk_audit_items.length > 0 ? (
              <div className="space-y-2.5">
                {deal.manual_risk_audit_items.map((trap) => {
                  const stackVertical =
                    trap.manual_error_value.length > 68 ||
                    trap.expected_value.length > 68;
                  return (
                    <div
                      key={trap.finding_id}
                      className="rounded-xl surface-sub p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold vd-text leading-snug">
                          {trap.title}
                        </span>
                        <span
                          className={cn(
                            "rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold border shrink-0 whitespace-nowrap",
                            trap.severity === "CRITICAL"
                              ? "bg-[var(--vd-rose-soft)] vd-rose border-[var(--vd-rose-border)]"
                              : "bg-[var(--vd-amber-soft)] vd-amber border-[var(--vd-amber-border)]"
                          )}
                        >
                          {trap.finding_id.replace(/^TRAP_/, "T")}
                        </span>
                      </div>

                      {stackVertical ? (
                        <div className="space-y-1.5 text-xs font-num">
                          <div className="rounded-lg border border-[var(--vd-rose-border)] bg-[var(--vd-rose-soft)] px-2.5 py-1.5">
                            <span className="font-sans text-[11px] vd-rose font-semibold mr-1.5">
                              Draft Risk:
                            </span>
                            <span className="vd-rose line-through opacity-90">
                              {trap.manual_error_value}
                            </span>
                          </div>
                          <div className="flex justify-center">
                            <ArrowDown className="h-3.5 w-3.5 vd-emerald" />
                          </div>
                          <div className="rounded-lg border border-[var(--vd-emerald-border)] bg-[var(--vd-emerald-soft)] px-2.5 py-1.5">
                            <span className="font-sans text-[11px] vd-emerald font-semibold mr-1.5">
                              VeriDesk Exact:
                            </span>
                            <span className="vd-emerald font-bold">
                              {trap.expected_value}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-[1fr_auto_1fr] gap-2 items-center text-xs font-num">
                          <div className="rounded-lg border border-[var(--vd-rose-border)] bg-[var(--vd-rose-soft)] px-2.5 py-1.5">
                            <span className="font-sans text-[11px] vd-rose block">
                              Manual Risk
                            </span>
                            <span className="vd-rose line-through opacity-90 font-medium break-words">
                              {trap.manual_error_value}
                            </span>
                          </div>
                          <ArrowRight className="h-3.5 w-3.5 vd-emerald shrink-0" />
                          <div className="rounded-lg border border-[var(--vd-emerald-border)] bg-[var(--vd-emerald-soft)] px-2.5 py-1.5">
                            <span className="font-sans text-[11px] vd-emerald block">
                              VeriDesk
                            </span>
                            <span className="vd-emerald font-bold break-words">
                              {trap.expected_value}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl surface-sub p-4 text-xs vd-text-2 flex items-start gap-2.5">
                <ShieldAlert className="h-4 w-4 vd-emerald shrink-0 mt-0.5" />
                <span>
                  OFS-safe Networth logic, zero{" "}
                  <code className="font-mono">#REF!</code> formulas, and unrounded
                  Decimal P/E guards run automatically on this SME profile.
                </span>
              </div>
            )}
          </div>

          {/* Verified Folio 141 Peer Table stacked right below Autopsy to balance height! */}
          {deal.peer_comparison_table.length > 0 && (
            <div className="surface-card rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--vd-border)] space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold vd-text">
                    Peer Table (Folio 141)
                  </h3>
                  <span className="rounded-md surface-sub px-2 py-0.5 font-mono text-[11px] vd-muted">
                    NA Safe
                  </span>
                </div>
                {ronwBasisNote && (
                  <p className="text-xs vd-accent leading-snug">{ronwBasisNote}</p>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="vd-thead border-b border-[var(--vd-border)] font-medium vd-muted">
                      <th className="py-2 px-3">Company</th>
                      <th className="py-2 px-2 text-right">P/E</th>
                      <th className="py-2 px-2 text-right">EPS</th>
                      <th className="py-2 px-2 text-right">RoNW</th>
                      <th className="py-2 px-3 text-right">NAV</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--vd-border-soft)] font-num">
                    {deal.peer_comparison_table.map((p) => (
                      <tr
                        key={p.company}
                        className={cn(
                          p.is_issuer
                            ? "bg-[var(--vd-accent-soft)] font-semibold vd-text"
                            : "vd-text-2 hover:bg-[var(--vd-surface-hover)]"
                        )}
                      >
                        <td className="py-2 px-3 font-sans truncate max-w-[160px]" title={p.company}>
                          {p.company}
                        </td>
                        <td className="py-2 px-2 text-right whitespace-nowrap">
                          {p.pe ?? "—"}
                        </td>
                        <td className="py-2 px-2 text-right whitespace-nowrap">
                          {p.eps_basic ?? "—"}
                        </td>
                        <td className="py-2 px-2 text-right whitespace-nowrap">
                          {p.ronw_pct === "NA" ? (
                            <code className="rounded surface-sub border border-[var(--vd-border)] px-1.5 py-0.5 font-mono text-[11px] vd-muted">
                              NA
                            </code>
                          ) : (
                            <span className="vd-emerald font-semibold">
                              {p.ronw_pct}%
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          {p.nav ?? "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Row 4: Tabbed 28-Digit DecimalDAG Formula Inspector (2-Col Card Grid) */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold vd-text flex items-center gap-2">
              <Calculator className="h-4 w-4 vd-accent stroke-[1.6]" />
              28-Digit DecimalDAG Formula Inspector
            </h2>
            <p className="text-xs vd-muted mt-0.5">
              Click any formula card to inspect Python Decimal precision, Excel parity, and upstream lineage.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="DecimalDAG categories"
            className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--vd-border)] p-1"
            style={{ background: "var(--vd-pill-track)" }}
          >
            {DAG_TABS.map((t) => {
              const count = categorizedMetrics[t.id].length;
              const isActive = dagTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setDagTab(t.id);
                    setSelectedMetricId(null);
                  }}
                  className={cn(
                    "relative rounded-lg px-2.5 py-1 text-xs font-medium transition-colors inline-flex items-center gap-1.5 whitespace-nowrap",
                    isActive ? "text-white bg-indigo-600" : "vd-muted hover:vd-text"
                  )}
                >
                  <span>{t.label}</span>
                  <span
                    className={cn(
                      "font-num text-xs",
                      isActive ? "text-indigo-100" : "vd-dim"
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={dagTab}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="grid grid-cols-1 md:grid-cols-2 gap-3"
          >
            {activeDagMetrics.map((m) => {
              const expanded = selectedMetricId === m.metric_id;
              const isException = m.exception_status !== "OK";
              return (
                <div
                  key={m.metric_id}
                  className={cn(
                    "rounded-xl surface-sub p-3.5 transition-all cursor-pointer",
                    expanded
                      ? "border-[var(--vd-accent-border)] bg-[var(--vd-accent-soft)] md:col-span-2"
                      : "hover:border-[var(--vd-border-strong)]"
                  )}
                  onClick={() =>
                    setSelectedMetricId(expanded ? null : m.metric_id)
                  }
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-semibold vd-text">{m.metric}</p>
                        {isException && (
                          <span
                            className={cn(
                              "rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-semibold",
                              m.exception_status === "DEFINITION_VARIANCE"
                                ? "bg-[var(--vd-amber-soft)] vd-amber border-[var(--vd-amber-border)]"
                                : "bg-[var(--vd-rose-soft)] vd-rose border-[var(--vd-rose-border)]"
                            )}
                          >
                            {m.exception_status}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 font-mono text-xs vd-muted truncate">
                        {m.metric_id} · {m.period}
                      </p>
                    </div>
                    <span className="font-num text-sm font-bold vd-text surface-inset rounded-lg px-2.5 py-1 whitespace-nowrap shrink-0">
                      {m.display_value}
                    </span>
                  </div>

                  {expanded && (
                    <div
                      className="mt-3 pt-3 border-t border-[var(--vd-border)] space-y-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-lg surface-inset p-3">
                          <p className="text-xs vd-muted font-medium">
                            Python 28-Digit Decimal Expression
                          </p>
                          <p className="mt-1 font-mono vd-text break-all">
                            {m.formula_expr}
                          </p>
                          <p className="mt-1.5 font-num vd-muted">
                            Unrounded:{" "}
                            <strong className="vd-text">
                              {m.result_decimal ?? "BLOCKED / NA"}
                            </strong>
                          </p>
                        </div>
                        <div className="rounded-lg surface-inset p-3">
                          <p className="text-xs vd-muted font-medium">
                            Whitelisted Excel Formula
                          </p>
                          <p className="mt-1 font-mono vd-accent break-all">
                            {m.excel_formula}
                          </p>
                          {m.exception_detail && (
                            <p className="mt-1.5 vd-amber flex items-center gap-1">
                              <AlertOctagon className="h-3.5 w-3.5 shrink-0" />
                              <span>{m.exception_detail}</span>
                            </p>
                          )}
                        </div>
                      </div>

                      {Object.keys(m.inputs_lineage).length > 0 && (
                        <div>
                          <p className="text-xs font-medium vd-muted mb-1.5 flex items-center gap-1.5">
                            <GitBranch className="h-3.5 w-3.5" />
                            Upstream Input Lineage
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {Object.entries(m.inputs_lineage).map(([key, info]) => (
                              <span
                                key={key}
                                className="rounded-lg surface-inset px-2.5 py-1 text-xs font-mono vd-text-2"
                              >
                                <strong className="vd-text">{key}</strong>:{" "}
                                <span className="vd-accent">
                                  {info.value ?? info.state}
                                </span>
                                {info.source_file
                                  ? ` (${info.source_file}${info.pdf_page ? ` p.${info.pdf_page}` : ""})`
                                  : ""}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
