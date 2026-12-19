"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, ChevronRight } from "lucide-react";
import { AnchorDonutChart } from "@/components/charts/AnchorDonutChart";
import { FinancialsChart } from "@/components/charts/FinancialsChart";
import { HeadroomGauge } from "@/components/charts/HeadroomGauge";
import { CustomRangeSlider } from "@/components/common/CustomRangeSlider";
import { ComplianceBadge } from "@/components/common/StatusBadges";
import { useToast } from "@/components/common/ToastProvider";
import { SpotlightGlass } from "@/components/motion/SpotlightGlass";
import { playBlockThud, playGlassTap } from "@/components/motion/sound";
import { simulateBid } from "@/lib/api";

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];
const SPRING_CRISP = {
  type: "spring" as const,
  stiffness: 320,
  damping: 32,
  mass: 0.9,
};
const CONTAINER_VARIANTS = {
  hidden: {},
  show: { transition: { staggerChildren: 0.05 } },
};
const BAND_VARIANTS = {
  hidden: { opacity: 0, y: 12 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.28, ease: EASE_OUT_EXPO },
  },
};
import {
  cn,
  deriveLiveExposure,
  formatIndianInt,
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
  demoBidPreview?: number | null;
  onLiveBreachChange?: (isBreach: boolean) => void;
  onDealUpdated: (nextDeal: DealState) => void;
}

type DagCategory = "offer" | "valuation" | "profitability" | "guards";

