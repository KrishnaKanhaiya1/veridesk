"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  Activity,
  AlertOctagon,
  Compass,
  Lock,
  Moon,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCheck,
} from "lucide-react";
import { AnimatedNumber } from "@/components/common/AnimatedNumber";
import { cn, getConclusionGateLabel, toNumber } from "@/lib/utils";
import { DealState, DemoProfile, TabKey, UserRole } from "@/types/veridesk";

interface CommandHeaderProps {
  deal: DealState;
  activeProfile: DemoProfile | "custom";
  activeRole: UserRole;
  activeTab: TabKey;
  theme: "obsidian" | "light";
  loading: boolean;
  onSelectProfile: (profile: DemoProfile) => void;
  onOpenUpload: () => void;
  onChangeRole: (role: UserRole) => void;
  onSelectTab: (tab: TabKey) => void;
  onToggleTheme: () => void;
  onOpenTour: () => void;
  tourOpen: boolean;
}

const PROFILE_OPTIONS: Array<{
  id: DemoProfile;
  label: string;
}> = [
  { id: "tonbo_mainboard", label: "Tonbo Mainboard" },
  { id: "synthetic_sme", label: "Precision Aero · SME" },
  { id: "adversarial_hard_block", label: "Adversarial" },
];

const ROLE_OPTIONS: Array<{
  id: UserRole;
  label: string;
  hint: string;
}> = [
  { id: "IC_APPROVER", label: "IC", hint: "IC_APPROVER · Full Access + Sign-Off" },
  { id: "ANALYST", label: "Analyst", hint: "ANALYST · T4 Capital Base Masked" },
  { id: "AUDITOR", label: "Auditor", hint: "AUDITOR · Read-Only + Hash Verify" },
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
  theme,
  loading,
  onSelectProfile,
  onOpenUpload,
  onChangeRole,
  onSelectTab,
  onToggleTheme,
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

  const formulaCount = deal.excel_formula_count ?? 0;
  const cal = deal.confidence_calibration_summary;
  const totalMs =
    typeof deal.stage_timings_ms?.total_ms === "number"
      ? deal.stage_timings_ms.total_ms
      : null;
  const openConflictsCount = deal.conflicts.filter(
    (c) => c.is_blocking || c.resolution_status === "OPEN"
  ).length;

  const issueStructureTag =
    deal.slots.fresh_issue_shares?.state === "NIL"
      ? "100% OFS"
      : deal.deal_profile === "SME"
        ? "100% FRESH"
        : "MIXED ISSUE";
  const rawRoute = deal.issue_route || "REG_6_1";
  const routeTag = rawRoute.replace(/^REG_(\d+)_(\d+)$/, "REG $1($2)");

  return (
    <header
      className="hero-grid-bg text-white border-b border-white/[0.08]"
      data-command-header="true"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 pt-3 pb-3.5">
        {/* Strictly Single-Row Top Bar (>= 1366px) */}
        <div
          data-header-top-row="true"
          className="flex flex-nowrap items-center justify-between gap-2.5 pb-3 border-b border-white/[0.08] overflow-x-auto no-scrollbar"
        >
          {/* Left: Wordmark */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500/90 to-violet-600/90 border border-white/20 shadow-[0_0_20px_rgba(99,102,241,0.35)] shrink-0">
              <ShieldCheck className="h-4 w-4 text-white stroke-[1.75]" />
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="text-[13.5px] font-bold tracking-tight text-white whitespace-nowrap">
                  VeriDesk DCM
                </span>
                <span className="hidden 2xl:inline-block rounded-md bg-white/[0.07] px-1.5 py-0.5 text-[10px] font-mono font-medium text-indigo-200 border border-white/[0.1] whitespace-nowrap">
                  PS2
                </span>
              </div>
              <p className="hidden min-[1440px]:block text-[10.5px] text-slate-400 whitespace-nowrap">
                Institutional IPO Workbench
              </p>
            </div>
          </div>

          {/* Center: Deal Switcher Segmented Control */}
          <div className="flex flex-nowrap items-center gap-1 rounded-xl bg-white/[0.05] p-1 border border-white/[0.08] shrink-0">
            {PROFILE_OPTIONS.map((p) => {
              const selected = activeProfile === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={loading}
                  onClick={() => onSelectProfile(p.id)}
                  className={cn(
                    "relative rounded-lg px-2.5 py-1 text-[11.5px] font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap",
                    selected
                      ? "text-white"
                      : "text-slate-300 hover:text-white hover:bg-white/[0.04]"
                  )}
                >
                  {selected && (
                    <motion.span
                      layoutId="activeProfilePill"
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                      className={cn(
                        "absolute inset-0 rounded-lg border border-white/20 shadow-sm",
                        p.id === "adversarial_hard_block"
                          ? "bg-gradient-to-r from-rose-600/90 to-rose-800/90"
                          : p.id === "synthetic_sme"
                            ? "bg-gradient-to-r from-emerald-600/90 to-teal-700/90"
                            : "bg-gradient-to-r from-indigo-600/90 to-violet-700/90"
                      )}
                    />
                  )}
                  <span
                    className={cn(
                      "relative z-10 h-1.5 w-1.5 rounded-full shrink-0",
                      p.id === "adversarial_hard_block"
                        ? "bg-rose-400"
                        : p.id === "synthetic_sme"
                          ? "bg-emerald-400"
                          : "bg-indigo-300"
                    )}
                  />
                  <span className="relative z-10">{p.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={onOpenUpload}
              className={cn(
                "rounded-lg px-2.5 py-1 text-[11.5px] font-medium transition-colors flex items-center gap-1 border whitespace-nowrap",
                activeProfile === "custom"
                  ? "bg-white text-[#070B14] border-white"
                  : "border-white/[0.12] bg-white/[0.03] text-indigo-200 hover:bg-white/[0.08]"
              )}
            >
              <Plus className="h-3 w-3 stroke-[1.75]" />
              <span>Upload</span>
            </button>
          </div>

          {/* Right: RBAC Segmented Pill, Gate Pill, 90s Tour, Theme Toggle */}
          <div className="flex flex-nowrap items-center gap-2 shrink-0">
            <div
              className="flex flex-nowrap items-center rounded-lg bg-white/[0.05] p-0.5 border border-white/[0.08]"
              title="Switch RBAC role to verify live T4 capital base masking"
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
                      "rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap",
                      isRole
                        ? "bg-white text-[#070B14] shadow-sm"
                        : "text-slate-300 hover:text-white"
                    )}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>

            {/* Live Conclusion Gate Pill */}
            <div
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-num font-bold whitespace-nowrap tracking-wide",
                gate.tone === "crimson" &&
                  "bg-rose-500/15 border-rose-400/45 text-rose-200 shadow-[0_0_16px_rgba(244,63,94,0.25)]",
                gate.tone === "amber" &&
                  "bg-amber-500/15 border-amber-400/40 text-amber-200",
                gate.tone === "emerald" &&
                  "bg-emerald-500/15 border-emerald-400/40 text-emerald-200"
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

            {/* 90s Judge Tour */}
            <button
              type="button"
              onClick={onOpenTour}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11.5px] font-semibold transition-all border whitespace-nowrap",
                tourOpen
                  ? "bg-indigo-500 text-white border-indigo-300/70 shadow-[0_0_16px_rgba(99,102,241,0.45)]"
                  : "bg-white/[0.06] text-indigo-100 border-white/[0.12] hover:bg-white/[0.12]"
              )}
            >
              <Compass className="h-3.5 w-3.5 stroke-[1.75]" />
              <span>90s Tour</span>
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={onToggleTheme}
              title={
                theme === "obsidian"
                  ? "Switch to Executive Light mode"
                  : "Switch to Kinetic Obsidian mode"
              }
              aria-label="Toggle color theme"
              className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-white/[0.12] bg-white/[0.05] text-slate-200 hover:bg-white/[0.12] hover:text-white transition-colors shrink-0"
            >
              {theme === "obsidian" ? (
                <Sun className="h-3.5 w-3.5 stroke-[1.75]" />
              ) : (
                <Moon className="h-3.5 w-3.5 stroke-[1.75]" />
              )}
            </button>
          </div>
        </div>

        {/* Hero Sub-Strip: Deal Title + Single Clean Spec Pill */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-[21px] font-bold tracking-tight text-white truncate">
                {issuerName}
              </h1>
              <span className="rounded-md bg-white/[0.07] border border-white/[0.1] px-2 py-0.5 text-[11px] font-num font-medium text-indigo-200 whitespace-nowrap">
                {symbol} · v{deal.calc_version} · {deal.deal_profile} ·{" "}
                {routeTag} · {issueStructureTag}
              </span>
              {deal.role_context.capital_base.masked && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 border border-amber-400/40 px-2 py-0.5 text-[11px] font-medium text-amber-200">
                  <Lock className="h-3 w-3" />
                  T4 Masked ({activeRole})
                </span>
              )}
              {loading && (
                <span className="inline-flex items-center gap-1 text-[11px] text-indigo-300">
                  <RefreshCw className="h-3 w-3 animate-spin" />
                  Syncing
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[11.5px] text-slate-400 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-num">
              <span>
                {deal.slots.listing_exchange?.text_value ||
                  deal.slots.listing_exchange?.raw_text ||
                  "Exchange TBD"}
              </span>
              <span className="text-slate-600">·</span>
              <span>
                Band ₹{deal.slots.lower_price_band?.decimal_value || "—"}–₹
                {deal.slots.upper_price_band?.decimal_value || "—"}
              </span>
              <span className="text-slate-600">·</span>
              <span>
                Bid{" "}
                <strong className="text-slate-200 font-semibold">
                  ₹{deal.bid_params.proposed_bid_cr} Cr
                </strong>
              </span>
              <span className="text-slate-600">·</span>
              <span className="inline-flex items-center gap-1 text-slate-400">
                <UserCheck className="h-3 w-3 text-emerald-400" />
                Human Sign-Off Required
              </span>
            </p>
          </div>

          {deal.hard_block && deal.hard_block_reasons.length > 0 && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/55 px-3 py-1.5 text-[11px] text-rose-100 max-w-md shrink-0 shadow-[0_0_24px_-8px_rgba(244,63,94,0.45)]">
              <div className="flex items-center gap-1.5 font-semibold text-rose-300">
                <AlertOctagon className="h-3.5 w-3.5 shrink-0" />
                <span>
                  HARD_BLOCK ({deal.hard_block_reasons.length} active trigger
                  {deal.hard_block_reasons.length > 1 ? "s" : ""})
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-rose-100/85 truncate max-w-[360px]">
                {deal.hard_block_reasons[0]}
              </p>
            </div>
          )}
        </div>

        {/* 4 Luminous KPI Cards */}
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {/* Card 1: Net Issue Size */}
          <div className="relative overflow-hidden rounded-2xl bg-[#0D1322]/75 border border-white/[0.08] p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
            <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-indigo-500/80 via-indigo-400/30 to-transparent" />
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
              <span>Net Issue Size</span>
              <span className="font-num text-[11px] text-indigo-300">
                {issueStructureTag}
              </span>
            </div>
            <div className="mt-1 text-[21px] font-bold text-white tracking-[-0.02em] font-num">
              {netIssueCr > 0 ? (
                <AnimatedNumber value={netIssueCr} decimals={2} prefix="₹" suffix=" Cr" />
              ) : (
                <span className="text-rose-400">BLOCKED</span>
              )}
            </div>
            <div className="mt-0.5 text-[11px] font-num text-slate-400">
              Gross ₹{grossIssueCr.toFixed(2)} Cr · Drift ₹
              {toNumber(
                deal.metrics.issue_size_identity_drift_cr?.result_decimal,
                0
              ).toFixed(2)}
            </div>
          </div>

          {/* Card 2: Post-Issue MCap */}
          <div className="relative overflow-hidden rounded-2xl bg-[#0D1322]/75 border border-white/[0.08] p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
            <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-violet-500/80 via-violet-400/30 to-transparent" />
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
              <span>Post-Issue MCap</span>
              <span className="font-num text-[11px] text-violet-300">
                {deal.metrics.post_issue_free_float_pct?.display_value || "—"} FF
              </span>
            </div>
            <div className="mt-1 text-[21px] font-bold text-white tracking-[-0.02em] font-num">
              {mcapCr > 0 ? (
                <AnimatedNumber value={mcapCr} decimals={2} prefix="₹" suffix=" Cr" />
              ) : (
                <span className="text-rose-400">BLOCKED</span>
              )}
            </div>
            <div className="mt-0.5 text-[11px] font-num text-slate-400">
              P/E {upperPe !== null ? `${upperPe.toFixed(2)}x` : "BLOCKED"} ·{" "}
              OFS-Safe P/B {deal.metrics.ofs_safe_pb_fy26?.display_value || "—"}
            </div>
          </div>

          {/* Card 3: Active Envelope Headroom */}
          <div
            className={cn(
              "relative overflow-hidden rounded-2xl border p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-colors",
              isBreached
                ? "bg-rose-950/55 border-rose-500/45"
                : "bg-[#0D1322]/75 border-white/[0.08]"
            )}
          >
            <div
              className={cn(
                "absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r via-transparent to-transparent",
                isBreached ? "from-rose-500" : "from-emerald-400/85"
              )}
            />
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
              <span>
                {deal.deal_profile === "SME"
                  ? "SME Envelope Headroom"
                  : "Mainboard Headroom (15%)"}
              </span>
              <span
                className={cn(
                  "font-num text-[11px] font-semibold",
                  isBreached ? "text-rose-300" : "text-emerald-300"
                )}
              >
                {utilPct.toFixed(2)}% util
              </span>
            </div>
            <div
              className={cn(
                "mt-1 text-[21px] font-bold tracking-[-0.02em] font-num",
                isBreached ? "text-rose-200" : "text-white"
              )}
            >
              <AnimatedNumber value={headroomCr} decimals={2} prefix="₹" suffix=" Cr" />
            </div>
            <div className="mt-0.5 text-[11px] font-num text-slate-400 truncate">
              {isBreached
                ? "Limit Breach · HARD_BLOCK"
                : deal.hard_block
                  ? "Envelope OK · Gate Blocked"
                  : "Within Active Envelope"}
            </div>
          </div>

          {/* Card 4: Live Formulas & Precision */}
          <div className="relative overflow-hidden rounded-2xl bg-[#0D1322]/75 border border-white/[0.08] p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
            <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-400/80 via-indigo-400/30 to-transparent" />
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
              <span>Live Excel Formulas</span>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300">
                <Sparkles className="h-3 w-3" />
                Decimal-28
              </span>
            </div>
            <div className="mt-1 text-[21px] font-bold text-white tracking-[-0.02em] font-num flex items-baseline gap-2">
              <AnimatedNumber value={formulaCount} decimals={0} />
              <span className="text-[11.5px] font-medium text-indigo-300">
                live formulas
              </span>
            </div>
            <div className="mt-0.5 text-[11px] font-num text-slate-400 flex items-center gap-1.5">
              <Activity className="h-3 w-3 text-emerald-400 shrink-0" />
              <span>
                {cal.critical_slots_verified}/{cal.critical_slots_total} crit
                {totalMs !== null ? ` · ${totalMs}ms` : ""} · 0 #REF!
              </span>
            </div>
          </div>
        </div>

        {/* Navigation Tab Bar */}
        <nav
          aria-label="VeriDesk Terminal Views"
          className="mt-3 flex flex-wrap items-center gap-1.5"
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
                  "relative rounded-xl px-3.5 py-1.5 text-[12px] font-semibold transition-colors flex items-center gap-2 whitespace-nowrap",
                  isActive
                    ? "text-white"
                    : "text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]"
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="activeTerminalTab"
                    transition={{ type: "spring", stiffness: 400, damping: 34 }}
                    className="absolute inset-0 rounded-xl bg-white/[0.11] border border-white/[0.16] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                  />
                )}
                <span
                  className={cn(
                    "relative z-10 font-mono text-[10.5px]",
                    isActive ? "text-indigo-300" : "text-slate-500"
                  )}
                >
                  {t.step}
                </span>
                <span className="relative z-10">{t.label}</span>
                {showAlertBadge && (
                  <span className="relative z-10 rounded-full bg-rose-500 px-1.5 py-0 text-[10px] font-num font-bold text-white">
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
