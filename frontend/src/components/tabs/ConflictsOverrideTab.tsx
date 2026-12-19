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
    return "Booked CME";
  }
  if (tier === "T6" || low.includes("pipeline") || low.includes("tentative")) {
    return "Tentative DCM Pipeline Working";
  }
  if (tier === "T5" || low.includes("portal")) {
    return "Unverified External Portal";
  }
  if (tier === "T1") return "Offer Document (RHP)";
  if (tier === "T2") return "Exchange / Rating";
  if (tier === "T3") return "Anchor / Press";
  return "Source";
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
      transition={{ type: "spring", stiffness: 320, damping: 28 }}
      className={cn(
        "surface-card rounded-2xl overflow-hidden border",
        conflict.is_blocking
          ? "border-[var(--vd-rose-border)] shadow-[0_0_32px_-16px_rgba(244,63,94,0.5)]"
          : isResolved
            ? "border-[var(--vd-emerald-border)]"
            : "border-[var(--vd-amber-border)]"
      )}
    >
      {/* Header */}
      <div
        className={cn(
          "px-5 py-3 border-b flex flex-wrap items-center justify-between gap-2",
          conflict.is_blocking
            ? "bg-[var(--vd-rose-soft)] border-[var(--vd-rose-border)]"
            : isResolved
              ? "bg-[var(--vd-emerald-soft)] border-[var(--vd-emerald-border)]"
              : "bg-[var(--vd-amber-soft)] border-[var(--vd-amber-border)]"
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-semibold vd-text">
            {conflict.slot_id}
          </span>
          <span className="rounded-md surface-inset px-2 py-0.5 font-mono text-xs vd-text-2">
            {conflict.conflict_class}
          </span>
          {conflict.is_blocking ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-0.5 text-xs font-semibold text-white">
              <Lock className="h-3 w-3" />
              HARD_BLOCK
            </span>
          ) : (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold border",
                isResolved
                  ? "bg-[var(--vd-emerald-soft)] vd-emerald border-[var(--vd-emerald-border)]"
                  : "bg-[var(--vd-amber-soft)] vd-amber border-[var(--vd-amber-border)]"
              )}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {conflict.resolution_status}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs font-num">
          {conflict.delta !== null && (
            <span className="rounded-md surface-inset px-2 py-0.5 font-semibold vd-amber">
              Δ {conflict.delta}
            </span>
          )}
          <span className="inline-flex items-center gap-1 rounded-md surface-inset px-2 py-0.5 font-mono vd-muted">
            RAW IMMUTABLE
          </span>
        </div>
      </div>

      {/* Body */}
      <div className="p-4 space-y-3.5">
        <p className="text-xs vd-text-2 leading-relaxed">{conflict.explanation}</p>

        {/* Balanced 2-Column Side-by-Side Candidate Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label
            className={cn(
              "rounded-xl border p-3.5 cursor-pointer transition-all flex flex-col justify-between gap-2",
              !useCustom && selectedChoice === conflict.tier_winner_value
                ? "border-indigo-400/70 bg-[var(--vd-accent-soft)]"
                : "border-[var(--vd-border)] surface-sub hover:border-[var(--vd-border-strong)]"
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
                  className="accent-indigo-500 h-3.5 w-3.5"
                />
                <span className="text-xs font-semibold vd-text truncate">
                  {tierRoleCaption(
                    conflict.tier_winner_tier,
                    conflict.tier_winner_source
                  )}
                </span>
              </div>
              <TierBadge tier={conflict.tier_winner_tier} />
            </div>
            <p className="font-num text-base font-bold vd-text">
              {conflict.tier_winner_value}
            </p>
            <p className="text-xs font-mono vd-muted truncate">
              {conflict.tier_winner_source}
            </p>
          </label>

          <label
            className={cn(
              "rounded-xl border p-3.5 cursor-pointer transition-all flex flex-col justify-between gap-2",
              !useCustom && selectedChoice === conflict.competing_value
                ? "border-violet-400/70 bg-violet-500/12"
                : "border-[var(--vd-border)] surface-sub hover:border-[var(--vd-border-strong)]"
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
                  className="accent-violet-500 h-3.5 w-3.5"
                />
                <span className="text-xs font-semibold vd-text truncate">
                  {tierRoleCaption(
                    conflict.competing_tier,
                    conflict.competing_source
                  )}
                </span>
              </div>
              <TierBadge tier={conflict.competing_tier} />
            </div>
            <p className="font-num text-base font-bold vd-text">
              {conflict.competing_value}
            </p>
            <p className="text-xs font-mono vd-muted truncate">
              {conflict.competing_source}
            </p>
          </label>
        </div>

        {/* Status / Inline Action */}
        {isResolved ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: "spring", stiffness: 360, damping: 28 }}
            className="rounded-xl border border-[var(--vd-emerald-border)] bg-[var(--vd-emerald-soft)] p-3.5 text-xs space-y-1"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold vd-emerald inline-flex items-center gap-1.5">
                <Unlock className="h-3.5 w-3.5" />
                Resolved:{" "}
                <span className="font-num font-bold">{conflict.selected_value}</span>
              </span>
              <span className="font-mono text-xs vd-emerald">
                {conflict.resolved_by} · {conflict.resolved_ts}
              </span>
            </div>
            <p className="vd-text-2">Rationale: {conflict.rationale}</p>
          </motion.div>
        ) : isAuto && !showOptionalForm ? (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
            <span className="vd-muted">
              Auto-explained (non-blocking). Original tier hierarchy preserved.
            </span>
            {canResolve && (
              <button
                type="button"
                onClick={() => setShowOptionalForm(true)}
                className="inline-flex items-center gap-1 rounded-lg surface-sub-interactive px-2.5 py-1 font-medium vd-accent"
              >
                <span>Add Attestation</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ) : formVisible ? (
          <form
            onSubmit={handleSubmit}
            className="rounded-xl surface-inset p-3.5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold vd-text-2">
                {isAuto
                  ? "Optional Formal Attestation"
                  : "Mandatory Override Rationale"}
              </span>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 vd-muted cursor-pointer">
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
                    className="vd-muted hover:vd-text inline-flex items-center gap-0.5"
                  >
                    Hide <ChevronUp className="h-3.5 w-3.5" />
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
                <label className="block text-xs font-medium vd-muted mb-1">
                  Rationale (Appended to SHA-256 Chain)
                </label>
                <input
                  type="text"
                  required
                  value={rationale}
                  disabled={!canResolve}
                  onChange={(e) => setRationale(e.target.value)}
                  className="w-full rounded-lg vd-input px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium vd-muted mb-1">
                  Reviewer
                </label>
                <input
                  type="text"
                  required
                  value={reviewer}
                  disabled={!canResolve}
                  onChange={(e) => setReviewer(e.target.value)}
                  className="w-full rounded-lg vd-input px-3 py-1.5 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-mono vd-dim">
                Raw extracted values remain locked
              </span>
              <button
                type="submit"
                disabled={!canResolve || busy || !effectiveValue.trim()}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white transition-all disabled:opacity-50",
                  conflict.is_blocking
                    ? "bg-gradient-to-r from-indigo-600 to-emerald-600 shadow-[0_8px_22px_-8px_rgba(16,185,129,0.55)] hover:brightness-110"
                    : "bg-indigo-600 hover:bg-indigo-500"
                )}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>
                  {conflict.is_blocking
                    ? "Commit Override & Unlock"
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

  const openBlockersCount =
    deal.conflicts.filter((c) => c.is_blocking).length +
    missingCriticalSlots.length;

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
      {/* Crisp Top Action Strip */}
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-sm font-semibold vd-text flex items-center gap-2">
              <GitCompare className="h-4 w-4 vd-violet stroke-[1.6]" />
              Exception Queue &amp; HARD_BLOCK Unlock Theater
            </h2>
            <motion.span
              key={`${deal.hard_block}-${openBlockersCount}`}
              initial={{ scale: 0.94, opacity: 0.7 }}
              animate={{ scale: 1, opacity: 1 }}
              className={cn(
                "rounded-md px-2 py-0.5 text-xs font-num font-semibold border",
                openBlockersCount > 0 || deal.hard_block
                  ? "bg-[var(--vd-rose-soft)] vd-rose border-[var(--vd-rose-border)]"
                  : "bg-[var(--vd-emerald-soft)] vd-emerald border-[var(--vd-emerald-border)]"
              )}
            >
              {openBlockersCount} Open Blocker{openBlockersCount === 1 ? "" : "s"} · v{deal.calc_version}
            </motion.span>
          </div>
          <p className="text-xs vd-muted">
            Disagreements never resolve silently. IC Section 10 remains physically locked until an authorized reviewer logs rationale.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!canResolve && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--vd-amber-soft)] border border-[var(--vd-amber-border)] px-2.5 py-1.5 text-xs font-medium vd-amber">
              <Lock className="h-3.5 w-3.5" />
              {role}: Read-Only
            </span>
          )}
          <button
            type="button"
            disabled={!canInject || busy}
            onClick={handleInjectConflict}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-[0_0_24px_-8px_rgba(244,63,94,0.65)] hover:brightness-110 disabled:opacity-50 transition-all"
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
            className="surface-card rounded-2xl border border-[var(--vd-rose-border)] bg-[var(--vd-rose-soft)] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <AlertOctagon className="h-4 w-4 vd-rose" />
                <span className="text-xs font-semibold vd-text">
                  Critical Slot Blocked: {slot.field_name} (
                  <code className="font-mono vd-rose">{slot.slot_id}</code>)
                </span>
                <SlotStateBadge state={slot.state} />
              </div>
              <span className="text-xs font-mono vd-muted">
                {slot.source_file}
              </span>
            </div>
            {slot.caveat && <p className="text-xs vd-text-2">{slot.caveat}</p>}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-xs font-medium vd-muted mb-1">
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
                  className="w-full rounded-lg vd-input px-3 py-1.5 text-xs font-num"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium vd-muted mb-1">
                  Mandatory Verification Rationale
                </label>
                <input
                  type="text"
                  disabled={!canResolve || busy}
                  value={slotOverrideRationale}
                  onChange={(e) => setSlotOverrideRationale(e.target.value)}
                  className="w-full rounded-lg vd-input px-3 py-1.5 text-xs"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  disabled={!canResolve || busy}
                  onClick={() => handleOverrideMissingSlot(slot.slot_id)}
                  className="w-full rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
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
        <div className="surface-card rounded-2xl p-10 text-center space-y-2">
          <ShieldCheck className="mx-auto h-8 w-8 vd-emerald" />
          <h3 className="text-sm font-semibold vd-text">
            Zero Active Source Conflicts
          </h3>
          <p className="text-xs vd-muted max-w-md mx-auto">
            All ingested slots agree across tiers. Click Inject Adversarial Conflict to verify live HARD_BLOCK gating and unlock audit trails.
          </p>
        </div>
      )}

      {/* Non-Destructive Override Lineage */}
      {deal.overrides.length > 0 && (
        <div className="surface-card rounded-2xl overflow-hidden">
          <div className="px-5 py-3 border-b border-[var(--vd-border)] flex items-center justify-between">
            <h3 className="text-xs font-semibold vd-text flex items-center gap-2">
              <History className="h-4 w-4 vd-accent" />
              Non-Destructive Override Lineage ({deal.overrides.length})
            </h3>
            <span className="text-xs font-mono vd-muted">
              RAW IMMUTABLE
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="vd-thead border-b border-[var(--vd-border)] font-medium vd-muted">
                  <th className="py-2.5 px-4">Version / ID</th>
                  <th className="py-2.5 px-3">Slot</th>
                  <th className="py-2.5 px-3">Original → Revised</th>
                  <th className="py-2.5 px-3">Reviewer &amp; Rationale</th>
                  <th className="py-2.5 px-4">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--vd-border-soft)]">
                {deal.overrides.map((ov) => (
                  <tr
                    key={ov.override_id}
                    className="hover:bg-[var(--vd-surface-hover)]"
                  >
                    <td className="py-2.5 px-4 font-mono vd-muted whitespace-nowrap">
                      v{ov.version} · {ov.override_id}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-semibold vd-text">
                      {ov.slot_id}
                    </td>
                    <td className="py-2.5 px-3 font-num whitespace-nowrap">
                      <span className="vd-dim line-through">
                        {ov.original_value || "MISSING"}
                      </span>
                      <ArrowRight className="inline h-3 w-3 mx-1.5 vd-dim" />
                      <span className="font-bold vd-emerald">{ov.revised_value}</span>
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="font-semibold vd-text">{ov.reviewer}</p>
                      <p className="vd-muted">{ov.rationale}</p>
                    </td>
                    <td className="py-2.5 px-4 font-num vd-muted whitespace-nowrap">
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