const DAG_TABS: Array<{ id: DagCategory; label: string }> = [
  { id: "offer", label: "Offer & capital" },
  { id: "valuation", label: "Valuation" },
  { id: "profitability", label: "Profitability" },
  { id: "guards", label: "Risk guards" },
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
  demoBidPreview = null,
  onLiveBreachChange,
  onDealUpdated,
}: AnalyticsPolicyTabProps) {
  const prefersReduced = useReducedMotion();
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

  const bidCr =
    demoBidPreview !== null
      ? demoBidPreview
      : bidDraft?.key === versionKey
        ? bidDraft.value
        : baseBidCr;
  const priceHigh = priceDraft?.key === versionKey ? priceDraft.value : basePriceHigh;
  const gmpInr = gmpDraft?.key === versionKey ? gmpDraft.value : baseGmpInr;

  const setBidCr = (value: number) => setBidDraft({ key: versionKey, value });
  const setPriceHigh = (value: number) => setPriceDraft({ key: versionKey, value });
  const setGmpInr = (value: number) => setGmpDraft({ key: versionKey, value });

  const [simulating, setSimulating] = useState(false);
  const [expandedRuleId, setExpandedRuleId] = useState<string | null>(
    isSme ? "LIM_SME_1_5" : "LIM_MAINBOARD_15"
  );
  const [dagTab, setDagTab] = useState<DagCategory>("valuation");
  const [expandedMetricId, setExpandedMetricId] = useState<string | null>(null);

  const canSimulate = deal.role_context.permissions.can_simulate_bid;
  const snap = deriveLiveExposure(deal, bidCr, priceHigh);
  useEffect(() => {
    onLiveBreachChange?.(snap.isBreach);
  }, [onLiveBreachChange, snap.isBreach]);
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
        description: "Switch to IC or Analyst to run simulations.",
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
        title: label || "Simulation committed",
        description: `₹${nextBid.toFixed(2)} Cr @ ₹${nextPrice}${
          updated.hard_block ? " — recommendation blocked." : "."
        }`,
        hash: updated.audit_summary.chain_head_hash,
      });
      if (updated.compliance_checks.some((c) => c.status === "FAIL")) {
        playBlockThud();
      } else {
        playGlassTap();
      }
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

  return (
    <motion.div
      variants={CONTAINER_VARIANTS}
      initial="hidden"
      animate="show"
      className="space-y-6"
    >
      {/* BAND A — Frosted-Glass Financial Trajectory & Anchor Allocation */}
      <motion.section variants={BAND_VARIANTS}>
        <SpotlightGlass className="rounded-2xl p-6 lg:p-7">
          <div className="grid grid-cols-1 xl:grid-cols-12 xl:divide-x divide-[var(--vd-hairline)] gap-8 xl:gap-0">
            <div className="xl:col-span-7 xl:pr-8">
              <FinancialsChart series={deal.financial_timeseries} theme={theme} />
            </div>
            <div className="xl:col-span-5 xl:pl-8">
              <AnchorDonutChart
                anchor={deal.anchor_category_breakdown}
                deal={deal}
                theme={theme}
              />
            </div>
          </div>
        </SpotlightGlass>
      </motion.section>

      {/* BAND B — Sculptural What-If Simulator & 36-Bar Luminous Reactor */}
      <motion.section
        variants={BAND_VARIANTS}
        id="section-simulator"
        className="scroll-mt-20"
      >
        <SpotlightGlass className="rounded-2xl p-6 lg:p-7">
          <div className="space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x divide-[var(--vd-hairline)] gap-8 lg:gap-0">
          {/* Left: Bid Controls */}
          <div className="lg:col-span-6 lg:pr-8 flex flex-col justify-between gap-6">
            <div>
              <h2 className="text-base font-medium ink">What-if bid simulator</h2>
              <p className="mt-0.5 text-xs ink-2">
                Adjust sliders for live cap previews; commit to persist to the 28-digit Decimal engine.
              </p>
            </div>

            <div className="space-y-5">
              <CustomRangeSlider
                label="Proposed bid"
                value={bidCr}
                min={bidMin}
                max={bidMax}
                step={5}
                unitPrefix="₹"
                unitSuffix=" Cr"
                accent={snap.isBreach ? "vermilion" : "bone"}
                disabled={!canSimulate || simulating}
                onChange={(v) => setBidCr(v)}
                onCommit={(v) => runLiveSimulation(v, priceHigh, gmpInr)}
                helperText={`Ceiling above ₹${snap.maxSafeBidCr.toFixed(2)} Cr`}
              />

              <CustomRangeSlider
                label="Upper price band"
                value={priceHigh}
                min={priceMin}
                max={priceMax}
                step={5}
                unitPrefix="₹"
                accent="brass"
                disabled={!canSimulate || simulating}
                onChange={(v) => setPriceHigh(v)}
                onCommit={(v) => runLiveSimulation(bidCr, v, gmpInr)}
                helperText="Updates market cap, P/E, and stop-loss"
              />

              <CustomRangeSlider
                label="Grey market premium (unregulated)"
                value={gmpInr}
                min={0}
                max={700}
                step={5}
                unitPrefix="₹"
                accent="ochre"
                disabled={!canSimulate || simulating}
                onChange={(v) => setGmpInr(v)}
                onCommit={(v) => runLiveSimulation(bidCr, priceHigh, v)}
                helperText={`Implied gain ${priceHigh > 0 ? ((gmpInr / priceHigh) * 100).toFixed(2) : "0.00"}%`}
              />
            </div>

            <p className="text-xs tone-ochre leading-relaxed">
              Non-reliance note:{" "}
              {(
                deal.gmp_info?.caveat ||
                "Unregulated grey market indicator used only for sensitivity modeling; excluded from policy valuation."
              ).replace(/^NON-RELIANCE CAVEAT:\s*/i, "")}
            </p>

            {/* Primary CTA + Quiet Scenario Links */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={!canSimulate || simulating}
                onClick={() => runLiveSimulation(bidCr, priceHigh, gmpInr)}
                className="btn-primary rounded-md px-4 py-2 text-xs font-medium"
              >
                {simulating ? "Committing…" : "Commit simulation"}
              </button>

              {!isSme ? (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    disabled={!canSimulate || simulating}
                    onClick={() => {
                      setBidCr(595);
                      setPriceHigh(700);
                      setGmpInr(495);
                      runLiveSimulation(595, 700, 495, "Simulation reset to base");
                    }}
                    className="btn-ghost rounded-md px-2.5 py-1.5"
                  >
                    Base ₹595 Cr
                  </button>
                  <button
                    type="button"
                    disabled={!canSimulate || simulating}
                    onClick={() => {
                      setBidCr(700);
                      runLiveSimulation(700, priceHigh, gmpInr, "Simulation committed (₹700 Cr breach)");
                    }}
                    className="btn-ghost rounded-md px-2.5 py-1.5 tone-vermilion"
                  >
                    Breach ₹700 Cr
                  </button>
                  <button
                    type="button"
                    disabled={!canSimulate || simulating}
                    onClick={() => {
                      setPriceHigh(750);
                      runLiveSimulation(bidCr, 750, gmpInr, "Simulation committed (₹750 band)");
                    }}
                    className="btn-ghost rounded-md px-2.5 py-1.5"
                  >
                    Band ₹750
                  </button>
                </div>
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
                      `Simulation committed (₹${breachAmt} Cr)`
                    );
                  }}
                  className="btn-ghost rounded-md px-2.5 py-1.5 text-xs tone-vermilion"
                >
                  Breach cap
                </button>
              )}
            </div>
          </div>

          {/* Right: Precision Architectural Headroom Ruler */}
          <div className="lg:col-span-6 lg:pl-8">
            <HeadroomGauge
              deal={deal}
              previewBidCr={bidCr}
              previewPriceHigh={priceHigh}
            />
          </div>
        </div>

        {/* Clean Hairline 25x–200x QIB Sensitivity Table */}
        <div className="pt-2 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
            <h3 className="text-sm font-medium ink">
              QIB pro-rata sensitivity (25x–200x)
            </h3>
            <span className="font-num ink-muted">
              TREPS {deal.bid_params.treps_rate_pct}% · FD offset{" "}
              {deal.bid_params.fd_rate_pct}% · {deal.bid_params.blocked_days} days blocked
            </span>
          </div>

          <div className="overflow-x-auto border-t desk-border">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b desk-border text-xs font-medium ink-muted">
                  <th className="py-2.5 pr-4">Multiple</th>
                  <th className="py-2.5 px-3 text-right">Allotment</th>
                  <th className="py-2.5 px-3 text-right">Shares</th>
                  <th className="py-2.5 px-3 text-right">Post-issue %</th>
                  <th className="py-2.5 px-3 text-right">Net funding cost</th>
                  <th className="py-2.5 px-3 text-right">Est. gain</th>
                  <th className="py-2.5 px-3 text-right">Net return</th>
                  <th className="py-2.5 pl-3 text-right">Annualized ROE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--vd-hairline)] font-num">
                {deal.sensitivity_table.map((row) => {
                  const isBase = row.oversubscription_x === "25";
                  const holdNum = toNumber(row.post_issue_holding_pct, 0);
                  const allotCrNum = toNumber(row.expected_allotment_cr, 0);
                  return (
                    <tr
                      key={row.oversubscription_x}
                      className={cn(
                        "row-hover",
                        isBase && "bg-[var(--vd-surface-hover)]"
                      )}
                    >
                      <td className="py-3 pr-4 font-medium ink whitespace-nowrap">
                        {row.oversubscription_x}x
                        {isBase && (
                          <span className="ml-2 text-xs tone-brass font-sans">
                            Base
                          </span>
                        )}
                      </td>
                      <td
                        className={cn(
                          "py-3 px-3 text-right whitespace-nowrap",
                          allotCrNum > 50 ? "tone-vermilion font-medium" : "ink-2"
                        )}
                      >
                        ₹{allotCrNum.toFixed(2)} Cr
                      </td>
                      <td className="py-3 px-3 text-right ink-2 whitespace-nowrap">
                        {formatIndianInt(row.expected_allotment_shares)}
                      </td>
                      <td
                        className={cn(
                          "py-3 px-3 text-right whitespace-nowrap",
                          holdNum >= 1 ? "tone-vermilion" : "tone-sage"
                        )}
                      >
                        {holdNum.toFixed(4)}%
                      </td>
                      <td className="py-3 px-3 text-right ink-muted whitespace-nowrap">
                        ₹{toNumber(row.net_funding_cost_cr, 0).toFixed(4)} Cr
                      </td>
                      <td className="py-3 px-3 text-right ink-2 whitespace-nowrap">
                        ₹{toNumber(row.expected_listing_gain_cr, 0).toFixed(2)} Cr
                      </td>
                      <td className="py-3 px-3 text-right tone-sage whitespace-nowrap">
                        ₹{toNumber(row.net_return_cr, 0).toFixed(2)} Cr
                      </td>
                      <td className="py-3 pl-3 text-right font-medium tone-brass whitespace-nowrap">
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
        </SpotlightGlass>
      </motion.section>

      {/* BAND C — Frosted-Glass Expandable Policy Ledger (7) + Manual Error Autopsy (5) */}
      <motion.section
        variants={BAND_VARIANTS}
        id="section-policy"
        className="scroll-mt-20"
      >
        <SpotlightGlass className="rounded-2xl p-6 lg:p-7">
          <div className="grid grid-cols-1 xl:grid-cols-12 xl:divide-x divide-[var(--vd-hairline)] gap-10 xl:gap-0">
        {/* Left 7: Expandable Hairline Policy Rows (NO card wall!) */}
        <div className="xl:col-span-7 xl:pr-8 pl-1 space-y-3">
          <div className="flex items-baseline justify-between gap-2 px-1">
            <div>
              <h2 className="text-base font-medium ink">
                Policy &amp; regulatory checks ({deal.compliance_checks.length})
              </h2>
              <p className="mt-0.5 text-xs ink-muted">
                Click any row to inspect clause citation, utilization, and reviewer notes.
              </p>
            </div>
            {deal.role_context.capital_base.masked && (
              <span className="text-xs tone-ochre whitespace-nowrap">
                Capital masked
              </span>
            )}
          </div>

          <div className="border-t desk-border divide-y divide-[var(--vd-hairline)]">
            {deal.compliance_checks.map((chk) => {
              const expanded = expandedRuleId === chk.rule_id;
              const util = chk.utilization_pct
                ? toNumber(chk.utilization_pct, 0)
                : null;
              return (
                <div
                  key={chk.rule_id}
                  data-policy-rule={chk.rule_id}
                  data-policy-expanded={expanded ? "true" : "false"}
                  className={cn(
                    "transition-colors",
                    chk.status === "FAIL" && "bg-[var(--vd-vermilion-soft)]"
                  )}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedRuleId(expanded ? null : chk.rule_id)
                    }
                    className={cn(
                      "w-full py-3.5 px-3 flex items-center justify-between gap-4 text-left",
                      chk.status !== "FAIL" && "row-hover"
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <motion.span
                        initial={false}
                        animate={{ rotate: expanded ? 90 : 0 }}
                        transition={prefersReduced ? { duration: 0 } : SPRING_CRISP}
                        className="inline-flex shrink-0"
                      >
                        <ChevronRight className="h-3.5 w-3.5 ink-muted stroke-[1.5]" />
                      </motion.span>
                      <span className="text-[13px] font-medium ink truncate">
                        {chk.rule}
                      </span>
                    </div>

                    <div className="flex items-center gap-4 shrink-0 text-xs">
                      <span className="hidden sm:inline font-num ink-2 max-w-[190px] truncate">
                        {chk.actual_value}
                      </span>
                      <ComplianceBadge status={chk.status} />
                    </div>
                  </button>

                  <AnimatePresence initial={false}>
                    {expanded && (
                      <motion.div
                        key={`exp-${chk.rule_id}`}
                        initial={prefersReduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={prefersReduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
                        transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                        className="overflow-hidden"
                      >
                        <div className="pl-9 pr-3 pb-4 pt-1 space-y-2.5 text-xs">
                          <p className="ink-muted font-mono">{chk.policy_clause}</p>
                          <div className="flex flex-wrap gap-x-6 gap-y-1 font-num">
                            <span>
                              <span className="ink-muted">Actual: </span>
                              <span className="ink font-medium">{chk.actual_value}</span>
                            </span>
                            <span>
                              <span className="ink-muted">Threshold: </span>
                              <span className="ink-2">{chk.threshold}</span>
                            </span>
                            {chk.headroom !== null && (
                              <span>
                                <span className="ink-muted">Headroom: </span>
                                <span className="ink font-medium">
                                  {chk.rule_id === "CHK_05_BANK_HOLDING" ||
                                  chk.threshold.includes("%")
                                    ? `${chk.headroom}%`
                                    : `₹${chk.headroom} Cr`}
                                </span>
                              </span>
                            )}
                          </div>
                          {util !== null && (
                            <div className="h-1 w-full max-w-md bg-[var(--vd-hairline)] overflow-hidden">
                              <motion.div
                                className="h-full"
                                initial={{ width: 0 }}
                                animate={{ width: `${Math.min(100, Math.max(2, util))}%` }}
                                transition={prefersReduced ? { duration: 0 } : SPRING_CRISP}
                                style={{
                                  backgroundColor:
                                    chk.status === "FAIL" || util > 100
                                      ? "var(--vd-vermilion)"
                                      : util > 90
                                        ? "var(--vd-ochre)"
                                        : "var(--vd-sage)",
                                }}
                              />
                            </div>
                          )}
                          {chk.reviewer_note && (
                            <p className="ink-2 leading-relaxed">{chk.reviewer_note}</p>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right 5: Manual Error Autopsy Editorial Diff Rows */}
        <div className="xl:col-span-5 xl:pl-8 space-y-3">
          <div>
            <h2 className="text-base font-medium ink">Manual error autopsy</h2>
            <p className="mt-0.5 text-xs ink-muted">
              Drafting and spreadsheet mistakes prevented deterministically.
            </p>
          </div>

          {deal.manual_risk_audit_items.length > 0 ? (
            <div className="border-t desk-border divide-y divide-[var(--vd-hairline)]">
              {deal.manual_risk_audit_items.map((trap) => (
                <div key={trap.finding_id} className="py-4 space-y-2 text-xs">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-[13px] font-medium ink">
                      {trap.title}
                    </span>
                    <span className="font-mono ink-muted shrink-0">
                      {trap.finding_id}
                    </span>
                  </div>
                  <div className="space-y-1 font-num leading-relaxed">
                    <p className="tone-vermilion line-through opacity-85">
                      {trap.manual_error_value}
                    </p>
                    <p className="tone-sage flex items-start gap-1.5 font-medium">
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 mt-0.5 stroke-[1.5]" />
                      <span>{trap.expected_value}</span>
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="border-t desk-border py-6 text-xs ink-2 leading-relaxed">
              OFS-safe net worth logic, zero <span className="font-mono">#REF!</span> errors, and unrounded Decimal P/E guards are active automatically on this SME deal.
            </div>
          )}
        </div>
          </div>
        </SpotlightGlass>
      </motion.section>

      {/* BAND D — Frosted-Glass Folio 141 Peer Table + Tabbed DecimalDAG */}
      <motion.section variants={BAND_VARIANTS}>
        <SpotlightGlass className="rounded-2xl p-6 lg:p-7">
          <div className="space-y-10">
        {deal.peer_comparison_table.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div>
                <h2 className="text-base font-medium ink">
                  Peer comparison (RHP Folio 141)
                </h2>
                <p className="mt-0.5 text-xs ink-muted">
                  Preserves <span className="font-mono ink-2">NA</span> RoNW cells verbatim to prevent EPS copy-paste mistakes.
                </p>
              </div>
              {ronwBasisNote && (
                <p className="text-xs tone-brass">{ronwBasisNote}</p>
              )}
            </div>

            <div className="overflow-x-auto border-t desk-border">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="border-b desk-border text-xs font-medium ink-muted">
                    <th className="py-3 pr-4">Company</th>
                    <th className="py-3 px-3 text-right">P/E (x)</th>
                    <th className="py-3 px-3 text-right">EPS basic (₹)</th>
                    <th className="py-3 px-3 text-right">EPS diluted (₹)</th>
                    <th className="py-3 px-3 text-right">RoNW (%)</th>
                    <th className="py-3 pl-3 text-right">NAV (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--vd-hairline)] font-num">
                  {deal.peer_comparison_table.map((p) => (
                    <tr
                      key={p.company}
                      className={cn(
                        "row-hover",
                        p.is_issuer && "bg-[var(--vd-surface-hover)] font-medium ink"
                      )}
                    >
                      <td className="py-3.5 pr-4 font-sans ink">{p.company}</td>
                      <td className="py-3.5 px-3 text-right ink-2">
                        {p.pe ?? "—"}
                      </td>
                      <td className="py-3.5 px-3 text-right ink-2">
                        {p.eps_basic ?? "—"}
                      </td>
                      <td className="py-3.5 px-3 text-right ink-2">
                        {p.eps_diluted ?? "—"}
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        {p.ronw_pct === "NA" ? (
                          <span className="font-mono text-xs ink-muted">NA</span>
                        ) : (
                          <span className="tone-sage">{p.ronw_pct}%</span>
                        )}
                      </td>
                      <td className="py-3.5 pl-3 text-right ink-2">
                        {p.nav ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tabbed DecimalDAG Formula Ledger */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b desk-border">
            <div className="pb-3">
              <h2 className="text-base font-medium ink">
                28-digit DecimalDAG formula ledger
              </h2>
              <p className="mt-0.5 text-xs ink-muted">
                Select any row to view Python precision, Excel parity, and upstream input citations.
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Formula categories"
              className="flex flex-wrap items-center gap-5"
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
                      setExpandedMetricId(null);
                    }}
                    className={cn(
                      "relative pb-3 -mb-px text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors duration-150",
                      isActive ? "ink" : "ink-muted hover:ink"
                    )}
                  >
                    <span>{t.label}</span>
                    <span className="font-num ink-muted">{count}</span>
                    {isActive && (
                      <motion.span
                        layoutId="dagCategoryRule"
                        transition={prefersReduced ? { duration: 0 } : SPRING_CRISP}
                        className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[var(--vd-brass)]"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={dagTab}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              className="divide-y divide-[var(--vd-hairline)]"
            >
              {activeDagMetrics.map((m) => {
                const expanded = expandedMetricId === m.metric_id;
                const isException = m.exception_status !== "OK";
                return (
                  <div key={m.metric_id}>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedMetricId(expanded ? null : m.metric_id)
                      }
                      className="w-full py-3.5 flex items-center justify-between gap-4 text-left row-hover"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <motion.span
                          initial={false}
                          animate={{ rotate: expanded ? 90 : 0 }}
                          transition={prefersReduced ? { duration: 0 } : SPRING_CRISP}
                          className="inline-flex shrink-0"
                        >
                          <ChevronRight className="h-3.5 w-3.5 ink-muted stroke-[1.5]" />
                        </motion.span>
                        <div className="min-w-0">
                          <span className="text-[13px] font-medium ink">
                            {m.metric}
                          </span>
                          <span className="ml-2.5 font-mono text-xs ink-muted">
                            {m.metric_id}
                          </span>
                          {isException && (
                            <span
                              className={cn(
                                "ml-2.5 text-xs font-medium",
                                m.exception_status === "DEFINITION_VARIANCE"
                                  ? "tone-ochre"
                                  : "tone-vermilion"
                              )}
                            >
                              {m.exception_status.replace(/_/g, " ").toLowerCase()}
                            </span>
                          )}
                        </div>
                      </div>

                      <span className="font-num text-[13px] font-medium ink whitespace-nowrap shrink-0">
                        {m.display_value}
                      </span>
                    </button>

                    <AnimatePresence initial={false}>
                      {expanded && (
                        <motion.div
                          key={`dag-exp-${m.metric_id}`}
                          initial={prefersReduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={prefersReduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
                          transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                          className="overflow-hidden"
                        >
                          <div className="pl-7 pb-4 pt-1 space-y-3 text-xs">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                              <div className="space-y-1">
                                <p className="ink-muted">Python Decimal(28) expression</p>
                                <p className="font-mono ink break-all">
                                  {m.formula_expr}
                                </p>
                                <p className="font-num ink-2">
                                  Unrounded: {m.result_decimal ?? "Blocked / NA"}
                                </p>
                              </div>
                              <div className="space-y-1">
                                <p className="ink-muted">Excel formula</p>
                                <p className="font-mono tone-brass break-all">
                                  {m.excel_formula}
                                </p>
                                {m.exception_detail && (
                                  <p className="tone-ochre">{m.exception_detail}</p>
                                )}
                              </div>
                            </div>

                            {Object.keys(m.inputs_lineage).length > 0 && (
                              <div className="pt-2 border-t desk-border flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs ink-2">
                                {Object.entries(m.inputs_lineage).map(([key, info]) => (
                                  <span key={key}>
                                    <span className="ink">{key}</span>:{" "}
                                    <span className="tone-brass">
                                      {info.value ?? info.state}
                                    </span>
                                    {info.pdf_page ? ` (p.${info.pdf_page})` : ""}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </motion.div>
          </AnimatePresence>
        </div>
          </div>
        </SpotlightGlass>
      </motion.section>
    </motion.div>
  );
}
