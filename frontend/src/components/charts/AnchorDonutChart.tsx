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
  const strokeBg = isLight ? "rgba(255,255,255,0.9)" : "rgba(7,12,24,0.85)";

  const colorMap: Record<string, string> = {
    DOMESTIC_MF: isLight ? "#047857" : "#34D399",
    FPI_OR_OTHER: isLight ? "#B45309" : "#E5A952",
    LIFE_INSURER: isLight ? "#4F46E5" : "#818CF8",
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
          <h2 className="text-base font-semibold ink">
            {isSme
              ? `SME market-maker (${mmPct.toFixed(1)}% · ₹${mmCr.toFixed(2)} Cr)`
              : "Issue reservation profile"}
          </h2>
          <p className="mt-0.5 text-xs ink-muted">
            {isSme
              ? "Statutory market-maker portion applied before QIB, NII, and retail split."
              : "No anchor intimation letter attached for this offer."}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-6">
          <div className="relative h-[188px] w-[188px] shrink-0">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={smePie}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="74%"
                    outerRadius="88%"
                    paddingAngle={2.5}
                    stroke={strokeBg}
                    strokeWidth={2}
                    isAnimationActive={!prefersReduced}
                    animationDuration={400}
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
                      backgroundColor: isLight
                        ? "rgba(255,255,255,0.95)"
                        : "rgba(7,12,24,0.9)",
                      borderColor: isLight
                        ? "rgba(15,23,42,0.14)"
                        : "rgba(255,255,255,0.18)",
                      borderRadius: "8px",
                      color: isLight ? "#0F172A" : "#F8FAFC",
                      fontSize: "12px",
                    }}
                    itemStyle={{ color: isLight ? "#334155" : "#CBD5E1" }}
                    formatter={(value) => [`${Number(value).toFixed(2)}%`, "Share"]}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full rounded-full desk-sunk animate-pulse" />
            )}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[11px] ink-muted">Gross</span>
              <span className="text-base font-num font-semibold ink">
                ₹{grossCr.toFixed(2)} Cr
              </span>
            </div>
          </div>

          <div className="flex-1 w-full divide-y divide-[var(--vd-hairline)] text-xs">
            <div
              onMouseEnter={() => setActiveIdx(0)}
              onMouseLeave={() => setActiveIdx(null)}
              className={cn(
                "py-3 px-2 rounded-md flex items-center justify-between gap-2 transition-colors cursor-pointer",
                activeIdx === 0 && "bg-[var(--vd-surface-hover)]"
              )}
            >
              <span className="inline-flex items-center gap-2 ink font-medium">
                <span
                  className="h-2.5 w-2.5 rounded-xs shrink-0"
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
                "py-3 px-2 rounded-md flex items-center justify-between gap-2 transition-colors cursor-pointer",
                activeIdx === (mmCr > 0 ? 1 : 0) && "bg-[var(--vd-surface-hover)]"
              )}
            >
              <span className="inline-flex items-center gap-2 ink font-medium">
                <span
                  className="h-2.5 w-2.5 rounded-xs shrink-0"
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
          <span className="font-mono ink-2">NOT_APPLICABLE</span> — zero null errors propagate to the Decimal engine.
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
            <h2 className="text-base font-semibold ink">Anchor allocation</h2>
            <p className="mt-0.5 text-xs font-num ink-muted">
              {formatIndianInt(anchor.total_shares)} shares @ ₹
              {anchor.allocation_price}
            </p>
          </div>
          <span className="rounded-full border border-[var(--vd-sage-border)] bg-[var(--vd-sage-soft)] px-2.5 py-0.5 text-xs font-num tone-sage whitespace-nowrap">
            Domestic {anchor.domestic_institutional_pct}%
          </span>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-5">
          <div className="relative h-[188px] w-[188px] shrink-0 drop-shadow-[0_0_24px_rgba(52,211,153,0.16)]">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="74%"
                    outerRadius="88%"
                    paddingAngle={2.5}
                    stroke={strokeBg}
                    strokeWidth={2}
                    isAnimationActive={!prefersReduced}
                    animationDuration={400}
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
                      backgroundColor: isLight
                        ? "rgba(255,255,255,0.95)"
                        : "rgba(7,12,24,0.9)",
                      borderColor: isLight
                        ? "rgba(15,23,42,0.14)"
                        : "rgba(255,255,255,0.18)",
                      borderRadius: "8px",
                      color: isLight ? "#0F172A" : "#F8FAFC",
                      fontSize: "12px",
                    }}
                    itemStyle={{ color: isLight ? "#334155" : "#CBD5E1" }}
                    formatter={(value) => [`${Number(value).toFixed(2)}%`, "Share"]}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full rounded-full desk-sunk animate-pulse" />
            )}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[11px] ink-muted">Anchor total</span>
              <span className="mt-0.5 text-base font-num font-semibold ink whitespace-nowrap">
                ₹{toNumber(anchor.total_amount_cr, 0).toFixed(2)} Cr
              </span>
            </div>
          </div>

          <div className="flex-1 w-full divide-y divide-[var(--vd-hairline)] text-xs">
            {pieData.map((cat, idx) => (
              <div
                key={cat.category}
                onMouseEnter={() => setActiveIdx(idx)}
                onMouseLeave={() => setActiveIdx(null)}
                className={cn(
                  "py-2.5 px-2 rounded-md flex items-center justify-between gap-3 transition-all duration-150 cursor-pointer",
                  activeIdx === idx && "bg-[var(--vd-surface-hover)]",
                  activeIdx !== null && activeIdx !== idx && "opacity-55"
                )}
              >
                <div className="flex items-start gap-2 min-w-0">
                  <span
                    className="mt-1.5 h-2.5 w-2.5 rounded-xs shrink-0"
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
                <span className="font-num font-semibold ink shrink-0">
                  {cat.value.toFixed(2)}%
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="border-t desk-border pt-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-num ink-2">
            Top-5 <strong className="ink font-semibold">{top5.toFixed(2)}%</strong>
            <span className="mx-2 ink-muted">·</span>
            Top-10 <strong className="ink font-semibold">{top10.toFixed(2)}%</strong>
          </span>
          <button
            type="button"
            onClick={() => setLedgerOpen(true)}
            className="tone-brass font-semibold hover:underline underline-offset-4"
          >
            View {anchor.rows.length} Investors
          </button>
        </div>
      </div>

      {/* Frosted-Glass Anchor Ledger Modal */}
      <AnimatePresence>
        {ledgerOpen && (
          <div className="fixed inset-0 z-[75] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setLedgerOpen(false)}
              className="absolute inset-0 bg-black/65 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-full max-w-4xl max-h-[82vh] flex flex-col rounded-2xl glass-panel overflow-hidden"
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
                  <X className="h-4 w-4 stroke-[1.6]" />
                </button>
              </div>
              <div className="overflow-y-auto flex-1 px-6">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 backdrop-blur-xl bg-[var(--vd-surface)] border-b desk-border font-medium ink-muted">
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
                        <td className="py-2.5 text-right font-num font-semibold ink">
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
