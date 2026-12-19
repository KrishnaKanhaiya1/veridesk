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
  Search,
  ShieldCheck,
  Sun,
  UserCheck,
} from "lucide-react";
import { AnimatedNumber } from "@/components/common/AnimatedNumber";
import { SpotlightCard } from "@/components/common/SpotlightCard";
import { PipelineStepper } from "@/components/layout/PipelineStepper";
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
  onOpenPalette: () => void;
  onOpenTour: () => void;
  tourOpen: boolean;
}

const PROFILE_OPTIONS: Array<{
  id: DemoProfile;
  label: string;
}> = [
  { id: "tonbo_mainboard", label: "Tonbo" },
  { id: "synthetic_sme", label: "SME" },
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
  { id: "facts", step: "02", label: "X-Ray Evidence" },
  { id: "analytics", step: "03", label: "Valuation & Policy" },
  { id: "conflicts", step: "04", label: "Conflict Queue" },
  { id: "deliverables", step: "05", label: "IC Studio & Audit" },
];

function formatBlockerSummary(raw: string): string {
  return raw
    .replace(/CONF-([a-z0-9_]+)-[a-f0-9]{4,}/gi, "$1")
    .replace(/BLOCKING_CONFLICTS:\s*/i, "Conflict: ")
    .replace(/CRITICAL_SLOTS_UNRESOLVED:\s*/i, "Missing slot: ")
    .replace(/LIM_MAINBOARD_15:\s*FAIL\s*/i, "15% cap breached ")
    .replace(/LIM_SME_1_5:\s*FAIL\s*/i, "1.5% SME cap breached ");
}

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
  onOpenPalette,
  onOpenTour,
  tourOpen,
}: CommandHeaderProps) {
  const gate = getConclusionGateLabel(deal);
  const issuerName =
    deal.slots.issuer_name?.text_value ||
    deal.slots.issuer_name?.raw_text ||
    (deal.deal_profile === "SME" ? "Precision Aero" : "Tonbo Imaging India");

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

  const kpiTileCls =
    "surface-card surface-card-hover rounded-2xl px-3.5 py-2.5 flex flex-col justify-between min-w-0";

  return (
    <>
      {/* Layer 1 — Single-Row Floating Top Bar (h-14, sticky top-0 z-40) */}
      <header
        data-command-header="true"
        className="topbar-glass sticky top-0 z-40 h-14 w-full"
      >
        <div
          data-header-top-row="true"
          className="mx-auto flex h-full max-w-[1380px] flex-nowrap items-center justify-between gap-3 px-4 sm:px-6"
        >
          {/* Left: Wordmark + Compact Deal Switcher Pill */}
          <div className="flex flex-nowrap items-center gap-3 shrink-0">
            <div className="flex items-center gap-2 shrink-0">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 border border-white/20 shadow-[0_0_18px_rgba(99,102,241,0.35)] shrink-0">
                <ShieldCheck className="h-4 w-4 text-white stroke-[1.75]" />
              </div>
              <span className="text-sm font-semibold tracking-tight vd-text whitespace-nowrap inline-flex items-baseline gap-1">
                <span>VeriDesk</span>
                <span className="vd-muted font-medium">DCM</span>
              </span>
            </div>

            <span className="h-4 w-px bg-[var(--vd-border)] shrink-0" />

            <div
              role="group"
              aria-label="Deal presets"
              className="flex flex-nowrap items-center gap-0.5 rounded-xl p-0.5 border border-[var(--vd-border)] shrink-0"
              style={{ background: "var(--vd-pill-track)" }}
            >
              {PROFILE_OPTIONS.map((p) => {
                const selected = activeProfile === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={loading}
                    onClick={() => onSelectProfile(p.id)}
                    className={cn(
                      "relative rounded-[9px] px-2.5 py-1 text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap",
                      selected
                        ? "text-white"
                        : "vd-muted hover:vd-text"
                    )}
                  >
                    {selected && (
                      <motion.span
                        layoutId="activeProfilePill"
                        transition={{ type: "spring", stiffness: 420, damping: 34 }}
                        className={cn(
                          "absolute inset-0 rounded-[9px] border border-white/20 shadow-sm",
                          p.id === "adversarial_hard_block"
                            ? "bg-gradient-to-r from-rose-600 to-rose-700"
                            : p.id === "synthetic_sme"
                              ? "bg-gradient-to-r from-emerald-600 to-teal-600"
                              : "bg-gradient-to-r from-indigo-600 to-violet-600"
                        )}
                      />
                    )}
                    <span
                      className={cn(
                        "relative z-10 h-1.5 w-1.5 rounded-full shrink-0",
                        selected
                          ? "bg-white"
                          : p.id === "adversarial_hard_block"
                            ? "bg-rose-400"
                            : p.id === "synthetic_sme"
                              ? "bg-emerald-400"
                              : "bg-indigo-400"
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
                  "rounded-[9px] px-2.5 py-1 text-xs font-medium transition-colors flex items-center gap-1 whitespace-nowrap",
                  activeProfile === "custom"
                    ? "bg-indigo-600 text-white"
                    : "vd-accent hover:bg-[var(--vd-accent-soft)]"
                )}
              >
                <Plus className="h-3.5 w-3.5 stroke-[1.75]" />
                <span>Upload</span>
              </button>
            </div>
          </div>

          {/* Center: ⌘K Quick Command Trigger */}
          <button
            type="button"
            data-command-trigger="true"
            onClick={onOpenPalette}
            className="hidden md:flex items-center justify-between gap-2 w-[235px] lg:w-[258px] xl:w-[296px] h-8 rounded-xl border border-[var(--vd-border)] px-3 text-xs vd-muted hover:border-[var(--vd-border-strong)] hover:vd-text transition-colors shrink"
            style={{ background: "var(--vd-pill-track)" }}
          >
            <span className="inline-flex items-center gap-2 min-w-0 truncate">
              <Search className="h-3.5 w-3.5 shrink-0 stroke-[1.75]" />
              <span className="truncate">Search slots, checks, actions...</span>
            </span>
            <kbd className="inline-flex items-center rounded border border-[var(--vd-border)] px-1.5 py-0.5 font-mono text-[11px] leading-none vd-dim shrink-0">
              ⌘K
            </kbd>
          </button>

          {/* Right: RBAC Toggle, Gate Pill, Tour Icon, Theme Toggle */}
          <div className="flex flex-nowrap items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="RBAC role"
              className="flex flex-nowrap items-center rounded-lg border border-[var(--vd-border)] p-0.5 shrink-0"
              style={{ background: "var(--vd-pill-track)" }}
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
                      "rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap",
                      isRole
                        ? theme === "light"
                          ? "bg-slate-900 text-white shadow-sm"
                          : "bg-white text-[#04070E] shadow-sm"
                        : "vd-muted hover:vd-text"
                    )}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>

            <div
              data-gate-pill={gate.label}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 h-8 text-xs font-semibold font-num whitespace-nowrap shrink-0",
                gate.tone === "crimson" &&
                  "bg-[var(--vd-rose-soft)] border-[var(--vd-rose-border)] vd-rose",
                gate.tone === "amber" &&
                  "bg-[var(--vd-amber-soft)] border-[var(--vd-amber-border)] vd-amber",
                gate.tone === "emerald" &&
                  "bg-[var(--vd-emerald-soft)] border-[var(--vd-emerald-border)] vd-emerald"
              )}
            >
              <span className="relative flex h-2 w-2 shrink-0">
                <span
                  className={cn(
                    "absolute inline-flex h-full w-full rounded-full opacity-75",
                    gate.tone === "crimson" && "bg-rose-400 animate-ping",
                    gate.tone === "amber" && "bg-amber-400",
                    gate.tone === "emerald" && "bg-emerald-400"
                  )}
                />
                <span
                  className={cn(
                    "relative inline-flex rounded-full h-2 w-2",
                    gate.tone === "crimson" && "bg-rose-500",
                    gate.tone === "amber" && "bg-amber-500",
                    gate.tone === "emerald" && "bg-emerald-500"
                  )}
                />
              </span>
              <span>{gate.label}</span>
            </div>

            <button
              type="button"
              onClick={onOpenTour}
              title="Toggle 90-second Judge Walkthrough"
              aria-label="Toggle guided tour"
              className={cn(
                "inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors shrink-0",
                tourOpen
                  ? "bg-indigo-600 text-white border-indigo-400/60 shadow-[0_0_16px_rgba(99,102,241,0.4)]"
                  : "border-[var(--vd-border)] vd-muted hover:vd-text hover:border-[var(--vd-border-strong)]"
              )}
              style={!tourOpen ? { background: "var(--vd-pill-track)" } : undefined}
            >
              <Compass className="h-4 w-4 stroke-[1.6]" />
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              title={
                theme === "obsidian"
                  ? "Switch to Executive Light mode"
                  : "Switch to Obsidian Dark mode"
              }
              aria-label="Toggle color theme"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--vd-border)] vd-muted hover:vd-text hover:border-[var(--vd-border-strong)] transition-colors shrink-0"
              style={{ background: "var(--vd-pill-track)" }}
            >
              {theme === "obsidian" ? (
                <Sun className="h-4 w-4 stroke-[1.6]" />
              ) : (
                <Moon className="h-4 w-4 stroke-[1.6]" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Layer 2 — Unified Deal Hero Strip + Merged Tab & Telemetry Micro-Bar */}
      <section className="relative z-10 mx-auto w-full max-w-[1380px] px-4 sm:px-6 pt-2.5 pb-0.5 space-y-2.5">
        {/* Compact Deal Hero Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
          <div className="lg:col-span-4 flex flex-col justify-center min-w-0 py-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl xl:text-[23px] font-semibold tracking-tight vd-text leading-tight truncate">
                {issuerName}
              </h1>
              {loading && (
                <span className="inline-flex items-center gap-1 text-xs vd-accent shrink-0">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  Sync
                </span>
              )}
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs font-num">
              <span className="rounded-md surface-sub px-2 py-0.5 vd-text-2 font-medium whitespace-nowrap">
                v{deal.calc_version} · {deal.deal_profile} · {routeTag} · {issueStructureTag}
              </span>
              {deal.role_context.capital_base.masked && (
                <span className="inline-flex items-center gap-1 rounded-md border border-[var(--vd-amber-border)] bg-[var(--vd-amber-soft)] px-2 py-0.5 font-medium vd-amber whitespace-nowrap">
                  <Lock className="h-3 w-3" />
                  T4 Masked
                </span>
              )}
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs vd-muted font-num">
              <span>
                Band ₹{deal.slots.lower_price_band?.decimal_value || "—"}–₹
                {deal.slots.upper_price_band?.decimal_value || "—"}
              </span>
              <span className="vd-dim">·</span>
              <span>
                Bid <span className="font-semibold vd-text">₹{deal.bid_params.proposed_bid_cr} Cr</span>
              </span>
              <span className="vd-dim">·</span>
              <span className="inline-flex items-center gap-1 vd-emerald whitespace-nowrap">
                <UserCheck className="h-3.5 w-3.5 stroke-[1.75]" />
                Human Sign-Off Mandatory
              </span>
            </div>

            {deal.hard_block && deal.hard_block_reasons.length > 0 && (
              <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-[var(--vd-rose-border)] bg-[var(--vd-rose-soft)] px-2.5 py-1 text-xs vd-rose max-w-full">
                <AlertOctagon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate font-medium">
                  {deal.hard_block_reasons.length} trigger
                  {deal.hard_block_reasons.length > 1 ? "s" : ""} ·{" "}
                  {formatBlockerSummary(deal.hard_block_reasons[0])}
                </span>
              </div>
            )}
          </div>

          {/* 4 Crisp Inline Bento KPI Stat Modules */}
          <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <SpotlightCard className={kpiTileCls}>
              <div className="flex items-center justify-between gap-1 text-xs vd-muted">
                <span className="truncate">Net Issue Size</span>
                <span className="vd-accent font-medium shrink-0">
                  {deal.slots.fresh_issue_shares?.state === "NIL" ? "OFS" : "Fresh"}
                </span>
              </div>
              <div className="mt-1 text-xl xl:text-[22px] font-bold font-num vd-text whitespace-nowrap leading-tight">
                {netIssueCr > 0 ? (
                  <AnimatedNumber value={netIssueCr} decimals={2} prefix="₹" suffix=" Cr" />
                ) : (
                  <span className="vd-rose">BLOCKED</span>
                )}
              </div>
              <div className="mt-1 text-xs font-num vd-muted truncate">
                Gross ₹{grossIssueCr.toFixed(2)} Cr · Drift ₹
                {toNumber(deal.metrics.issue_size_identity_drift_cr?.result_decimal, 0).toFixed(2)}
              </div>
            </SpotlightCard>

            <SpotlightCard className={kpiTileCls}>
              <div className="flex items-center justify-between gap-1 text-xs vd-muted">
                <span className="truncate">Post-Issue MCap</span>
                <span className="vd-violet font-medium font-num shrink-0">
                  {deal.metrics.post_issue_free_float_pct?.display_value || "—"}
                </span>
              </div>
              <div className="mt-1 text-xl xl:text-[22px] font-bold font-num vd-text whitespace-nowrap leading-tight">
                {mcapCr > 0 ? (
                  <AnimatedNumber value={mcapCr} decimals={2} prefix="₹" suffix=" Cr" />
                ) : (
                  <span className="vd-rose">BLOCKED</span>
                )}
              </div>
              <div className="mt-1 text-xs font-num vd-muted truncate">
                P/E {upperPe !== null ? `${upperPe.toFixed(2)}x` : "BLOCKED"} · P/B{" "}
                {deal.metrics.ofs_safe_pb_fy26?.display_value || "—"}
              </div>
            </SpotlightCard>

            <SpotlightCard
              className={cn(
                kpiTileCls,
                isBreached && "border-[var(--vd-rose-border)] bg-[var(--vd-rose-soft)]"
              )}
            >
              <div className="flex items-center justify-between gap-1 text-xs vd-muted">
                <span className="truncate">
                  {deal.deal_profile === "SME" ? "SME Headroom" : "Headroom (15%)"}
                </span>
                <span
                  className={cn(
                    "font-num font-semibold shrink-0",
                    isBreached ? "vd-rose" : "vd-emerald"
                  )}
                >
                  {utilPct.toFixed(1)}%
                </span>
              </div>
              <div
                className={cn(
                  "mt-1 text-xl xl:text-[22px] font-bold font-num whitespace-nowrap leading-tight",
                  isBreached ? "vd-rose" : "vd-text"
                )}
              >
                <AnimatedNumber value={headroomCr} decimals={2} prefix="₹" suffix=" Cr" />
              </div>
              <div className="mt-1 text-xs vd-muted truncate">
                {isBreached
                  ? "Cap Breached · Blocked"
                  : deal.hard_block
                    ? "Cap OK · Conflict Gate"
                    : "Within Policy Envelope"}
              </div>
            </SpotlightCard>

            <SpotlightCard className={kpiTileCls}>
              <div className="flex items-center justify-between gap-1 text-xs vd-muted">
                <span className="truncate">Model Parity</span>
                <span className="vd-emerald font-medium shrink-0">Decimal-28</span>
              </div>
              <div className="mt-1 text-xl xl:text-[22px] font-bold font-num vd-text whitespace-nowrap leading-tight">
                <AnimatedNumber value={formulaCount} decimals={0} />
                <span className="ml-1.5 text-xs font-medium vd-accent">
                  Live Formulas
                </span>
              </div>
              <div className="mt-1 flex items-center gap-1 text-xs font-num vd-muted truncate">
                <Activity className="h-3.5 w-3.5 vd-emerald shrink-0 stroke-[1.75]" />
                <span>
                  {cal.critical_slots_verified}/{cal.critical_slots_total} crit
                  {totalMs !== null ? ` · ${totalMs}ms` : ""} · 0 #REF!
                </span>
              </div>
            </SpotlightCard>
          </div>
        </div>

        {/* Merged Navigation 5-Tab Bar + 34px 7-Stage Pipeline Micro-Bar */}
        <div className="surface-card rounded-2xl overflow-hidden">
          <nav
            aria-label="VeriDesk Terminal Views"
            className="flex flex-nowrap items-center gap-1 px-2 py-1.5 overflow-x-auto no-scrollbar"
          >
            {TABS.map((t) => {
              const isActive = activeTab === t.id;
              const showAlertBadge =
                t.id === "conflicts" && openConflictsCount > 0;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-tab-btn={t.id}
                  onClick={() => onSelectTab(t.id)}
                  className={cn(
                    "relative rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors flex items-center gap-2 whitespace-nowrap shrink-0",
                    isActive ? "text-white" : "vd-muted hover:vd-text"
                  )}
                >
                  {isActive && (
                    <motion.span
                      layoutId="activeTerminalTab"
                      transition={{ type: "spring", stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-600/90 to-violet-600/90 border border-white/20 shadow-[0_6px_20px_-8px_rgba(99,102,241,0.7)]"
                    />
                  )}
                  <span
                    className={cn(
                      "relative z-10 font-mono text-[11px]",
                      isActive ? "text-indigo-100" : "vd-dim"
                    )}
                  >
                    {t.step}
                  </span>
                  <span className="relative z-10">{t.label}</span>
                  {showAlertBadge && (
                    <span className="relative z-10 inline-flex items-center justify-center rounded-full bg-rose-500 px-1.5 py-0 font-num text-[11px] font-bold text-white leading-tight">
                      {openConflictsCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <PipelineStepper
            deal={deal}
            activeTab={activeTab}
            onJumpTab={onSelectTab}
          />
        </div>
      </section>
    </>
  );
}
