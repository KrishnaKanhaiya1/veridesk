"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronDown,
  Compass,
  Moon,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { OdometerValue } from "@/components/motion/OdometerValue";
import { SpotlightSurface } from "@/components/motion/SpotlightSurface";
import { PipelineStepper } from "@/components/layout/PipelineStepper";
import { cn, getConclusionGateLabel, toNumber } from "@/lib/utils";
import { DealState, DemoProfile, TabKey, UserRole } from "@/types/veridesk";

const SPRING_CRISP = {
  type: "spring" as const,
  stiffness: 320,
  damping: 32,
  mass: 0.9,
};

function formatInrCrValue(val: number, decimals = 2): string {
  const absFormatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(val));
  return `${val < 0 ? "−" : ""}₹${absFormatted} Cr`;
}

function formatIntValue(val: number): string {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0,
  }).format(val);
}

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
  onReplayIntro: () => void;
  tourOpen: boolean;
}

const PROFILE_OPTIONS: Array<{
  id: DemoProfile;
  label: string;
}> = [
  { id: "tonbo_mainboard", label: "Tonbo" },
  { id: "synthetic_sme", label: "Precision Aero (SME)" },
  { id: "adversarial_hard_block", label: "Adversarial" },
];

const ROLE_OPTIONS: Array<{
  id: UserRole;
  label: string;
  hint: string;
}> = [
  { id: "IC_APPROVER", label: "IC", hint: "IC Approver: full access and sign-off" },
  { id: "ANALYST", label: "Analyst", hint: "Analyst: internal capital base masked" },
  { id: "AUDITOR", label: "Auditor", hint: "Auditor: read-only verification" },
];

const TABS: Array<{ id: TabKey; step: string; label: string }> = [
  { id: "ingestion", step: "01", label: "Ingestion & Firewall" },
  { id: "facts", step: "02", label: "Evidence X-Ray" },
  { id: "analytics", step: "03", label: "Valuation & Policy" },
  { id: "conflicts", step: "04", label: "Conflicts" },
  { id: "deliverables", step: "05", label: "IC Note & Audit" },
];

