"use client";

import React, { useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Sector, Tooltip } from "recharts";
import { cn, formatIndianInt, toNumber } from "@/lib/utils";
import { AnchorCategoryBreakdown, DealState } from "@/types/veridesk";

interface AnchorDonutChartProps {
  anchor: AnchorCategoryBreakdown;
  deal?: DealState;
  theme?: "obsidian" | "light";
}

const emptySubscribe = () => () => {};

export function AnchorDonutChart({
  anchor,
  deal,
  theme = "obsidian",
}: AnchorDonutChartProps) {
  const prefersReduced = useReducedMotion();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const isLight = theme === "light";
  const strokeBg = isLight ? "#F8F7F4" : "#0A0B0E";

  const colorMap: Record<string, string> = {
    DOMESTIC_MF: isLight ? "#257551" : "#3F9E72",
    FPI_OR_OTHER: isLight ? "#9B6F33" : "#C99A5B",
    LIFE_INSURER: isLight ? "#656E7F" : "#818A9C",
  };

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
            { name: "Market maker", value: mmPct, color: colorMap.DOMESTIC_MF },
            { name: "Net public issue", value: netPublicPct, color: colorMap.FPI_OR_OTHER },
          ]
        : [{ name: "Net public issue", value: 100, color: colorMap.FPI_OR_OTHER }];

    return (
      <div className="flex flex-col justify-between gap-5 h-full">
        <div>
          <h2 className="text-base font-medium ink">
            {isSme
              ? `SME market-maker allocation (${mmPct.toFixed(1)}% · ₹${mmCr.toFixed(2)} Cr)`
              : "Issue reservation profile"}
          </h2>
          <p className="mt-0.5 text-xs ink-muted">
            {isSme
              ? "Statutory market-maker portion applied before QIB, NII, and retail split."
              : "No anchor intimation letter attached for this offer."}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-6">
          <div className="relative h-[180px] w-[180px] shrink-0">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={smePie}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="75%"
                    outerRadius="87%"
                    paddingAngle={2}
                    stroke={strokeBg}
                    strokeWidth={2}
                    isAnimationActive={!prefersReduced}
                    animationDuration={700}
                    animationEasing="ease-out"
                    activeIndex={activeIdx ?? undefined}
                    onMouseEnter={(_, idx) => setActiveIdx(idx)}
                    onMouseLeave={() => setActiveIdx(null)}
                    activeShape={(shapeProps: {
                      cx?: number;
                      cy?: number;
                      innerRadius?: number;
                      outerRadius?: number;
                      startAngle?: number;
                      endAngle?: number;
                      fill?: string;
                    }) => (
                      <Sector
                        cx={shapeProps.cx}
                        cy={shapeProps.cy}
                        innerRadius={(shapeProps.innerRadius ?? 60) - 2}
                        outerRadius={(shapeProps.outerRadius ?? 74) + 5}
                        startAngle={shapeProps.startAngle}
                        endAngle={shapeProps.endAngle}
                        fill={shapeProps.fill}
                      />
                    )}
                  >
                    {smePie.map((entry, idx) => (
                      <Cell
                        key={entry.name}
                        fill={entry.color}
                        fillOpacity={activeIdx !== null && activeIdx !== idx ? 0.34 : 1}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isLight ? "#FFFFFF" : "#12141A",
                      borderColor: isLight
                        ? "rgba(20,22,27,0.14)"
                        : "rgba(242,240,234,0.14)",
                      borderRadius: "6px",
                      fontSize: "12px",
                    }}
                    formatter={(value) => [`${Number(value).toFixed(2)}%`, "Share"]}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full rounded-full desk-sunk animate-pulse" />
            )}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xs ink-muted">Gross</span>
              <span className="text-base font-num font-medium ink">
                ₹{grossCr.toFixed(2)} Cr
              </span>
            </div>
          </div>

          <div className="flex-1 w-full divide-y divide-[var(--vd-hairline)] text-xs">
            <div
              onMouseEnter={() => setActiveIdx(0)}
              onMouseLeave={() => setActiveIdx(null)}
              className={cn(
                "py-3 px-2 -mx-2 rounded-sm flex items-center justify-between gap-2 transition-colors duration-150 cursor-pointer",
                activeIdx === 0 && "bg-[var(--vd-surface-hover)]"
              )}
            >
              <span className="inline-flex items-center gap-2 ink">
                <span
                  className="h-2 w-2 rounded-xs shrink-0"
                  style={{ backgroundColor: colorMap.DOMESTIC_MF }}
                />
                Market maker
              </span>
              <span className="font-num ink-2">
                ₹{mmCr.toFixed(2)} Cr ({mmPct.toFixed(1)}%)
              </span>
            </div>
            <div
              onMouseEnter={() => setActiveIdx(mmCr > 0 ? 1 : 0)}
              onMouseLeave={() => setActiveIdx(null)}
              className={cn(
                "py-3 px-2 -mx-2 rounded-sm flex items-center justify-between gap-2 transition-colors duration-150 cursor-pointer",
                activeIdx === (mmCr > 0 ? 1 : 0) && "bg-[var(--vd-surface-hover)]"
              )}
            >
              <span className="inline-flex items-center gap-2 ink">
                <span
                  className="h-2 w-2 rounded-xs shrink-0"
                  style={{ backgroundColor: colorMap.FPI_OR_OTHER }}
                />
                Net public issue
              </span>
              <span className="font-num ink-2">
                ₹{netPublicCr.toFixed(2)} Cr ({netPublicPct.toFixed(1)}%)
              </span>
            </div>
          </div>
        </div>

        <p className="border-t desk-border pt-3 text-xs ink-muted">
          Anchor book state is marked{" "}
          <span className="font-mono ink-2">NOT_APPLICABLE</span> — no null errors propagate to the Decimal engine.
        </p>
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
      <div className="flex flex-col justify-between gap-5 h-full">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base font-medium ink">Anchor allocation</h2>
            <p className="mt-0.5 text-xs font-num ink-muted">
              {formatIndianInt(anchor.total_shares)} shares @ ₹
              {anchor.allocation_price}
            </p>
          </div>
          <span className="text-xs font-num tone-sage whitespace-nowrap">
            Domestic {anchor.domestic_institutional_pct}%
          </span>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-5">
          {/* Thin-ring editorial donut (76% inner / 88% outer) */}
          <div className="relative h-[184px] w-[184px] shrink-0">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="75%"
                    outerRadius="87%"
                    paddingAngle={2}
                    stroke={strokeBg}
                    strokeWidth={2}
                    isAnimationActive={!prefersReduced}
                    animationDuration={700}
                    animationEasing="ease-out"
                    activeIndex={activeIdx ?? undefined}
                    onMouseEnter={(_, idx) => setActiveIdx(idx)}
                    onMouseLeave={() => setActiveIdx(null)}
                    activeShape={(shapeProps: {
                      cx?: number;
                      cy?: number;
                      innerRadius?: number;
                      outerRadius?: number;
                      startAngle?: number;
                      endAngle?: number;
                      fill?: string;
                    }) => (
                      <Sector
                        cx={shapeProps.cx}
                        cy={shapeProps.cy}
                        innerRadius={(shapeProps.innerRadius ?? 60) - 2}
                        outerRadius={(shapeProps.outerRadius ?? 74) + 5}
                        startAngle={shapeProps.startAngle}
                        endAngle={shapeProps.endAngle}
                        fill={shapeProps.fill}
                      />
                    )}
                  >
                    {pieData.map((entry, idx) => (
                      <Cell
                        key={entry.category}
                        fill={colorMap[entry.category] || colorMap.LIFE_INSURER}
                        fillOpacity={activeIdx !== null && activeIdx !== idx ? 0.34 : 1}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isLight ? "#FFFFFF" : "#12141A",
                      borderColor: isLight
                        ? "rgba(20,22,27,0.14)"
                        : "rgba(242,240,234,0.14)",
                      borderRadius: "6px",
                      color: isLight ? "#14161B" : "#F2F0EA",
                      fontSize: "12px",
                    }}
                    itemStyle={{ color: isLight ? "#434957" : "#9EA3AE" }}
                    formatter={(value) => [`${Number(value).toFixed(2)}%`, "Share"]}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full rounded-full desk-sunk animate-pulse" />
            )}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xs ink-muted">Anchor total</span>
              <span className="mt-0.5 text-base font-num font-medium ink whitespace-nowrap">
                ₹{toNumber(anchor.total_amount_cr, 0).toFixed(2)} Cr
              </span>
            </div>
          </div>

          {/* Hairline legend rows */}
          <div className="flex-1 w-full divide-y divide-[var(--vd-hairline)] text-xs">
            {pieData.map((cat, idx) => (
              <div
                key={cat.category}
                onMouseEnter={() => setActiveIdx(idx)}
                onMouseLeave={() => setActiveIdx(null)}
                className={cn(
                  "py-2.5 px-2 rounded-sm flex items-center justify-between gap-3 transition-colors duration-150 cursor-pointer",
                  activeIdx === idx && "bg-[var(--vd-surface-hover)]",
                  activeIdx !== null && activeIdx !== idx && "opacity-60"
                )}
              >
                <div className="flex items-start gap-2 min-w-0">
                  <span
                    className="mt-1.5 h-2 w-2 rounded-xs shrink-0"
                    style={{
                      backgroundColor: colorMap[cat.category] || colorMap.LIFE_INSURER,
                    }}
                  />
                  <div className="min-w-0">
                    <p className="font-medium ink truncate">{cat.name}</p>
                    <p className="font-num ink-muted">
                      {cat.houses} houses · {cat.schemes_or_rows} schemes
                    </p>
                  </div>
                </div>
                <span className="font-num font-medium ink shrink-0">
                  {cat.value.toFixed(2)}%
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Footer concentration readout + modal link */}
        <div className="border-t desk-border pt-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-num ink-2">
            Top-5 <strong className="ink font-medium">{top5.toFixed(2)}%</strong>
            <span className="mx-2 ink-muted">·</span>
            Top-10 <strong className="ink font-medium">{top10.toFixed(2)}%</strong>
          </span>
          <button
            type="button"
            onClick={() => setLedgerOpen(true)}
            className="tone-brass font-medium hover:underline underline-offset-4"
          >
            Inspect {anchor.rows.length} investors
          </button>
        </div>
      </div>

      {/* Anchor Ledger Modal */}
      <AnimatePresence>
        {ledgerOpen && (
          <div className="fixed inset-0 z-[75] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setLedgerOpen(false)}
              className="absolute inset-0 bg-black/65 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-full max-w-4xl max-h-[82vh] flex flex-col rounded-lg border desk-border-strong desk-surface overflow-hidden"
              style={{ boxShadow: "var(--vd-shadow-float)" }}
            >
              <div className="px-6 py-4 border-b desk-border flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold ink">
                    Verified anchor book ({anchor.rows.length} investors)
                  </h3>
                  <p className="text-xs font-num ink-muted mt-0.5">
                    {formatIndianInt(anchor.total_shares)} shares @ ₹
                    {anchor.allocation_price} = ₹
                    {toNumber(anchor.total_amount_cr, 0).toFixed(2)} Cr
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLedgerOpen(false)}
                  aria-label="Close anchor ledger"
                  className="p-1.5 ink-muted hover:ink transition-colors"
                >
                  <X className="h-4 w-4 stroke-[1.5]" />
                </button>
              </div>
              <div className="overflow-y-auto flex-1 px-6">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 desk-surface border-b desk-border font-medium ink-muted">
                    <tr>
                      <th className="py-3 pr-3">#</th>
                      <th className="py-3 pr-3">Investor / scheme</th>
                      <th className="py-3 pr-3">Category</th>
                      <th className="py-3 pr-3 text-right">Shares</th>
                      <th className="py-3 text-right">% anchor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--vd-hairline)]">
                    {anchor.rows.map((r) => (
                      <tr key={r.serial_no} className="row-hover">
                        <td className="py-2.5 pr-3 font-num ink-muted">
                          {r.serial_no}
                        </td>
                        <td className="py-2.5 pr-3 font-medium ink">
                          {r.investor_name}
                        </td>
                        <td className="py-2.5 pr-3 font-mono ink-muted">
                          {r.category}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-num ink-2">
                          {formatIndianInt(r.shares_allocated)}
                        </td>
                        <td className="py-2.5 text-right font-num font-medium ink">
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
