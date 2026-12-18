"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  Activity,
  AlertOctagon,
  Compass,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { AnimatedNumber } from "@/components/common/AnimatedNumber";
import {
  cn,
  getConclusionGateLabel,
  toNumber,
} from "@/lib/utils";
import { DealState, DemoProfile, TabKey, UserRole } from "@/types/veridesk";

interface CommandHeaderProps {
  deal: DealState;
  activeProfile: DemoProfile | "custom";
  activeRole: UserRole;
  activeTab: TabKey;
  loading: boolean;
  onSelectProfile: (profile: DemoProfile) => void;
  onOpenUpload: () => void;
  onChangeRole: (role: UserRole) => void;
  onSelectTab: (tab: TabKey) => void;
  onOpenTour: () => void;
  tourOpen: boolean;
}

const PROFILE_OPTIONS: Array<{
  id: DemoProfile;
  label: string;
  tag?: string;
}> = [
  { id: "tonbo_mainboard", label: "Tonbo Imaging", tag: "Mainboard" },
  { id: "synthetic_sme", label: "Precision Aero (Synthetic SME)" },
  { id: "adversarial_hard_block", label: "Adversarial", tag: "HARD_BLOCK" },
];

const ROLE_OPTIONS: Array<{
  id: UserRole;
  label: string;
  hint: string;
}> = [
  { id: "IC_APPROVER", label: "IC_APPROVER", hint: "Full Access + Approval" },
  { id: "ANALYST", label: "ANALYST", hint: "T4 Capital Masked" },
  { id: "AUDITOR", label: "AUDITOR", hint: "Read-Only + Hash Verify" },
];

const TABS: Array<{ id: TabKey; label: string; step: string }> = [
  { id: "ingestion", step: "01", label: "Ingestion & Firewall" },
  { id: "facts", step: "02", label: "Cited Facts & Crops" },
  { id: "analytics", step: "03", label: "Analytics & Policy" },
  { id: "conflicts", step: "04", label: "Conflicts & Override" },
  { id: "deliverables", step: "05", label: "Deliverables & Audit" },
];

