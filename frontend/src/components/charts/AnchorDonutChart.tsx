"use client";

import React, { useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Building2, ListOrdered, ShieldCheck, X } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { formatIndianInt, toNumber } from "@/lib/utils";
import { AnchorCategoryBreakdown, DealState } from "@/types/veridesk";

interface AnchorDonutChartProps {
  anchor: AnchorCategoryBreakdown;
  deal?: DealState;
  theme?: "obsidian" | "light";
}

const SLICE_COLORS: Record<string, string> = {
  DOMESTIC_MF: "#10B981",
  LIFE_INSURER: "#06B6D4",
  FPI_OR_OTHER: "#6366F1",
};

const emptySubscribe = () => () => {};

export function AnchorDonutChart({
  anchor,
  deal,
  theme = "obsidian",
}: AnchorDonutChartProps) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [ledgerOpen, setLedgerOpen] = useState(false);

  if (!anchor.present) {
    const isSme = deal?.deal_profile === "SME";
    const mmShares = toNumber(deal?.slots.market_maker_shares?.decimal_value, 0);
    const upperBand = toNumber(deal?.slots.upper_price_band?.decimal_value, 0);
    const grossCr = toNumber(deal?.metrics.gross_issue_size_cr?.result_decimal, 0);
    const mmCr =
      toNumber(deal?.metrics.market_maker_cr?.result_decimal, 0) ||
      (mmShares > 0 && upperBand > 0 ? (mmShares * upperBand) / 1e7 : 0);
    const mmPct = grossCr > 0 && mmCr > 0 ? (mmCr / grossCr) * 100 : 0;
    const netPublicCr = Math.max(0, grossCr - mmCr);
    const netPublicPct = grossCr > 0 ? 100 - mmPct : 0;

    const smePie =
      mmCr > 0
        ? [
            { name: "Market Maker", value: mmPct, color: "#10B981" },
            { name: "Net Public Issue", value: netPublicPct, color: "#6366F1" },
          ]
        : [{ name: "Net Public Issue", value: 100, color: "#6366F1" }];

    return (
      <div className="surface-card rounded-2xl p-5 flex flex-col justify-between gap-4 h-full">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold vd-text flex items-center gap-2">
              <Building2 className="h-4 w-4 vd-emerald stroke-[1.6]" />
              {isSme
                ? `SME Market-Maker Allocation (${mmPct.toFixed(1)}% · ₹${mmCr.toFixed(2)} Cr)`
                : "Issue Reservation Profile"}
            </h3>
            <p className="text-xs vd-muted mt-0.5">
              {isSme
                ? "Statutory market-maker tranche carved before QIB/NII/Retail split."
                : "No Anchor Intimation Letter attached for this issue structure."}
            </p>
          </div>
          <span className="rounded-lg bg-[var(--vd-emerald-soft)] border border-[var(--vd-emerald-border)] px-2.5 py-0.5 text-xs font-medium vd-emerald shrink-0">
            {isSme ? "SME Reg" : "Non-Anchor"}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-center">
          <div className="sm:col-span-5 h-[196px] relative min-w-0">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={smePie}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={56}
                    outerRadius={82}
                    paddingAngle={2.5}
                    stroke={theme === "light" ? "#FFFFFF" : "#090E1A"}
                    strokeWidth={2}
                    isAnimationActive={false}
                  >
                    {smePie.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: theme === "light" ? "#FFFFFF" : "#090E1A",
                      borderColor:
                        theme === "light"
                          ? "rgba(15,23,42,0.14)"
                          : "rgba(255,255,255,0.16)",
                      borderRadius: "10px",
                      color: theme === "light" ? "#0F172A" : "#F8FAFC",
                      fontSize: "12px",
                    }}
                    formatter={(value) => [`${Number(value).toFixed(2)}%`, "Share"]}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full rounded-full surface-sub animate-pulse" />
            )}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xs vd-muted">Gross</span>
              <span className="text-base font-num font-bold vd-text">
                ₹{grossCr.toFixed(2)} Cr
              </span>
            </div>
          </div>

          <div className="sm:col-span-7 space-y-2.5">
            <div className="rounded-xl surface-sub p-3.5 flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold vd-text flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[3px] bg-emerald-500" />
                  Market Maker Portion
                </p>
                <p className="text-xs font-num vd-muted mt-0.5">
                  {mmShares > 0 ? `${formatIndianInt(mmShares)} shares` : "N/A"}
                </p>
              </div>
              <div className="text-right font-num">
                <p className="text-sm font-bold vd-emerald">₹{mmCr.toFixed(2)} Cr</p>
                <p className="text-xs vd-muted">{mmPct.toFixed(2)}%</p>
              </div>
            </div>

            <div className="rounded-xl surface-sub p-3.5 flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold vd-text flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[3px] bg-indigo-500" />
                  Net Public Issue
                </p>
                <p className="text-xs font-num vd-muted mt-0.5">
                  {deal?.issue_route?.replace(/^REG_(\d+)_(\d+)$/, "SEBI Reg $1($2)") || "QIB / NII / Retail"}
                </p>
              </div>
              <div className="text-right font-num">
                <p className="text-sm font-bold vd-accent">
                  ₹{netPublicCr.toFixed(2)} Cr
                </p>
                <p className="text-xs vd-muted">{netPublicPct.toFixed(2)}%</p>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-[var(--vd-emerald-soft)] border border-[var(--vd-emerald-border)] px-3.5 py-2.5 text-xs vd-emerald flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>
            Anchor book cleanly tagged{" "}
            <code className="font-mono surface-inset px-1.5 py-0.5 rounded">
              NOT_APPLICABLE
            </code>{" "}
            — zero null errors in DecimalDAG.
          </span>
        </div>
      </div>
    );
  }

  const pieData = anchor.categories.map((c) => ({
    name: c.label,
    category: c.category,
    value: toNumber(c.pct, 0),
    shares: c.shares,
    amount_cr: c.amount_cr,
    houses: c.houses,
    schemes_or_rows: c.schemes_or_rows,
  }));

  const top5 = toNumber(anchor.top5_pct, 0);
  const top10 = toNumber(anchor.top10_pct, 0);

  return (
    <>
      <div className="surface-card rounded-2xl p-5 flex flex-col justify-between gap-3.5 h-full">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold vd-text flex items-center gap-2">
              <Building2 className="h-4 w-4 vd-emerald stroke-[1.6]" />
              Anchor Allocation ({anchor.total_rows} Rows)
            </h3>
            <p className="text-xs vd-muted mt-0.5 font-num">
              {formatIndianInt(anchor.total_shares)} sh @ ₹{anchor.allocation_price}
            </p>
          </div>
          <span className="rounded-lg bg-[var(--vd-emerald-soft)] border border-[var(--vd-emerald-border)] px-2.5 py-0.5 text-xs font-num font-semibold vd-emerald">
            Dom. {anchor.domestic_institutional_pct}%
          </span>
        </div>

        {/* Luminous Donut + Category Legend */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-center">
          <div className="sm:col-span-5 h-[196px] relative min-w-0">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={56}
                    outerRadius={82}
                    paddingAngle={2.5}
                    stroke={theme === "light" ? "#FFFFFF" : "#090E1A"}
                    strokeWidth={2}
                    isAnimationActive={false}
                  >
                    {pieData.map((entry) => (
                      <Cell
                        key={entry.category}
                        fill={SLICE_COLORS[entry.category] || "#64748B"}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: theme === "light" ? "#FFFFFF" : "#090E1A",
                      borderColor:
                        theme === "light"
                          ? "rgba(15,23,42,0.14)"
                          : "rgba(255,255,255,0.16)",
                      borderRadius: "10px",
                      color: theme === "light" ? "#0F172A" : "#F8FAFC",
                      fontSize: "12px",
                    }}
                    itemStyle={{ color: theme === "light" ? "#334155" : "#E2E8F0" }}
                    formatter={(value) => [`${Number(value).toFixed(2)}%`, "Share"]}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full rounded-full surface-sub animate-pulse" />
            )}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xs vd-muted leading-none">Anchor</span>
              <span className="mt-1 text-[15px] font-num font-bold vd-text whitespace-nowrap leading-none">
                ₹{toNumber(anchor.total_amount_cr, 0).toFixed(2)}
                <span className="text-xs font-medium vd-muted ml-0.5">Cr</span>
              </span>
            </div>
          </div>

          <div className="sm:col-span-7 space-y-2">
            {pieData.map((cat) => (
              <div
                key={cat.category}
                className="rounded-xl surface-sub px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-[3px] shrink-0"
                    style={{
                      backgroundColor: SLICE_COLORS[cat.category] || "#64748B",
                    }}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold vd-text truncate">
                      {cat.name}
                    </p>
                    <p className="text-xs font-num vd-muted truncate">
                      {cat.houses}h · {cat.schemes_or_rows} sch
                    </p>
                  </div>
                </div>
                <span className="font-num text-xs font-bold vd-text shrink-0">
                  {cat.value.toFixed(2)}%
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Top-5 & Top-10 Concentration Bars */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl surface-sub p-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium vd-text-2">Top-5</span>
              <span className="font-num font-bold vd-emerald">
                {top5.toFixed(2)}%
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-500/20 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-400"
                style={{ width: `${Math.min(100, top5)}%` }}
              />
            </div>
          </div>

          <div className="rounded-xl surface-sub p-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium vd-text-2">Top-10</span>
              <span className="font-num font-bold vd-cyan">
                {top10.toFixed(2)}%
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-500/20 overflow-hidden">
              <div
                className="h-full rounded-full bg-cyan-400"
                style={{ width: `${Math.min(100, top10)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Modal Trigger Keeps Row 1 Balanced */}
        <button
          type="button"
          onClick={() => setLedgerOpen(true)}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl surface-sub-interactive py-2 text-xs font-semibold vd-accent hover:vd-text"
        >
          <ListOrdered className="h-3.5 w-3.5 stroke-[1.75]" />
          <span>Inspect {anchor.rows.length}-Row Anchor Ledger</span>
        </button>
      </div>

      {/* Full Anchor Schedule Modal */}
      <AnimatePresence>
        {ledgerOpen && (
          <div className="fixed inset-0 z-[75] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setLedgerOpen(false)}
              className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-full max-w-4xl max-h-[82vh] flex flex-col rounded-2xl border border-[var(--vd-border-strong)] bg-[var(--vd-surface-solid)] shadow-2xl overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-[var(--vd-border)] flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold vd-text">
                    Verified Anchor Book Ledger ({anchor.rows.length} Rows)
                  </h3>
                  <p className="text-xs font-num vd-muted mt-0.5">
                    Total {formatIndianInt(anchor.total_shares)} shares @ ₹
                    {anchor.allocation_price} = ₹
                    {toNumber(anchor.total_amount_cr, 0).toFixed(2)} Cr
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLedgerOpen(false)}
                  aria-label="Close anchor ledger"
                  className="rounded-lg p-1.5 vd-muted hover:bg-[var(--vd-surface-hover)] hover:vd-text"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="overflow-y-auto flex-1">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 vd-thead border-b border-[var(--vd-border)] font-medium vd-muted">
                    <tr>
                      <th className="py-2.5 px-4">#</th>
                      <th className="py-2.5 px-3">Investor / Scheme</th>
                      <th className="py-2.5 px-3">Category</th>
                      <th className="py-2.5 px-3 text-right">Shares</th>
                      <th className="py-2.5 px-4 text-right">% Anchor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--vd-border-soft)]">
                    {anchor.rows.map((r) => (
                      <tr
                        key={r.serial_no}
                        className="hover:bg-[var(--vd-surface-hover)]"
                      >
                        <td className="py-2 px-4 font-num vd-dim">
                          {r.serial_no}
                        </td>
                        <td className="py-2 px-3 font-medium vd-text">
                          {r.investor_name}
                        </td>
                        <td className="py-2 px-3 font-mono text-xs vd-muted">
                          {r.category}
                        </td>
                        <td className="py-2 px-3 text-right font-num vd-text-2">
                          {formatIndianInt(r.shares_allocated)}
                        </td>
                        <td className="py-2 px-4 text-right font-num font-semibold vd-text">
                          {toNumber(r.pct_anchor_portion, 0).toFixed(2)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
