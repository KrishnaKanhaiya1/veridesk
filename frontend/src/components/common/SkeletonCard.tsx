"use client";

import React from "react";

export function SkeletonCard({
  lines = 3,
  className = "",
}: {
  lines?: number;
  className?: string;
}) {
  return (
    <div
      className={`surface-card rounded-xl p-5 animate-pulse ${className}`}
    >
      <div className="h-3.5 w-32 rounded bg-slate-200" />
      <div className="mt-4 space-y-2.5">
        {Array.from({ length: lines }).map((_, idx) => (
          <div
            key={idx}
            className="h-3 rounded bg-slate-100"
            style={{ width: `${88 - idx * 14}%` }}
          />
        ))}
      </div>
    </div>
  );
}

export function TerminalSkeleton() {
  return (
    <div className="min-h-screen bg-[#F4F6FA]">
      <div className="hero-grid-bg h-56 border-b border-white/10" />
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 -mt-8 space-y-5 pb-16">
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
  );
}
