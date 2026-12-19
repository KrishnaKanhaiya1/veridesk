"use client";

import React from "react";
import { ShieldCheck } from "lucide-react";

export function SkeletonCard({
  lines = 3,
  className = "",
}: {
  lines?: number;
  className?: string;
}) {
  return (
    <div className={`border-b desk-border py-6 animate-pulse ${className}`}>
      <div className="h-3.5 w-36 rounded-sm bg-[var(--vd-surface-hover)]" />
      <div className="mt-4 space-y-2.5">
        {Array.from({ length: lines }).map((_, idx) => (
          <div
            key={idx}
            className="h-3 rounded-sm bg-[var(--vd-surface-hover)]"
            style={{ width: `${86 - idx * 14}%` }}
          />
        ))}
      </div>
    </div>
  );
}

export function TerminalSkeleton({ wakingSlow = false }: { wakingSlow?: boolean }) {
  return (
    <div className="desk-canvas">
      <div className="desk-topbar h-14 flex items-center">
        <div className="mx-auto w-full max-w-[1360px] px-4 sm:px-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 tone-brass stroke-[1.5]" />
            <span className="text-sm font-semibold ink tracking-tight">
              VeriDesk
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs ink-2">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--vd-brass)]" />
            <span>
              {wakingSlow
                ? "Waking backend container (~25–45s)"
                : "Loading deal workbench"}
            </span>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 pt-8 pb-16">
        {wakingSlow && (
          <div className="mb-8 border-b desk-border pb-4 text-xs ink-2">
            <div className="flex items-center justify-between mb-2">
              <span>
                Connecting to the deterministic FastAPI engine (cold start wake in progress).
              </span>
              <span className="font-num tone-brass font-medium">~25–45s</span>
            </div>
            <div className="h-px w-full bg-[var(--vd-hairline)] overflow-hidden">
              <div className="h-full w-1/2 bg-[var(--vd-brass)] animate-pulse" />
            </div>
          </div>
        )}

        <SkeletonCard lines={2} />
        <SkeletonCard lines={5} />
        <SkeletonCard lines={4} />
      </div>
    </div>
  );
}
