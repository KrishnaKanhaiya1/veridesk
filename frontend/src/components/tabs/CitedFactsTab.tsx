"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FileSearch,
  Filter,
  Lock,
  Maximize2,
  Search,
  ShieldAlert,
  Sparkles,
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

function pickDefaultSlot(slots: ExtractedFieldRecord[], map: Record<string, ExtractedFieldRecord>): ExtractedFieldRecord | null {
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
  const anyCriticalWithCrop = slots.find((s) => s.is_critical && s.bbox_crop_uri);
  if (anyCriticalWithCrop) return anyCriticalWithCrop;
  const anyWithCrop = slots.find((s) => s.bbox_crop_uri);
  if (anyWithCrop) return anyWithCrop;
  return slots[0] ?? null;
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
    if (externalInspectSlotId) {
      onClearExternalInspect?.();
    }
    // Mobile/narrow screen opens slide-over drawer automatically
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
      label: "NIL / N/A",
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
    <div className="space-y-4">
      {/* Compact Confidence Calibration Ribbon */}
      <div className="surface-card rounded-2xl px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 vd-accent shrink-0 stroke-[1.6]" />
            <div>
              <h2 className="text-sm font-semibold vd-text">
                Empirical Confidence Calibration
              </h2>
              <p className="text-xs vd-muted">
                Parser vs. accounting identity agreement — zero LLM self-rated scores.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-num">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--vd-emerald-border)] bg-[var(--vd-emerald-soft)] px-2.5 py-1 font-medium vd-emerald">
              HIGH {cal.by_bucket.HIGH}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--vd-amber-border)] bg-[var(--vd-amber-soft)] px-2.5 py-1 font-medium vd-amber">
              MED {cal.by_bucket.MEDIUM}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--vd-rose-border)] bg-[var(--vd-rose-soft)] px-2.5 py-1 font-medium vd-rose">
              LOW {cal.by_bucket.LOW_REVIEW}
            </span>
          </div>
        </div>

        <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-500/20 overflow-hidden flex">
          <div
            className="bg-emerald-500 h-full transition-all"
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

      {/* Master-Detail Bloomberg/Foundry Split-Pane Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left 7 Cols: Search + Chips + Scrollable Fact Ledger */}
        <div className="lg:col-span-7 surface-card rounded-2xl overflow-hidden flex flex-col">
          {/* Toolbar */}
          <div className="p-3 border-b border-[var(--vd-border)] space-y-2.5">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 vd-dim" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter slot ID, field name, folio, or source..."
                className="w-full rounded-xl vd-input pl-9 pr-3 py-2 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Filter className="h-3.5 w-3.5 vd-dim mr-0.5 shrink-0" />
              {filterChips.map((fc) => {
                const active = activeFilter === fc.key;
                return (
                  <button
                    key={fc.key}
                    type="button"
                    onClick={() => setActiveFilter(fc.key)}
                    className={cn(
                      "rounded-lg px-2.5 py-1 text-xs font-medium transition-colors border inline-flex items-center gap-1.5",
                      active
                        ? "bg-indigo-600 text-white border-indigo-400/60"
                        : "surface-sub vd-muted hover:vd-text hover:border-[var(--vd-border-strong)]"
                    )}
                  >
                    <span>{fc.label}</span>
                    <span
                      className={cn(
                        "font-num text-xs",
                        active ? "text-indigo-100" : "vd-dim"
                      )}
                    >
                      {fc.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrollable Fact Ledger */}
          <div className="overflow-y-auto max-h-[680px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 vd-thead border-b border-[var(--vd-border)] font-medium vd-muted">
                <tr>
                  <th className="py-2.5 px-4">Slot &amp; Field</th>
                  <th className="py-2.5 px-2.5">State</th>
                  <th className="py-2.5 px-2.5 text-right">Normalized</th>
                  <th className="py-2.5 px-3">Source / Folio</th>
                  <th className="py-2.5 px-3 text-right">Conf.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--vd-border-soft)]">
                {filteredSlots.map((slot) => {
                  const isActive = activeSlot?.slot_id === slot.slot_id;
                  const rowConf = Math.round(toNumber(slot.empirical_conf, 0) * 100);
                  return (
                    <tr
                      key={slot.slot_id}
                      data-slot-row={slot.slot_id}
                      onClick={() => handleSelectSlot(slot)}
                      className={cn(
                        "cursor-pointer transition-colors border-l-2",
                        isActive
                          ? "border-l-indigo-400 bg-[var(--vd-accent-soft)]"
                          : slot.state === "CONFLICT" || slot.state === "NOT_FOUND"
                            ? "border-l-rose-500 bg-[var(--vd-rose-soft)] hover:brightness-105"
                            : "border-l-transparent hover:bg-[var(--vd-surface-hover)]"
                      )}
                    >
                      <td className="py-2.5 px-4 align-middle">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold vd-text">
                            {slot.field_name}
                          </span>
                          {slot.is_critical && (
                            <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 shrink-0" title="Critical Slot" />
                          )}
                        </div>
                        <p className="font-mono text-xs vd-muted truncate max-w-[230px]">
                          {slot.slot_id}
                        </p>
                        {slot.caveat && (
                          <p className="mt-0.5 text-xs vd-amber flex items-center gap-1">
                            <AlertCircle className="h-3 w-3 shrink-0" />
                            <span className="truncate max-w-[215px]">{slot.caveat}</span>
                          </p>
                        )}
                      </td>

                      <td className="py-2.5 px-2.5 align-middle">
                        <SlotStateBadge state={slot.state} />
                      </td>

                      <td className="py-2.5 px-2.5 align-middle text-right font-num font-semibold vd-text whitespace-nowrap">
                        {slot.decimal_value !== null ? (
                          <span>
                            {slot.decimal_value}{" "}
                            <span className="font-normal vd-muted">{slot.unit}</span>
                          </span>
                        ) : slot.text_value ? (
                          <span className="vd-text-2 font-medium truncate max-w-[120px] inline-block align-bottom">
                            {slot.text_value}
                          </span>
                        ) : (
                          <span className="vd-dim">{slot.state}</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 align-middle">
                        <div className="flex items-center gap-1.5">
                          <TierBadge tier={slot.source_tier} />
                          <span className="font-num vd-muted whitespace-nowrap">
                            {slot.printed_folio !== null
                              ? `F${slot.printed_folio}`
                              : slot.pdf_page !== null
                                ? `p.${slot.pdf_page}`
                                : slot.period}
                          </span>
                        </div>
                      </td>

                      <td className="py-2.5 px-3 align-middle text-right font-num whitespace-nowrap">
                        <span
                          className={cn(
                            "font-semibold",
                            slot.confidence_bucket === "HIGH"
                              ? "vd-emerald"
                              : slot.confidence_bucket === "MEDIUM"
                                ? "vd-amber"
                                : "vd-rose"
                          )}
                        >
                          {rowConf}%
                        </span>
                      </td>
                    </tr>
                  );
                })}

                {filteredSlots.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-xs vd-muted">
                      No slots match your search or filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right 5 Cols: ALWAYS-OPEN Sticky Live X-Ray Evidence Inspector */}
        <aside
          data-xray-inspector="true"
          className="hidden lg:block lg:col-span-5 lg:sticky lg:top-[72px]"
        >
          {activeSlot ? (
            <div className="surface-card rounded-2xl overflow-hidden">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeSlot.slot_id}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                >
                  {/* Inspector Header */}
                  <div className="px-4 py-3.5 border-b border-[var(--vd-border)] flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <TierBadge tier={activeSlot.source_tier} />
                        <span className="font-mono text-xs vd-accent">
                          {activeSlot.slot_id}
                        </span>
                        <SlotStateBadge state={activeSlot.state} />
                      </div>
                      <h3 className="mt-1.5 text-sm font-semibold vd-text leading-snug">
                        {activeSlot.field_name}
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => setLightboxOpen(true)}
                      title="Open fullscreen lightbox"
                      aria-label="Open fullscreen lightbox"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg surface-sub-interactive vd-muted hover:vd-text shrink-0"
                    >
                      <Maximize2 className="h-4 w-4 stroke-[1.6]" />
                    </button>
                  </div>

                  <div className="p-4 space-y-3.5">
                    {/* Coordinate Chips */}
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-num">
                      <span className="rounded-md surface-sub px-2 py-0.5 vd-text-2 truncate max-w-full">
                        {activeSlot.source_file}
                      </span>
                      {activeSlot.printed_folio !== null && (
                        <span className="rounded-md border border-[var(--vd-accent-border)] bg-[var(--vd-accent-soft)] px-2 py-0.5 font-mono vd-accent">
                          Folio {activeSlot.printed_folio}
                        </span>
                      )}
                      {activeSlot.pdf_page !== null && (
                        <span className="rounded-md surface-sub px-2 py-0.5 font-mono vd-text-2">
                          PDF p.{activeSlot.pdf_page}
                        </span>
                      )}
                      {activeSlot.section && (
                        <span className="rounded-md surface-sub px-2 py-0.5 vd-muted truncate max-w-[200px]">
                          {activeSlot.section}
                        </span>
                      )}
                    </div>

                    {/* Dark-Framed Archival Folio PNG Stage */}
                    <div className="rounded-xl border border-white/[0.1] bg-[#04070E] overflow-hidden">
                      <div className="px-3 py-2 border-b border-white/[0.08] flex items-center justify-between gap-2 bg-white/[0.03]">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-200">
                          <Eye className="h-3.5 w-3.5 text-indigo-400" />
                          Archival Folio Crop
                        </span>
                        <div className="inline-flex items-center gap-0.5 rounded-lg bg-black/45 border border-white/[0.1] p-0.5">
                          <ZoomIn className="h-3.5 w-3.5 text-slate-400 mx-1" />
                          {([1, 1.5, 2] as const).map((z) => (
                            <button
                              key={z}
                              type="button"
                              onClick={() => setZoom(z)}
                              className={cn(
                                "rounded px-1.5 py-0.5 text-xs font-num font-medium transition-colors",
                                zoom === z
                                  ? "bg-indigo-600 text-white"
                                  : "text-slate-400 hover:text-white"
                              )}
                            >
                              {z}x
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="p-3 overflow-auto max-h-[290px]">
                        {activeSlot.source_tier === "T4" || activeSlot.role_masked ? (
                          <div className="rounded-lg border border-rose-400/30 bg-rose-500/10 p-5 text-center space-y-1.5">
                            <Lock className="mx-auto h-6 w-6 text-rose-400" />
                            <p className="text-xs font-semibold text-rose-200">
                              T4 Restricted Source · EgressGuard Locked
                            </p>
                            <p className="text-xs text-rose-100/80">
                              Internal CME / Policy renders stay exclusively on-box.
                            </p>
                          </div>
                        ) : imgSrc && !imgError ? (
                          <div className="overflow-auto rounded-lg border border-white/[0.12] bg-[#0B1120]">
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
                              className="block h-auto transition-all duration-200"
                            />
                          </div>
                        ) : (
                          <div className="rounded-lg border border-white/[0.08] bg-white/[0.03] p-5 text-center space-y-1.5">
                            <ShieldAlert className="mx-auto h-6 w-6 text-slate-400" />
                            <p className="text-xs text-slate-300">
                              {imgError
                                ? "Crop failed to load from backend"
                                : "No raster crop URI attached to this slot"}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Raw Extracted vs Normalized 28-Digit Decimal */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded-xl surface-sub p-3">
                        <p className="text-xs vd-muted">Raw Extracted</p>
                        <p
                          className={cn(
                            "mt-1 text-xs font-num font-semibold break-words",
                            activeSlot.role_masked ? "vd-amber" : "vd-text"
                          )}
                        >
                          {activeSlot.raw_text || "—"}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[var(--vd-accent-border)] bg-[var(--vd-accent-soft)] p-3">
                        <p className="text-xs vd-accent">Normalized Decimal</p>
                        <p className="mt-1 text-xs font-num font-bold vd-text break-words">
                          {activeSlot.decimal_value !== null
                            ? activeSlot.unit === "₹ Cr"
                              ? `₹${activeSlot.decimal_value} Cr`
                              : activeSlot.unit === "₹" || activeSlot.unit === "₹/share"
                                ? `₹${activeSlot.decimal_value}`
                                : `${activeSlot.decimal_value} ${activeSlot.unit !== "Text" ? activeSlot.unit : ""}`
                            : activeSlot.text_value || activeSlot.state}
                        </p>
                      </div>
                    </div>

                    {/* Empirical Verification Chips */}
                    <div className="rounded-xl surface-sub p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium vd-text-2">
                          Empirical Calibration
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-num font-bold vd-text">
                            {confPct}%
                          </span>
                          <ConfidenceBucketBadge bucket={activeSlot.confidence_bucket} />
                        </div>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-500/20 overflow-hidden">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all",
                            activeSlot.confidence_bucket === "HIGH"
                              ? "bg-emerald-500"
                              : activeSlot.confidence_bucket === "MEDIUM"
                                ? "bg-amber-500"
                                : "bg-rose-500"
                          )}
                          style={{ width: `${Math.max(4, confPct)}%` }}
                        />
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-xs">
                        <span className="inline-flex items-center gap-1 rounded-md surface-inset px-2 py-0.5 vd-text-2">
                          <CheckCircle2 className="h-3.5 w-3.5 vd-emerald" />
                          {activeSlot.validation_status}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md surface-inset px-2 py-0.5 vd-text-2">
                          <FileSearch className="h-3.5 w-3.5 vd-accent" />
                          {activeSlot.period}
                        </span>
                      </div>
                    </div>

                    {activeSlot.caveat && (
                      <div className="rounded-xl border border-[var(--vd-amber-border)] bg-[var(--vd-amber-soft)] p-3 flex items-start gap-2 text-xs vd-text-2">
                        <AlertCircle className="h-4 w-4 vd-amber shrink-0 mt-0.5" />
                        <span>{activeSlot.caveat}</span>
                      </div>
                    )}
                  </div>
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
