"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileSearch,
  Lock,
  ShieldAlert,
  X,
  ZoomIn,
} from "lucide-react";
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
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-950/45 backdrop-blur-xs"
          />

          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            className="relative z-10 flex h-full w-full max-w-3xl flex-col bg-white shadow-2xl border-l border-slate-200"
          >
            {/* Header */}
            <div className="hero-grid-bg text-white px-5 py-4 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <TierBadge tier={slot.source_tier} />
                  <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-mono text-indigo-100">
                    {slot.slot_id}
                  </span>
                  {slot.is_critical && (
                    <span className="rounded bg-rose-500/30 border border-rose-400/50 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-rose-100">
                      CRITICAL SLOT
                    </span>
                  )}
                </div>
                <h3 className="mt-1.5 text-base font-bold text-white truncate">
                  {slot.field_name}
                </h3>
                <p className="mt-0.5 text-xs text-slate-300 font-mono truncate">
                  {slot.source_file}
                  {slot.printed_folio !== null
                    ? ` · Folio ${slot.printed_folio}`
                    : ""}
                  {slot.pdf_page !== null ? ` · PDF p.${slot.pdf_page}` : ""}
                  {slot.section ? ` · ${slot.section}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
                aria-label="Close evidence drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-[#F8FAFC]">
              {/* Value Comparison Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                    Slot State &amp; Validation
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <SlotStateBadge state={slot.state} />
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono text-slate-700 border border-slate-200">
                      {slot.validation_status}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                    Raw Source Token
                  </p>
                  <p
                    className={cn(
                      "mt-1.5 text-sm font-num font-semibold break-words",
                      slot.role_masked ? "text-amber-700" : "text-slate-900"
                    )}
                  >
                    {slot.raw_text || "—"}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                    Normalized Decimal / Value
                  </p>
                  <p className="mt-1.5 text-sm font-num font-bold text-[#1D4ED8] break-words">
                    {slot.decimal_value !== null
                      ? `${slot.decimal_value} ${slot.unit !== "Text" ? slot.unit : ""}`
                      : slot.text_value || slot.state}
                  </p>
                </div>
              </div>

              {/* Empirical Confidence & Cross-Method Agreement Chips */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-800">
                      Empirical Confidence Calibration
                    </span>
                    <ConfidenceBucketBadge bucket={slot.confidence_bucket} />
                  </div>
                  <span className="font-num text-xs font-bold text-slate-900">
                    {confPct}% ({slot.empirical_conf})
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all",
                      slot.confidence_bucket === "HIGH"
                        ? "bg-emerald-600"
                        : slot.confidence_bucket === "MEDIUM"
                          ? "bg-amber-500"
                          : "bg-rose-600"
                    )}
                    style={{ width: `${Math.min(100, Math.max(4, confPct))}%` }}
                  />
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-50 border border-slate-200 px-2 py-0.5 text-[10px] font-mono text-slate-700">
                    <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                    Period: {slot.period}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-50 border border-slate-200 px-2 py-0.5 text-[10px] font-mono text-slate-700">
                    <FileSearch className="h-3 w-3 text-blue-600" />
                    Cross-Method: Digital Parser vs Accounting Identity
                  </span>
                  {slot.retrieval_ts && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-mono text-amber-800">
                      T5 Snapshot TS: {slot.retrieval_ts}
                    </span>
                  )}
                </div>
              </div>

              {slot.caveat && (
                <div className="rounded-xl border border-amber-200 bg-[#FFFBEB] p-3.5 flex items-start gap-2.5 text-xs text-amber-900">
                  <AlertTriangle className="h-4 w-4 text-[#B45309] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Governance / Domain Caveat</p>
                    <p className="mt-0.5 text-amber-800">{slot.caveat}</p>
                  </div>
                </div>
              )}

              {/* Evidence Crop Inspector */}
              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                    <Eye className="h-4 w-4 text-[#1D4ED8]" />
                    <span>Rendered Bounding-Box Evidence Crop</span>
                  </div>

                  {/* 1x / 1.5x / 2x Zoom Controls */}
                  <div className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 p-0.5">
                    <ZoomIn className="h-3.5 w-3.5 text-slate-400 ml-1.5 mr-0.5" />
                    {([1, 1.5, 2] as const).map((z) => (
                      <button
                        key={z}
                        type="button"
                        onClick={() => setZoom(z)}
                        className={cn(
                          "rounded-md px-2 py-0.5 text-[11px] font-num font-semibold transition-colors",
                          zoom === z
                            ? "bg-[#0F1429] text-white"
                            : "text-slate-600 hover:bg-slate-100"
                        )}
                      >
                        {z}x
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-4 bg-slate-900/5 overflow-auto max-h-[460px]">
                  {slot.source_tier === "T4" || slot.role_masked ? (
                    <div className="rounded-xl border border-rose-200 bg-[#FFF1F2] p-6 text-center space-y-2">
                      <Lock className="mx-auto h-7 w-7 text-[#BE123C]" />
                      <p className="text-xs font-bold text-rose-900">
                        T4 Internal Source — Protected by EgressGuard
                      </p>
                      <p className="text-[11px] text-rose-800 max-w-md mx-auto">
                        Visual renders of local bank policy / CME slides are restricted on-box and never exported to public static crop endpoints.
                      </p>
                    </div>
                  ) : imgSrc && !imgError ? (
                    <div className="overflow-auto rounded-lg border border-slate-200 bg-white shadow-inner">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imgSrc}
                        alt={`Evidence crop for ${slot.slot_id}`}
                        onError={() => setFailedUri(imgSrc)}
                        style={{
                          width: `${zoom * 100}%`,
                          maxWidth: "none",
                        }}
                        className="block h-auto transition-all duration-200"
                      />
                    </div>
                  ) : (
                    <div className="rounded-xl border border-slate-200 bg-white p-6 text-center space-y-2">
                      <ShieldAlert className="mx-auto h-7 w-7 text-slate-400" />
                      <p className="text-xs font-semibold text-slate-700">
                        {imgError
                          ? "Crop image failed to load from backend"
                          : "No raster crop URI attached to this slot"}
                      </p>
                      {imgSrc && (
                        <p className="text-[10px] font-mono text-slate-400 break-all">
                          {imgSrc}
                        </p>
                      )}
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
