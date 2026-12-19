"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Eye,
  Filter,
  Lock,
  Search,
  Sparkles,
} from "lucide-react";
import {
  ConfidenceBucketBadge,
  SlotStateBadge,
  TierBadge,
} from "@/components/common/StatusBadges";
import { EvidenceCropDrawer } from "@/components/drawers/EvidenceCropDrawer";
import { cn, toNumber } from "@/lib/utils";
import { DealState, ExtractedFieldRecord } from "@/types/veridesk";

interface CitedFactsTabProps {
  deal: DealState;
  externalInspectSlotId?: string | null;
  onClearExternalInspect?: () => void;
}

type FilterKey =
  | "ALL"
  | "CRITICAL"
  | "NEEDS_REVIEW"
  | "NIL_NA"
  | "T1"
  | "T2_T5";

export function CitedFactsTab({
  deal,
  externalInspectSlotId,
  onClearExternalInspect,
}: CitedFactsTabProps) {
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterKey>("ALL");
  const [selectedSlot, setSelectedSlot] =
    useState<ExtractedFieldRecord | null>(null);

  const slotsList = useMemo(() => Object.values(deal.slots), [deal.slots]);

  const activeDrawerSlot =
    selectedSlot ??
    (externalInspectSlotId ? deal.slots[externalInspectSlotId] ?? null : null);

  const filteredSlots = useMemo(() => {
    const q = search.trim().toLowerCase();
    return slotsList.filter((s) => {
      if (activeFilter === "CRITICAL" && !s.is_critical) return false;
      if (
        activeFilter === "NEEDS_REVIEW" &&
        s.state !== "CONFLICT" &&
        s.state !== "NOT_FOUND" &&
        s.state !== "REDACTED" &&
        s.confidence_bucket === "HIGH" &&
        !s.caveat
      ) {
        return false;
      }
      if (
        activeFilter === "NIL_NA" &&
        s.state !== "NIL" &&
        s.state !== "NOT_APPLICABLE"
      ) {
        return false;
      }
      if (activeFilter === "T1" && s.source_tier !== "T1") return false;
      if (
        activeFilter === "T2_T5" &&
        !["T2", "T3", "T4", "T5"].includes(s.source_tier)
      ) {
        return false;
      }

      if (!q) return true;
      return (
        s.slot_id.toLowerCase().includes(q) ||
        s.field_name.toLowerCase().includes(q) ||
        s.source_file.toLowerCase().includes(q) ||
        s.section.toLowerCase().includes(q) ||
        s.raw_text.toLowerCase().includes(q)
      );
    });
  }, [activeFilter, search, slotsList]);

  const cal = deal.confidence_calibration_summary;
  const total = Math.max(1, cal.total_slots);
  const highPct = Math.round((cal.by_bucket.HIGH / total) * 100);
  const medPct = Math.round((cal.by_bucket.MEDIUM / total) * 100);
  const lowPct = Math.max(0, 100 - highPct - medPct);

  const filterChips: Array<{ key: FilterKey; label: string; count: number }> = [
    { key: "ALL", label: "All Slots", count: slotsList.length },
    {
      key: "CRITICAL",
      label: "Critical",
      count: slotsList.filter((s) => s.is_critical).length,
    },
    {
      key: "NEEDS_REVIEW",
      label: "Needs Review",
      count: slotsList.filter(
        (s) =>
          s.state === "CONFLICT" ||
          s.state === "NOT_FOUND" ||
          s.state === "REDACTED" ||
          s.confidence_bucket !== "HIGH" ||
          Boolean(s.caveat)
      ).length,
    },
    {
      key: "NIL_NA",
      label: "NIL / N/A",
      count: slotsList.filter(
        (s) => s.state === "NIL" || s.state === "NOT_APPLICABLE"
      ).length,
    },
    {
      key: "T1",
      label: "T1 RHP",
      count: slotsList.filter((s) => s.source_tier === "T1").length,
    },
    {
      key: "T2_T5",
      label: "T2–T5",
      count: slotsList.filter((s) =>
        ["T2", "T3", "T4", "T5"].includes(s.source_tier)
      ).length,
    },
  ];

  return (
    <div className="space-y-4">
      {/* Confidence Calibration Strip */}
      <div className="surface-card rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[13.5px] font-bold vd-text flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-400 stroke-[1.75]" />
              Empirical Confidence Calibration Strip
            </h2>
            <p className="text-[11.5px] vd-muted mt-0.5">
              Derived from parser vs. accounting identity agreement — never LLM self-rated scores.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-num">
            <span className="rounded-lg bg-emerald-500/12 border border-emerald-400/30 px-2.5 py-1 font-semibold text-emerald-400">
              HIGH (&ge;90%): {cal.by_bucket.HIGH}
            </span>
            <span className="rounded-lg bg-amber-500/12 border border-amber-400/30 px-2.5 py-1 font-semibold text-amber-400">
              MEDIUM (70–89%): {cal.by_bucket.MEDIUM}
            </span>
            <span className="rounded-lg bg-rose-500/12 border border-rose-400/30 px-2.5 py-1 font-semibold text-rose-400">
              LOW (&lt;70%): {cal.by_bucket.LOW_REVIEW}
            </span>
          </div>
        </div>

        <div className="mt-3 h-2 w-full rounded-full bg-white/[0.08] overflow-hidden flex">
          <div
            className="bg-emerald-500 h-full transition-all shadow-[0_0_10px_rgba(16,185,129,0.5)]"
            style={{ width: `${highPct}%` }}
            title={`HIGH: ${cal.by_bucket.HIGH} slots`}
          />
          <div
            className="bg-amber-500 h-full transition-all"
            style={{ width: `${medPct}%` }}
            title={`MEDIUM: ${cal.by_bucket.MEDIUM} slots`}
          />
          <div
            className="bg-rose-500 h-full transition-all"
            style={{ width: `${lowPct}%` }}
            title={`LOW_REVIEW: ${cal.by_bucket.LOW_REVIEW} slots`}
          />
        </div>
      </div>

      {/* Sticky Search & Filter Bar */}
      <div className="sticky top-2 z-20 surface-card rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[230px] max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 vd-dim" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search slot ID, field name, folio, or source..."
            className="w-full rounded-xl vd-input pl-8 pr-3 py-1.5 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Filter className="h-3.5 w-3.5 vd-dim mr-0.5" />
          {filterChips.map((fc) => {
            const active = activeFilter === fc.key;
            return (
              <button
                key={fc.key}
                type="button"
                onClick={() => setActiveFilter(fc.key)}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all border inline-flex items-center gap-1.5",
                  active
                    ? "bg-indigo-600 text-white border-indigo-400/60"
                    : "surface-sub vd-text-2 hover:border-indigo-400/40"
                )}
              >
                <span>{fc.label}</span>
                <span
                  className={cn(
                    "font-num text-[10.5px] rounded px-1",
                    active ? "bg-white/20 text-white" : "bg-black/20 vd-muted"
                  )}
                >
                  {fc.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Extracted Field Records Table */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="surface-sub border-b border-[var(--vd-border)] text-[10.5px] font-mono uppercase tracking-wider vd-muted">
                <th className="py-2.5 px-4">Slot &amp; Field</th>
                <th className="py-2.5 px-3">State</th>
                <th className="py-2.5 px-3 text-right">Normalized Value</th>
                <th className="py-2.5 px-3">Raw Token</th>
                <th className="py-2.5 px-3">Source &amp; Folio</th>
                <th className="py-2.5 px-3">Confidence</th>
                <th className="py-2.5 px-4 text-right">Evidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--vd-border)] text-xs">
              {filteredSlots.map((slot) => {
                const confPct = Math.round(toNumber(slot.empirical_conf, 0) * 100);
                return (
                  <tr
                    key={slot.slot_id}
                    onClick={() => setSelectedSlot(slot)}
                    className={cn(
                      "cursor-pointer transition-colors hover:bg-[var(--vd-surface-hover)]",
                      (slot.state === "CONFLICT" ||
                        slot.state === "NOT_FOUND") &&
                        "bg-rose-500/[0.06]"
                    )}
                  >
                    <td className="py-2.5 px-4 align-middle">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold vd-text">
                          {slot.field_name}
                        </span>
                        {slot.is_critical && (
                          <span className="rounded bg-indigo-500/15 border border-indigo-400/30 px-1.5 py-0 text-[9.5px] font-mono font-semibold text-indigo-300">
                            CRIT
                          </span>
                        )}
                      </div>
                      <p className="text-[10.5px] font-mono vd-muted">
                        {slot.slot_id} · {slot.period}
                      </p>
                      {slot.caveat && (
                        <p className="mt-0.5 text-[11px] text-amber-400 flex items-center gap-1">
                          <AlertCircle className="h-3 w-3 shrink-0" />
                          <span className="truncate max-w-[260px]">
                            {slot.caveat}
                          </span>
                        </p>
                      )}
                    </td>

                    <td className="py-2.5 px-3 align-middle">
                      <SlotStateBadge state={slot.state} />
                    </td>

                    <td className="py-2.5 px-3 align-middle text-right font-num font-semibold vd-text whitespace-nowrap text-[12px]">
                      {slot.decimal_value !== null ? (
                        <span>
                          {slot.decimal_value}{" "}
                          <span className="text-[11px] font-normal vd-muted">
                            {slot.unit}
                          </span>
                        </span>
                      ) : slot.text_value ? (
                        <span className="vd-text-2 font-medium">
                          {slot.text_value}
                        </span>
                      ) : (
                        <span className="vd-dim">{slot.state}</span>
                      )}
                    </td>

                    <td className="py-2.5 px-3 align-middle font-num text-[11.5px] max-w-[180px]">
                      {slot.role_masked ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 border border-amber-400/35 px-1.5 py-0.5 text-[10.5px] font-semibold text-amber-300">
                          <Lock className="h-3 w-3" />
                          {slot.raw_text}
                        </span>
                      ) : (
                        <span className="truncate block vd-text-2">
                          {slot.raw_text || "—"}
                        </span>
                      )}
                    </td>

                    <td className="py-2.5 px-3 align-middle">
                      <div className="flex items-center gap-1.5">
                        <TierBadge tier={slot.source_tier} />
                        <span className="text-[11.5px] vd-text-2 truncate max-w-[165px]">
                          {slot.source_file}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10.5px] font-num vd-muted">
                        {slot.printed_folio !== null && (
                          <span className="rounded surface-sub px-1.5 py-0">
                            Folio {slot.printed_folio}
                          </span>
                        )}
                        {slot.pdf_page !== null && (
                          <span className="rounded bg-indigo-500/15 text-indigo-300 px-1.5 py-0 border border-indigo-400/25">
                            PDF p.{slot.pdf_page}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-2.5 px-3 align-middle min-w-[130px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-num text-[11.5px] font-semibold vd-text">
                          {confPct}%
                        </span>
                        <ConfidenceBucketBadge bucket={slot.confidence_bucket} />
                      </div>
                      <div className="mt-1 h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                        <div
                          className={cn(
                            "h-full rounded-full",
                            slot.confidence_bucket === "HIGH"
                              ? "bg-emerald-500"
                              : slot.confidence_bucket === "MEDIUM"
                                ? "bg-amber-500"
                                : "bg-rose-500"
                          )}
                          style={{ width: `${Math.max(4, confPct)}%` }}
                        />
                      </div>
                    </td>

                    <td className="py-2.5 px-4 align-middle text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedSlot(slot);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-400/35 bg-indigo-500/12 px-2.5 py-1 text-[11px] font-semibold text-indigo-300 hover:bg-indigo-500/22 transition-colors whitespace-nowrap"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Inspect</span>
                      </button>
                    </td>
                  </tr>
                );
              })}

              {filteredSlots.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-xs vd-muted"
                  >
                    No slots match your current filter criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Dark-Studio Evidence Lightbox */}
      <EvidenceCropDrawer
        slot={activeDrawerSlot}
        onClose={() => {
          setSelectedSlot(null);
          onClearExternalInspect?.();
        }}
      />
    </div>
  );
}
