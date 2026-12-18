"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  GitCompare,
  History,
  Lock,
  ShieldCheck,
  Unlock,
  Zap,
} from "lucide-react";
import { SlotStateBadge, TierBadge } from "@/components/common/StatusBadges";
import { useToast } from "@/components/common/ToastProvider";
import { injectConflict, resolveConflict } from "@/lib/api";
import { cn } from "@/lib/utils";
import { ConflictRecord, DealState, UserRole } from "@/types/veridesk";

interface ConflictsOverrideTabProps {
  deal: DealState;
  role: UserRole;
  onDealUpdated: (nextDeal: DealState) => void;
}

function ConflictCard({
  conflict,
  canResolve,
  busy,
  onResolve,
}: {
  conflict: ConflictRecord;
  canResolve: boolean;
  busy: boolean;
  onResolve: (
    conflict: ConflictRecord,
    selectedVal: string,
    rationale: string,
    reviewer: string
  ) => Promise<void>;
}) {
  const [selectedChoice, setSelectedChoice] = useState<string>(
    conflict.selected_value || conflict.competing_value
  );
  const [customVal, setCustomVal] = useState("");
  const [useCustom, setUseCustom] = useState(false);
  const [rationale, setRationale] = useState(
    conflict.slot_id === "cme_exposure_cr"
      ? "DCM evaluates conservative limit headroom on tentative pipeline ₹2,345.66 Cr while logging Sep-2026 booked CME (₹902.71 Cr)."
      : conflict.slot_id === "listing_exchange"
        ? "Confirmed dual BSE & NSE listing directly from T1 RHP Cover Page and NSE Security Parameters."
        : `Confirmed authoritative ${conflict.tier_winner_tier} value (${conflict.tier_winner_value}) with source verification.`
  );
  const [reviewer, setReviewer] = useState("DCM IC Approver");

  const isResolved = conflict.resolution_status === "RESOLVED";
  const isAuto = conflict.resolution_status === "AUTO_EXPLAINED";
  const effectiveValue = useCustom ? customVal : selectedChoice;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onResolve(conflict, effectiveValue, rationale, reviewer);
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        "surface-card rounded-xl overflow-hidden border",
        conflict.is_blocking
          ? "border-rose-300 ring-1 ring-rose-200"
          : isResolved
            ? "border-emerald-200"
            : "border-amber-200"
      )}
    >
      {/* Header */}
      <div
        className={cn(
          "px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-2",
          conflict.is_blocking
            ? "bg-[#FFF1F2] border-rose-200"
            : isResolved
              ? "bg-[#ECFDF5]/60 border-emerald-200"
              : "bg-[#FFFBEB]/60 border-amber-200"
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-bold text-slate-900">
            {conflict.slot_id}
          </span>
          <span className="rounded bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-mono font-semibold text-slate-700">
            {conflict.conflict_class}
          </span>
          {conflict.is_blocking ? (
            <span className="inline-flex items-center gap-1 rounded bg-[#BE123C] px-2 py-0.5 text-[10px] font-mono font-bold text-white">
              <Lock className="h-3 w-3" />
              BLOCKING · HARD_BLOCK
            </span>
          ) : (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-mono font-bold border",
                isResolved
                  ? "bg-[#ECFDF5] text-[#047857] border-emerald-200"
                  : "bg-[#FFFBEB] text-[#B45309] border-amber-200"
              )}
            >
              <CheckCircle2 className="h-3 w-3" />
              {conflict.resolution_status}
            </span>
          )}
        </div>

        <span className="font-num text-[11px] text-slate-500">
          {conflict.conflict_id}
          {conflict.delta !== null ? ` · |Δ| = ${conflict.delta}` : ""}
        </span>
      </div>

      {/* Side-by-Side Candidate Comparison */}
      <div className="p-5 space-y-4">
        <p className="text-xs text-slate-700 leading-relaxed">
          {conflict.explanation}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* Candidate A (Higher Tier Proposal) */}
          <label
            className={cn(
              "relative rounded-xl border p-3.5 cursor-pointer transition-all",
              !useCustom && selectedChoice === conflict.tier_winner_value
                ? "border-[#1D4ED8] bg-[#EFF6FF]/60 ring-1 ring-[#1D4ED8]"
                : "border-slate-200 bg-slate-50/70 hover:bg-white"
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <input
                  type="radio"
                  name={`choice-${conflict.conflict_id}`}
                  checked={
                    !useCustom && selectedChoice === conflict.tier_winner_value
                  }
                  disabled={!canResolve || isResolved}
                  onChange={() => {
                    setUseCustom(false);
                    setSelectedChoice(conflict.tier_winner_value);
                  }}
                  className="accent-[#1D4ED8]"
                />
                <span className="text-[11px] font-bold text-slate-800">
                  Candidate A (Tier Proposal)
                </span>
              </div>
              <TierBadge tier={conflict.tier_winner_tier} />
            </div>
            <p className="mt-2 font-num text-sm font-bold text-slate-900">
              {conflict.tier_winner_value}
            </p>
            <p className="mt-0.5 text-[11px] font-mono text-slate-500 truncate">
              {conflict.tier_winner_source}
            </p>
          </label>

          {/* Candidate B (Competing Source) */}
          <label
            className={cn(
              "relative rounded-xl border p-3.5 cursor-pointer transition-all",
              !useCustom && selectedChoice === conflict.competing_value
                ? "border-[#5B2C6F] bg-[#5B2C6F]/5 ring-1 ring-[#5B2C6F]"
                : "border-slate-200 bg-slate-50/70 hover:bg-white"
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <input
                  type="radio"
                  name={`choice-${conflict.conflict_id}`}
                  checked={
                    !useCustom && selectedChoice === conflict.competing_value
                  }
                  disabled={!canResolve || isResolved}
                  onChange={() => {
                    setUseCustom(false);
                    setSelectedChoice(conflict.competing_value);
                  }}
                  className="accent-[#5B2C6F]"
                />
                <span className="text-[11px] font-bold text-slate-800">
                  Candidate B (Competing Source)
                </span>
              </div>
              <TierBadge tier={conflict.competing_tier} />
            </div>
            <p className="mt-2 font-num text-sm font-bold text-slate-900">
              {conflict.competing_value}
            </p>
            <p className="mt-0.5 text-[11px] font-mono text-slate-500 truncate">
              {conflict.competing_source}
            </p>
          </label>
        </div>

        {/* Resolution Action or Resolved Stamp */}
        {isResolved ? (
          <div className="rounded-xl border border-emerald-200 bg-[#ECFDF5] p-3.5 text-xs text-emerald-950 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold flex items-center gap-1.5">
                <Unlock className="h-3.5 w-3.5 text-[#047857]" />
                Resolved Value:{" "}
                <span className="font-num">{conflict.selected_value}</span>
              </span>
              <span className="font-mono text-[10px] text-emerald-800">
                {conflict.resolved_by} · {conflict.resolved_ts}
              </span>
            </div>
            <p className="text-[11px] text-emerald-900">
              Rationale: {conflict.rationale}
            </p>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-700">
                {isAuto
                  ? "Optional Formal Attestation (Non-Blocking)"
                  : "Mandatory Reviewer Resolution & Rationale"}
              </span>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useCustom}
                  disabled={!canResolve}
                  onChange={(e) => setUseCustom(e.target.checked)}
                />
                <span>Custom Override Value</span>
              </label>
            </div>

            {useCustom && (
              <input
                type="text"
                value={customVal}
                onChange={(e) => setCustomVal(e.target.value)}
                placeholder="Enter exact verified value..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-num text-slate-900 outline-none focus:border-[#312E81]"
              />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Reviewer Rationale (Mandatory — Immutable Audit Log)
                </label>
                <input
                  type="text"
                  required
                  value={rationale}
                  disabled={!canResolve}
                  onChange={(e) => setRationale(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-[#312E81]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Reviewer
                </label>
                <input
                  type="text"
                  required
                  value={reviewer}
                  disabled={!canResolve}
                  onChange={(e) => setReviewer(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-[#312E81]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[10px] font-mono text-slate-500">
                Raw sources stay locked · Calc version increments · SHA-256 event appended
              </span>
              <button
                type="submit"
                disabled={!canResolve || busy || !effectiveValue.trim()}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white transition-all disabled:opacity-50",
                  conflict.is_blocking
                    ? "bg-gradient-to-r from-[#0F1429] to-[#5B2C6F] hover:brightness-110"
                    : "bg-slate-800 hover:bg-slate-900"
                )}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>
                  {conflict.is_blocking
                    ? "Commit Resolution & Unlock Gate"
                    : "Log Attestation"}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </motion.div>
  );
}

export function ConflictsOverrideTab({
  deal,
  role,
  onDealUpdated,
}: ConflictsOverrideTabProps) {
  const { pushToast } = useToast();
  const [busy, setBusy] = useState(false);

  // Critical non-conflict blocked slots (e.g., NOT_FOUND in adversarial_hard_block)
  const missingCriticalSlots = useMemo(
    () =>
      Object.values(deal.slots).filter(
        (s) =>
          s.is_critical &&
          (s.state === "NOT_FOUND" || s.state === "REDACTED")
      ),
    [deal.slots]
  );

  const [slotOverrideVals, setSlotOverrideVals] = useState<
    Record<string, string>
  >({ fy26_pat_cr: "50.880" });
  const [slotOverrideRationale, setSlotOverrideRationale] = useState(
    "Verified FY26 Restated PAT ₹50.880 Cr (₹508.80M) directly against RHP Summary P&L Folio 89."
  );

  const canResolve = deal.role_context.permissions.can_resolve_conflicts;
  const canInject = deal.role_context.permissions.can_inject_conflict;

  const handleInjectConflict = async () => {
    if (!canInject) {
      pushToast({
        tone: "warning",
        title: "Read-only role",
        description: `${role} cannot inject adversarial conflicts.`,
      });
      return;
    }
    setBusy(true);
    try {
      const next = await injectConflict(
        deal.deal_id,
        {
          slot_id: "listing_exchange",
          competing_source: "Unverified Portal Snapshot (T5)",
          competing_value: "BSE Only (Disputed)",
          reason:
            "Live adversarial conflict injection: T5 portal disputes dual BSE/NSE listing.",
        },
        role
      );
      onDealUpdated(next);
      pushToast({
        tone: "error",
        title: "HARD_BLOCK Triggered (Injected Conflict)",
        description: `Calc v${next.calc_version}: Section 10 Recommendation physically suppressed.`,
        hash: next.audit_summary.chain_head_hash,
      });
    } catch (err) {
      pushToast({
        tone: "error",
        title: "Conflict injection failed",
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleResolveConflict = async (
    conflict: ConflictRecord,
    selectedVal: string,
    rationale: string,
    reviewer: string
  ) => {
    setBusy(true);
    try {
      const next = await resolveConflict(
        deal.deal_id,
        {
          conflict_id: conflict.conflict_id,
          slot_id: conflict.slot_id,
          selected_value: selectedVal,
          rationale,
          reviewer,
        },
        role
      );
      onDealUpdated(next);
      pushToast({
        tone: next.hard_block ? "info" : "success",
        title: next.hard_block
          ? `Resolved ${conflict.slot_id} (v${next.calc_version})`
          : `HARD_BLOCK Unlocked! (v${next.calc_version})`,
        description: next.hard_block
          ? `Remaining blocker(s): ${next.hard_block_reasons.length}`
          : "All blocking conflicts cleared. IC Note Section 10 unlocked.",
        hash: next.audit_summary.chain_head_hash,
      });
    } catch (err) {
      pushToast({
        tone: "error",
        title: "Resolution rejected",
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleOverrideMissingSlot = async (slotId: string) => {
    const val = (slotOverrideVals[slotId] || "").trim();
    if (!val || !slotOverrideRationale.trim()) return;
    setBusy(true);
    try {
      const next = await resolveConflict(
        deal.deal_id,
        {
          slot_id: slotId,
          selected_value: val,
          rationale: slotOverrideRationale,
          reviewer: "IC Reviewer",
        },
        role
      );
      onDealUpdated(next);
      pushToast({
        tone: next.hard_block ? "info" : "success",
        title: `Non-destructive override applied to ${slotId}`,
        description: `Calc incremented to v${next.calc_version}.`,
        hash: next.audit_summary.chain_head_hash,
      });
    } catch (err) {
      pushToast({
        tone: "error",
        title: "Override failed",
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Theater Banner */}
      <div className="surface-card rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <GitCompare className="h-4 w-4 text-[#5B2C6F]" />
              Exception Queue, Non-Silent Conflicts &amp; HARD_BLOCK Theater
            </h2>
            <span
              className={cn(
                "rounded-md px-2 py-0.5 text-[10px] font-mono font-bold border",
                deal.hard_block
                  ? "bg-[#FFF1F2] text-[#BE123C] border-rose-200"
                  : "bg-[#ECFDF5] text-[#047857] border-emerald-200"
              )}
            >
              {deal.hard_block ? "GATE: HARD_BLOCK" : "GATE: OPEN"} · v
              {deal.calc_version}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            The engine never silently resolves cross-source disagreements. Blocking conflicts lock IC Section 10 until an authorized human logs rationale.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!canResolve && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] font-mono font-semibold text-amber-800">
              <Lock className="h-3.5 w-3.5" />
              {role}: Read-Only Mode
            </span>
          )}
          <button
            type="button"
            disabled={!canInject || busy}
            onClick={handleInjectConflict}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#BE123C] px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-rose-700 disabled:opacity-50 transition-colors"
          >
            <Zap className="h-3.5 w-3.5" />
            <span>Inject Adversarial Conflict</span>
          </button>
        </div>
      </div>

      {/* Missing / Redacted Critical Slot Override Cards (if any) */}
      <AnimatePresence>
        {missingCriticalSlots.map((slot) => (
          <motion.div
            key={slot.slot_id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="rounded-xl border border-rose-300 bg-[#FFF1F2]/70 p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertOctagon className="h-4 w-4 text-[#BE123C]" />
                <span className="text-xs font-bold text-rose-950">
                  Critical Slot Missing / Blocked: {slot.field_name} (
                  <code className="font-mono">{slot.slot_id}</code>)
                </span>
                <SlotStateBadge state={slot.state} />
              </div>
              <span className="text-[11px] font-mono text-rose-800">
                {slot.source_file}
              </span>
            </div>
            {slot.caveat && (
              <p className="text-xs text-rose-900">{slot.caveat}</p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-[10px] font-semibold uppercase text-rose-900">
                  Verified Value ({slot.unit})
                </label>
                <input
                  type="text"
                  disabled={!canResolve || busy}
                  value={slotOverrideVals[slot.slot_id] ?? "50.880"}
                  onChange={(e) =>
                    setSlotOverrideVals((prev) => ({
                      ...prev,
                      [slot.slot_id]: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-num text-slate-900"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-semibold uppercase text-rose-900">
                  Mandatory Verification Rationale
                </label>
                <input
                  type="text"
                  disabled={!canResolve || busy}
                  value={slotOverrideRationale}
                  onChange={(e) => setSlotOverrideRationale(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs text-slate-900"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  disabled={!canResolve || busy}
                  onClick={() => handleOverrideMissingSlot(slot.slot_id)}
                  className="w-full rounded-lg bg-[#0F1429] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#312E81] disabled:opacity-50"
                >
                  Apply Verified Override
                </button>
              </div>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>

      {/* Conflicts List (Blocking conflicts prioritized first) */}
      {deal.conflicts.length > 0 ? (
        <div className="space-y-4">
          {[...deal.conflicts]
            .sort((a, b) => Number(b.is_blocking) - Number(a.is_blocking))
            .map((cf) => (
              <ConflictCard
                key={cf.conflict_id}
                conflict={cf}
                canResolve={canResolve}
                busy={busy}
                onResolve={handleResolveConflict}
              />
            ))}
        </div>
      ) : (
        <div className="surface-card rounded-xl p-8 text-center space-y-2">
          <ShieldCheck className="mx-auto h-8 w-8 text-[#047857]" />
          <h3 className="text-sm font-bold text-slate-900">
            Zero Active Source Conflicts
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            All ingested slots agree across tiers. Click &ldquo;Inject Adversarial Conflict&rdquo; above to demonstrate real-time HARD_BLOCK gating and resolution.
          </p>
        </div>
      )}

      {/* Non-Destructive Reviewer Override Lineage */}
      {deal.overrides.length > 0 && (
        <div className="surface-card rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-900 flex items-center gap-2">
              <History className="h-4 w-4 text-[#1D4ED8]" />
              Non-Destructive Reviewer Override Lineage ({deal.overrides.length})
            </h3>
            <span className="text-[10px] font-mono text-slate-500">
              Original Extracted Source Values Preserved Immutably
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-mono uppercase text-slate-500">
                  <th className="py-2 px-4">Version / ID</th>
                  <th className="py-2 px-3">Slot</th>
                  <th className="py-2 px-3">Original &rarr; Revised</th>
                  <th className="py-2 px-3">Reviewer &amp; Rationale</th>
                  <th className="py-2 px-4">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {deal.overrides.map((ov) => (
                  <tr key={ov.override_id}>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-700">
                      v{ov.version} · {ov.override_id}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">
                      {ov.slot_id}
                    </td>
                    <td className="py-2.5 px-3 font-num">
                      <span className="text-slate-400 line-through">
                        {ov.original_value || "MISSING"}
                      </span>
                      <ArrowRight className="inline h-3 w-3 mx-1.5 text-slate-400" />
                      <span className="font-bold text-[#047857]">
                        {ov.revised_value}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="font-semibold text-slate-800">
                        {ov.reviewer}
                      </p>
                      <p className="text-[11px] text-slate-600">
                        {ov.rationale}
                      </p>
                    </td>
                    <td className="py-2.5 px-4 font-num text-[11px] text-slate-500">
                      {ov.timestamp}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
