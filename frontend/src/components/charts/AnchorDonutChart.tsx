"use client";

import React, { useState, useSyncExternalStore } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Building2, ChevronDown, ChevronUp, ShieldCheck } from "lucide-react";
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
  const [showAllRows, setShowAllRows] = useState(false);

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
            <h3 className="text-[13.5px] font-bold vd-text flex items-center gap-2">
              <Building2 className="h-4 w-4 text-emerald-400" />
              {isSme
                ? `SME Market-Maker Allocation (${mmPct.toFixed(1)}% · ₹${mmCr.toFixed(2)} Cr)`
                : "Issue Reservation Profile"}
            </h3>
            <p className="text-[11.5px] vd-muted mt-0.5">
              {isSme
                ? "Statutory market-maker portion applied cleanly before QIB/NII/Retail split."
                : "No Anchor Intimation Letter attached for this issue structure."}
            </p>
          </div>
          <span className="rounded-lg bg-emerald-500/12 border border-emerald-400/30 px-2 py-0.5 text-[11px] font-num font-semibold text-emerald-400 shrink-0">
            {isSme ? "SME Reg" : "Non-Anchor"}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
          <div className="sm:col-span-5 h-[165px] relative min-w-0">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={smePie}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={72}
                    paddingAngle={2}
                    stroke={theme === "light" ? "#FFFFFF" : "#0D1322"}
                    strokeWidth={2}
                    isAnimationActive={false}
                  >
                    {smePie.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0B1120",
                      borderColor: "rgba(255,255,255,0.14)",
                      borderRadius: "10px",
                      color: "#F8FAFC",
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
              <span className="text-[10px] font-mono uppercase vd-muted">
                Gross
              </span>
              <span className="text-[13px] font-num font-bold vd-text">
                ₹{grossCr.toFixed(2)} Cr
              </span>
            </div>
          </div>

          <div className="sm:col-span-7 space-y-2">
            <div className="rounded-xl surface-sub p-3 flex items-center justify-between">
              <div>
                <p className="text-[12px] font-semibold vd-text flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[3px] bg-emerald-500" />
                  Market Maker Portion
                </p>
                <p className="text-[11px] font-num vd-muted">
                  {mmShares > 0 ? `${formatIndianInt(mmShares)} shares` : "N/A"}
                </p>
              </div>
              <div className="text-right font-num">
                <p className="text-[12.5px] font-bold text-emerald-400">
                  ₹{mmCr.toFixed(2)} Cr
                </p>
                <p className="text-[11px] vd-muted">{mmPct.toFixed(2)}%</p>
              </div>
            </div>

            <div className="rounded-xl surface-sub p-3 flex items-center justify-between">
              <div>
                <p className="text-[12px] font-semibold vd-text flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[3px] bg-indigo-500" />
                  Net Public Issue
                </p>
                <p className="text-[11px] font-num vd-muted">
                  {deal?.issue_route?.replace(/^REG_(\d+)_(\d+)$/, "SEBI Reg $1($2)") || "QIB / NII / Retail"}
                </p>
              </div>
              <div className="text-right font-num">
                <p className="text-[12.5px] font-bold text-indigo-400">
                  ₹{netPublicCr.toFixed(2)} Cr
                </p>
                <p className="text-[11px] vd-muted">{netPublicPct.toFixed(2)}%</p>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-emerald-500/[0.08] border border-emerald-400/25 px-3 py-2 text-[11px] text-emerald-300 flex items-center gap-2">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          <span>
            Anchor book state cleanly marked{" "}
            <code className="font-mono text-[10.5px] bg-black/25 px-1 rounded">
              NOT_APPLICABLE
            </code>{" "}
            — zero null errors propagated to DecimalDAG.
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
    <div className="surface-card rounded-2xl p-5 flex flex-col justify-between gap-3.5 h-full">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-[13.5px] font-bold vd-text flex items-center gap-2">
            <Building2 className="h-4 w-4 text-emerald-400" />
            Anchor Book Allocation ({anchor.total_rows} Rows)
          </h3>
          <p className="text-[11.5px] vd-muted mt-0.5 font-num">
            {formatIndianInt(anchor.total_shares)} sh @ ₹{anchor.allocation_price}{" "}
            = ₹{toNumber(anchor.total_amount_cr, 0).toFixed(2)} Cr
          </p>
        </div>
        <span className="rounded-lg bg-emerald-500/12 border border-emerald-400/30 px-2 py-0.5 text-[11px] font-num font-semibold text-emerald-400">
          Domestic: {anchor.domestic_institutional_pct}%
        </span>
      </div>

      {/* Donut + Category Breakdown */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
        <div className="sm:col-span-5 h-[176px] relative min-w-0">
          {mounted ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={50}
                  outerRadius={76}
                  paddingAngle={2.5}
                  stroke={theme === "light" ? "#FFFFFF" : "#0D1322"}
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
                    backgroundColor: "#0B1120",
                    borderColor: "rgba(255,255,255,0.14)",
                    borderRadius: "10px",
                    color: "#F8FAFC",
                    fontSize: "12px",
                  }}
                  itemStyle={{ color: "#E2E8F0" }}
                  formatter={(value) => [`${Number(value).toFixed(2)}%`, "Share"]}
                />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full w-full rounded-full surface-sub animate-pulse" />
          )}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[10px] font-mono uppercase vd-muted">
              Anchor
            </span>
            <span className="text-[13px] font-num font-bold vd-text">
              ₹{toNumber(anchor.total_amount_cr, 0).toFixed(2)} Cr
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
                  <p className="text-[12px] font-semibold vd-text truncate">
                    {cat.name}
                  </p>
                  <p className="text-[10.5px] font-num vd-muted truncate">
                    {cat.houses} houses · {cat.schemes_or_rows} sch · ₹
                    {cat.amount_cr} Cr
                  </p>
                </div>
              </div>
              <span className="font-num text-[12.5px] font-bold vd-text shrink-0">
                {cat.value.toFixed(2)}%
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Top 5 & Top 10 Concentration Bars */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="rounded-xl surface-sub p-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold vd-text-2">Top 5 Concentration</span>
            <span className="font-num font-bold text-emerald-400">
              {top5.toFixed(2)}%
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-400"
              style={{ width: `${Math.min(100, top5)}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl surface-sub p-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold vd-text-2">Top 10 Concentration</span>
            <span className="font-num font-bold text-cyan-400">
              {top10.toFixed(2)}%
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
            <div
              className="h-full rounded-full bg-cyan-400"
              style={{ width: `${Math.min(100, top10)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Expandable 43-Row Anchor Schedule */}
      <div className="border-t border-[var(--vd-border)] pt-2">
        <button
          type="button"
          onClick={() => setShowAllRows((v) => !v)}
          className="w-full flex items-center justify-between text-[11.5px] font-semibold text-indigo-400 hover:text-indigo-300 py-0.5 transition-colors"
        >
          <span>
            {showAllRows
              ? `Hide ${anchor.rows.length}-Row Anchor Schedule`
              : `Inspect All ${anchor.rows.length} Verified Anchor Allocations`}
          </span>
          {showAllRows ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>
        {showAllRows && (
          <div className="mt-2 max-h-52 overflow-y-auto rounded-xl border border-[var(--vd-border)]">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead className="sticky top-0 bg-[#0B1120] border-b border-[var(--vd-border)] text-[10px] font-mono uppercase vd-muted">
                <tr>
                  <th className="py-1.5 px-2.5">#</th>
                  <th className="py-1.5 px-2.5">Investor / Scheme</th>
                  <th className="py-1.5 px-2.5">Cat</th>
                  <th className="py-1.5 px-2.5 text-right">Shares</th>
                  <th className="py-1.5 px-2.5 text-right">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--vd-border)]">
                {anchor.rows.map((r) => (
                  <tr key={r.serial_no} className="hover:bg-[var(--vd-surface-hover)]">
                    <td className="py-1.5 px-2.5 font-num vd-dim">
                      {r.serial_no}
                    </td>
                    <td className="py-1.5 px-2.5 font-medium vd-text">
                      {r.investor_name}
                    </td>
                    <td className="py-1.5 px-2.5 font-mono text-[10px] vd-muted">
                      {r.category}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-num vd-text-2">
                      {formatIndianInt(r.shares_allocated)}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-num font-semibold vd-text">
                      {toNumber(r.pct_anchor_portion, 0).toFixed(2)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
