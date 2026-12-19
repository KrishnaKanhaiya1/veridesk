"use client";

import React, { useSyncExternalStore } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, TrendingDown, TrendingUp } from "lucide-react";
import { toNumber } from "@/lib/utils";
import { FinancialTimeseriesRow } from "@/types/veridesk";

interface FinancialsChartProps {
  series: FinancialTimeseriesRow[];
  theme?: "obsidian" | "light";
}

const emptySubscribe = () => () => {};

export function FinancialsChart({
  series,
  theme = "obsidian",
}: FinancialsChartProps) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const chartData = series.map((r) => ({
    period: r.period,
    is_stub: r.is_stub,
    revenue: toNumber(r.revenue_cr, 0),
    ebitda: toNumber(r.ebitda_cr, 0),
    pat: toNumber(r.pat_cr, 0),
    ocf: toNumber(r.ocf_cr, 0),
    wc_days: r.wc_days ? toNumber(r.wc_days, 0) : null,
  }));

  const negOcfCount = chartData.filter((d) => d.ocf < 0).length;
  const stubRow = chartData.find((d) => d.is_stub);
  const hasStubLoss = chartData.some((d) => d.is_stub && d.pat < 0);
  const fullYearPeriods = chartData
    .filter((d) => !d.is_stub)
    .map((d) => d.period);
  const spanLabel =
    fullYearPeriods.length >= 2
      ? `${fullYearPeriods[0]}–${fullYearPeriods[fullYearPeriods.length - 1]}`
      : fullYearPeriods[0] || "Reported";
  const dynamicSubtitle = stubRow
    ? `${spanLabel} Audited + ${/stub/i.test(stubRow.period) ? stubRow.period : `${stubRow.period} Stub`}${hasStubLoss ? " · loss stub excluded from P/E" : ""}`
    : `${spanLabel} Audited Restated Financials (₹ Cr)`;

  const axisColor = theme === "light" ? "#475569" : "#94A3B8";
  const gridColor =
    theme === "light" ? "rgba(15,23,42,0.08)" : "rgba(148,163,184,0.11)";
  const cursorFill =
    theme === "light" ? "rgba(15,23,42,0.04)" : "rgba(255,255,255,0.035)";
  const minPat = Math.min(0, ...chartData.map((d) => d.pat));
  const yMin = minPat < 0 ? Math.floor(minPat * 2.8) : 0;

  return (
    <div className="surface-card rounded-2xl p-5 flex flex-col justify-between gap-4 h-full">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold vd-text flex items-center gap-2">
            {hasStubLoss ? (
              <TrendingDown className="h-4 w-4 vd-rose stroke-[1.75]" />
            ) : (
              <TrendingUp className="h-4 w-4 vd-emerald stroke-[1.75]" />
            )}
            Restated Financial Trajectory (₹ Cr)
          </h3>
          <p className="text-xs vd-muted mt-0.5">{dynamicSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-medium vd-text-2">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px] bg-blue-500" /> Revenue
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px] bg-indigo-400" /> EBITDA
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px] bg-emerald-400" /> PAT
          </span>
          {hasStubLoss && (
            <span className="inline-flex items-center gap-1.5 vd-rose font-semibold">
              <span className="h-2.5 w-2.5 rounded-[3px] bg-rose-500" /> Loss Stub
            </span>
          )}
        </div>
      </div>

      <div className="h-[228px] w-full min-w-0">
        {mounted ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{
                top: 24,
                right: 18,
                left: -2,
                bottom: minPat < 0 ? 10 : 4,
              }}
              barGap={6}
            >
              <defs>
                <linearGradient id="vdGradRev" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3B82F6" stopOpacity={0.96} />
                  <stop offset="100%" stopColor="#1D4ED8" stopOpacity={0.68} />
                </linearGradient>
                <linearGradient id="vdGradEbitda" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#818CF8" stopOpacity={0.96} />
                  <stop offset="100%" stopColor="#4F46E5" stopOpacity={0.68} />
                </linearGradient>
                <linearGradient id="vdGradPat" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#34D399" stopOpacity={0.96} />
                  <stop offset="100%" stopColor="#059669" stopOpacity={0.68} />
                </linearGradient>
                <linearGradient id="vdGradLoss" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FB7185" stopOpacity={0.98} />
                  <stop offset="100%" stopColor="#E11D48" stopOpacity={0.85} />
                </linearGradient>
              </defs>

              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke={gridColor}
              />
              <XAxis
                dataKey="period"
                tick={{
                  fontSize: 12,
                  fill: axisColor,
                  fontWeight: 600,
                }}
                axisLine={{ stroke: gridColor }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 12, fill: axisColor }}
                axisLine={false}
                tickLine={false}
                domain={[yMin, "auto"]}
              />
              <ReferenceLine
                y={0}
                stroke={
                  theme === "light" ? "#94A3B8" : "rgba(148,163,184,0.48)"
                }
                strokeWidth={1.25}
              />
              <Tooltip
                cursor={{ fill: cursorFill }}
                contentStyle={{
                  backgroundColor: theme === "light" ? "#FFFFFF" : "#090E1A",
                  borderColor:
                    theme === "light"
                      ? "rgba(15,23,42,0.14)"
                      : "rgba(255,255,255,0.16)",
                  borderRadius: "12px",
                  color: theme === "light" ? "#0F172A" : "#F8FAFC",
                  fontSize: "12px",
                  boxShadow: "0 18px 40px -12px rgba(0,0,0,0.5)",
                }}
                itemStyle={{ color: theme === "light" ? "#334155" : "#E2E8F0" }}
                labelStyle={{
                  color: theme === "light" ? "#475569" : "#94A3B8",
                  fontWeight: 600,
                  marginBottom: "4px",
                }}
                formatter={(value, name) => [
                  `₹${Number(value).toFixed(2)} Cr`,
                  String(name),
                ]}
              />
              <Bar
                dataKey="revenue"
                name="Revenue"
                fill="url(#vdGradRev)"
                radius={[5, 5, 0, 0]}
                maxBarSize={36}
                isAnimationActive={false}
              />
              <Bar
                dataKey="ebitda"
                name="EBITDA"
                radius={[5, 5, 0, 0]}
                maxBarSize={36}
                isAnimationActive={false}
              >
                {chartData.map((entry, idx) => (
                  <Cell
                    key={`eb-${idx}`}
                    fill={
                      entry.ebitda < 0
                        ? "url(#vdGradLoss)"
                        : "url(#vdGradEbitda)"
                    }
                  />
                ))}
              </Bar>
              <Bar
                dataKey="pat"
                name="PAT"
                radius={[5, 5, 0, 0]}
                maxBarSize={36}
                isAnimationActive={false}
              >
                {chartData.map((entry, idx) => (
                  <Cell
                    key={`pat-${idx}`}
                    fill={
                      entry.pat < 0 ? "url(#vdGradLoss)" : "url(#vdGradPat)"
                    }
                  />
                ))}
                {/* Pinned crimson callout pill for negative loss stub */}
                <LabelList
                  dataKey="pat"
                  content={(props) => {
                    const n = Number(props.value);
                    if (!Number.isFinite(n) || n >= 0) return null;
                    const x = Number(props.x ?? 0);
                    const y = Number(props.y ?? 0);
                    const w = Number(props.width ?? 0);
                    const h = Number(props.height ?? 0);
                    const cx = x + w / 2;
                    const topY = Math.min(y, y + h);
                    const pillW = 84;
                    const pillH = 22;
                    const pillX = cx - pillW / 2;
                    const pillY = Math.max(4, topY - 30);
                    return (
                      <g>
                        <line
                          x1={cx}
                          y1={pillY + pillH}
                          x2={cx}
                          y2={topY - 2}
                          stroke="#FB7185"
                          strokeWidth={1.25}
                          strokeDasharray="2 2"
                        />
                        <rect
                          x={pillX}
                          y={pillY}
                          width={pillW}
                          height={pillH}
                          rx={6}
                          fill={theme === "light" ? "#FFF1F2" : "#4C0519"}
                          stroke="#F43F5E"
                          strokeWidth={1}
                        />
                        <text
                          x={cx}
                          y={pillY + 15}
                          textAnchor="middle"
                          fill={theme === "light" ? "#BE123C" : "#FECDD3"}
                          fontSize={12}
                          fontWeight={700}
                        >
                          {`-₹${Math.abs(n).toFixed(2)}`}
                        </text>
                      </g>
                    );
                  }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full w-full rounded-xl surface-sub animate-pulse" />
        )}
      </div>

      {/* Operating Cash Flow & Working Capital Days Strip */}
      <div className="space-y-2.5">
        {(negOcfCount >= 2 || hasStubLoss) && (
          <div className="rounded-xl border border-[var(--vd-amber-border)] bg-[var(--vd-amber-soft)] px-3 py-2 text-xs vd-text-2 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 vd-amber shrink-0" />
            <span>
              <strong className="font-semibold vd-amber">Cash-Flow Guard:</strong>{" "}
              <span className="font-num font-semibold vd-text">
                {negOcfCount} negative OCF period{negOcfCount === 1 ? "" : "s"}
              </span>
              {hasStubLoss && stubRow
                ? ` · ${stubRow.period} loss stub (${stubRow.pat.toFixed(2)} Cr) blocked from P/E annualization.`
                : " flagged for WC conversion diligence."}
            </span>
          </div>
        )}
        <div
          className={`grid gap-2 ${
            chartData.length <= 3
              ? "grid-cols-1 sm:grid-cols-3"
              : "grid-cols-2 sm:grid-cols-4"
          }`}
        >
          {chartData.map((d) => (
            <div key={d.period} className="rounded-xl surface-sub px-3 py-2">
              <p className="text-xs font-medium vd-muted truncate">{d.period}</p>
              <p
                className={`text-xs font-num font-bold mt-0.5 ${
                  d.ocf < 0 ? "vd-rose" : "vd-emerald"
                }`}
              >
                OCF {d.ocf < 0 ? "-" : "+"}₹{Math.abs(d.ocf).toFixed(2)} Cr
              </p>
              {d.wc_days !== null && (
                <p className="text-xs font-num vd-dim">
                  WC {d.wc_days.toLocaleString("en-IN")}d
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
