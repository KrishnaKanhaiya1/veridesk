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
    <div className={`surface-card rounded-2xl p-5 animate-pulse ${className}`}>
      <div className="h-3.5 w-36 rounded bg-slate-500/20" />
      <div className="mt-4 space-y-2.5">
        {Array.from({ length: lines }).map((_, idx) => (
          <div
            key={idx}
            className="h-3 rounded bg-slate-500/12"
            style={{ width: `${88 - idx * 14}%` }}
          />
        ))}
      </div>
    </div>
  );
}

export function TerminalSkeleton({ wakingSlow = false }: { wakingSlow?: boolean }) {
  return (
    <div className="obsidian-shell">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            "radial-gradient(ellipse 68% 44% at 14% -8%, rgba(59,130,246,0.13), transparent 64%), radial-gradient(ellipse 56% 40% at 86% -4%, rgba(126,34,206,0.10), transparent 62%)",
        }}
      />
      <div className="relative z-10">
        <div className="topbar-glass h-14 flex items-center">
          <div className="mx-auto w-full max-w-[1380px] px-4 sm:px-6 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600">
                <ShieldCheck className="h-4 w-4 text-white stroke-[1.75]" />
              </div>
              <span className="text-sm font-semibold vd-text tracking-tight">
                VeriDesk <span className="vd-muted font-medium">DCM</span>
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs vd-accent">
              <span className="h-2 w-2 rounded-full bg-indigo-400 animate-ping" />
              <span>
                {wakingSlow
                  ? "Waking secure backend (~25–45s)..."
                  : "Initializing 28-digit DecimalDAG..."}
              </span>
            </div>
          </div>
        </div>

        <div className="mx-auto max-w-[1380px] px-4 sm:px-6 pt-5 space-y-4 pb-16">
          {wakingSlow && (
            <div className="surface-card rounded-2xl border-[var(--vd-accent-border)] px-4 py-3 text-xs vd-text-2">
              <div className="flex items-center justify-between mb-2">
                <span className="font-medium">
                  Connecting to deterministic FastAPI core (cold start wake in progress)
                </span>
                <span className="font-num vd-accent font-semibold">~25–45s</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-500/20 overflow-hidden">
                <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-indigo-500 via-cyan-400 to-emerald-400 animate-pulse" />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <SkeletonCard lines={2} />
            <SkeletonCard lines={2} />
            <SkeletonCard lines={2} />
            <SkeletonCard lines={2} />
          </div>
          <SkeletonCard lines={5} />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SkeletonCard lines={5} />
            <SkeletonCard lines={5} />
          </div>
        </div>
      </div>
    </div>
  );
}
