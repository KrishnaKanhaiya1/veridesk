"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Lock,
  Maximize2,
  Search,
  ShieldAlert,
  ZoomIn,
} from "lucide-react";
import {
  ConfidenceBucketBadge,
  SlotStateBadge,
  TierBadge,
} from "@/components/common/StatusBadges";
import { EvidenceCropDrawer } from "@/components/drawers/EvidenceCropDrawer";
import { cropImageUrl } from "@/lib/api";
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

function pickDefaultSlot(
  slots: ExtractedFieldRecord[],
  map: Record<string, ExtractedFieldRecord>
): ExtractedFieldRecord | null {
  const preferredIds = [
    "fy26_pat_cr",
    "q1_fy27_pat_cr",
    "upper_price_band",
    "ofs_shares",
    "fy26_revenue_cr",
  ];
  for (const id of preferredIds) {
    if (map[id]?.bbox_crop_uri) return map[id];
  }
  return (
    slots.find((s) => s.is_critical && s.bbox_crop_uri) ||
    slots.find((s) => s.bbox_crop_uri) ||
    slots[0] ||
    null
  );
}

export function CitedFactsTab({
  deal,
  externalInspectSlotId,
  onClearExternalInspect,
}: CitedFactsTabProps) {
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterKey>("ALL");
  const [selectedSlotState, setSelectedSlotState] = useState<{
    dealId: string;
    slotId: string;
  } | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [zoomState, setZoomState] = useState<{ slotId: string; z: 1 | 1.5 | 2 }>({
    slotId: "",
    z: 1,
  });
  const [failedUri, setFailedUri] = useState<string | null>(null);

  const slotsList = useMemo(() => Object.values(deal.slots), [deal.slots]);

  const activeSlot = useMemo(() => {
    if (externalInspectSlotId && deal.slots[externalInspectSlotId]) {
      return deal.slots[externalInspectSlotId];
    }
    if (
      selectedSlotState?.dealId === deal.deal_id &&
      deal.slots[selectedSlotState.slotId]
    ) {
      return deal.slots[selectedSlotState.slotId];
    }
    return pickDefaultSlot(slotsList, deal.slots);
  }, [deal.deal_id, deal.slots, externalInspectSlotId, selectedSlotState, slotsList]);

  const handleSelectSlot = (slot: ExtractedFieldRecord) => {
    setSelectedSlotState({ dealId: deal.deal_id, slotId: slot.slot_id });
    if (externalInspectSlotId) onClearExternalInspect?.();
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setLightboxOpen(true);
    }
  };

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
    { key: "ALL", label: "All", count: slotsList.length },
    {
      key: "CRITICAL",
      label: "Critical",
      count: slotsList.filter((s) => s.is_critical).length,
    },
    {
      key: "NEEDS_REVIEW",
      label: "Review",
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
      label: "Nil / N/A",
      count: slotsList.filter(
        (s) => s.state === "NIL" || s.state === "NOT_APPLICABLE"
      ).length,
    },
    {
      key: "T1",
      label: "T1",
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

  const imgSrc = cropImageUrl(activeSlot?.bbox_crop_uri);
  const imgError = Boolean(imgSrc && failedUri === imgSrc);
  const zoom =
    activeSlot && zoomState.slotId === activeSlot.slot_id ? zoomState.z : 1;
  const setZoom = (z: 1 | 1.5 | 2) => {
    if (activeSlot) setZoomState({ slotId: activeSlot.slot_id, z });
  };
  const confPct = activeSlot
    ? Math.round(toNumber(activeSlot.empirical_conf, 0) * 100)
    : 0;

  return (
    <div className="border-y desk-border desk-surface rounded-md overflow-hidden">
      {/* ONE unified split-pane container (zero floating nested boxes) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x divide-[var(--vd-hairline)]">
        {/* Left 7 Cols: Calibration bar + Search + Hairline Fact Ledger */}
        <div className="lg:col-span-7 flex flex-col min-w-0">
          {/* Slim inline confidence calibration strip */}
          <div className="px-5 py-4 border-b desk-border space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium ink">Empirical confidence</span>
              <div className="flex items-center gap-4 font-num">
                <span className="tone-sage">High {cal.by_bucket.HIGH}</span>
                <span className="tone-ochre">Medium {cal.by_bucket.MEDIUM}</span>
                <span className="tone-vermilion">
                  Needs review {cal.by_bucket.LOW_REVIEW}
                </span>
              </div>
            </div>
            <div className="h-1 w-full bg-[var(--vd-hairline)] flex overflow-hidden">
              <div
                className="h-full bg-[var(--vd-sage)]"
                style={{ width: `${highPct}%` }}
              />
              <div
                className="h-full bg-[var(--vd-ochre)]"
                style={{ width: `${medPct}%` }}
              />
              <div
                className="h-full bg-[var(--vd-vermilion)]"
                style={{ width: `${lowPct}%` }}
              />
            </div>
          </div>

          {/* Search & filter bar */}
          <div className="px-5 py-3 border-b desk-border space-y-2.5">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 ink-muted stroke-[1.5]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter slots, folio numbers, or source files…"
                className="w-full rounded-md desk-input pl-8 pr-3 py-1.5 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs">
              {filterChips.map((fc) => {
                const active = activeFilter === fc.key;
                return (
                  <button
                    key={fc.key}
                    type="button"
                    onClick={() => setActiveFilter(fc.key)}
                    className={cn(
                      "inline-flex items-center gap-1.5 pb-0.5 transition-colors duration-150",
                      active
                        ? "tone-brass font-medium border-b border-[var(--vd-brass)]"
                        : "ink-muted hover:ink"
                    )}
                  >
                    <span>{fc.label}</span>
                    <span className="font-num ink-muted">{fc.count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hairline Ledger Rows */}
          <div className="overflow-y-auto max-h-[640px] divide-y divide-[var(--vd-hairline)]">
            {filteredSlots.map((slot) => {
              const isActive = activeSlot?.slot_id === slot.slot_id;
              const rowConf = Math.round(toNumber(slot.empirical_conf, 0) * 100);
              return (
                <button
                  key={slot.slot_id}
                  type="button"
                  data-slot-row={slot.slot_id}
                  onClick={() => handleSelectSlot(slot)}
                  className={cn(
                    "w-full px-5 py-3.5 text-left flex items-center justify-between gap-4 row-hover",
                    isActive && "bg-[var(--vd-surface-hover)]",
                    (slot.state === "CONFLICT" || slot.state === "NOT_FOUND") &&
                      !isActive &&
                      "bg-[var(--vd-vermilion-soft)]"
                  )}
                >
                  <div className="min-w-0 flex-1 flex items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mt-1.5 h-1.5 w-1.5 rounded-full shrink-0",
                        isActive
                          ? "bg-[var(--vd-brass)]"
                          : slot.is_critical
                            ? "bg-[var(--vd-ink-muted)]"
                            : "bg-transparent"
                      )}
                    />
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium ink truncate">
                        {slot.field_name}
                      </p>
                      <p className="mt-0.5 text-xs ink-muted font-mono truncate">
                        {slot.slot_id}
                        {slot.printed_folio !== null
                          ? ` · Folio ${slot.printed_folio}`
                          : slot.pdf_page !== null
                            ? ` · p.${slot.pdf_page}`
                            : ""}
                      </p>
                      {slot.caveat && (
                        <p className="mt-1 text-xs tone-ochre truncate max-w-[340px]">
                          {slot.caveat}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0 text-xs">
                    <div className="hidden sm:block">
                      <SlotStateBadge state={slot.state} />
                    </div>
                    <div className="text-right font-num min-w-[100px]">
                      <p className="font-medium ink whitespace-nowrap">
                        {slot.decimal_value !== null
                          ? slot.decimal_value
                          : slot.text_value
                            ? slot.text_value.slice(0, 18)
                            : slot.state}
                      </p>
                      <p className="ink-muted">
                        <TierBadge tier={slot.source_tier} /> · {rowConf}%
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}

            {filteredSlots.length === 0 && (
              <div className="py-12 text-center text-xs ink-muted">
                No slots match your current filter.
              </div>
            )}
          </div>
        </div>

        {/* Right 5 Cols: Always-Open Sticky X-Ray Inspector */}
        <aside
          data-xray-inspector="true"
          className="hidden lg:block lg:col-span-5"
        >
          {activeSlot ? (
            <div className="sticky top-[56px] p-6 space-y-5">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeSlot.slot_id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-5"
                >
                  {/* Header */}
                  <div className="flex items-start justify-between gap-3 border-b desk-border pb-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5 text-xs">
                        <TierBadge tier={activeSlot.source_tier} />
                        <span className="font-mono ink-muted">
                          {activeSlot.slot_id}
                        </span>
                        <SlotStateBadge state={activeSlot.state} />
                      </div>
                      <h3 className="mt-1.5 text-base font-medium ink leading-snug">
                        {activeSlot.field_name}
                      </h3>
                      <p className="mt-1 text-xs font-mono ink-muted truncate">
                        {activeSlot.source_file}
                        {activeSlot.printed_folio !== null
                          ? ` · Folio ${activeSlot.printed_folio}`
                          : ""}
                        {activeSlot.pdf_page !== null
                          ? ` · PDF p.${activeSlot.pdf_page}`
                          : ""}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setLightboxOpen(true)}
                      title="Expand crop viewer"
                      aria-label="Open fullscreen lightbox"
                      className="p-1.5 ink-muted hover:ink transition-colors shrink-0"
                    >
                      <Maximize2 className="h-4 w-4 stroke-[1.5]" />
                    </button>
                  </div>

                  {/* Archival Folio PNG Stage */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="ink-2 font-medium">Archival folio crop</span>
                      <div className="inline-flex items-center gap-1">
                        <ZoomIn className="h-3.5 w-3.5 ink-muted mr-1 stroke-[1.5]" />
                        {([1, 1.5, 2] as const).map((z) => (
                          <button
                            key={z}
                            type="button"
                            onClick={() => setZoom(z)}
                            className={cn(
                              "px-2 py-0.5 font-num font-medium rounded-sm transition-colors duration-150",
                              zoom === z
                                ? "bg-[var(--vd-surface-hover)] tone-brass"
                                : "ink-muted hover:ink"
                            )}
                          >
                            {z}x
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="overflow-auto max-h-[300px] rounded-md border desk-border bg-[#07080A] p-2.5">
                      {activeSlot.source_tier === "T4" || activeSlot.role_masked ? (
                        <div className="py-10 text-center space-y-1.5">
                          <Lock className="mx-auto h-5 w-5 tone-vermilion stroke-[1.5]" />
                          <p className="text-xs font-medium tone-vermilion">
                            Internal source locked by EgressGuard
                          </p>
                          <p className="text-xs ink-muted">
                            Policy and CME slide renders stay on-box.
                          </p>
                        </div>
                      ) : imgSrc && !imgError ? (
                        <div className="overflow-auto">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            data-xray-crop-img="true"
                            src={imgSrc}
                            alt={`Archival crop for ${activeSlot.slot_id}`}
                            onError={() => setFailedUri(imgSrc)}
                            style={{
                              width: `${zoom * 100}%`,
                              maxWidth: "none",
                            }}
                            className="block h-auto"
                          />
                        </div>
                      ) : (
                        <div className="py-10 text-center space-y-1.5">
                          <ShieldAlert className="mx-auto h-5 w-5 ink-muted stroke-[1.5]" />
                          <p className="text-xs ink-2">
                            {imgError
                              ? "Crop failed to load from backend."
                              : "No raster crop attached to this slot."}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Raw extracted -> 28-digit Decimal hairline readout */}
                  <div className="divide-y divide-[var(--vd-hairline)] border-y desk-border text-xs">
                    <div className="py-3 flex items-baseline justify-between gap-4">
                      <span className="ink-muted shrink-0">Raw extracted</span>
                      <span
                        className={cn(
                          "font-num font-medium text-right break-words",
                          activeSlot.role_masked ? "tone-ochre" : "ink"
                        )}
                      >
                        {activeSlot.raw_text || "—"}
                      </span>
                    </div>

                    <div className="py-3 flex items-baseline justify-between gap-4">
                      <span className="ink-muted shrink-0">28-digit decimal</span>
                      <span className="font-num font-semibold tone-brass text-right break-words">
                        {activeSlot.decimal_value !== null
                          ? activeSlot.unit === "₹ Cr"
                            ? `₹${activeSlot.decimal_value} Cr`
                            : activeSlot.unit === "₹" || activeSlot.unit === "₹/share"
                              ? `₹${activeSlot.decimal_value}`
                              : `${activeSlot.decimal_value} ${activeSlot.unit !== "Text" ? activeSlot.unit : ""}`
                          : activeSlot.text_value || activeSlot.state}
                      </span>
                    </div>

                    <div className="py-3 flex items-baseline justify-between gap-4">
                      <span className="ink-muted shrink-0">Calibration</span>
                      <span className="inline-flex items-center gap-2 font-num ink">
                        <span>{confPct}%</span>
                        <ConfidenceBucketBadge bucket={activeSlot.confidence_bucket} />
                      </span>
                    </div>

                    <div className="py-3 flex items-baseline justify-between gap-4">
                      <span className="ink-muted shrink-0">Period &amp; status</span>
                      <span className="ink-2 text-right">
                        {activeSlot.period} · {activeSlot.validation_status}
                      </span>
                    </div>
                  </div>

                  {activeSlot.caveat && (
                    <p className="text-xs tone-ochre leading-relaxed">
                      Note: {activeSlot.caveat}
                    </p>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          ) : null}
        </aside>
      </div>

      {/* Fullscreen Lightbox / Mobile Slide-Over */}
      <EvidenceCropDrawer
        slot={lightboxOpen ? activeSlot : null}
        onClose={() => {
          setLightboxOpen(false);
          onClearExternalInspect?.();
        }}
      />
    </div>
  );
}
