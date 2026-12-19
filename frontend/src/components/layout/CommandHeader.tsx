"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronDown,
  Compass,
  FileText,
  Moon,
  Play,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sun,
  Volume2,
  VolumeX,
} from "lucide-react";
import { CountUpNumber } from "@/components/motion/CountUpNumber";
import { SpotlightGlass } from "@/components/motion/SpotlightGlass";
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
  sfxOn: boolean;
  demoPlaying: boolean;
  tourOpen: boolean;
  onSelectProfile: (profile: DemoProfile) => void;
  onOpenUpload: () => void;
  onChangeRole: (role: UserRole) => void;
  onSelectTab: (tab: TabKey) => void;
  onToggleTheme: () => void;
  onToggleSfx: () => void;
  onToggleTour: () => void;
  onOpenPalette: () => void;
  onPlayDemo: () => void;
  onReplayIntro: () => void;
}

const PROFILE_OPTIONS: Array<{ id: DemoProfile; label: string }> = [
  { id: "tonbo_mainboard", label: "Tonbo" },
  { id: "synthetic_sme", label: "Precision Aero (SME)" },
  { id: "adversarial_hard_block", label: "Adversarial" },
];

const ROLE_OPTIONS: Array<{ id: UserRole; label: string; hint: string }> = [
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

const SPRING_CRISP = {
  type: "spring" as const,
  stiffness: 320,
  damping: 32,
  mass: 0.9,
};

function formatBlockerLine(raw: string): string {
  return raw
    .replace(/CONF-cme_exposure_cr-[a-f0-9]{4,}/gi, "CME exposure variance (T4 vs T6)")
    .replace(/CONF-([a-z0-9_]+)-[a-f0-9]{4,}/gi, (_, id) => String(id).replace(/_/g, " "))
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
  sfxOn,
  demoPlaying,
  tourOpen,
  onSelectProfile,
  onOpenUpload,
  onChangeRole,
  onSelectTab,
  onToggleTheme,
  onToggleSfx,
  onToggleTour,
  onOpenPalette,
  onPlayDemo,
  onReplayIntro,
}: CommandHeaderProps) {
  const [pipelineOpen, setPipelineOpen] = useState(false);

  const gate = getConclusionGateLabel(deal);
  const gateText =
    gate.label === "HARD_BLOCK"
      ? "HARD_BLOCK"
      : gate.label === "CONDITIONAL"
        ? "CONDITIONAL"
        : "READY";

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
  const limitCheck = deal.compliance_checks.find((c) => c.rule_id === limitRuleId);
  const headroomCr = limitCheck?.headroom ? toNumber(limitCheck.headroom, 0) : 0;
  const isBreached = headroomCr < 0 || limitCheck?.status === "FAIL";

  const formulaCount = deal.excel_formula_count ?? 0;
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
  const profileTag = deal.deal_profile === "SME" ? "SME" : "MAINBOARD";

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
      {/* Single-Row Floating Glass Command Bar (h-14, unclipped at 1366x768 & 1440x900) */}
      <header
        data-command-header="true"
        className="desk-topbar sticky top-0 z-40 h-14 w-full"
      >
        <div
          data-header-top-row="true"
          className="mx-auto flex h-full max-w-[1360px] flex-nowrap items-center justify-between gap-2.5 px-4 sm:px-6"
        >
          {/* Left: Geometric Mark + Translucent Deal Switcher */}
          <div className="flex flex-nowrap items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-2 shrink-0">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                className="ink shrink-0"
              >
                <polygon
                  points="12,2 22,12 12,22 2,12"
                  stroke="currentColor"
                  strokeOpacity="0.82"
                  strokeWidth="1.4"
                />
                <path
                  d="M8.2 9.2L12 16L15.8 9.2"
                  stroke="var(--vd-brass)"
                  strokeWidth="1.8"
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
              className="flex flex-nowrap items-center gap-0.5 rounded-lg border desk-border bg-[var(--vd-pill-bg)] p-0.5 shrink-0"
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
                        className="absolute inset-0 rounded-md bg-[var(--vd-pill-active-bg)] border border-[var(--vd-pill-active-border)] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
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
                    ? "bg-[var(--vd-pill-active-bg)] tone-brass"
                    : "ink-muted hover:ink"
                )}
              >
                <Plus className="h-3.5 w-3.5 stroke-[1.6]" />
                <span>Upload</span>
              </button>
            </div>
          </div>

          {/* Center: Clean Glass ⌘K Trigger */}
          <button
            type="button"
            data-command-trigger="true"
            onClick={onOpenPalette}
            className="hidden md:flex items-center justify-between gap-2 w-[178px] lg:w-[206px] xl:w-[232px] h-8 rounded-full border desk-border bg-[var(--vd-pill-bg)] px-3 text-xs ink-muted hover:ink hover:border-[var(--vd-hairline-strong)] transition-colors duration-150 shrink"
          >
            <span className="inline-flex items-center gap-2 min-w-0 truncate">
              <Search className="h-3.5 w-3.5 shrink-0 stroke-[1.5]" />
              <span className="truncate">Search slots &amp; actions…</span>
            </span>
            <kbd className="font-mono text-[11px] leading-none ink-muted shrink-0">
              ⌘K
            </kbd>
          </button>

          {/* Right: RBAC, Glowing Gate Pill, Tour, SFX, Replay Intro, Theme */}
          <div className="flex flex-nowrap items-center gap-1.5 shrink-0">
            <div
              role="group"
              aria-label="User role"
              className="flex flex-nowrap items-center rounded-md border desk-border bg-[var(--vd-pill-bg)] p-0.5 shrink-0"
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
                        ? "bg-[var(--vd-pill-active-bg)] ink"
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
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 h-8 font-mono text-[11px] font-medium whitespace-nowrap shrink-0",
                gate.tone === "crimson" &&
                  "border-[var(--vd-vermilion-border)] bg-[var(--vd-vermilion-soft)] tone-vermilion shadow-[0_0_20px_-6px_rgba(244,63,94,0.65)]",
                gate.tone === "amber" &&
                  "border-[var(--vd-ochre-border)] bg-[var(--vd-ochre-soft)] tone-ochre shadow-[0_0_18px_-6px_rgba(245,158,11,0.55)]",
                gate.tone === "emerald" &&
                  "border-[var(--vd-sage-border)] bg-[var(--vd-sage-soft)] tone-sage shadow-[0_0_18px_-6px_rgba(52,211,153,0.55)]"
              )}
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full shrink-0",
                  gate.tone === "crimson" && "bg-[var(--vd-vermilion)] vd-pulse-dot",
                  gate.tone === "amber" && "bg-[var(--vd-ochre)]",
                  gate.tone === "emerald" && "bg-[var(--vd-sage)]"
                )}
              />
              <span>{gateText}</span>
            </span>

            <button
              type="button"
              data-tour-trigger="true"
              onClick={onToggleTour}
              title={tourOpen ? "Hide Director Tour Dock" : "Open Director Tour Dock"}
              aria-label="Toggle Director Tour Dock"
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-md border px-2 text-xs font-medium whitespace-nowrap transition-colors duration-150 shrink-0",
                tourOpen
                  ? "border-[var(--vd-brass-border)] bg-[var(--vd-brass-soft)] tone-brass"
                  : "desk-border ink-muted hover:ink hover:bg-[var(--vd-surface-hover)]"
              )}
            >
              <Compass className="h-3.5 w-3.5 stroke-[1.6]" />
              <span className="hidden xl:inline">Tour</span>
            </button>

            <button
              type="button"
              data-sfx-toggle="true"
              onClick={onToggleSfx}
              title={sfxOn ? "Mute tactile SFX" : "Enable tactile SFX"}
              aria-label="Toggle tactile audio SFX"
              className={cn(
                "inline-flex h-8 w-8 items-center justify-center rounded-md border transition-colors duration-150 shrink-0",
                sfxOn
                  ? "border-[var(--vd-brass-border)] bg-[var(--vd-brass-soft)] tone-brass"
                  : "desk-border ink-muted hover:ink hover:bg-[var(--vd-surface-hover)]"
              )}
            >
              {sfxOn ? (
                <Volume2 className="h-3.5 w-3.5 stroke-[1.6]" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 stroke-[1.6]" />
              )}
            </button>

            <button
              type="button"
              data-replay-intro="true"
              onClick={onReplayIntro}
              title="Replay Intro"
              aria-label="Replay Intro"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border desk-border ink-muted hover:ink hover:bg-[var(--vd-surface-hover)] transition-colors duration-150 shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5 stroke-[1.6]" />
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              title={
                theme === "obsidian"
                  ? "Switch to Executive Light Mode"
                  : "Switch to Obsidian Silk Dark Mode"
              }
              aria-label="Toggle color theme"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border desk-border ink-muted hover:ink hover:bg-[var(--vd-surface-hover)] transition-colors duration-150 shrink-0"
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

      {/* Sculptural Hero Stage Floating Over Living WebGL Silk */}
      <section className="mx-auto w-full max-w-[1360px] px-4 sm:px-6 pt-4">
        <SpotlightGlass className="rounded-2xl px-6 py-4 lg:px-7 lg:py-5">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6">
            {/* Left: Editorial Headline + Concise Pill Strip + Dual CTAs */}
            <div className="min-w-0 flex-1 space-y-3.5">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] ink-2">
                <span className="rounded-full border desk-border bg-[var(--vd-pill-bg)] px-2.5 py-0.5">
                  {profileTag}
                </span>
                <span className="rounded-full border desk-border bg-[var(--vd-pill-bg)] px-2.5 py-0.5">
                  {routeTag}
                </span>
                <span className="rounded-full border desk-border bg-[var(--vd-pill-bg)] px-2.5 py-0.5">
                  {issueStructureTag}
                </span>
                <span className="rounded-full border desk-border bg-[var(--vd-pill-bg)] px-2.5 py-0.5">
                  v{deal.calc_version}
                </span>
                <span className="rounded-full border desk-border bg-[var(--vd-pill-bg)] px-2.5 py-0.5 tone-brass">
                  Human Sign-Off Required
                </span>
                {deal.role_context.capital_base.masked && (
                  <span className="rounded-full border border-[var(--vd-ochre-border)] bg-[var(--vd-ochre-soft)] px-2.5 py-0.5 tone-ochre">
                    Capital Base Masked
                  </span>
                )}
              </div>

              <h1 className="font-display text-4xl lg:text-[46px] leading-[1.03] tracking-[-0.02em] font-normal ink">
                {issuerName}
              </h1>

              {deal.hard_block && deal.hard_block_reasons.length > 0 && (
                <p className="text-xs tone-vermilion flex items-center gap-1.5 min-w-0">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--vd-vermilion)] vd-pulse-dot shrink-0" />
                  <span className="truncate">
                    {formatBlockerLine(deal.hard_block_reasons[0])}
                  </span>
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  data-hero-play-demo="true"
                  onClick={onPlayDemo}
                  className="btn-primary inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold tracking-tight whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>{demoPlaying ? "Playing Live Demo…" : "Play 60s Live Demo"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onSelectTab("deliverables")}
                  className="btn-ghost inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium whitespace-nowrap"
                >
                  <FileText className="h-3.5 w-3.5 stroke-[1.6]" />
                  <span>Inspect Deliverables</span>
                </button>
              </div>
            </div>

            {/* Right: 4 Luminous Frosted-Glass Stat Tiles with Glitch-Free CountUpNumber */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
              <div className="glass-tile rounded-xl px-4 py-3.5 min-w-[144px]">
                <div className="text-lg lg:text-xl font-semibold ink leading-tight">
                  {netIssueCr > 0 ? (
                    <CountUpNumber value={netIssueCr} decimals={2} prefix="₹" suffix=" Cr" />
                  ) : (
                    <span className="tone-vermilion">Blocked</span>
                  )}
                </div>
                <div className="mt-1 text-[11px] font-medium ink-muted">
                  Net issue size
                </div>
              </div>

              <div className="glass-tile rounded-xl px-4 py-3.5 min-w-[152px]">
                <div className="text-lg lg:text-xl font-semibold ink leading-tight">
                  {mcapCr > 0 ? (
                    <CountUpNumber value={mcapCr} decimals={2} prefix="₹" suffix=" Cr" />
                  ) : (
                    <span className="tone-vermilion">Blocked</span>
                  )}
                </div>
                <div className="mt-1 text-[11px] font-medium ink-muted">
                  Post-issue market cap
                </div>
              </div>

              <div className="glass-tile rounded-xl px-4 py-3.5 min-w-[140px]">
                <div
                  className={cn(
                    "text-lg lg:text-xl font-semibold leading-tight",
                    isBreached ? "tone-vermilion" : "ink"
                  )}
                >
                  <CountUpNumber value={headroomCr} decimals={2} prefix="₹" suffix=" Cr" />
                </div>
                <div className="mt-1 text-[11px] font-medium ink-muted">
                  {deal.deal_profile === "SME" ? "SME headroom" : "Mainboard headroom"}
                </div>
              </div>

              <div className="glass-tile rounded-xl px-4 py-3.5 min-w-[126px]">
                <div className="text-lg lg:text-xl font-semibold tone-brass leading-tight">
                  <CountUpNumber value={formulaCount} decimals={0} />
                </div>
                <div className="mt-1 text-[11px] font-medium ink-muted">
                  Live formulas
                </div>
              </div>
            </div>
          </div>
        </SpotlightGlass>

        {/* Horizontal 5-Tab Navigation + Clickable Pipeline Drawer */}
        <div className="relative mt-4 border-b desk-border flex items-center justify-between gap-4">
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
                    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--vd-vermilion-soft)] border border-[var(--vd-vermilion-border)] px-1 font-num text-[11px] font-medium tone-vermilion">
                      {openConflictsCount}
                    </span>
                  )}
                  {isActive && (
                    <motion.span
                      layoutId="editorialTabRule"
                      transition={SPRING_CRISP}
                      className="absolute inset-x-0 bottom-[-1px] h-[2px] rounded-full bg-gradient-to-r from-[#3B82F6] via-[#E5A952] to-[#E5A952] shadow-[0_0_12px_rgba(229,169,82,0.75)]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            data-pipeline-trigger="true"
            onClick={() => setPipelineOpen((v) => !v)}
            className="hidden lg:inline-flex items-center gap-2 rounded-full border desk-border bg-[var(--vd-pill-bg)] px-3 py-1.5 text-xs ink-2 hover:ink hover:border-[var(--vd-hairline-strong)] whitespace-nowrap shrink-0 transition-colors mb-1.5"
          >
            <ShieldCheck className="h-3.5 w-3.5 tone-sage stroke-[1.6]" />
            <span className="font-num">{readyStages}/7 Pipeline</span>
            <span className="ink-muted">·</span>
            <span className="font-num tone-sage">0B Egress</span>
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
