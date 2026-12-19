"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Lock,
} from "lucide-react";

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];
import { SlotStateBadge, TierBadge } from "@/components/common/StatusBadges";
import { useToast } from "@/components/common/ToastProvider";
import { SpotlightGlass } from "@/components/motion/SpotlightGlass";
import { playBlockThud, playVerifyChord } from "@/components/motion/sound";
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
    return "Tentative DCM pipeline working";
  }
  if (tier === "T5" || low.includes("portal")) {
    return "Unverified external portal";
  }
  if (tier === "T1") return "Offer document (RHP)";
  if (tier === "T2") return "Exchange / rating";
  if (tier === "T3") return "Anchor / press";
  return "Source";
}

function ConflictRow({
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
      ? "DCM evaluates conservative headroom on tentative pipeline ₹2,345.66 Cr while logging booked CME (₹902.71 Cr)."
      : conflict.slot_id === "listing_exchange"
        ? "Confirmed dual BSE & NSE listing directly from T1 RHP cover page and NSE parameters."
        : `Confirmed authoritative ${conflict.tier_winner_tier} value (${conflict.tier_winner_value}) with source check.`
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
    <motion.article
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0, overflow: "hidden" }}
      transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
      className="py-6 space-y-4"
    >
      {/* Quiet Incident Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span
            className={cn(
              "h-2 w-2 rounded-full shrink-0",
              conflict.is_blocking
                ? "bg-[var(--vd-vermilion)]"
                : isResolved
                  ? "bg-[var(--vd-sage)]"
                  : "bg-[var(--vd-ochre)]"
            )}
          />
          <span className="font-mono text-sm font-medium ink">
            {conflict.slot_id}
          </span>
          <span className="ink-muted">
            {conflict.conflict_class.replace(/_/g, " ").toLowerCase()}
          </span>
          {conflict.is_blocking ? (
            <span className="tone-vermilion font-medium">Blocking</span>
          ) : isResolved ? (
            <span className="tone-sage font-medium">Resolved</span>
          ) : (
            <span className="tone-ochre">Auto-explained</span>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs font-num">
          {conflict.delta !== null && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--vd-vermilion-border)] bg-[var(--vd-vermilion-soft)] px-2.5 py-0.5 tone-vermilion font-semibold">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--vd-vermilion)] vd-pulse-dot" />
              Δ {conflict.delta}
            </span>
          )}
          <span className="ink-muted">Raw values immutable</span>
        </div>
      </div>

      <p className="text-[13px] ink-2 leading-relaxed max-w-[78ch]">
        {conflict.explanation}
      </p>

      {/* Side-by-Side Frosted Glass Comparison */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <label
          className={cn(
            "glass-tile rounded-xl p-4 cursor-pointer flex items-start justify-between gap-3 transition-all duration-150",
            !useCustom && selectedChoice === conflict.tier_winner_value
              ? "border-[var(--vd-brass-border)] bg-[var(--vd-brass-soft)]"
              : "hover:border-[var(--vd-hairline-strong)]"
          )}
        >
          <div className="flex items-start gap-3 min-w-0">
            <input
              type="radio"
              name={`choice-${conflict.conflict_id}`}
              checked={!useCustom && selectedChoice === conflict.tier_winner_value}
              disabled={!canResolve || isResolved}
              onChange={() => {
                setUseCustom(false);
                setSelectedChoice(conflict.tier_winner_value);
                if (isAuto) setShowOptionalForm(true);
              }}
              className="mt-1 accent-[var(--vd-brass)]"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 text-xs">
                <TierBadge tier={conflict.tier_winner_tier} />
                <span className="ink-2 font-medium">
                  {tierRoleCaption(
                    conflict.tier_winner_tier,
                    conflict.tier_winner_source
                  )}
                </span>
              </div>
              <p className="text-lg font-num font-medium ink">
                {conflict.tier_winner_value}
              </p>
              <p className="text-xs font-mono ink-muted truncate">
                {conflict.tier_winner_source}
              </p>
            </div>
          </div>
        </label>

        <label
          className={cn(
            "glass-tile rounded-xl p-4 cursor-pointer flex items-start justify-between gap-3 transition-all duration-150",
            !useCustom && selectedChoice === conflict.competing_value
              ? "border-[var(--vd-brass-border)] bg-[var(--vd-brass-soft)]"
              : "hover:border-[var(--vd-hairline-strong)]"
          )}
        >
          <div className="flex items-start gap-3 min-w-0">
            <input
              type="radio"
              name={`choice-${conflict.conflict_id}`}
              checked={!useCustom && selectedChoice === conflict.competing_value}
              disabled={!canResolve || isResolved}
              onChange={() => {
                setUseCustom(false);
                setSelectedChoice(conflict.competing_value);
                if (isAuto) setShowOptionalForm(true);
              }}
              className="mt-1 accent-[var(--vd-brass)]"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 text-xs">
                <TierBadge tier={conflict.competing_tier} />
                <span className="ink-2 font-medium">
                  {tierRoleCaption(
                    conflict.competing_tier,
                    conflict.competing_source
                  )}
                </span>
              </div>
              <p className="text-lg font-num font-medium ink">
                {conflict.competing_value}
              </p>
              <p className="text-xs font-mono ink-muted truncate">
                {conflict.competing_source}
              </p>
            </div>
          </div>
        </label>
      </div>

      {/* Resolution / Inline Form */}
      {isResolved ? (
        <div className="text-xs space-y-1 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="tone-sage font-medium">
              Selected: <span className="font-num">{conflict.selected_value}</span>
            </span>
            <span className="font-mono ink-muted">
              {conflict.resolved_by} · {conflict.resolved_ts}
            </span>
          </div>
          <p className="ink-2">{conflict.rationale}</p>
        </div>
      ) : isAuto && !showOptionalForm ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="ink-muted">
            Non-blocking variance. Source hierarchy preserved without silent overwrite.
          </span>
          {canResolve && (
            <button
              type="button"
              onClick={() => setShowOptionalForm(true)}
              className="inline-flex items-center gap-1 tone-brass font-medium hover:underline underline-offset-4"
            >
              <span>Log attestation</span>
              <ChevronDown className="h-3.5 w-3.5 stroke-[1.5]" />
            </button>
          )}
        </div>
      ) : formVisible ? (
        <form onSubmit={handleSubmit} className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium ink">
              {isAuto ? "Optional reviewer attestation" : "Reviewer rationale"}
            </span>
            <div className="flex items-center gap-4">
              <label className="inline-flex items-center gap-1.5 ink-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={useCustom}
                  disabled={!canResolve}
                  onChange={(e) => setUseCustom(e.target.checked)}
                  className="accent-[var(--vd-brass)]"
                />
                <span>Custom value</span>
              </label>
              {isAuto && (
                <button
                  type="button"
                  onClick={() => setShowOptionalForm(false)}
                  className="inline-flex items-center gap-0.5 ink-muted hover:ink"
                >
                  Hide <ChevronUp className="h-3.5 w-3.5 stroke-[1.5]" />
                </button>
              )}
            </div>
          </div>

          {useCustom && (
            <input
              type="text"
              value={customVal}
              onChange={(e) => setCustomVal(e.target.value)}
              placeholder="Enter verified value…"
              className="w-full max-w-sm rounded-md desk-input px-3 py-1.5 text-xs font-num"
            />
          )}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <input
              type="text"
              required
              aria-label="Resolution rationale"
              value={rationale}
              disabled={!canResolve}
              onChange={(e) => setRationale(e.target.value)}
              className="md:col-span-7 rounded-md desk-input px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              aria-label="Reviewer name"
              value={reviewer}
              disabled={!canResolve}
              onChange={(e) => setReviewer(e.target.value)}
              className="md:col-span-3 rounded-md desk-input px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={!canResolve || busy || !effectiveValue.trim()}
              className="md:col-span-2 btn-primary rounded-md px-3 py-2 text-xs font-medium whitespace-nowrap"
            >
              {conflict.is_blocking ? "Resolve & unlock" : "Log attestation"}
            </button>
          </div>
        </form>
      ) : null}
    </motion.article>
  );
}

