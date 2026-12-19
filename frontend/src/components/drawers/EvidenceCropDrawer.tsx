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
            className="absolute inset-0 bg-black/70 backdrop-blur-xs"
          />

          <motion.aside
            data-evidence-drawer="true"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            className="relative z-10 flex h-full w-full max-w-3xl flex-col bg-[#080D1A] text-slate-100 shadow-[0_0_60px_rgba(0,0,0,0.85)] border-l border-white/[0.12]"
          >
            {/* Dark-Studio Header */}
            <div className="border-b border-white/[0.08] bg-gradient-to-r from-[#0B1120] to-[#111936] px-5 py-4 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <TierBadge tier={slot.source_tier} />
                  <span className="rounded-md bg-white/[0.07] border border-white/[0.1] px-2 py-0.5 text-[10.5px] font-mono text-indigo-200">
                    {slot.slot_id}
                  </span>
                  {slot.is_critical && (
                    <span className="rounded-md bg-rose-500/20 border border-rose-400/40 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-rose-200">
                      CRITICAL
                    </span>
                  )}
                </div>
                <h3 className="mt-1.5 text-base font-bold text-white truncate">
                  {slot.field_name}
                </h3>
                <p className="mt-0.5 text-[11.5px] text-slate-300 font-num truncate">
                  {slot.source_file}
                  {slot.printed_folio !== null ? ` · Folio ${slot.printed_folio}` : ""}
                  {slot.pdf_page !== null ? ` · PDF p.${slot.pdf_page}` : ""}
                  {slot.section ? ` · ${slot.section}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
                aria-label="Close evidence drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Comparison Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5">
                  <p className="text-[10.5px] font-mono uppercase tracking-wider text-slate-400">
                    State &amp; Validation
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <SlotStateBadge state={slot.state} />
                    <span className="rounded-md bg-white/[0.06] border border-white/[0.1] px-1.5 py-0.5 text-[10px] font-mono text-slate-200">
                      {slot.validation_status}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5">
                  <p className="text-[10.5px] font-mono uppercase tracking-wider text-slate-400">
                    Raw Source Token
                  </p>
                  <p
                    className={cn(
                      "mt-1.5 text-sm font-num font-semibold break-words",
                      slot.role_masked ? "text-amber-300" : "text-white"
                    )}
                  >
                    {slot.raw_text || "—"}
                  </p>
                </div>

                <div className="rounded-xl border border-indigo-400/25 bg-indigo-500/[0.08] p-3.5">
                  <p className="text-[10.5px] font-mono uppercase tracking-wider text-indigo-300">
                    Normalized Decimal
                  </p>
                  <p className="mt-1.5 text-sm font-num font-bold text-indigo-200 break-words">
                    {slot.decimal_value !== null
                      ? slot.unit === "₹ Cr"
                        ? `₹${slot.decimal_value} Cr`
                        : slot.unit === "₹" || slot.unit === "₹/share"
                          ? `₹${slot.decimal_value}`
                          : `${slot.decimal_value} ${slot.unit !== "Text" ? slot.unit : ""}`
                      : slot.text_value || slot.state}
                  </p>
                </div>
              </div>

              {/* Calibration & Cross-Method Chips */}
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-100">
                      Empirical Confidence Calibration
                    </span>
                    <ConfidenceBucketBadge bucket={slot.confidence_bucket} />
                  </div>
                  <span className="font-num text-xs font-bold text-white">
                    {confPct}% ({slot.empirical_conf})
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all",
                      slot.confidence_bucket === "HIGH"
                        ? "bg-emerald-500"
                        : slot.confidence_bucket === "MEDIUM"
                          ? "bg-amber-500"
                          : "bg-rose-500"
                    )}
                    style={{ width: `${Math.min(100, Math.max(4, confPct))}%` }}
                  />
                </div>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  <span className="inline-flex items-center gap-1 rounded-md bg-white/[0.05] border border-white/[0.1] px-2 py-0.5 text-[10.5px] font-num text-slate-200">
                    <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                    Period: {slot.period}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-white/[0.05] border border-white/[0.1] px-2 py-0.5 text-[10.5px] font-num text-slate-200">
                    <FileSearch className="h-3 w-3 text-indigo-400" />
                    Cross-Method: Digital Parser vs Accounting Identity
                  </span>
                  {slot.retrieval_ts && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 border border-amber-400/35 px-2 py-0.5 text-[10.5px] font-num text-amber-300">
                      T5 Snapshot TS: {slot.retrieval_ts}
                    </span>
                  )}
                </div>
              </div>

              {slot.caveat && (
                <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3.5 flex items-start gap-2.5 text-xs text-amber-100">
                  <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-amber-300">
                      Governance / Domain Caveat
                    </p>
                    <p className="mt-0.5 text-amber-100/90">{slot.caveat}</p>
                  </div>
                </div>
              )}

              {/* Lightbox Crop Stage */}
              <div className="rounded-2xl border border-white/[0.1] bg-[#050914] overflow-hidden">
                <div className="px-4 py-2.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2 bg-white/[0.03]">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                    <Eye className="h-4 w-4 text-indigo-400" />
                    <span>Archival Bounding-Box Evidence Crop</span>
                  </div>

                  <div className="inline-flex items-center gap-1 rounded-lg bg-black/40 border border-white/[0.1] p-0.5">
                    <ZoomIn className="h-3.5 w-3.5 text-slate-400 ml-1.5 mr-0.5" />
                    {([1, 1.5, 2] as const).map((z) => (
                      <button
                        key={z}
                        type="button"
                        onClick={() => setZoom(z)}
                        className={cn(
                          "rounded-md px-2 py-0.5 text-[11px] font-num font-semibold transition-colors",
                          zoom === z
                            ? "bg-indigo-600 text-white"
                            : "text-slate-400 hover:text-white hover:bg-white/10"
                        )}
                      >
                        {z}x
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-4 overflow-auto max-h-[480px]">
                  {slot.source_tier === "T4" || slot.role_masked ? (
                    <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 p-6 text-center space-y-2">
                      <Lock className="mx-auto h-7 w-7 text-rose-400" />
                      <p className="text-xs font-bold text-rose-200">
                        T4 Internal Source — Protected by EgressGuard
                      </p>
                      <p className="text-[11.5px] text-rose-100/80 max-w-md mx-auto">
                        Visual renders of internal bank policy / CME slides remain strictly on-box and are never exposed on public static crop endpoints.
                      </p>
                    </div>
                  ) : imgSrc && !imgError ? (
                    <div className="overflow-auto rounded-xl border border-white/[0.12] bg-[#0B1120] shadow-2xl">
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
                    <div className="rounded-xl border border-white/[0.1] bg-white/[0.03] p-6 text-center space-y-2">
                      <ShieldAlert className="mx-auto h-7 w-7 text-slate-400" />
                      <p className="text-xs font-semibold text-slate-200">
                        {imgError
                          ? "Crop image failed to load from backend"
                          : "No raster crop URI attached to this slot"}
                      </p>
                      {imgSrc && (
                        <p className="text-[10.5px] font-mono text-slate-400 break-all">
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
