"use client";

import React, { useSyncExternalStore } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
}

const emptySubscribe = () => () => {};

export function FinancialsChart({ series }: FinancialsChartProps) {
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
  const hasStubLoss = chartData.some((d) => d.is_stub && d.pat < 0);

  return (
    <div className="surface-card rounded-xl p-5 flex flex-col justify-between gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            {hasStubLoss ? (
              <TrendingDown className="h-4 w-4 text-[#BE123C]" />
            ) : (
              <TrendingUp className="h-4 w-4 text-[#047857]" />
            )}
            Restated Financial Trajectory (₹ Cr)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            FY24–FY26 Audited + Q1 FY27 3M Stub (note negative stub PAT &amp; OCF divergence).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#1D4ED8]" /> Revenue
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#5B2C6F]" /> EBITDA
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#047857]" /> PAT (+ve)
          </span>
          {hasStubLoss && (
            <span className="inline-flex items-center gap-1.5 text-[#BE123C] font-semibold">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#BE123C]" /> Q1 Loss
            </span>
          )}
        </div>
      </div>

      <div className="h-[215px] w-full min-w-0">
        {mounted ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 12, right: 12, left: -12, bottom: 4 }}
              barGap={4}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#E2E8F0"
              />
              <XAxis
                dataKey="period"
                tick={{ fontSize: 11, fill: "#475569", fontWeight: 600 }}
                axisLine={{ stroke: "#CBD5E1" }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 10, fill: "#64748B", fontFamily: "monospace" }}
                axisLine={false}
                tickLine={false}
              />
              <ReferenceLine y={0} stroke="#94A3B8" strokeWidth={1.2} />
              <Tooltip
                cursor={{ fill: "rgba(241, 245, 249, 0.7)" }}
                contentStyle={{
                  backgroundColor: "#0F1429",
                  borderColor: "rgba(255,255,255,0.12)",
                  borderRadius: "10px",
                  color: "#F8FAFC",
                  fontSize: "11px",
                  fontFamily: "var(--font-jetbrains), monospace",
                }}
                formatter={(value, name) => [
                  `₹${Number(value).toFixed(2)} Cr`,
                  String(name).toUpperCase(),
                ]}
              />
              <Bar
                dataKey="revenue"
                name="Revenue"
                fill="#1D4ED8"
                radius={[4, 4, 0, 0]}
                maxBarSize={32}
              />
              <Bar
                dataKey="ebitda"
                name="EBITDA"
                radius={[4, 4, 0, 0]}
                maxBarSize={32}
              >
                {chartData.map((entry, idx) => (
                  <Cell
                    key={`eb-${idx}`}
                    fill={entry.ebitda < 0 ? "#E11D48" : "#5B2C6F"}
                  />
                ))}
              </Bar>
              <Bar
                dataKey="pat"
                name="PAT"
                radius={[4, 4, 0, 0]}
                maxBarSize={32}
              >
                {chartData.map((entry, idx) => (
                  <Cell
                    key={`pat-${idx}`}
                    fill={entry.pat < 0 ? "#BE123C" : "#047857"}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full w-full rounded-lg bg-slate-50 animate-pulse" />
        )}
      </div>

      {/* Operating Cash Flow & Working Capital Days Strip */}
      <div className="space-y-2">
        {negOcfCount >= 2 && (
          <div className="rounded-lg border border-amber-200 bg-[#FFFBEB] px-3 py-2 text-[11px] text-amber-900 flex items-center gap-2">
            <AlertTriangle className="h-3.5 w-3.5 text-[#B45309] shrink-0" />
            <span>
              <strong>Cash-Flow &amp; Working Capital Guard:</strong>{" "}
              <span className="font-num font-semibold">
                {negOcfCount} negative OCF periods
              </span>{" "}
              detected; Q1 FY27 loss stub blocked from P/E annualisation.
            </span>
          </div>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {chartData.map((d) => (
            <div
              key={d.period}
              className="rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 py-1.5"
            >
              <p className="text-[10px] font-semibold text-slate-600 truncate">
                {d.period}
              </p>
              <p
                className={`text-[11px] font-num font-bold ${
                  d.ocf < 0 ? "text-[#BE123C]" : "text-[#047857]"
                }`}
              >
                OCF: {d.ocf < 0 ? "-" : "+"}₹{Math.abs(d.ocf).toFixed(2)} Cr
              </p>
              {d.wc_days !== null && (
                <p className="text-[10px] font-num text-slate-500">
                  WC Days: {d.wc_days.toLocaleString("en-IN")}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
