"use client";

import React, { useState, useSyncExternalStore } from "react";
import { useReducedMotion } from "framer-motion";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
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
  const prefersReduced = useReducedMotion();
  const [hoveredPeriod, setHoveredPeriod] = useState<string | null>(null);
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
    ? `${spanLabel} audited plus ${stubRow.period}${hasStubLoss ? " — loss stub excluded from P/E" : ""}`
    : `${spanLabel} audited restated financials (₹ Cr)`;

  const isLight = theme === "light";
  const revColor = isLight ? "#14161B" : "#F2F0EA";
  const ebitdaColor = isLight ? "#656E7F" : "#818A9C";
  const patColor = isLight ? "#9B6F33" : "#C99A5B";
  const lossColor = isLight ? "#B42D3A" : "#D94B57";
  const axisColor = isLight ? "#5B6372" : "#7D8494";
  const gridColor = isLight ? "rgba(20,22,27,0.08)" : "rgba(242,240,234,0.07)";
  const cursorFill = isLight ? "rgba(20,22,27,0.035)" : "rgba(242,240,234,0.035)";
  const minPat = Math.min(0, ...chartData.map((d) => d.pat));
  const yMin = minPat < 0 ? Math.floor(minPat * 3.0) : 0;

  return (
    <div className="flex flex-col justify-between gap-5 h-full">
      {/* Editorial Header + Inline Legend */}
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h2 className="text-base font-medium ink">
            Restated financial trajectory
          </h2>
          <p className="mt-0.5 text-xs ink-muted">{dynamicSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs ink-2">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-2 rounded-xs"
              style={{ backgroundColor: revColor }}
            />
            Revenue
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-2 rounded-xs"
              style={{ backgroundColor: ebitdaColor }}
            />
            EBITDA
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-2 rounded-xs"
              style={{ backgroundColor: patColor }}
            />
            PAT
          </span>
          {hasStubLoss && (
            <span className="inline-flex items-center gap-1.5 tone-vermilion">
              <span
                className="h-2 w-2 rounded-full vd-pulse-dot"
                style={{ backgroundColor: lossColor }}
              />
              Loss stub
            </span>
          )}
        </div>
      </div>

      {/* Borderless Editorial Grouped Bar Chart */}
      <div className="h-[244px] w-full min-w-0">
        {mounted ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{
                top: 24,
                right: 12,
                left: 4,
                bottom: minPat < 0 ? 8 : 4,
              }}
              barGap={5}
              onMouseMove={(state) => {
                if (state && typeof state.activeLabel === "string") {
                  setHoveredPeriod(state.activeLabel);
                }
              }}
              onMouseLeave={() => setHoveredPeriod(null)}
            >
              <CartesianGrid
                strokeDasharray="2 4"
                vertical={false}
                stroke={gridColor}
              />
              {hasStubLoss && stubRow && (
                <ReferenceArea
                  x1={stubRow.period}
                  x2={stubRow.period}
                  fill={lossColor}
                  fillOpacity={0.07}
                  stroke={lossColor}
                  strokeOpacity={0.22}
                  strokeDasharray="3 3"
                />
              )}
              <XAxis
                dataKey="period"
                tick={{
                  fontSize: 12,
                  fill: axisColor,
                  fontWeight: 500,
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
                stroke={isLight ? "rgba(20,22,27,0.3)" : "rgba(242,240,234,0.28)"}
                strokeWidth={1}
              />
              <Tooltip
                cursor={{ fill: cursorFill }}
                contentStyle={{
                  backgroundColor: isLight ? "#FFFFFF" : "#12141A",
                  borderColor: isLight
                    ? "rgba(20,22,27,0.14)"
                    : "rgba(242,240,234,0.14)",
                  borderRadius: "6px",
                  color: isLight ? "#14161B" : "#F2F0EA",
                  fontSize: "12px",
                  boxShadow: "0 12px 32px -12px rgba(0,0,0,0.4)",
                }}
                itemStyle={{ color: isLight ? "#434957" : "#9EA3AE" }}
                labelStyle={{
                  color: isLight ? "#14161B" : "#F2F0EA",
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
                fill={revColor}
                radius={[2, 2, 0, 0]}
                maxBarSize={32}
                isAnimationActive={!prefersReduced}
                animationDuration={650}
                animationEasing="ease-out"
              >
                {chartData.map((entry, idx) => (
                  <Cell
                    key={`rev-${idx}`}
                    fill={revColor}
                    fillOpacity={
                      hoveredPeriod && hoveredPeriod !== entry.period ? 0.3 : 1
                    }
                  />
                ))}
              </Bar>
              <Bar
                dataKey="ebitda"
                name="EBITDA"
                radius={[2, 2, 0, 0]}
                maxBarSize={32}
                isAnimationActive={!prefersReduced}
                animationDuration={650}
                animationEasing="ease-out"
              >
                {chartData.map((entry, idx) => (
                  <Cell
                    key={`eb-${idx}`}
                    fill={entry.ebitda < 0 ? lossColor : ebitdaColor}
                    fillOpacity={
                      hoveredPeriod && hoveredPeriod !== entry.period ? 0.3 : 1
                    }
                  />
                ))}
              </Bar>
              <Bar
                dataKey="pat"
                name="PAT"
                radius={[2, 2, 0, 0]}
                maxBarSize={32}
                isAnimationActive={!prefersReduced}
                animationDuration={650}
                animationEasing="ease-out"
              >
                {chartData.map((entry, idx) => (
                  <Cell
                    key={`pat-${idx}`}
                    fill={entry.pat < 0 ? lossColor : patColor}
                    fillOpacity={
                      hoveredPeriod && hoveredPeriod !== entry.period ? 0.3 : 1
                    }
                  />
                ))}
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
                    const labelY = Math.max(14, topY - 28);
                    return (
                      <g>
                        <line
                          x1={cx}
                          y1={topY - 22}
                          x2={cx}
                          y2={topY - 2}
                          stroke={lossColor}
                          strokeWidth={1}
                        />
                        <circle
                          cx={cx - 42}
                          cy={labelY - 4}
                          r={3}
                          fill={lossColor}
                        >
                          {!prefersReduced && (
                            <animate
                              attributeName="opacity"
                              values="1;0.35;1"
                              dur="1.8s"
                              repeatCount="indefinite"
                            />
                          )}
                        </circle>
                        <text
                          x={cx + 2}
                          y={labelY}
                          textAnchor="middle"
                          fill={lossColor}
                          fontSize={12}
                          fontWeight={600}
                        >
                          {`−₹${Math.abs(n).toFixed(2)} Cr`}
                        </text>
                      </g>
                    );
                  }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full w-full desk-sunk animate-pulse" />
        )}
      </div>

      {/* Single-line hairline OCF footer (ZERO boxed mini-cards) */}
      <div className="border-t desk-border pt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-num">
        <span className="font-sans ink-muted mr-1">Operating cash flow:</span>
        {chartData.map((d, idx) => (
          <React.Fragment key={d.period}>
            {idx > 0 && <span className="ink-muted">·</span>}
            <span className="whitespace-nowrap">
              <span className="ink-2">{d.period.replace(/\s*\(Stub\)/i, "")}</span>{" "}
              <span className={d.ocf < 0 ? "tone-vermilion font-medium" : "tone-sage font-medium"}>
                {d.ocf < 0 ? "−" : "+"}₹{Math.abs(d.ocf).toFixed(1)} Cr
              </span>
            </span>
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}
