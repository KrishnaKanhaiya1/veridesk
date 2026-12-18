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

  const slotsList = useMemo(
    () => Object.values(deal.slots),
    [deal.slots]
  );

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
      label: "CRITICAL",
      count: slotsList.filter((s) => s.is_critical).length,
    },
    {
      key: "NEEDS_REVIEW",
      label: "CONFLICT / NEEDS_REVIEW",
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
      label: "NIL / NOT_APPLICABLE",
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
      <div className="surface-card rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#1D4ED8]" />
              Empirical Confidence Calibration Strip
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Derived from digital parser vs. accounting identity agreement — never LLM self-rated confidence.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-num">
            <span className="rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1 font-semibold text-[#047857]">
              HIGH (&ge;0.90): {cal.by_bucket.HIGH}
            </span>
            <span className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 font-semibold text-[#B45309]">
              MEDIUM (0.70–0.89): {cal.by_bucket.MEDIUM}
            </span>
            <span className="rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-1 font-semibold text-[#BE123C]">
              LOW_REVIEW (&lt;0.70): {cal.by_bucket.LOW_REVIEW}
            </span>
          </div>
        </div>

        {/* Stacked Distribution Bar */}
        <div className="mt-3 h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
          <div
            className="bg-emerald-600 h-full transition-all"
            style={{ width: `${highPct}%` }}
            title={`HIGH: ${cal.by_bucket.HIGH} slots`}
          />
          <div
            className="bg-amber-500 h-full transition-all"
            style={{ width: `${medPct}%` }}
            title={`MEDIUM: ${cal.by_bucket.MEDIUM} slots`}
          />
          <div
            className="bg-rose-600 h-full transition-all"
            style={{ width: `${lowPct}%` }}
            title={`LOW_REVIEW: ${cal.by_bucket.LOW_REVIEW} slots`}
          />
        </div>
      </div>

      {/* Sticky Search & Filter Bar */}
      <div className="sticky top-2 z-20 surface-card rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 backdrop-blur-md bg-white/95">
        <div className="relative flex-1 min-w-[230px] max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search slot ID, field name, folio, or source..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-800 outline-none focus:border-[#312E81] focus:bg-white transition-colors"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Filter className="h-3.5 w-3.5 text-slate-400 mr-1" />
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
                    ? "bg-[#0F1429] text-white border-[#0F1429]"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                )}
              >
                <span>{fc.label}</span>
                <span
                  className={cn(
                    "font-num text-[10px] rounded px-1",
                    active ? "bg-white/20 text-white" : "bg-slate-200/70 text-slate-600"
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
      <div className="surface-card rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-4">Slot &amp; Field</th>
                <th className="py-2.5 px-3">State</th>
                <th className="py-2.5 px-3 text-right">Normalized Value</th>
                <th className="py-2.5 px-3">Raw Token</th>
                <th className="py-2.5 px-3">Source &amp; Folio</th>
                <th className="py-2.5 px-3">Empirical Conf</th>
                <th className="py-2.5 px-4 text-right">Evidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredSlots.map((slot) => {
                const confNum = toNumber(slot.empirical_conf, 0);
                const confPct = Math.round(confNum * 100);
                return (
                  <tr
                    key={slot.slot_id}
                    onClick={() => setSelectedSlot(slot)}
                    className={cn(
                      "cursor-pointer transition-colors hover:bg-[#EFF6FF]/50",
                      (slot.state === "CONFLICT" ||
                        slot.state === "NOT_FOUND") &&
                        "bg-rose-50/35"
                    )}
                  >
                    <td className="py-3 px-4 align-middle">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-slate-900">
                          {slot.field_name}
                        </span>
                        {slot.is_critical && (
                          <span className="rounded bg-slate-900 px-1 py-0.2 text-[9px] font-mono font-semibold text-white">
                            CRIT
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] font-mono text-slate-500">
                        {slot.slot_id} · {slot.period}
                      </p>
                      {slot.caveat && (
                        <p className="mt-0.5 text-[10px] text-amber-700 flex items-center gap-1">
                          <AlertCircle className="h-3 w-3 shrink-0" />
                          <span className="truncate max-w-[260px]">
                            {slot.caveat}
                          </span>
                        </p>
                      )}
                    </td>

                    <td className="py-3 px-3 align-middle">
                      <SlotStateBadge state={slot.state} />
                    </td>

                    <td className="py-3 px-3 align-middle text-right font-num font-semibold text-slate-900 whitespace-nowrap">
                      {slot.decimal_value !== null ? (
                        <span>
                          {slot.decimal_value}{" "}
                          <span className="text-[10px] font-normal text-slate-500">
                            {slot.unit}
                          </span>
                        </span>
                      ) : slot.text_value ? (
                        <span className="text-slate-700 font-sans text-xs font-medium">
                          {slot.text_value}
                        </span>
                      ) : (
                        <span className="text-slate-400">{slot.state}</span>
                      )}
                    </td>

                    <td className="py-3 px-3 align-middle font-num text-[11px] max-w-[180px]">
                      {slot.role_masked ? (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          <Lock className="h-3 w-3" />
                          {slot.raw_text}
                        </span>
                      ) : (
                        <span className="truncate block text-slate-600">
                          {slot.raw_text || "—"}
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-3 align-middle">
                      <div className="flex items-center gap-1.5">
                        <TierBadge tier={slot.source_tier} />
                        <span className="text-[11px] text-slate-700 truncate max-w-[165px]">
                          {slot.source_file}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] font-num text-slate-500">
                        {slot.printed_folio !== null && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.2 border border-slate-200">
                            Folio {slot.printed_folio}
                          </span>
                        )}
                        {slot.pdf_page !== null && (
                          <span className="rounded bg-blue-50 text-[#1D4ED8] px-1.5 py-0.2 border border-blue-200">
                            PDF p.{slot.pdf_page}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-3 align-middle min-w-[130px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-num text-[11px] font-semibold text-slate-800">
                          {confPct}%
                        </span>
                        <ConfidenceBucketBadge bucket={slot.confidence_bucket} />
                      </div>
                      <div className="mt-1 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={cn(
                            "h-full rounded-full",
                            slot.confidence_bucket === "HIGH"
                              ? "bg-emerald-600"
                              : slot.confidence_bucket === "MEDIUM"
                                ? "bg-amber-500"
                                : "bg-rose-600"
                          )}
                          style={{ width: `${Math.max(4, confPct)}%` }}
                        />
                      </div>
                    </td>

                    <td className="py-3 px-4 align-middle text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedSlot(slot);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1D4ED8] hover:border-blue-300 hover:bg-[#EFF6FF] transition-colors"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Inspect Crop</span>
                      </button>
                    </td>
                  </tr>
                );
              })}

              {filteredSlots.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-xs text-slate-500"
                  >
                    No slots match your current filter criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Slide-Over Visual Evidence Verifier */}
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