function formatBlockerLine(raw: string): string {
  return raw
    .replace(/CONF-([a-z0-9_]+)-[a-f0-9]{4,}/gi, "$1")
    .replace(/BLOCKING_CONFLICTS:\s*/i, "Unresolved conflict: ")
    .replace(/CRITICAL_SLOTS_UNRESOLVED:\s*/i, "Missing critical slot: ")
    .replace(/LIM_MAINBOARD_15:\s*FAIL\s*/i, "Mainboard 15% cap exceeded ")
    .replace(/LIM_SME_1_5:\s*FAIL\s*/i, "SME 1.5% cap exceeded ");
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
  onReplayIntro,
  tourOpen,
}: CommandHeaderProps) {
  const [pipelineOpen, setPipelineOpen] = useState(false);

  const gate = getConclusionGateLabel(deal);
  const gateText =
    gate.label === "HARD_BLOCK"
      ? "Blocked"
      : gate.label === "CONDITIONAL"
        ? "Conditional"
        : "Ready";

  const issuerName =
    deal.slots.issuer_name?.text_value ||
    deal.slots.issuer_name?.raw_text ||
    (deal.deal_profile === "SME"
      ? "Precision Aero Technologies Limited"
      : "Tonbo Imaging India Limited");

  const netIssueCr = toNumber(
    deal.metrics.net_issue_size_cr?.result_decimal ??
      deal.metrics.gross_issue_size_cr?.result_decimal,
    0
  );
  const mcapCr = toNumber(deal.metrics.post_issue_mc_upper_cr?.result_decimal, 0);

  const limitRuleId =
    deal.deal_profile === "SME" ? "LIM_SME_1_5" : "LIM_MAINBOARD_15";
  const limitCheck = deal.compliance_checks.find(
    (c) => c.rule_id === limitRuleId
  );
  const headroomCr = limitCheck?.headroom
    ? toNumber(limitCheck.headroom, 0)
    : 0;
  const isBreached = headroomCr < 0 || limitCheck?.status === "FAIL";

  const formulaCount = deal.excel_formula_count ?? 0;
  const openConflictsCount = deal.conflicts.filter(
    (c) => c.is_blocking || c.resolution_status === "OPEN"
  ).length;

  const issueStructureTag =
    deal.slots.fresh_issue_shares?.state === "NIL"
      ? "100% OFS"
      : deal.deal_profile === "SME"
        ? "100% fresh"
        : "Mixed issue";
  const rawRoute = deal.issue_route || "REG_6_1";
  const routeTag = rawRoute.replace(/^REG_(\d+)_(\d+)$/, "SEBI Reg $1($2)");
  const profileTag = deal.deal_profile === "SME" ? "SME" : "Mainboard";

  const readyStages =
    1 +
    (deal.confidence_calibration_summary.critical_slots_verified >=
    deal.confidence_calibration_summary.critical_slots_total
      ? 1
      : 0) +
    (openConflictsCount === 0 ? 1 : 0) +
    1 +
    (deal.hard_block ? 0 : 1) +
    (deal.hard_block ? 0 : 1) +
    (deal.audit_summary.valid ? 1 : 0);

  return (
    <>
      {/* Single-Row Top Bar (h-14, strictly 1 unclipped row at 1366x768 & 1440x900) */}
      <header
        data-command-header="true"
        className="desk-topbar sticky top-0 z-40 h-14 w-full"
      >
        <div
          data-header-top-row="true"
          className="mx-auto flex h-full max-w-[1360px] flex-nowrap items-center justify-between gap-3 px-4 sm:px-6"
        >
          {/* Left: Minimal geometric mark + segmented deal switcher */}
          <div className="flex flex-nowrap items-center gap-3 shrink-0">
            <div className="flex items-center gap-2 shrink-0">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                className="ink shrink-0"
              >
                <rect
                  x="2"
                  y="2"
                  width="20"
                  height="20"
                  rx="3"
                  stroke="currentColor"
                  strokeWidth="1.5"
                />
                <path
                  d="M7.5 8L12 16L16.5 8"
                  stroke="var(--vd-brass)"
                  strokeWidth="1.7"
                  strokeLinecap="square"
                />
              </svg>
              <span className="text-sm font-semibold tracking-tight ink whitespace-nowrap">
                VeriDesk
              </span>
            </div>

            <span className="h-4 w-px bg-[var(--vd-hairline)] shrink-0" />

            <div
              role="group"
              aria-label="Deal presets"
              className="flex flex-nowrap items-center gap-0.5 shrink-0"
            >
              {PROFILE_OPTIONS.map((p) => {
                const selected = activeProfile === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={loading}
                    data-preset-pill={p.id}
                    data-preset-active={selected ? "true" : "false"}
                    onClick={() => onSelectProfile(p.id)}
                    className={cn(
                      "relative rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors duration-150",
                      selected ? "ink" : "ink-muted hover:ink"
                    )}
                  >
                    {selected && (
                      <motion.span
                        layoutId="activeDealPill"
                        transition={SPRING_CRISP}
                        className="absolute inset-0 rounded-md bg-[var(--vd-surface-hover)] border border-[var(--vd-hairline-strong)]"
                      />
                    )}
                    <span className="relative z-[1]">{p.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={onOpenUpload}
                className={cn(
                  "rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap inline-flex items-center gap-1 transition-colors duration-150",
                  activeProfile === "custom"
                    ? "bg-[var(--vd-surface-hover)] tone-brass"
                    : "ink-muted hover:ink hover:bg-[var(--vd-surface-hover)]"
                )}
              >
                <Plus className="h-3.5 w-3.5 stroke-[1.5]" />
                <span>Upload</span>
              </button>
            </div>
          </div>

          {/* Center: Quiet Ctrl K trigger */}
          <button
            type="button"
            data-command-trigger="true"
            onClick={onOpenPalette}
            className="hidden md:flex items-center justify-between gap-2 w-[196px] lg:w-[218px] xl:w-[258px] h-8 rounded-md border desk-border desk-sunk px-2.5 text-xs ink-muted hover:ink hover:border-[var(--vd-hairline-strong)] transition-colors duration-150 shrink"
          >
            <span className="inline-flex items-center gap-2 min-w-0 truncate">
              <Search className="h-3.5 w-3.5 shrink-0 stroke-[1.5]" />
              <span className="truncate">Search slots or actions…</span>
            </span>
            <kbd className="font-mono text-xs leading-none ink-muted shrink-0">
              Ctrl K
            </kbd>
          </button>

          {/* Right: Role switcher, concise gate status pill, walkthrough, theme */}
          <div className="flex flex-nowrap items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="User role"
              className="flex flex-nowrap items-center rounded-md border desk-border p-0.5 shrink-0"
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
                      "rounded-sm px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-colors duration-150",
                      isRole
                        ? "bg-[var(--vd-surface-hover)] ink"
                        : "ink-muted hover:ink"
                    )}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>

            <span
              data-gate-pill={gate.label}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md border px-2.5 h-8 text-xs font-medium whitespace-nowrap shrink-0",
                gate.tone === "crimson" &&
                  "border-[var(--vd-vermilion-border)] bg-[var(--vd-vermilion-soft)] tone-vermilion",
                gate.tone === "amber" &&
                  "border-[var(--vd-ochre-border)] bg-[var(--vd-ochre-soft)] tone-ochre",
                gate.tone === "emerald" &&
                  "border-[var(--vd-sage-border)] bg-[var(--vd-sage-soft)] tone-sage"
              )}
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full shrink-0",
                  gate.tone === "crimson" && "bg-[var(--vd-vermilion)]",
                  gate.tone === "amber" && "bg-[var(--vd-ochre)]",
                  gate.tone === "emerald" && "bg-[var(--vd-sage)]"
                )}
              />
              <span>{gateText}</span>
            </span>

            <button
              type="button"
              data-replay-intro="true"
              onClick={onReplayIntro}
              title="Replay intro"
              aria-label="Replay intro"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border desk-border ink-muted hover:ink hover:bg-[var(--vd-surface-hover)] transition-colors duration-150 shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5 stroke-[1.5]" />
            </button>

            <button
              type="button"
              onClick={onOpenTour}
              title="Live demo & walkthrough"
              aria-label="Toggle guided tour"
              className={cn(
                "inline-flex h-8 w-8 items-center justify-center rounded-md border transition-colors duration-150 shrink-0",
                tourOpen
                  ? "border-[var(--vd-brass-border)] bg-[var(--vd-brass-soft)] tone-brass"
                  : "desk-border ink-muted hover:ink hover:bg-[var(--vd-surface-hover)]"
              )}
            >
              <Compass className="h-4 w-4 stroke-[1.5]" />
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              title={
                theme === "obsidian"
                  ? "Switch to Executive Paper light mode"
                  : "Switch to Warm Matte Ink dark mode"
              }
              aria-label="Toggle color theme"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border desk-border ink-muted hover:ink hover:bg-[var(--vd-surface-hover)] transition-colors duration-150 shrink-0"
            >
              {theme === "obsidian" ? (
                <Sun className="h-4 w-4 stroke-[1.5]" />
              ) : (
                <Moon className="h-4 w-4 stroke-[1.5]" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Frameless Editorial Deal Header + Underline Navigation */}
      <section className="mx-auto w-full max-w-[1360px] px-4 sm:px-6">
        <div className="py-5 border-b desk-border flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          {/* Deal Headline in Instrument Serif */}
          <div className="min-w-0 max-w-xl">
            <h1 className="font-display text-[32px] xl:text-[38px] leading-[1.08] tracking-[-0.015em] font-normal ink">
              {issuerName}
            </h1>
            <p className="mt-2 text-xs ink-2 font-num flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>{profileTag}</span>
              <span className="ink-muted">·</span>
              <span>{issueStructureTag}</span>
              <span className="ink-muted">·</span>
              <span>{routeTag}</span>
              <span className="ink-muted">·</span>
              <span>Human sign-off required</span>
              {deal.role_context.capital_base.masked && (
                <>
                  <span className="ink-muted">·</span>
                  <span className="tone-ochre font-medium">
                    Capital base masked
                  </span>
                </>
              )}
            </p>
            {deal.hard_block && deal.hard_block_reasons.length > 0 && (
              <p className="mt-2 text-xs tone-vermilion flex items-center gap-1.5 min-w-0">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--vd-vermilion)] shrink-0" />
                <span className="truncate">
                  {formatBlockerLine(deal.hard_block_reasons[0])}
                </span>
              </p>
            )}
          </div>

          {/* 4 Unboxed Focal Figures wrapped in tactile SpotlightSurface */}
          <SpotlightSurface className="rounded-md px-3 py-2 -mx-3 sm:mx-0 shrink-0">
            <div className="grid grid-cols-2 sm:grid-cols-4 sm:divide-x divide-[var(--vd-hairline)] gap-y-4 sm:gap-y-0">
              <div className="sm:pr-6">
                <div className="text-xl xl:text-[23px] font-medium font-num ink whitespace-nowrap leading-tight">
                  {netIssueCr > 0 ? (
                    <OdometerValue value={formatInrCrValue(netIssueCr)} />
                  ) : (
                    <span className="tone-vermilion">Blocked</span>
                  )}
                </div>
                <div className="mt-1 text-xs ink-muted whitespace-nowrap">
                  Net issue size
                </div>
              </div>

              <div className="sm:px-6">
                <div className="text-xl xl:text-[23px] font-medium font-num ink whitespace-nowrap leading-tight">
                  {mcapCr > 0 ? (
                    <OdometerValue value={formatInrCrValue(mcapCr)} />
                  ) : (
                    <span className="tone-vermilion">Blocked</span>
                  )}
                </div>
                <div className="mt-1 text-xs ink-muted whitespace-nowrap">
                  Post-issue market cap
                </div>
              </div>

              <div className="sm:px-6">
                <div
                  className={cn(
                    "text-xl xl:text-[23px] font-medium font-num whitespace-nowrap leading-tight",
                    isBreached ? "tone-vermilion" : "ink"
                  )}
                >
                  <OdometerValue value={formatInrCrValue(headroomCr)} />
                </div>
                <div className="mt-1 text-xs ink-muted whitespace-nowrap">
                  {deal.deal_profile === "SME"
                    ? "SME headroom"
                    : "Mainboard headroom"}
                </div>
              </div>

              <div className="sm:pl-6">
                <div className="text-xl xl:text-[23px] font-medium font-num ink whitespace-nowrap leading-tight">
                  <OdometerValue value={formatIntValue(formulaCount)} />
                </div>
                <div className="mt-1 text-xs ink-muted whitespace-nowrap">
                  Live Excel formulas
                </div>
              </div>
            </div>
          </SpotlightSurface>
        </div>

        {/* Crisp Horizontal Underline 5-Tab Nav + Clickable Pipeline Summary */}
        <div className="relative border-b desk-border flex items-center justify-between gap-4">
          <nav
            aria-label="VeriDesk views"
            className="flex flex-nowrap items-center gap-6 overflow-x-auto no-scrollbar"
          >
            {TABS.map((t) => {
              const isActive = activeTab === t.id;
              const showCount = t.id === "conflicts" && openConflictsCount > 0;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-tab-btn={t.id}
                  onClick={() => onSelectTab(t.id)}
                  className={cn(
                    "relative py-3 text-[13px] font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-2 transition-colors duration-150",
                    isActive ? "ink" : "ink-muted hover:ink"
                  )}
                >
                  <span
                    className={cn(
                      "font-mono text-xs",
                      isActive ? "tone-brass" : "ink-muted"
                    )}
                  >
                    {t.step}
                  </span>
                  <span>{t.label}</span>
                  {showCount && (
                    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--vd-vermilion-soft)] px-1 font-num text-xs font-medium tone-vermilion">
                      {openConflictsCount}
                    </span>
                  )}
                  {isActive && (
                    <motion.span
                      layoutId="editorialTabRule"
                      transition={SPRING_CRISP}
                      className="absolute inset-x-0 bottom-[-1px] h-[1.5px] bg-[var(--vd-brass)]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Far-Right Clickable Pipeline Summary */}
          <button
            type="button"
            data-pipeline-trigger="true"
            onClick={() => setPipelineOpen((v) => !v)}
            className="hidden lg:inline-flex items-center gap-2 py-2.5 text-xs ink-2 hover:ink whitespace-nowrap shrink-0 transition-colors duration-150"
          >
            <ShieldCheck className="h-3.5 w-3.5 tone-sage stroke-[1.5]" />
            <span className="font-num">{readyStages}/7 pipeline</span>
            <span className="ink-muted">·</span>
            <span className="font-num tone-sage">0B egress</span>
            <ChevronDown
              className={cn(
                "h-3.5 w-3.5 ink-muted transition-transform duration-150",
                pipelineOpen && "rotate-180"
              )}
            />
          </button>

          <AnimatePresence>
            {pipelineOpen && (
              <PipelineStepper
                deal={deal}
                activeTab={activeTab}
                onJumpTab={(tab) => {
                  setPipelineOpen(false);
                  onSelectTab(tab);
                }}
                onClose={() => setPipelineOpen(false)}
              />
            )}
          </AnimatePresence>
        </div>
      </section>
    </>
  );
}
