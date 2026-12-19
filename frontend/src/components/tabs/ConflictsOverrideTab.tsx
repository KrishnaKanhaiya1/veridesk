"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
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

function tierRoleCaption(tier: string, source: string): string {
  const low = source.toLowerCase();
  if (low.includes("booked") || (tier === "T4" && low.includes("cme"))) {
    return `${tier} · Booked CME`;
  }
  if (tier === "T6" || low.includes("pipeline") || low.includes("tentative")) {
    return `${tier} · Tentative Pipeline`;
  }
  if (tier === "T5" || low.includes("portal")) {
    return `${tier} · Unverified External`;
  }
  if (tier === "T1") return `${tier} · Offer Document`;
  if (tier === "T2") return `${tier} · Exchange / Rating`;
  if (tier === "T3") return `${tier} · Anchor / Press`;
  return `${tier} · Source`;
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
  const [showOptionalForm, setShowOptionalForm] = useState(false);
  const [rationale, setRationale] = useState(
    conflict.slot_id === "cme_exposure_cr"
      ? "DCM evaluates conservative limit headroom on tentative pipeline ₹2,345.66 Cr while logging booked CME (₹902.71 Cr)."
      : conflict.slot_id === "listing_exchange"
        ? "Confirmed dual BSE & NSE listing directly from T1 RHP Cover Page and NSE Security Parameters."
        : `Confirmed authoritative ${conflict.tier_winner_tier} value (${conflict.tier_winner_value}) with source verification.`
  );
  const [reviewer, setReviewer] = useState("DCM IC Approver");

  const isResolved = conflict.resolution_status === "RESOLVED";
  const isAuto = conflict.resolution_status === "AUTO_EXPLAINED";
  const formVisible = !isResolved && (conflict.is_blocking || showOptionalForm);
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
        "surface-card rounded-2xl overflow-hidden border",
        conflict.is_blocking
          ? "border-rose-500/45 shadow-[0_0_28px_-12px_rgba(244,63,94,0.45)]"
          : isResolved
            ? "border-emerald-400/35"
            : "border-amber-400/30"
      )}
    >
      {/* Header */}
      <div
        className={cn(
          "px-5 py-3 border-b flex flex-wrap items-center justify-between gap-2",
          conflict.is_blocking
            ? "bg-rose-500/12 border-rose-500/25"
            : isResolved
              ? "bg-emerald-500/10 border-emerald-400/20"
              : "bg-amber-500/10 border-amber-400/20"
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[12px] font-bold vd-text">
            {conflict.slot_id}
          </span>
          <span className="rounded-md surface-sub px-2 py-0.5 text-[10.5px] font-mono font-semibold vd-text-2">
            {conflict.conflict_class}
          </span>
          {conflict.is_blocking ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-0.5 text-[10.5px] font-mono font-bold text-white">
              <Lock className="h-3 w-3" />
              BLOCKING · HARD_BLOCK
            </span>
          ) : (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-mono font-bold border",
                isResolved
                  ? "bg-emerald-500/15 text-emerald-400 border-emerald-400/30"
                  : "bg-amber-500/15 text-amber-400 border-amber-400/30"
              )}
            >
              <CheckCircle2 className="h-3 w-3" />
              {conflict.resolution_status}
            </span>
          )}
        </div>

        <span className="font-num text-[11px] vd-muted">
          {conflict.conflict_id}
          {conflict.delta !== null ? ` · |Δ| = ${conflict.delta}` : ""}
        </span>
      </div>

      {/* Body */}
      <div className="p-4 space-y-3">
        <p className="text-[12px] vd-text-2 leading-relaxed">
          {conflict.explanation}
        </p>

        {/* Side-by-Side Candidate Cards with Distinct Tier Labels */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label
            className={cn(
              "relative rounded-xl border p-3 cursor-pointer transition-all",
              !useCustom && selectedChoice === conflict.tier_winner_value
                ? "border-indigo-400/65 bg-indigo-500/12"
                : "border-[var(--vd-border)] bg-[var(--vd-surface-2)] hover:border-[var(--vd-border-strong)]"
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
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
                    if (isAuto) setShowOptionalForm(true);
                  }}
                  className="accent-indigo-500"
                />
                <span className="text-[11.5px] font-bold vd-text truncate">
                  Candidate A ·{" "}
                  {tierRoleCaption(
                    conflict.tier_winner_tier,
                    conflict.tier_winner_source
                  )}
                </span>
              </div>
              <TierBadge tier={conflict.tier_winner_tier} />
            </div>
            <p className="mt-1.5 font-num text-[15px] font-bold vd-text">
              {conflict.tier_winner_value}
            </p>
            <p className="mt-0.5 text-[11px] font-mono vd-muted truncate">
              {conflict.tier_winner_source}
            </p>
          </label>

          <label
            className={cn(
              "relative rounded-xl border p-3 cursor-pointer transition-all",
              !useCustom && selectedChoice === conflict.competing_value
                ? "border-violet-400/65 bg-violet-500/12"
                : "border-[var(--vd-border)] bg-[var(--vd-surface-2)] hover:border-[var(--vd-border-strong)]"
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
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
                    if (isAuto) setShowOptionalForm(true);
                  }}
                  className="accent-violet-500"
                />
                <span className="text-[11.5px] font-bold vd-text truncate">
                  Candidate B ·{" "}
                  {tierRoleCaption(
                    conflict.competing_tier,
                    conflict.competing_source
                  )}
                </span>
              </div>
              <TierBadge tier={conflict.competing_tier} />
            </div>
            <p className="mt-1.5 font-num text-[15px] font-bold vd-text">
              {conflict.competing_value}
            </p>
            <p className="mt-0.5 text-[11px] font-mono vd-muted truncate">
              {conflict.competing_source}
            </p>
          </label>
        </div>

        {/* Status / Compact Action Row */}
        {isResolved ? (
          <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                <Unlock className="h-3.5 w-3.5" />
                Resolved:{" "}
                <span className="font-num">{conflict.selected_value}</span>
              </span>
              <span className="font-mono text-[10.5px] text-emerald-300/80">
                {conflict.resolved_by} · {conflict.resolved_ts}
              </span>
            </div>
            <p className="text-[11.5px] vd-text-2">
              Rationale: {conflict.rationale}
            </p>
          </div>
        ) : isAuto && !showOptionalForm ? (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <span className="text-[11px] vd-muted">
              Auto-explained (non-blocking). Original tier hierarchy preserved.
            </span>
            {canResolve && (
              <button
                type="button"
                onClick={() => setShowOptionalForm(true)}
                className="inline-flex items-center gap-1 rounded-lg surface-sub px-2.5 py-1 text-[11px] font-semibold text-indigo-300 hover:border-indigo-400/45 transition-colors"
              >
                <span>Add Optional Attestation</span>
                <ChevronDown className="h-3 w-3" />
              </button>
            )}
          </div>
        ) : formVisible ? (
          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-[var(--vd-border)] bg-black/25 p-3.5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold vd-text-2">
                {isAuto
                  ? "Optional Formal Attestation (Non-Blocking)"
                  : "Mandatory Reviewer Resolution & Rationale"}
              </span>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 text-[11px] vd-muted cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useCustom}
                    disabled={!canResolve}
                    onChange={(e) => setUseCustom(e.target.checked)}
                    className="accent-indigo-500"
                  />
                  <span>Custom value</span>
                </label>
                {isAuto && (
                  <button
                    type="button"
                    onClick={() => setShowOptionalForm(false)}
                    className="text-[11px] vd-muted hover:vd-text inline-flex items-center gap-0.5"
                  >
                    Hide <ChevronUp className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            {useCustom && (
              <input
                type="text"
                value={customVal}
                onChange={(e) => setCustomVal(e.target.value)}
                placeholder="Enter exact verified value..."
                className="w-full rounded-lg vd-input px-3 py-1.5 text-xs font-num"
              />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-semibold uppercase tracking-wider vd-muted">
                  Reviewer Rationale (Immutable Audit Log)
                </label>
                <input
                  type="text"
                  required
                  value={rationale}
                  disabled={!canResolve}
                  onChange={(e) => setRationale(e.target.value)}
                  className="mt-1 w-full rounded-lg vd-input px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider vd-muted">
                  Reviewer
                </label>
                <input
                  type="text"
                  required
                  value={reviewer}
                  disabled={!canResolve}
                  onChange={(e) => setReviewer(e.target.value)}
                  className="mt-1 w-full rounded-lg vd-input px-3 py-1.5 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <span className="text-[10.5px] font-mono vd-dim">
                Raw sources locked · SHA-256 event appended
              </span>
              <button
                type="submit"
                disabled={!canResolve || busy || !effectiveValue.trim()}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold text-white transition-all disabled:opacity-50",
                  conflict.is_blocking
                    ? "bg-gradient-to-r from-indigo-600 to-emerald-600 shadow-[0_6px_20px_-6px_rgba(16,185,129,0.55)] hover:brightness-110"
                    : "bg-indigo-600 hover:bg-indigo-500"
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
        ) : null}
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
    "Verified FY26 Restated PAT ₹50.880 Cr directly against RHP Summary P&L Folio 89."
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
        title: "HARD_BLOCK Triggered",
        description: `Calc v${next.calc_version}: Section 10 Recommendation suppressed.`,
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
          : `HARD_BLOCK Unlocked (v${next.calc_version})`,
        description: next.hard_block
          ? `${next.hard_block_reasons.length} blocker(s) remain active.`
          : "All blocking conflicts cleared. IC Section 10 unlocked.",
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
        title: `Override applied to ${slotId}`,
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
    <div className="space-y-4">
      {/* Top Theater Banner */}
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[13.5px] font-bold vd-text flex items-center gap-2">
              <GitCompare className="h-4 w-4 text-violet-400" />
              Conflict Triage &amp; HARD_BLOCK Theater
            </h2>
            <motion.span
              key={deal.hard_block ? "blk" : "open"}
              initial={{ scale: 0.92, opacity: 0.7 }}
              animate={{ scale: 1, opacity: 1 }}
              className={cn(
                "rounded-md px-2 py-0.5 text-[10.5px] font-mono font-bold border",
                deal.hard_block
                  ? "bg-rose-500/15 text-rose-300 border-rose-400/40"
                  : "bg-emerald-500/15 text-emerald-300 border-emerald-400/35"
              )}
            >
              {deal.hard_block ? "GATE: HARD_BLOCK" : "GATE: OPEN"} · v
              {deal.calc_version}
            </motion.span>
          </div>
          <p className="text-[11.5px] vd-muted mt-0.5">
            Disagreements never resolve silently. Blocking conflicts suppress IC Section 10 until an authorized reviewer logs rationale.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!canResolve && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 border border-amber-400/35 px-2.5 py-1.5 text-[11px] font-mono font-semibold text-amber-300">
              <Lock className="h-3.5 w-3.5" />
              {role}: Read-Only
            </span>
          )}
          <button
            type="button"
            disabled={!canInject || busy}
            onClick={handleInjectConflict}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-[12px] font-semibold text-white shadow-[0_0_24px_-6px_rgba(244,63,94,0.75)] hover:bg-rose-500 disabled:opacity-50 transition-all"
          >
            <Zap className="h-3.5 w-3.5" />
            <span>Inject Adversarial Conflict</span>
          </button>
        </div>
      </div>

      {/* Missing / Redacted Critical Slots */}
      <AnimatePresence>
        {missingCriticalSlots.map((slot) => (
          <motion.div
            key={slot.slot_id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="rounded-2xl border border-rose-500/45 bg-rose-950/35 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertOctagon className="h-4 w-4 text-rose-400" />
                <span className="text-xs font-bold text-rose-100">
                  Critical Slot Blocked: {slot.field_name} (
                  <code className="font-mono text-rose-300">{slot.slot_id}</code>)
                </span>
                <SlotStateBadge state={slot.state} />
              </div>
              <span className="text-[11px] font-mono text-rose-300">
                {slot.source_file}
              </span>
            </div>
            {slot.caveat && (
              <p className="text-xs text-rose-100/85">{slot.caveat}</p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-[10px] font-semibold uppercase text-rose-200">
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
                  className="mt-1 w-full rounded-lg vd-input px-3 py-1.5 text-xs font-num"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-semibold uppercase text-rose-200">
                  Mandatory Verification Rationale
                </label>
                <input
                  type="text"
                  disabled={!canResolve || busy}
                  value={slotOverrideRationale}
                  onChange={(e) => setSlotOverrideRationale(e.target.value)}
                  className="mt-1 w-full rounded-lg vd-input px-3 py-1.5 text-xs"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  disabled={!canResolve || busy}
                  onClick={() => handleOverrideMissingSlot(slot.slot_id)}
                  className="w-full rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  Apply Verified Override
                </button>
              </div>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>

      {/* Conflicts List */}
      {deal.conflicts.length > 0 ? (
        <div className="space-y-3">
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
        <div className="surface-card rounded-2xl p-8 text-center space-y-2">
          <ShieldCheck className="mx-auto h-8 w-8 text-emerald-400" />
          <h3 className="text-sm font-bold vd-text">
            Zero Active Source Conflicts
          </h3>
          <p className="text-xs vd-muted max-w-md mx-auto">
            All ingested slots agree across tiers. Click Inject Adversarial Conflict above to test real-time HARD_BLOCK gating and resolution.
          </p>
        </div>
      )}

      {/* Non-Destructive Reviewer Override Lineage */}
      {deal.overrides.length > 0 && (
        <div className="surface-card rounded-2xl overflow-hidden">
          <div className="px-5 py-3 border-b border-[var(--vd-border)] flex items-center justify-between">
            <h3 className="text-[12.5px] font-bold vd-text flex items-center gap-2">
              <History className="h-4 w-4 text-indigo-400" />
              Non-Destructive Override Lineage ({deal.overrides.length})
            </h3>
            <span className="text-[10.5px] font-mono vd-muted">
              Originals preserved immutably
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="surface-sub border-b border-[var(--vd-border)] text-[10px] font-mono uppercase vd-muted">
                  <th className="py-2 px-4">Version / ID</th>
                  <th className="py-2 px-3">Slot</th>
                  <th className="py-2 px-3">Original &rarr; Revised</th>
                  <th className="py-2 px-3">Reviewer &amp; Rationale</th>
                  <th className="py-2 px-4">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--vd-border)]">
                {deal.overrides.map((ov) => (
                  <tr key={ov.override_id} className="hover:bg-[var(--vd-surface-hover)]">
                    <td className="py-2.5 px-4 font-mono text-[11px] vd-muted">
                      v{ov.version} · {ov.override_id}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-semibold vd-text">
                      {ov.slot_id}
                    </td>
                    <td className="py-2.5 px-3 font-num">
                      <span className="vd-dim line-through">
                        {ov.original_value || "MISSING"}
                      </span>
                      <ArrowRight className="inline h-3 w-3 mx-1.5 vd-dim" />
                      <span className="font-bold text-emerald-400">
                        {ov.revised_value}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="font-semibold vd-text">{ov.reviewer}</p>
                      <p className="text-[11px] vd-muted">{ov.rationale}</p>
                    </td>
                    <td className="py-2.5 px-4 font-num text-[11px] vd-muted whitespace-nowrap">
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
