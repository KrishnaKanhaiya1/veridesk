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
  accent?: "bone" | "brass" | "ochre" | "vermilion";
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
  accent = "bone",
  disabled = false,
  onChange,
  onCommit,
  helperText,
}: CustomRangeSliderProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const clamped = Math.min(max, Math.max(min, value));
  const pct = max > min ? ((clamped - min) / (max - min)) * 100 : 0;

  const fillColor =
    accent === "vermilion"
      ? "var(--vd-vermilion)"
      : accent === "brass"
        ? "var(--vd-brass)"
        : accent === "ochre"
          ? "var(--vd-ochre)"
          : "var(--vd-ink)";

  const valueTone =
    accent === "vermilion"
      ? "tone-vermilion"
      : accent === "brass"
        ? "tone-brass"
        : accent === "ochre"
          ? "tone-ochre"
          : "ink";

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
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-medium ink">{label}</span>
        <div className={`inline-flex items-baseline font-num font-medium text-base ${valueTone}`}>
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
            className="w-16 bg-transparent text-right outline-none font-num [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none border-b border-transparent focus:border-[var(--vd-brass)]"
          />
          {unitSuffix && <span className="ml-1 text-xs ink-muted">{unitSuffix.trim()}</span>}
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
        {/* Minimalist hairline track */}
        <div className="relative h-[2px] w-full bg-[var(--vd-hairline-strong)]">
          <div
            className="absolute inset-y-0 left-0"
            style={{ width: `${pct}%`, backgroundColor: fillColor }}
          />
        </div>

        {/* Tactile circular thumb (zero neon glow) */}
        <div
          style={{ left: `${pct}%` }}
          className="absolute -translate-x-1/2 pointer-events-none"
        >
          <div
            className="h-3.5 w-3.5 rounded-full border-2 bg-[var(--vd-canvas)] transition-transform duration-150"
            style={{
              borderColor: fillColor,
              transform: dragging ? "scale(1.2)" : "scale(1)",
            }}
          />
        </div>
      </div>

      <div className="flex items-center justify-between text-xs font-num ink-muted">
        <span>
          {unitPrefix}
          {min.toLocaleString("en-IN")}
          {unitSuffix}
        </span>
        {helperText && <span className="font-sans ink-2">{helperText}</span>}
        <span>
          {unitPrefix}
          {max.toLocaleString("en-IN")}
          {unitSuffix}
        </span>
      </div>
    </div>
  );
}
