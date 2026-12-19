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
      <div className="h-3.5 w-32 rounded bg-white/10" />
      <div className="mt-4 space-y-2.5">
        {Array.from({ length: lines }).map((_, idx) => (
          <div
            key={idx}
            className="h-3 rounded bg-white/[0.06]"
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
      <div className="aura-backdrop aura-mainboard" />
      <div className="relative z-10">
        <div className="hero-grid-bg border-b border-white/[0.08] px-6 py-6">
          <div className="mx-auto max-w-[1440px] flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600">
                <ShieldCheck className="h-5 w-5 text-white stroke-[1.5]" />
              </div>
              <div>
                <p className="text-sm font-bold text-white tracking-tight">
                  VeriDesk DCM
                </p>
                <p className="text-[11px] text-slate-400">
                  {wakingSlow
                    ? "Waking secure backend (Render free tier ~25–45s cold start)..."
                    : "Initializing 28-digit DecimalDAG & Dual-Firewall..."}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs text-indigo-300">
              <span className="h-2 w-2 rounded-full bg-indigo-400 animate-ping" />
              <span>{wakingSlow ? "Cold Wake in Progress" : "Connecting"}</span>
            </div>
          </div>
          {wakingSlow && (
            <div className="mx-auto max-w-[1440px] mt-4 rounded-xl border border-indigo-400/25 bg-indigo-500/10 px-4 py-3 text-xs text-indigo-100">
              <div className="flex items-center justify-between mb-2">
                <span>
                  Connecting to Secure Deterministic Core (`veridesk-dcm-api.onrender.com`)
                </span>
                <span className="font-num text-indigo-300">~25–45s</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-indigo-500 via-cyan-400 to-emerald-400 animate-pulse" />
              </div>
            </div>
          )}
        </div>

        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 pt-6 space-y-5 pb-16">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <SkeletonCard lines={2} />
            <SkeletonCard lines={2} />
            <SkeletonCard lines={2} />
            <SkeletonCard lines={2} />
          </div>
          <SkeletonCard lines={6} />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <SkeletonCard lines={5} />
            <SkeletonCard lines={5} />
          </div>
        </div>
      </div>
    </div>
  );
}