export function CommandHeader({
  deal,
  activeProfile,
  activeRole,
  activeTab,
  loading,
  onSelectProfile,
  onOpenUpload,
  onChangeRole,
  onSelectTab,
  onOpenTour,
  tourOpen,
}: CommandHeaderProps) {
  const gate = getConclusionGateLabel(deal);
  const issuerName =
    deal.slots.issuer_name?.text_value ||
    deal.slots.issuer_name?.raw_text ||
    deal.deal_id;
  const symbol =
    deal.slots.symbol?.text_value || deal.slots.symbol?.raw_text || "IPO";

  const netIssueCr = toNumber(
    deal.metrics.net_issue_size_cr?.result_decimal ??
      deal.metrics.gross_issue_size_cr?.result_decimal,
    0
  );
  const grossIssueCr = toNumber(
    deal.metrics.gross_issue_size_cr?.result_decimal,
    0
  );
  const mcapCr = toNumber(deal.metrics.post_issue_mc_upper_cr?.result_decimal, 0);
  const upperPe = deal.metrics.upper_pe_fy26?.result_decimal
    ? toNumber(deal.metrics.upper_pe_fy26.result_decimal, 0)
    : null;

  const limitRuleId =
    deal.deal_profile === "SME" ? "LIM_SME_1_5" : "LIM_MAINBOARD_15";
  const limitCheck = deal.compliance_checks.find(
    (c) => c.rule_id === limitRuleId
  );
  const headroomCr = limitCheck?.headroom
    ? toNumber(limitCheck.headroom, 0)
    : 0;
  const utilPct = limitCheck?.utilization_pct
    ? toNumber(limitCheck.utilization_pct, 0)
    : 0;
  const isBreached = headroomCr < 0 || limitCheck?.status === "FAIL";

  const cal = deal.confidence_calibration_summary;
  const avgConfPct = toNumber(cal.avg_empirical_conf, 0) * 100;
  const totalMs =
    typeof deal.stage_timings_ms?.total_ms === "number"
      ? deal.stage_timings_ms.total_ms
      : null;
  const openConflictsCount = deal.conflicts.filter(
    (c) => c.is_blocking || c.resolution_status === "OPEN"
  ).length;

  return (
    <header className="hero-grid-bg text-white border-b border-white/10">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 pt-3.5 pb-5">
        {/* Top Row: Brand, Deal Switcher, Role Switcher, Gate Pill, 90s Tour */}
        <div className="flex flex-wrap min-[1420px]:flex-nowrap items-center justify-between gap-2 pb-3.5 border-b border-white/10">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#5B2C6F] to-[#312E81] border border-white/20 shadow-inner shrink-0">
              <ShieldCheck className="h-4.5 w-4.5 text-white stroke-[1.75]" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold tracking-tight text-white whitespace-nowrap">
                  VeriDesk DCM
                </span>
                <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[9.5px] font-mono font-medium text-indigo-200 border border-white/10 whitespace-nowrap">
                  AU SFB · PS2 TERMINAL
                </span>
              </div>
              <p className="text-[10px] text-slate-300/80 whitespace-nowrap hidden 2xl:block">
                Institutional IPO Working &amp; IC Note Governance Engine
              </p>
              <p className="text-[10px] text-slate-300/80 whitespace-nowrap 2xl:hidden">
                IPO Working &amp; IC Note Engine
              </p>
            </div>
          </div>

          {/* Demo Profile Switcher + Upload */}
          <div className="flex flex-wrap min-[1420px]:flex-nowrap items-center gap-1 rounded-xl bg-white/[0.06] p-1 border border-white/10">
            {PROFILE_OPTIONS.map((p) => {
              const selected = activeProfile === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={loading}
                  onClick={() => onSelectProfile(p.id)}
                  className={cn(
                    "relative rounded-lg px-2 py-1 text-[10.5px] font-medium transition-colors flex items-center gap-1 whitespace-nowrap",
                    selected
                      ? "text-white"
                      : "text-slate-300 hover:text-white hover:bg-white/[0.05]"
                  )}
                >
                  {selected && (
                    <motion.span
                      layoutId="activeProfilePill"
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-gradient-to-r from-[#5B2C6F] to-[#312E81] border border-white/20 shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{p.label}</span>
                  {p.tag && (
                    <span
                      className={cn(
                        "relative z-10 rounded px-1 py-0.5 text-[8.5px] font-mono uppercase",
                        p.id === "adversarial_hard_block"
                          ? "bg-rose-500/25 text-rose-200"
                          : "bg-white/10 text-indigo-100"
                      )}
                    >
                      {p.tag}
                    </span>
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={onOpenUpload}
              className={cn(
                "rounded-lg px-2 py-1 text-[10.5px] font-medium transition-colors flex items-center gap-1 border whitespace-nowrap",
                activeProfile === "custom"
                  ? "bg-white text-[#0F1429] border-white"
                  : "border-white/15 bg-white/[0.04] text-indigo-100 hover:bg-white/10"
              )}
            >
              <Plus className="h-3 w-3 stroke-[1.75]" />
              <span>Upload Deal Pack</span>
            </button>
          </div>

          {/* Right Controls: Role Switcher, Conclusion Gate, 90s Walkthrough */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Role Switcher */}
            <div
              className="flex items-center rounded-lg bg-white/[0.06] p-0.5 border border-white/10"
              title="Switch RBAC view to inspect live confidentiality masking"
            >
              {ROLE_OPTIONS.map((r) => {
                const isRole = activeRole === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    disabled={loading}
                    onClick={() => onChangeRole(r.id)}
                    title={r.hint}
                    className={cn(
                      "relative rounded-md px-1.5 py-1 text-[10px] font-mono font-semibold transition-colors whitespace-nowrap",
                      isRole
                        ? "bg-white text-[#0F1429] shadow-sm"
                        : "text-slate-300 hover:text-white"
                    )}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>

            {/* Conclusion Gate Pill */}
            <div
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[10.5px] font-mono font-semibold whitespace-nowrap",
                gate.tone === "crimson" &&
                  "bg-rose-950/70 border-rose-400/50 text-rose-100",
                gate.tone === "amber" &&
                  "bg-amber-950/60 border-amber-400/50 text-amber-100",
                gate.tone === "emerald" &&
                  "bg-emerald-950/60 border-emerald-400/50 text-emerald-100"
              )}
            >
              <span className="relative flex h-2 w-2">
                <span
                  className={cn(
                    "animate-ping absolute inline-flex h-full w-full rounded-full opacity-75",
                    gate.tone === "crimson" && "bg-rose-400",
                    gate.tone === "amber" && "bg-amber-400",
                    gate.tone === "emerald" && "bg-emerald-400"
                  )}
                />
                <span
                  className={cn(
                    "relative inline-flex rounded-full h-2 w-2",
                    gate.tone === "crimson" && "bg-rose-400",
                    gate.tone === "amber" && "bg-amber-400",
                    gate.tone === "emerald" && "bg-emerald-400"
                  )}
                />
              </span>
              {gate.label}
            </div>

            {/* 90s Judge Walkthrough Trigger */}
            <button
              type="button"
              onClick={onOpenTour}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-all border shadow-sm whitespace-nowrap",
                tourOpen
                  ? "bg-amber-400 text-[#0F1429] border-amber-300"
                  : "bg-gradient-to-r from-[#5B2C6F] to-[#4338CA] text-white border-white/25 hover:brightness-110"
              )}
            >
              <Compass className="h-3.5 w-3.5 stroke-[1.75]" />
              <span>90s Judge Walkthrough</span>
            </button>
          </div>
        </div>

        {/* Deal Identity & Status Strip */}
        <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-indigo-500/20 border border-indigo-400/30 px-2 py-0.5 text-[11px] font-mono font-semibold text-indigo-100">
                {symbol}
              </span>
              <span className="rounded bg-white/10 px-2 py-0.5 text-[11px] font-mono text-slate-200">
                {deal.deal_profile}
              </span>
              <span className="rounded bg-white/10 px-2 py-0.5 text-[11px] font-mono text-slate-200">
                {deal.deal_id} · v{deal.calc_version}
              </span>
              {deal.role_context.capital_base.masked && (
                <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 border border-amber-400/40 px-2 py-0.5 text-[10px] font-mono font-semibold text-amber-200">
                  <Lock className="h-3 w-3" />
                  [MASKED · ROLE RESTRICTED: {activeRole}]
                </span>
              )}
              {loading && (
                <span className="inline-flex items-center gap-1 text-[11px] font-mono text-indigo-200">
                  <RefreshCw className="h-3 w-3 animate-spin" />
                  Syncing DAG...
                </span>
              )}
            </div>
            <h1 className="mt-1.5 text-xl sm:text-2xl font-bold tracking-tight text-white">
              {issuerName}
            </h1>
            <p className="mt-0.5 text-xs text-slate-300/90 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                Exchange:{" "}
                <strong className="font-mono text-white">
                  {deal.slots.listing_exchange?.text_value ||
                    deal.slots.listing_exchange?.raw_text ||
                    "—"}
                </strong>
              </span>
              <span>·</span>
              <span>
                Price Band:{" "}
                <strong className="font-mono text-white">
                  ₹{deal.slots.lower_price_band?.decimal_value || "—"}–₹
                  {deal.slots.upper_price_band?.decimal_value || "—"}
                </strong>
              </span>
              <span>·</span>
              <span>
                Proposed Bid:{" "}
                <strong className="font-mono text-white">
                  ₹{deal.bid_params.proposed_bid_cr} Cr
                </strong>
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-1 text-slate-300">
                <UserCheck className="h-3.5 w-3.5 text-emerald-300" />
                Decision-Support Only (Human IC Sign-Off Required)
              </span>
            </p>
          </div>

          {deal.hard_block && deal.hard_block_reasons.length > 0 && (
            <div className="rounded-lg border border-rose-400/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-100 max-w-md">
              <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-rose-200">
                <AlertOctagon className="h-3.5 w-3.5 shrink-0" />
                <span>
                  ACTIVE HARD_BLOCK ({deal.hard_block_reasons.length} trigger
                  {deal.hard_block_reasons.length > 1 ? "s" : ""})
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-rose-100/90 line-clamp-2 font-mono">
                {deal.hard_block_reasons[0]}
              </p>
            </div>
          )}
        </div>

        {/* 4 Animated KPI Summary Tiles */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Tile 1: Net Issue Size */}
          <div className="rounded-xl bg-white/[0.06] border border-white/12 p-3.5 backdrop-blur-sm">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-300">
              <span>Net Issue Size</span>
              <span className="font-mono text-[10px] text-indigo-200">
                {deal.slots.fresh_issue_shares?.state === "NIL"
                  ? "100% OFS"
                  : deal.deal_profile === "SME"
                    ? "100% FRESH"
                    : "MIXED"}
              </span>
            </div>
            <div className="mt-1.5 text-xl font-bold text-white tracking-tight">
              {netIssueCr > 0 ? (
                <AnimatedNumber value={netIssueCr} decimals={2} prefix="₹" suffix=" Cr" />
              ) : (
                <span className="font-num text-rose-300">BLOCKED</span>
              )}
            </div>
            <div className="mt-1 text-[11px] font-num text-slate-300/85">
              Gross: ₹{grossIssueCr.toFixed(2)} Cr · Drift ₹
              {toNumber(
                deal.metrics.issue_size_identity_drift_cr?.result_decimal,
                0
              ).toFixed(2)}
            </div>
          </div>

          {/* Tile 2: Post-Issue MCap */}
          <div className="rounded-xl bg-white/[0.06] border border-white/12 p-3.5 backdrop-blur-sm">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-300">
              <span>Post-Issue MCap (Upper)</span>
              <span className="font-mono text-[10px] text-indigo-200">
                {deal.metrics.post_issue_free_float_pct?.display_value || "—"} FF
              </span>
            </div>
            <div className="mt-1.5 text-xl font-bold text-white tracking-tight">
              {mcapCr > 0 ? (
                <AnimatedNumber value={mcapCr} decimals={2} prefix="₹" suffix=" Cr" />
              ) : (
                <span className="font-num text-rose-300">BLOCKED</span>
              )}
            </div>
            <div className="mt-1 text-[11px] font-num text-slate-300/85">
              FY26 Upper P/E:{" "}
              {upperPe !== null ? `${upperPe.toFixed(2)}x` : "BLOCKED"} ·{" "}
              OFS-Safe P/B:{" "}
              {deal.metrics.ofs_safe_pb_fy26?.display_value || "—"}
            </div>
          </div>

          {/* Tile 3: Mainboard / SME Headroom */}
          <div
            className={cn(
              "rounded-xl border p-3.5 backdrop-blur-sm transition-colors",
              isBreached
                ? "bg-rose-950/60 border-rose-400/50"
                : "bg-white/[0.06] border-white/12"
            )}
          >
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-300">
              <span>
                {deal.deal_profile === "SME"
                  ? "SME Cap Headroom (1.5% NW)"
                  : "Mainboard Headroom (15% NW)"}
              </span>
              <span
                className={cn(
                  "font-mono text-[10px] font-semibold",
                  isBreached ? "text-rose-200" : "text-emerald-300"
                )}
              >
                {utilPct.toFixed(2)}% util
              </span>
            </div>
            <div
              className={cn(
                "mt-1.5 text-xl font-bold tracking-tight",
                isBreached ? "text-rose-200" : "text-white"
              )}
            >
              <AnimatedNumber value={headroomCr} decimals={2} prefix="₹" suffix=" Cr" />
            </div>
            <div className="mt-1 text-[11px] font-num text-slate-300/85">
              {limitCheck?.threshold || "Cap"} ·{" "}
              {isBreached ? "BREACH -> HARD_BLOCK" : "Within Envelope"}
            </div>
          </div>

          {/* Tile 4: Extraction & LO Parity */}
          <div className="rounded-xl bg-white/[0.06] border border-white/12 p-3.5 backdrop-blur-sm">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-300">
              <span>Extraction &amp; LO Parity</span>
              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-300">
                <Sparkles className="h-3 w-3" />
                Decimal-28
              </span>
            </div>
            <div className="mt-1.5 text-xl font-bold text-white tracking-tight flex items-baseline gap-2">
              <AnimatedNumber value={avgConfPct} decimals={1} suffix="%" />
              <span className="text-xs font-num font-normal text-indigo-200">
                ({cal.critical_slots_verified}/{cal.critical_slots_total} crit)
              </span>
            </div>
            <div className="mt-1 text-[11px] font-num text-slate-300/85 flex items-center gap-2">
              <Activity className="h-3 w-3 text-emerald-300 shrink-0" />
              <span>
                LO Drift &le; 1e-9{totalMs !== null ? ` · ${totalMs}ms` : ""}
              </span>
            </div>
          </div>
        </div>

        {/* Navigation Tab Bar with Framer Motion layoutId */}
        <nav
          aria-label="VeriDesk Terminal Views"
          className="mt-4 flex flex-wrap items-center gap-1.5 pt-1"
        >
          {TABS.map((t) => {
            const isActive = activeTab === t.id;
            const showAlertBadge =
              t.id === "conflicts" && openConflictsCount > 0;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTab(t.id)}
                className={cn(
                  "relative rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors flex items-center gap-2",
                  isActive
                    ? "text-[#0F1429]"
                    : "text-slate-300 hover:text-white hover:bg-white/[0.06]"
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="activeTerminalTab"
                    transition={{ type: "spring", stiffness: 400, damping: 34 }}
                    className="absolute inset-0 rounded-lg bg-[#F4F6FA] shadow-sm"
                  />
                )}
                <span
                  className={cn(
                    "relative z-10 font-mono text-[10px]",
                    isActive ? "text-[#5B2C6F]" : "text-indigo-300"
                  )}
                >
                  {t.step}
                </span>
                <span className="relative z-10">{t.label}</span>
                {showAlertBadge && (
                  <span
                    className={cn(
                      "relative z-10 rounded-full px-1.5 py-0.2 text-[10px] font-mono font-bold",
                      isActive
                        ? "bg-[#BE123C] text-white"
                        : "bg-rose-500/80 text-white"
                    )}
                  >
                    {openConflictsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
