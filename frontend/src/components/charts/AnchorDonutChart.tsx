"use client";

import React, { useState, useSyncExternalStore } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Building2, ChevronDown, ChevronUp, Users } from "lucide-react";
import { formatIndianInt, toNumber } from "@/lib/utils";
import { AnchorCategoryBreakdown } from "@/types/veridesk";

interface AnchorDonutChartProps {
  anchor: AnchorCategoryBreakdown;
}

const SLICE_COLORS: Record<string, string> = {
  DOMESTIC_MF: "#1D4ED8",
  LIFE_INSURER: "#5B2C6F",
  FPI_OR_OTHER: "#0F1429",
};

const emptySubscribe = () => () => {};

export function AnchorDonutChart({ anchor }: AnchorDonutChartProps) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [showAllRows, setShowAllRows] = useState(false);

  if (!anchor.present) {
    return (
      <div className="surface-card rounded-xl p-5 flex flex-col justify-between">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="h-4 w-4 text-slate-400" />
            Anchor Book Allocation Breakdown
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            No Anchor Intimation Letter attached for this issue structure.
          </p>
        </div>
        <div className="my-6 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center space-y-1.5">
          <Users className="mx-auto h-7 w-7 text-slate-400 stroke-[1.5]" />
          <p className="text-xs font-semibold text-slate-700">
            Anchor Portion Not Applicable / Not Ingested
          </p>
          <p className="text-[11px] text-slate-500 max-w-xs mx-auto">
            SME / Custom issues without an anchor tranche automatically adapt to standard QIB + Market Maker reservation rules.
          </p>
        </div>
        <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] font-mono text-slate-600">
          Anchor Rows: 0 · Status: NOT_APPLICABLE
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
    <div className="surface-card rounded-xl p-5 flex flex-col justify-between gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[#5B2C6F]" />
            Anchor Book Allocation ({anchor.total_rows} Rows)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 font-num">
            {formatIndianInt(anchor.total_shares)} sh @ ₹{anchor.allocation_price}{" "}
            = ₹{toNumber(anchor.total_amount_cr, 0).toFixed(2)} Cr
          </p>
        </div>
        <span className="rounded-md bg-[#EFF6FF] border border-blue-200 px-2 py-0.5 text-[11px] font-num font-semibold text-[#1D4ED8]">
          Domestic Inst: {anchor.domestic_institutional_pct}%
        </span>
      </div>

      {/* Donut + Category Breakdown */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
        <div className="sm:col-span-4 h-[180px] relative min-w-0">
          {mounted ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={2}
                  stroke="#FFFFFF"
                  strokeWidth={2}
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
                    backgroundColor: "#0F1429",
                    borderColor: "rgba(255,255,255,0.12)",
                    borderRadius: "10px",
                    color: "#FFFFFF",
                    fontSize: "11px",
                    fontFamily: "var(--font-jetbrains), monospace",
                  }}
                  formatter={(value) => [`${Number(value).toFixed(2)}%`, "Share"]}
                />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full w-full rounded-full bg-slate-50 animate-pulse" />
          )}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[10px] font-mono uppercase text-slate-400">
              Anchor Book
            </span>
            <span className="text-sm font-num font-bold text-slate-900">
              ₹{toNumber(anchor.total_amount_cr, 0).toFixed(2)} Cr
            </span>
          </div>
        </div>

        <div className="sm:col-span-8 space-y-2">
          {pieData.map((cat) => (
            <div
              key={cat.category}
              className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-xs shrink-0"
                  style={{
                    backgroundColor: SLICE_COLORS[cat.category] || "#64748B",
                  }}
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 truncate">
                    {cat.name}
                  </p>
                  <p className="text-[10px] font-num text-slate-500 whitespace-nowrap truncate">
                    {cat.houses} houses · {cat.schemes_or_rows} schemes · ₹
                    {cat.amount_cr} Cr
                  </p>
                </div>
              </div>
              <span className="font-num text-xs font-bold text-slate-900 shrink-0">
                {cat.value.toFixed(2)}%
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Top 5 & Top 10 Concentration Bars */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        <div className="rounded-lg border border-slate-200 bg-white p-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-slate-700">
              Top 5 Anchor Concentration
            </span>
            <span className="font-num font-bold text-[#1D4ED8]">
              {top5.toFixed(2)}%
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#1D4ED8]"
              style={{ width: `${Math.min(100, top5)}%` }}
            />
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-slate-700">
              Top 10 Anchor Concentration
            </span>
            <span className="font-num font-bold text-[#5B2C6F]">
              {top10.toFixed(2)}%
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#5B2C6F]"
              style={{ width: `${Math.min(100, top10)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Expandable 43-Row Anchor Schedule */}
      <div className="border-t border-slate-100 pt-2">
        <button
          type="button"
          onClick={() => setShowAllRows((v) => !v)}
          className="w-full flex items-center justify-between text-[11px] font-semibold text-[#312E81] hover:text-[#5B2C6F] py-1"
        >
          <span>
            {showAllRows
              ? "Hide 43-Row Anchor Intimation Schedule"
              : `Inspect All ${anchor.rows.length} Verified Anchor Allocations`}
          </span>
          {showAllRows ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>
        {showAllRows && (
          <div className="mt-2 max-h-52 overflow-y-auto rounded-lg border border-slate-200">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[9px] font-mono uppercase text-slate-500">
                <tr>
                  <th className="py-1.5 px-2.5">#</th>
                  <th className="py-1.5 px-2.5">Investor / Scheme</th>
                  <th className="py-1.5 px-2.5">Category</th>
                  <th className="py-1.5 px-2.5 text-right">Shares</th>
                  <th className="py-1.5 px-2.5 text-right">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {anchor.rows.map((r) => (
                  <tr key={r.serial_no}>
                    <td className="py-1.5 px-2.5 font-num text-slate-400">
                      {r.serial_no}
                    </td>
                    <td className="py-1.5 px-2.5 font-medium text-slate-800">
                      {r.investor_name}
                    </td>
                    <td className="py-1.5 px-2.5 font-mono text-[10px] text-slate-500">
                      {r.category}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-num">
                      {formatIndianInt(r.shares_allocated)}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-num font-semibold">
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
