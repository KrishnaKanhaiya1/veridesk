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
import { playGlassTap } from "@/components/motion/sound";
import { cn, toNumber } from "@/lib/utils";
import { FinancialTimeseriesRow } from "@/types/veridesk";

interface FinancialsChartProps {
  series: FinancialTimeseriesRow[];
  theme?: "obsidian" | "light";
}

const emptySubscribe = () => () => {};

/**
 * Borea-caliber luminous trajectory chart with interactive series toggles
 * and guaranteed high-contrast Dark & Light mode bar fills (fixes invisible SME Light bars).
 */
export function FinancialsChart({
  series,
  theme = "obsidian",
}: FinancialsChartProps) {
  const prefersReduced = useReducedMotion();
  const [hoveredPeriod, setHoveredPeriod] = useState<string | null>(null);
  const [showRevenue, setShowRevenue] = useState(true);
  const [showEbitda, setShowEbitda] = useState(true);
  const [showPat, setShowPat] = useState(true);
  const [showStub, setShowStub] = useState(true);

  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const allChartData = series.map((r) => ({
    period: r.period,
    is_stub: r.is_stub,
    revenue: toNumber(r.revenue_cr, 0),
    ebitda: toNumber(r.ebitda_cr, 0),
    pat: toNumber(r.pat_cr, 0),
    ocf: toNumber(r.ocf_cr, 0),
    wc_days: r.wc_days ? toNumber(r.wc_days, 0) : null,
  }));

  const hasAnyStub = allChartData.some((d) => d.is_stub);
  const hasStubLoss = allChartData.some((d) => d.is_stub && d.pat < 0);
  const chartData = showStub
    ? allChartData
    : allChartData.filter((d) => !d.is_stub);
  const stubRow = chartData.find((d) => d.is_stub);

  const fullYearPeriods = allChartData
    .filter((d) => !d.is_stub)
    .map((d) => d.period);
  const spanLabel =
    fullYearPeriods.length >= 2
      ? `${fullYearPeriods[0]}–${fullYearPeriods[fullYearPeriods.length - 1]}`
      : fullYearPeriods[0] || "Reported";
  const dynamicSubtitle =
    hasAnyStub && showStub && stubRow
      ? `${spanLabel} audited + ${stubRow.period}`
      : `${spanLabel} audited restated financials (₹ Cr)`;

  // Explicit high-contrast colors per theme (fixes SME Light Mode bars vanishing!)
  const isLight = theme === "light";
  const revColor = isLight ? "#0F172A" : "#E2E8F0";
  const ebitdaColor = isLight ? "#4F46E5" : "#818CF8";
  const patColor = isLight ? "#B45309" : "#E5A952";
  const lossColor = isLight ? "#BE123C" : "#F43F5E";
  const axisColor = isLight ? "#475569" : "#94A3B8";
  const gridColor = isLight ? "rgba(15,23,42,0.09)" : "rgba(255,255,255,0.08)";
  const cursorColor = isLight ? "rgba(79,70,229,0.28)" : "rgba(229,169,82,0.34)";
  const minPat = Math.min(0, ...chartData.map((d) => d.pat));
  const yMin = minPat < 0 ? Math.floor(minPat * 3.0) : 0;

  return (
    <div className="flex flex-col justify-between gap-5 h-full">
      {/* Editorial Header + Interactive Borea-Style Signal Toggle Pills */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
        <div className="min-w-0">
          <h2 className="text-base font-semibold ink">
            Restated financial trajectory
          </h2>
          <p className="mt-0.5 text-xs ink-muted whitespace-nowrap truncate">
            {dynamicSubtitle}
            {hasAnyStub && showStub && hasStubLoss && (
              <span className="tone-vermilion/90"> · loss excluded from P/E</span>
            )}
          </p>
        </div>

        <div className="flex flex-nowrap items-center gap-1.5 text-[11px] shrink-0">
          <button
            type="button"
            onClick={() => {
              playGlassTap();
              setShowRevenue((v) => !v);
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-medium whitespace-nowrap transition-all",
              showRevenue
                ? "desk-border-strong bg-[var(--vd-pill-active-bg)] ink"
                : "desk-border opacity-45 ink-muted"
            )}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: revColor }}
            />
            Revenue
          </button>

          <button
            type="button"
            onClick={() => {
              playGlassTap();
              setShowEbitda((v) => !v);
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-medium whitespace-nowrap transition-all",
              showEbitda
                ? "desk-border-strong bg-[var(--vd-pill-active-bg)] ink"
                : "desk-border opacity-45 ink-muted"
            )}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: ebitdaColor }}
            />
            EBITDA
          </button>

          <button
            type="button"
            onClick={() => {
              playGlassTap();
              setShowPat((v) => !v);
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-medium whitespace-nowrap transition-all",
              showPat
                ? "desk-border-strong bg-[var(--vd-pill-active-bg)] ink"
                : "desk-border opacity-45 ink-muted"
            )}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: patColor }}
            />
            PAT
          </button>

          {hasStubLoss && (
            <button
              type="button"
              onClick={() => {
                playGlassTap();
                setShowStub((v) => !v);
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-medium whitespace-nowrap transition-all",
                showStub
                  ? "border-[var(--vd-vermilion-border)] bg-[var(--vd-vermilion-soft)] tone-vermilion"
                  : "desk-border opacity-45 ink-muted"
              )}
            >
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  showStub && "vd-pulse-dot"
                )}
                style={{ backgroundColor: lossColor }}
              />
              Q1 Stub Risk
            </button>
          )}
        </div>
      </div>

      {/* Luminous Grouped Bar Chart */}
      <div className="h-[234px] w-full min-w-0">
        {mounted ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{
                top: 26,
                right: 12,
                left: 6,
                bottom: minPat < 0 ? 8 : 4,
              }}
              barGap={6}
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
              {hasStubLoss && showStub && stubRow && (
                <ReferenceArea
                  x1={stubRow.period}
                  x2={stubRow.period}
                  fill={lossColor}
                  fillOpacity={0.09}
                  stroke={lossColor}
                  strokeOpacity={0.28}
                  strokeDasharray="3 3"
                />
              )}
              <XAxis
                dataKey="period"
                tick={{ fontSize: 12, fill: axisColor, fontWeight: 500 }}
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
                stroke={isLight ? "rgba(15,23,42,0.32)" : "rgba(255,255,255,0.32)"}
                strokeWidth={1}
              />
              <Tooltip
                cursor={{
                  fill: isLight
                    ? "rgba(79,70,229,0.06)"
                    : "rgba(255,255,255,0.04)",
                  stroke: cursorColor,
                  strokeDasharray: "3 3",
                }}
                contentStyle={{
                  backgroundColor: isLight
                    ? "rgba(255,255,255,0.94)"
                    : "rgba(7,12,24,0.88)",
                  backdropFilter: "blur(18px)",
                  borderColor: isLight
                    ? "rgba(15,23,42,0.14)"
                    : "rgba(255,255,255,0.18)",
                  borderRadius: "10px",
                  color: isLight ? "#0F172A" : "#F8FAFC",
                  fontSize: "12px",
                  boxShadow: "0 16px 36px -12px rgba(0,0,0,0.45)",
                }}
                itemStyle={{ color: isLight ? "#334155" : "#CBD5E1" }}
                labelStyle={{
                  color: isLight ? "#0F172A" : "#F8FAFC",
                  fontWeight: 600,
                  marginBottom: "4px",
                }}
                formatter={(value, name) => [
                  `₹${Number(value).toFixed(2)} Cr`,
                  String(name),
                ]}
              />

              {showRevenue && (
                <Bar
                  dataKey="revenue"
                  name="Revenue"
                  fill={revColor}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={32}
                  isAnimationActive={!prefersReduced}
                  animationDuration={380}
                  animationEasing="ease-out"
                >
                  {chartData.map((entry, idx) => (
                    <Cell
                      key={`rev-${idx}`}
                      fill={revColor}
                      fillOpacity={
                        hoveredPeriod && hoveredPeriod !== entry.period ? 0.34 : 1
                      }
                    />
                  ))}
                </Bar>
              )}

              {showEbitda && (
                <Bar
                  dataKey="ebitda"
                  name="EBITDA"
                  fill={ebitdaColor}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={32}
                  isAnimationActive={!prefersReduced}
                  animationDuration={380}
                  animationEasing="ease-out"
                >
                  {chartData.map((entry, idx) => (
                    <Cell
                      key={`eb-${idx}`}
                      fill={entry.ebitda < 0 ? lossColor : ebitdaColor}
                      fillOpacity={
                        hoveredPeriod && hoveredPeriod !== entry.period ? 0.34 : 1
                      }
                    />
                  ))}
                </Bar>
              )}

              {showPat && (
                <Bar
                  dataKey="pat"
                  name="PAT"
                  fill={patColor}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={32}
                  isAnimationActive={!prefersReduced}
                  animationDuration={380}
                  animationEasing="ease-out"
                >
                  {chartData.map((entry, idx) => (
                    <Cell
                      key={`pat-${idx}`}
                      fill={entry.pat < 0 ? lossColor : patColor}
                      fillOpacity={
                        hoveredPeriod && hoveredPeriod !== entry.period ? 0.34 : 1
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
                            y1={topY - 20}
                            x2={cx}
                            y2={topY - 2}
                            stroke={lossColor}
                            strokeWidth={1.1}
                          />
                          <rect
                            x={cx - 46}
                            y={labelY - 14}
                            width={92}
                            height={20}
                            rx={10}
                            fill={isLight ? "rgba(255,241,242,0.95)" : "rgba(40,8,18,0.9)"}
                            stroke={lossColor}
                            strokeOpacity={0.55}
                            strokeWidth={1}
                          />
                          <circle cx={cx - 36} cy={labelY - 4} r={2.8} fill={lossColor}>
                            {!prefersReduced && (
                              <animate
                                attributeName="opacity"
                                values="1;0.3;1"
                                dur="1.7s"
                                repeatCount="indefinite"
                              />
                            )}
                          </circle>
                          <text
                            x={cx + 5}
                            y={labelY}
                            textAnchor="middle"
                            fill={lossColor}
                            fontSize={11}
                            fontWeight={600}
                          >
                            {`−₹${Math.abs(n).toFixed(2)} Cr`}
                          </text>
                        </g>
                      );
                    }}
                  />
                </Bar>
              )}
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full w-full rounded-xl desk-sunk animate-pulse" />
        )}
      </div>

      {/* Single-line hairline OCF footer */}
      <div className="border-t desk-border pt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-num">
        <span className="font-sans ink-muted mr-1">Operating cash flow:</span>
        {allChartData.map((d, idx) => (
          <React.Fragment key={d.period}>
            {idx > 0 && <span className="ink-muted">·</span>}
            <span className="whitespace-nowrap">
              <span className="ink-2">{d.period.replace(/\s*\(Stub\)/i, "")}</span>{" "}
              <span
                className={
                  d.ocf < 0 ? "tone-vermilion font-medium" : "tone-sage font-medium"
                }
              >
                {d.ocf < 0 ? "−" : "+"}₹{Math.abs(d.ocf).toFixed(1)} Cr
              </span>
            </span>
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}