export function ConflictsOverrideTab({
  deal,
  role,
  onDealUpdated,
}: ConflictsOverrideTabProps) {
  const prefersReduced = useReducedMotion();
  const { pushToast } = useToast();
  const [busy, setBusy] = useState(false);

  const missingCriticalSlots = useMemo(
    () =>
      Object.values(deal.slots).filter(
        (s) =>
          s.is_critical && (s.state === "NOT_FOUND" || s.state === "REDACTED")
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
        description: "Switch to IC or Analyst to inject conflicts.",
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
            "Adversarial conflict test: T5 portal disputes dual BSE/NSE listing.",
        },
        role
      );
      onDealUpdated(next);
      playBlockThud();
      pushToast({
        tone: "error",
        title: "Conflict injected",
        description: "Section 10 recommendation blocked until resolved.",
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
      playVerifyChord();
      pushToast({
        tone: next.hard_block ? "info" : "success",
        title: next.hard_block
          ? "Conflict resolved"
          : "Vault unlocked · gate open",
        description: next.hard_block
          ? `${next.hard_block_reasons.length} blocker(s) remain active.`
          : "All blocking conflicts cleared. WebGL stage cooled to Sapphire.",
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
      playVerifyChord();
      pushToast({
        tone: next.hard_block ? "info" : "success",
        title: "Override applied",
        description: `Slot ${slotId} updated.`,
        hash: next.audit_summary.chain_head_hash,
      });
    } catch (err) {
      pushToast({
        tone: "error",
        title: "Override rejected",
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SpotlightGlass className="rounded-2xl p-6 lg:p-7">
      <div className="space-y-6">
        {/* Clean Top Bar */}
      <div className="border-b desk-border pb-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-base font-medium ink">Conflict resolution</h2>
            <span
              className={cn(
                "text-xs font-num font-medium",
                openBlockersCount > 0 ? "tone-vermilion" : "tone-sage"
              )}
            >
              {openBlockersCount} open blocker{openBlockersCount === 1 ? "" : "s"}
            </span>
          </div>
          <p className="text-xs ink-2">
            Source discrepancies never auto-resolve silently. Authorized rationale is logged immutably to the SHA-256 chain.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {!canResolve && (
            <span className="inline-flex items-center gap-1.5 text-xs tone-ochre">
              <Lock className="h-3.5 w-3.5 stroke-[1.5]" />
              Read-only ({role})
            </span>
          )}
          <button
            type="button"
            disabled={!canInject || busy}
            onClick={handleInjectConflict}
            className="btn-ghost rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap"
          >
            Inject adversarial conflict
          </button>
        </div>
      </div>

      {/* Missing / Redacted Critical Slots */}
      <AnimatePresence initial={false}>
        {missingCriticalSlots.map((slot) => (
          <motion.div
            key={slot.slot_id}
            layout
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={
              prefersReduced
                ? { opacity: 0 }
                : { opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0, overflow: "hidden" }
            }
            transition={{ duration: 0.26, ease: EASE_OUT_EXPO }}
            className="border-t-2 border-t-[var(--vd-vermilion)] border-b desk-border py-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-medium ink">
                  Missing critical slot: {slot.field_name}
                </span>
                <span className="font-mono ink-muted">{slot.slot_id}</span>
                <SlotStateBadge state={slot.state} />
              </div>
              <span className="font-mono ink-muted">{slot.source_file}</span>
            </div>
            {slot.caveat && <p className="text-xs ink-2">{slot.caveat}</p>}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
              <input
                type="text"
                aria-label={`Verified value for ${slot.slot_id}`}
                disabled={!canResolve || busy}
                value={slotOverrideVals[slot.slot_id] ?? "50.880"}
                onChange={(e) =>
                  setSlotOverrideVals((prev) => ({
                    ...prev,
                    [slot.slot_id]: e.target.value,
                  }))
                }
                className="md:col-span-2 rounded-md desk-input px-3 py-2 text-xs font-num"
              />
              <input
                type="text"
                aria-label={`Override rationale for ${slot.slot_id}`}
                disabled={!canResolve || busy}
                value={slotOverrideRationale}
                onChange={(e) => setSlotOverrideRationale(e.target.value)}
                className="md:col-span-7 rounded-md desk-input px-3 py-2 text-xs"
              />
              <button
                type="button"
                disabled={!canResolve || busy}
                onClick={() => handleOverrideMissingSlot(slot.slot_id)}
                className="md:col-span-3 btn-primary rounded-md px-3 py-2 text-xs font-medium whitespace-nowrap"
              >
                Apply verified override
              </button>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>

      {/* Conflicts Feed */}
      {deal.conflicts.length > 0 ? (
        <div className="divide-y divide-[var(--vd-hairline)] border-b desk-border">
          <AnimatePresence initial={false}>
            {[...deal.conflicts]
              .sort((a, b) => Number(b.is_blocking) - Number(a.is_blocking))
              .map((cf) => (
                <ConflictRow
                  key={cf.conflict_id}
                  conflict={cf}
                  canResolve={canResolve}
                  busy={busy}
                  onResolve={handleResolveConflict}
                />
              ))}
          </AnimatePresence>
        </div>
      ) : (
        <div className="py-16 text-center space-y-2 border-b desk-border">
          <p className="text-sm font-medium ink">No active source conflicts</p>
          <p className="text-xs ink-muted max-w-md mx-auto">
            All extracted slots agree across tiers. Click Inject adversarial conflict to test blocking and resolution flow.
          </p>
        </div>
      )}

      {/* Override Lineage Table */}
      {deal.overrides.length > 0 && (
        <div className="space-y-3 pt-2">
          <div className="flex items-baseline justify-between">
            <h3 className="text-sm font-medium ink">
              Override lineage ({deal.overrides.length})
            </h3>
            <span className="text-xs ink-muted">Originals preserved verbatim</span>
          </div>
          <div className="overflow-x-auto border-t desk-border">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b desk-border font-medium ink-muted">
                  <th className="py-2.5 pr-4">Version</th>
                  <th className="py-2.5 pr-4">Slot</th>
                  <th className="py-2.5 pr-4">Change</th>
                  <th className="py-2.5 pr-4">Reviewer &amp; rationale</th>
                  <th className="py-2.5">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--vd-hairline)]">
                {deal.overrides.map((ov) => (
                  <tr key={ov.override_id} className="row-hover">
                    <td className="py-3 pr-4 font-mono ink-muted whitespace-nowrap">
                      v{ov.version} · {ov.override_id}
                    </td>
                    <td className="py-3 pr-4 font-mono font-medium ink">
                      {ov.slot_id}
                    </td>
                    <td className="py-3 pr-4 font-num whitespace-nowrap">
                      <span className="ink-muted line-through">
                        {ov.original_value || "Missing"}
                      </span>
                      <ArrowRight className="inline h-3 w-3 mx-1.5 ink-muted stroke-[1.5]" />
                      <span className="font-medium tone-sage">{ov.revised_value}</span>
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-medium ink">{ov.reviewer}</p>
                      <p className="ink-2">{ov.rationale}</p>
                    </td>
                    <td className="py-3 font-num ink-muted whitespace-nowrap">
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
    </SpotlightGlass>
  );
}
