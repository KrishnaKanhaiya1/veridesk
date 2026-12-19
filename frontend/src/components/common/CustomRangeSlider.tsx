"use client";

import React, { useCallback, useRef, useState } from "react";

interface CustomRangeSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unitPrefix?: string;
  unitSuffix?: string;
  accent?: "indigo" | "violet" | "amber" | "crimson";
  disabled?: boolean;
  onChange: (nextVal: number) => void;
  onCommit?: (finalVal: number) => void;
  helperText?: string;
}

export function CustomRangeSlider({
  label,
  value,
  min,
  max,
  step = 1,
  unitPrefix = "",
  unitSuffix = "",
  accent = "indigo",
  disabled = false,
  onChange,
  onCommit,
  helperText,
}: CustomRangeSliderProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const clamped = Math.min(max, Math.max(min, value));
  const pct = max > min ? ((clamped - min) / (max - min)) * 100 : 0;

  const accentColors = {
    indigo: {
      fill: "bg-gradient-to-r from-indigo-600 via-indigo-500 to-cyan-400",
      thumb: "border-cyan-300 shadow-[0_0_16px_rgba(99,102,241,0.65)]",
      badge: "bg-indigo-500/15 text-indigo-200 border-indigo-400/30",
    },
    violet: {
      fill: "bg-gradient-to-r from-violet-600 to-fuchsia-400",
      thumb: "border-fuchsia-300 shadow-[0_0_16px_rgba(168,85,247,0.6)]",
      badge: "bg-violet-500/15 text-violet-200 border-violet-400/30",
    },
    amber: {
      fill: "bg-gradient-to-r from-amber-600 to-amber-400",
      thumb: "border-amber-300 shadow-[0_0_16px_rgba(245,158,11,0.55)]",
      badge: "bg-amber-500/15 text-amber-200 border-amber-400/30",
    },
    crimson: {
      fill: "bg-gradient-to-r from-rose-600 to-rose-400",
      thumb: "border-rose-200 shadow-[0_0_18px_rgba(244,63,94,0.8)]",
      badge: "bg-rose-500/20 text-rose-200 border-rose-400/45",
    },
  }[accent];

  const computeValFromClientX = useCallback(
    (clientX: number): number => {
      if (!trackRef.current) return clamped;
      const rect = trackRef.current.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      const raw = min + ratio * (max - min);
      const stepped = Math.round(raw / step) * step;
      return Number(Math.min(max, Math.max(min, stepped)).toFixed(4));
    },
    [clamped, max, min, step]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    onChange(computeValFromClientX(e.clientX));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || disabled) return;
    onChange(computeValFromClientX(e.clientX));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || disabled) return;
    setDragging(false);
    const finalVal = computeValFromClientX(e.clientX);
    onChange(finalVal);
    onCommit?.(finalVal);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold vd-text-2">{label}</span>
        <div
          className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-num font-bold ${accentColors.badge}`}
        >
          <span>{unitPrefix}</span>
          <input
            type="number"
            aria-label={label}
            value={clamped}
            min={min}
            max={max}
            step={step}
            disabled={disabled}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (Number.isFinite(n)) onChange(n);
            }}
            onBlur={() => onCommit?.(clamped)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onCommit?.(clamped);
            }}
            className="w-16 bg-transparent text-right outline-none font-num [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          />
          {unitSuffix && <span className="ml-0.5">{unitSuffix}</span>}
        </div>
      </div>

      <div
        ref={trackRef}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={clamped}
        aria-label={label}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === "ArrowRight" || e.key === "ArrowUp") {
            const next = Math.min(max, clamped + step);
            onChange(next);
            onCommit?.(next);
          } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
            const next = Math.max(min, clamped - step);
            onChange(next);
            onCommit?.(next);
          }
        }}
        className={`relative h-7 flex items-center select-none touch-none ${
          disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
        }`}
      >
        <div className="relative h-2 w-full rounded-full bg-white/[0.1] overflow-hidden border border-white/[0.06]">
          <div
            className={`absolute inset-y-0 left-0 rounded-full ${accentColors.fill}`}
            style={{ width: `${pct}%` }}
          />
        </div>

        <div
          style={{ left: `${pct}%` }}
          className="absolute -translate-x-1/2 flex flex-col items-center pointer-events-none"
        >
          {dragging && (
            <div className="absolute -top-7 rounded-md bg-slate-950 border border-white/15 px-2 py-0.5 text-[11px] font-num font-semibold text-white shadow-xl whitespace-nowrap">
              {unitPrefix}
              {clamped.toLocaleString("en-IN")}
              {unitSuffix}
            </div>
          )}
          <div
            className={`h-4.5 w-4.5 rounded-full bg-[#0B1120] border-2 transition-transform ${
              dragging ? "scale-115" : "scale-100"
            } ${accentColors.thumb}`}
          />
        </div>
      </div>

      <div className="flex items-center justify-between text-[11px] font-num vd-dim">
        <span>
          {unitPrefix}
          {min.toLocaleString("en-IN")}
          {unitSuffix}
        </span>
        {helperText && (
          <span className="font-sans vd-muted text-[11px]">{helperText}</span>
        )}
        <span>
          {unitPrefix}
          {max.toLocaleString("en-IN")}
          {unitSuffix}
        </span>
      </div>
    </div>
  );
}
