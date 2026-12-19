"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Lock, ShieldAlert, X, ZoomIn } from "lucide-react";
import {
  ConfidenceBucketBadge,
  SlotStateBadge,
  TierBadge,
} from "@/components/common/StatusBadges";
import { cropImageUrl } from "@/lib/api";
import { cn, toNumber } from "@/lib/utils";
import { ExtractedFieldRecord } from "@/types/veridesk";

interface EvidenceCropDrawerProps {
  slot: ExtractedFieldRecord | null;
  onClose: () => void;
}

export function EvidenceCropDrawer({ slot, onClose }: EvidenceCropDrawerProps) {
  const [zoomState, setZoomState] = useState<{ slotId: string; z: 1 | 1.5 | 2 }>({
    slotId: "",
    z: 1,
  });
  const [failedUri, setFailedUri] = useState<string | null>(null);

  const imgSrc = cropImageUrl(slot?.bbox_crop_uri);
  const zoom = slot && zoomState.slotId === slot.slot_id ? zoomState.z : 1;
  const imgError = Boolean(imgSrc && failedUri === imgSrc);
  const setZoom = (z: 1 | 1.5 | 2) => {
    if (slot) setZoomState({ slotId: slot.slot_id, z });
  };
  const confPct = slot ? Math.round(toNumber(slot.empirical_conf, 0) * 100) : 0;

  return (
    <AnimatePresence>
      {slot && (
        <div className="fixed inset-0 z-[75] flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/70 backdrop-blur-xs"
          />

          <motion.aside
            data-evidence-drawer="true"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex h-full w-full max-w-4xl flex-col desk-surface ink border-l desk-border-strong"
            style={{ boxShadow: "var(--vd-shadow-float)" }}
          >
            <div className="border-b desk-border px-6 py-4 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  <TierBadge tier={slot.source_tier} />
                  <span className="font-mono ink-muted">{slot.slot_id}</span>
                  <SlotStateBadge state={slot.state} />
                </div>
                <h3 className="mt-1.5 text-lg font-medium ink truncate">
                  {slot.field_name}
                </h3>
                <p className="mt-0.5 text-xs ink-2 font-num truncate">
                  {slot.source_file}
                  {slot.printed_folio !== null ? ` · Folio ${slot.printed_folio}` : ""}
                  {slot.pdf_page !== null ? ` · PDF p.${slot.pdf_page}` : ""}
                  {slot.section ? ` · ${slot.section}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 ink-muted hover:ink transition-colors"
                aria-label="Close evidence lightbox"
              >
                <X className="h-4 w-4 stroke-[1.5]" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 sm:divide-x divide-[var(--vd-hairline)] gap-4 sm:gap-0 border-b desk-border pb-5">
                <div className="sm:pr-5">
                  <p className="text-xs ink-muted">Raw source token</p>
                  <p
                    className={cn(
                      "mt-1 text-sm font-num font-medium break-words",
                      slot.role_masked ? "tone-ochre" : "ink"
                    )}
                  >
                    {slot.raw_text || "—"}
                  </p>
                </div>

                <div className="sm:px-5">
                  <p className="text-xs ink-muted">Normalized 28-digit decimal</p>
                  <p className="mt-1 text-sm font-num font-semibold tone-brass break-words">
                    {slot.decimal_value !== null
                      ? slot.unit === "₹ Cr"
                        ? `₹${slot.decimal_value} Cr`
                        : slot.unit === "₹" || slot.unit === "₹/share"
                          ? `₹${slot.decimal_value}`
                          : `${slot.decimal_value} ${slot.unit !== "Text" ? slot.unit : ""}`
                      : slot.text_value || slot.state}
                  </p>
                </div>

                <div className="sm:pl-5">
                  <p className="text-xs ink-muted">Empirical calibration</p>
                  <div className="mt-1 flex items-center gap-2 text-sm font-num font-medium ink">
                    <span>{confPct}%</span>
                    <ConfidenceBucketBadge bucket={slot.confidence_bucket} />
                  </div>
                </div>
              </div>

              {slot.caveat && (
                <p className="text-xs tone-ochre leading-relaxed border-b desk-border pb-4">
                  Note: {slot.caveat}
                </p>
              )}

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium ink-2">
                    Archival folio bounding-box crop
                  </span>
                  <div className="inline-flex items-center gap-1 text-xs">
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

                <div className="overflow-auto max-h-[540px] rounded-md border desk-border bg-[#07080A] p-3">
                  {slot.source_tier === "T4" || slot.role_masked ? (
                    <div className="py-12 text-center space-y-2">
                      <Lock className="mx-auto h-6 w-6 tone-vermilion stroke-[1.5]" />
                      <p className="text-xs font-medium tone-vermilion">
                        Internal bank source protected by EgressGuard
                      </p>
                      <p className="text-xs ink-muted max-w-md mx-auto">
                        Visual renders of internal policy and CME slides remain exclusively on-box.
                      </p>
                    </div>
                  ) : imgSrc && !imgError ? (
                    <div className="overflow-auto">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imgSrc}
                        alt={`Evidence crop for ${slot.slot_id}`}
                        onError={() => setFailedUri(imgSrc)}
                        style={{
                          width: `${zoom * 100}%`,
                          maxWidth: "none",
                        }}
                        className="block h-auto"
                      />
                    </div>
                  ) : (
                    <div className="py-12 text-center space-y-2">
                      <ShieldAlert className="mx-auto h-6 w-6 ink-muted stroke-[1.5]" />
                      <p className="text-xs ink-2">
                        {imgError
                          ? "Crop image could not be loaded from backend."
                          : "No raster crop attached to this slot."}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
