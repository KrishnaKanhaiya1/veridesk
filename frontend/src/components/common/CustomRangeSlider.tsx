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
  accent?: "indigo" | "plum" | "amber" | "crimson";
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
      fill: "bg-gradient-to-r from-[#312E81] to-[#1D4ED8]",
      thumb: "border-[#1D4ED8] ring-[#1D4ED8]/20",
      badge: "bg-[#EFF6FF] text-[#1D4ED8] border-blue-200",
    },
    plum: {
      fill: "bg-gradient-to-r from-[#5B2C6F] to-[#312E81]",
      thumb: "border-[#5B2C6F] ring-[#5B2C6F]/20",
      badge: "bg-[#5B2C6F]/10 text-[#5B2C6F] border-[#5B2C6F]/25",
    },
    amber: {
      fill: "bg-gradient-to-r from-amber-500 to-amber-700",
      thumb: "border-amber-600 ring-amber-500/20",
      badge: "bg-[#FFFBEB] text-[#B45309] border-amber-200",
    },
    crimson: {
      fill: "bg-gradient-to-r from-rose-500 to-[#BE123C]",
      thumb: "border-[#BE123C] ring-rose-500/25",
      badge: "bg-[#FFF1F2] text-[#BE123C] border-rose-200",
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
    const next = computeValFromClientX(e.clientX);
    onChange(next);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || disabled) return;
    const next = computeValFromClientX(e.clientX);
    onChange(next);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || disabled) return;
    setDragging(false);
    const finalVal = computeValFromClientX(e.clientX);
    onChange(finalVal);
    onCommit?.(finalVal);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-700">{label}</span>
        <div className="flex items-center gap-1.5">
          <div
            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-num font-semibold ${accentColors.badge}`}
          >
            {unitPrefix}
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
                if (e.key === "Enter") {
                  onCommit?.(clamped);
                }
              }}
              className="w-16 bg-transparent text-right outline-none font-num [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            />
            {unitSuffix}
          </div>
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
        <div className="relative h-2 w-full rounded-full bg-slate-200/90 overflow-hidden">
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
            <div className="absolute -top-7 rounded-md bg-slate-950 px-2 py-0.5 text-[10px] font-num font-semibold text-white shadow-md whitespace-nowrap">
              {unitPrefix}
              {clamped.toLocaleString("en-IN")}
              {unitSuffix}
            </div>
          )}
          <div
            className={`h-4.5 w-4.5 rounded-full bg-white border-2 shadow-sm ring-4 transition-transform ${
              dragging ? "scale-110" : "scale-100"
            } ${accentColors.thumb}`}
          />
        </div>
      </div>

      <div className="flex items-center justify-between text-[10px] font-num text-slate-400">
        <span>
          {unitPrefix}
          {min.toLocaleString("en-IN")}
          {unitSuffix}
        </span>
        {helperText && <span className="font-sans text-slate-500">{helperText}</span>}
        <span>
          {unitPrefix}
          {max.toLocaleString("en-IN")}
          {unitSuffix}
        </span>
      </div>
    </div>
  );
}
