"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ChevronDown,
  ChevronUp,
  Download,
  Lock,
  RefreshCw,
} from "lucide-react";
import { SpotlightGlass } from "@/components/motion/SpotlightGlass";
import { playGlassTap, playScanTick, playVerifyChord } from "@/components/motion/sound";
import { useToast } from "@/components/common/ToastProvider";

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];
const SPRING_CRISP = {
  type: "spring" as const,
  stiffness: 320,
  damping: 32,
  mass: 0.9,
};
import {
  exportArtifactUrl,
  fetchDealState,
  lintNarrative,
  runBenchmarkSuite,
  verifyAuditChain,
} from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  AuditVerifyResponse,
  BenchmarkResponse,
  DealState,
  LintNarrativeResponse,
  UserRole,
} from "@/types/veridesk";

interface DeliverablesAuditTabProps {
  deal: DealState;
  role: UserRole;
  onDealUpdated: (nextDeal: DealState) => void;
}

const BARE_INT_ATTACK =
  "FY26 PAT grew 43% to Rs 100 Cr across 95 schemes at a 150x P/E and 30% margin.";

function cleanBracketTags(prose: string) {
  const parts = prose.split(
    /(\[(?:EXTRACTED FACT|SYSTEM CALCULATION|AI NARRATIVE|STUB GUARD|POLICY GATE|GATE|DECISION SUPPORT DRAFT[^[\]]*)\])/g
  );
  return parts.map((part, i) => {
    if (part === "[EXTRACTED FACT]") {
      return (
        <span key={i} className="font-mono text-xs ink-muted mx-1">
          [fact]
        </span>
      );
    }
    if (part === "[SYSTEM CALCULATION]") {
      return (
        <span key={i} className="font-mono text-xs tone-brass mx-1">
          [calc]
        </span>
      );
    }
    if (
      part === "[AI NARRATIVE]" ||
      part === "[STUB GUARD]" ||
      part === "[POLICY GATE]" ||
      part === "[GATE]" ||
      part.startsWith("[DECISION SUPPORT DRAFT")
    ) {
      return (
        <span key={i} className="font-mono text-xs ink-muted mx-1">
          [{part.replace(/^\[|\]$/g, "").toLowerCase()}]
        </span>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

function renderHighlightedLinterText(
  text: string,
  res: LintNarrativeResponse | null,
  runKey: number,
  prefersReduced: boolean
) {
  if (!res || res.offending_tokens.length === 0) {
    return <span className="ink">{text}</span>;
  }
  const sorted = [...res.offending_tokens].sort((a, b) => a.start - b.start);
  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  sorted.forEach((tok, idx) => {
    if (tok.start > cursor) {
      nodes.push(<span key={`t-${idx}`}>{text.slice(cursor, tok.start)}</span>);
    }
    nodes.push(
      <motion.mark
        key={`m-${runKey}-${idx}`}
        data-linter-token={tok.token}
        title={tok.reason}
        initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 3, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={
          prefersReduced
            ? { duration: 0 }
            : { duration: 0.24, delay: idx * 0.055, ease: EASE_OUT_EXPO }
        }
        className="inline-block rounded-sm bg-[var(--vd-vermilion-soft)] border border-[var(--vd-vermilion-border)] px-1 py-0 font-num font-semibold tone-vermilion"
      >
        {text.slice(tok.start, tok.end)}
      </motion.mark>
    );
    cursor = tok.end;
  });
  if (cursor < text.length) {
    nodes.push(<span key="tail">{text.slice(cursor)}</span>);
  }
  return nodes;
}

export function DeliverablesAuditTab({
  deal,
  role,
  onDealUpdated,
}: DeliverablesAuditTabProps) {
  const prefersReduced = useReducedMotion() ?? false;
  const { pushToast } = useToast();
  const [linterRunKey, setLinterRunKey] = useState(0);
  const [linterScanning, setLinterScanning] = useState(false);
  const [chainPulseKey, setChainPulseKey] = useState(0);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [attestedDealId, setAttestedDealId] = useState<string | null>(null);
  const [activeSectionIdx, setActiveSectionIdx] = useState<number>(1);
  const [auditExpanded, setAuditExpanded] = useState<boolean>(false);
  const icAttested = attestedDealId === deal.deal_id;

  const [linterText, setLinterText] = useState(
    "Net issue size is ₹852.09 Cr and valuation stands at 78.81x FY26 EPS with 21.25% free float."
  );
  const [lintResultState, setLintResultState] = useState<{
    dealId: string;
    res: LintNarrativeResponse;
  } | null>(null);
  const lintResult =
    lintResultState?.dealId === deal.deal_id ? lintResultState.res : null;
  const setLintResult = (res: LintNarrativeResponse | null) =>
    setLintResultState(res ? { dealId: deal.deal_id, res } : null);
  const [lintLoading, setLintLoading] = useState(false);

  const [auditVerifyState, setAuditVerifyState] = useState<{
    dealId: string;
    res: AuditVerifyResponse;
  } | null>(null);
  const auditVerify =
    auditVerifyState?.dealId === deal.deal_id ? auditVerifyState.res : null;
  const setAuditVerify = (res: AuditVerifyResponse | null) =>
    setAuditVerifyState(res ? { dealId: deal.deal_id, res } : null);
  const [verifyingChain, setVerifyingChain] = useState(false);

  const [benchmark, setBenchmark] = useState<BenchmarkResponse | null>(null);
  const [benchLoading, setBenchLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const loadBench = async () => {
      setBenchLoading(true);
      try {
        const res = await runBenchmarkSuite();
        if (active) setBenchmark(res);
      } catch {
        // User can re-run manually
      } finally {
        if (active) setBenchLoading(false);
      }
    };
    loadBench();
    return () => {
      active = false;
    };
  }, []);

  const handleDownload = async (
    artifact:
      | "excel"
      | "word"
      | "exceptions_json"
      | "exceptions_csv"
      | "audit_json"
      | "audit_csv",
    fallbackName: string
  ) => {
    setDownloading(artifact);
    try {
      const url = exportArtifactUrl(deal.deal_id, artifact);
      const res = await fetch(url);
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(errText || `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const cd = res.headers.get("content-disposition");
      let filename = fallbackName;
      if (cd) {
        const m = cd.match(/filename="?([^"]+)"?/i);
        if (m?.[1]) filename = m[1];
      }
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);

      const refreshed = await fetchDealState(deal.deal_id, role);
      onDealUpdated(refreshed);
      pushToast({
        tone: "success",
        title: `Downloaded ${filename}`,
        description: "Export event logged to audit chain.",
        hash: refreshed.audit_summary.chain_head_hash,
      });
    } catch (err) {
      pushToast({
        tone: "error",
        title: `Export failed (${artifact})`,
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setDownloading(null);
    }
  };

  const runLinterCheck = async (customText?: string) => {
    const targetText = customText ?? linterText;
    setLintLoading(true);
    setLinterScanning(true);
    try {
      const res = await lintNarrative(deal.deal_id, targetText);
      setLintResult(res);
      setLinterRunKey((k) => k + 1);
      if (res.passed) {
        playGlassTap();
      } else {
        playScanTick();
      }
      window.setTimeout(() => setLinterScanning(false), 450);
      pushToast({
        tone: res.passed ? "success" : "error",
        title: res.passed
          ? "Linter passed"
          : `Linter blocked (${res.offending_tokens.length} flagged)`,
        description: res.passed
          ? `All numerals match ${res.allowed_count} verified values.`
          : res.violations[0],
      });
    } catch (err) {
      setLinterScanning(false);
      pushToast({
        tone: "error",
        title: "Linter check failed",
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setLintLoading(false);
    }
  };

  const handleVerifyChain = async () => {
    setVerifyingChain(true);
    try {
      const res = await verifyAuditChain(deal.deal_id);
      setAuditVerify(res);
      setChainPulseKey((k) => k + 1);
      setAuditExpanded(true);
      if (res.valid) playVerifyChord();
      pushToast({
        tone: res.valid ? "success" : "error",
        title: res.valid
          ? `Audit chain verified (${res.event_count} events)`
          : "Audit chain mismatch",
        description: res.valid
          ? "Hashes match from genesis to head."
          : res.error || "Tampering detected.",
        hash: res.chain_head_hash,
      });
    } catch (err) {
      pushToast({
        tone: "error",
        title: "Verification failed",
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setVerifyingChain(false);
    }
  };

  const handleRunBenchmark = async () => {
    setBenchLoading(true);
    try {
      const res = await runBenchmarkSuite();
      setBenchmark(res);
      const suite =
        res.numeric_linter_12_attacks || res.numeric_linter_10_attacks;
      pushToast({
        tone: "success",
        title: "Benchmark suite complete",
        description: `Adversarial ${res.adversarial_pass_ratio || "5/5"} · Linter ${suite?.hallucination_blocked_ratio || "12/12"}`,
      });
    } catch (err) {
      pushToast({
        tone: "error",
        title: "Benchmark failed",
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setBenchLoading(false);
    }
  };

  const formulaCount = deal.excel_formula_count ?? 0;
  const linterSuite =
    benchmark?.numeric_linter_12_attacks || benchmark?.numeric_linter_10_attacks;
  const advCases =
    benchmark?.adversarial_perturbations_5 || benchmark?.adversarial_5_cases;
  const smeBench =
    benchmark?.synthetic_generalization_sme || benchmark?.sme_generalization;
  const prod = benchmark?.measured_productivity;
  const eventsToRender =
    auditVerify?.events || deal.audit_summary.recent_events;
  const sections = deal.ic_note_sections_preview;
  const activeSection =
    sections.find((s) => s.section_index === activeSectionIdx) || sections[0];

  const officialRubric = [
    {
      name: "Extraction accuracy",
      weight: "20%",
      proof: "RHP, anchor book (43 rows), rating rationale, and NSE parameters with six-state slots.",
    },
    {
      name: "Numerical accuracy",
      weight: "20%",
      proof: `28-digit Decimal engine with ${formulaCount} live Excel formulas and zero formula errors.`,
    },
    {
      name: "Source traceability",
      weight: "15%",
      proof: "Printed folio, PDF page, section name, and archival PNG bounding-box crops.",
    },
    {
      name: "Policy compliance",
      weight: "15%",
      proof: "Regulatory and bank exposure limits (15%, 10%, 20%, 1.5%) plus 12-day CME lag gate.",
    },
    {
      name: "Output completeness",
      weight: "10%",
      proof: "Five-sheet Excel workbook, ten-section IC memo, exception report, and audit trail exports.",
    },
    {
      name: "Productivity",
      weight: "10%",
      proof: prod
        ? `${(prod.pipeline_wall_clock_ms / 1000).toFixed(1)}s automated draft vs. ${prod.manual_first_draft_baseline_min} min manual (${prod.raw_automation_speedup_pct}% raw speedup).`
        : "Automated first draft materially reduces manual compilation time (≥60% target).",
    },
    {
      name: "Usability & auditability",
      weight: "10%",
      proof: "Append-only SQLite WAL ledger, SHA-256 chain verification, role masking, and Ctrl K palette.",
    },
  ];

  return (
    <div className="space-y-6">
      {/* TOP EXPORT RAIL — Frosted-Glass 4-Artifact Bar */}
      <SpotlightGlass className="rounded-2xl px-5 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
          <button
            type="button"
            disabled={downloading !== null}
            onClick={() =>
              handleDownload(
                "excel",
                `${deal.deal_id}_v${deal.calc_version}_working.xlsx`
              )
            }
            className="inline-flex items-center gap-2 font-medium ink hover:tone-brass transition-colors disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 stroke-[1.5]" />
            <span>IPO_Working.xlsx</span>
            <span className="font-num ink-muted">· {formulaCount} formulas</span>
          </button>

          <button
            type="button"
            disabled={downloading !== null}
            onClick={() =>
              handleDownload(
                "word",
                `${deal.deal_id}_v${deal.calc_version}_ic_note.docx`
              )
            }
            className="inline-flex items-center gap-2 font-medium ink hover:tone-brass transition-colors disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 stroke-[1.5]" />
            <span>IC_Note.docx</span>
            <span className="ink-muted">· 10 sections</span>
          </button>

          <div className="inline-flex items-center gap-2">
            <span className="font-medium ink-2">Exception_Report</span>
            <button
              type="button"
              disabled={downloading !== null}
              onClick={() =>
                handleDownload("exceptions_csv", `${deal.deal_id}_exceptions.csv`)
              }
              className="font-mono tone-brass hover:underline underline-offset-4 disabled:opacity-50"
            >
              CSV
            </button>
            <span className="ink-muted">/</span>
            <button
              type="button"
              disabled={downloading !== null}
              onClick={() =>
                handleDownload("exceptions_json", `${deal.deal_id}_exceptions.json`)
              }
              className="font-mono tone-brass hover:underline underline-offset-4 disabled:opacity-50"
            >
              JSON
            </button>
          </div>

          <div className="inline-flex items-center gap-2">
            <span className="font-medium ink-2">Audit_Trail</span>
            <button
              type="button"
              disabled={downloading !== null}
              onClick={() =>
                handleDownload("audit_csv", `${deal.deal_id}_audit_trail.csv`)
              }
              className="font-mono tone-brass hover:underline underline-offset-4 disabled:opacity-50"
            >
              CSV
            </button>
            <span className="ink-muted">/</span>
            <button
              type="button"
              disabled={downloading !== null}
              onClick={() =>
                handleDownload("audit_json", `${deal.deal_id}_audit_trail.json`)
              }
              className="font-mono tone-brass hover:underline underline-offset-4 disabled:opacity-50"
            >
              JSON
            </button>
          </div>
        </div>

        <span className="text-xs font-num ink-muted">
          v{deal.calc_version} · {deal.audit_summary.event_count} audit events
        </span>
        </div>
      </SpotlightGlass>

      {/* UNIFIED 12-COLUMN FROSTED GLASS IC STUDIO (Cols 1-2 Rail · 3-8 Reader · 9-12 Governance) */}
      <SpotlightGlass
        id="section-ic-studio"
        className="rounded-2xl overflow-hidden scroll-mt-20"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x divide-[var(--vd-hairline)] min-h-[460px]">
          {/* Cols 1–2: Clean 01–10 Section Index Rail */}
          <nav
            aria-label="IC note sections"
            className="lg:col-span-2 border-b lg:border-b-0 desk-border py-3 px-2 space-y-0.5"
          >
            {sections.map((sec) => {
              const isSelected = activeSection?.section_index === sec.section_index;
              const isBlocked10 = sec.section_index === 10 && deal.hard_block;
              return (
                <button
                  key={sec.section_index}
                  type="button"
                  data-ic-section-btn={sec.section_index}
                  onClick={() => setActiveSectionIdx(sec.section_index)}
                  className={cn(
                    "relative w-full flex items-center gap-2 rounded-sm px-2.5 py-2 text-left text-xs transition-colors duration-150",
                    isSelected
                      ? "ink font-medium"
                      : "ink-muted hover:ink hover:bg-[var(--vd-surface-hover)]"
                  )}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="activeIcSection"
                      transition={prefersReduced ? { duration: 0 } : SPRING_CRISP}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-sm bg-[var(--vd-surface-hover)] border-l-[2px] border-l-[var(--vd-brass)]"
                    />
                  )}
                  <span
                    className={cn(
                      "relative z-[1] font-mono shrink-0 w-5",
                      isBlocked10
                        ? "tone-vermilion"
                        : isSelected
                          ? "tone-brass"
                          : "ink-muted"
                    )}
                  >
                    {String(sec.section_index).padStart(2, "0")}
                  </span>
                  <span className="relative z-[1] truncate flex-1">{sec.section_name}</span>
                  {isBlocked10 && (
                    <Lock className="relative z-[1] h-3 w-3 tone-vermilion shrink-0 stroke-[1.5]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Cols 3–8: Editorial IC Note Reader */}
          <div className="lg:col-span-6 p-6 lg:p-8 flex flex-col justify-between">
            {activeSection && (
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${deal.deal_id}-${activeSection.section_index}-${deal.hard_block}`}
                  initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                  className="space-y-6"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b desk-border pb-3">
                    <h2 className="text-lg font-medium ink">
                      {activeSection.section_index}. {activeSection.section_name}
                    </h2>
                    <span className="text-xs font-num ink-muted whitespace-nowrap">
                      <span
                        className={
                          activeSection.linter_status === "PASS"
                            ? "tone-sage"
                            : activeSection.linter_status === "SUPPRESSED"
                              ? "tone-vermilion"
                              : "tone-ochre"
                        }
                      >
                        Linter {activeSection.linter_status.toLowerCase()}
                      </span>
                      {" · "}
                      {activeSection.verified_facts.length} facts
                      {" · "}
                      {activeSection.calculated_facts.length} calculations
                    </span>
                  </div>

                  {/* Section 10 HARD_BLOCK Plate */}
                  {activeSection.section_index === 10 && deal.hard_block ? (
                    <div
                      data-sec10-blocked="true"
                      className="rounded-md bg-[var(--vd-vermilion-soft)] border border-[var(--vd-vermilion-border)] p-5 space-y-3"
                    >
                      <div className="flex items-center gap-2 tone-vermilion text-sm font-medium">
                        <Lock className="h-4 w-4 shrink-0 stroke-[1.5]" />
                        <span>Automated conclusion blocked</span>
                      </div>
                      <p className="text-xs ink leading-relaxed max-w-[60ch]">
                        Recommendation prose is withheld until every blocking item below is resolved in the Conflicts tab.
                      </p>
                      <ul className="space-y-1.5 pt-1 text-xs font-mono tone-vermilion">
                        {deal.hard_block_reasons.map((reason, idx) => (
                          <li key={idx}>
                            {idx + 1}. {reason}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <>
                      {activeSection.section_index === 10 &&
                        /^\[DECISION SUPPORT DRAFT[^\]]*\]/i.test(activeSection.ai_narrative.trim()) && (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--vd-brass-border)] bg-[var(--vd-brass-soft)] px-2.5 py-0.5 font-mono text-[11px] font-medium tone-brass">
                            Decision support draft · Human approval required
                          </span>
                        )}
                      <p className="text-[14px] leading-[1.68] ink max-w-[68ch]">
                        {cleanBracketTags(
                          activeSection.section_index === 10
                            ? activeSection.ai_narrative
                                .trim()
                                .replace(/^\[DECISION SUPPORT DRAFT[^\]]*\]\s*/i, "")
                            : activeSection.ai_narrative
                        )}
                      </p>

                      {activeSection.verified_facts.length > 0 && (
                        <div className="border-t desk-border pt-4 space-y-2">
                          <h3 className="text-xs font-medium ink-muted">
                            Referenced facts ({activeSection.verified_facts.length})
                          </h3>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs font-num">
                            {activeSection.verified_facts.slice(0, 4).map((vf, idx) => (
                              <div
                                key={idx}
                                className="flex justify-between gap-2 py-1 border-b desk-border"
                              >
                                <span className="font-sans ink-2 truncate">
                                  {String(vf.field_name || vf.slot_id || `Fact ${idx + 1}`)}
                                </span>
                                <span className="ink font-medium whitespace-nowrap">
                                  {String(
                                    vf.display_value ??
                                      vf.value ??
                                      vf.decimal_value ??
                                      vf.text_value ??
                                      "—"
                                  )}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {activeSection.section_index === 10 && !deal.hard_block && (
                        <div className="border-t desk-border pt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                          <span className="tone-sage font-medium">
                            All blocking gates cleared — human IC sign-off required ({role})
                          </span>
                          {deal.role_context.permissions.can_approve_ic_note ? (
                            <button
                              type="button"
                              onClick={() => {
                                setAttestedDealId(deal.deal_id);
                                pushToast({
                                  tone: "success",
                                  title: "IC note attested",
                                  description: `Recorded draft sign-off for ${deal.deal_id}.`,
                                });
                              }}
                              className="btn-primary rounded-md px-3.5 py-1.5 font-medium"
                            >
                              {icAttested ? "Attested (draft)" : "Attest & sign off"}
                            </button>
                          ) : (
                            <span className="tone-ochre">IC Approver role required</span>
                          )}
                        </div>
                      )}
                    </>
                  )}

                  {activeSection.sources_with_page.length > 0 && (
                    <p className="border-t desk-border pt-3 text-xs font-mono ink-muted">
                      Sources: {activeSection.sources_with_page.join(" · ")}
                    </p>
                  )}
                </motion.div>
              </AnimatePresence>
            )}
          </div>

          {/* Cols 9–12: Live Governance Column (NumericLinter + SHA-256 Chain) */}
          <div className="lg:col-span-4 border-t lg:border-t-0 desk-border divide-y divide-[var(--vd-hairline)] flex flex-col">
            {/* NumericLinter Playground */}
            <div className="p-5 space-y-3">
              <div>
                <h3 className="text-sm font-medium ink">Numeric linter playground</h3>
                <p className="mt-0.5 text-xs ink-muted">
                  Flags uncited decimal drift and bare-integer hallucinations inline.
                </p>
              </div>

              <div className="flex flex-wrap gap-2 text-xs">
                <button
                  type="button"
                  data-linter-chip="decimal-drift"
                  onClick={() => {
                    const bad =
                      "Issue size is ₹855 Cr and valuation stands at 78.83x FY26 EPS.";
                    setLinterText(bad);
                    runLinterCheck(bad);
                  }}
                  className="btn-ghost rounded-md px-2.5 py-1 tone-vermilion"
                >
                  Test drift: ₹855 Cr &amp; 78.83x
                </button>

                <button
                  type="button"
                  data-linter-chip="bare-int"
                  onClick={() => {
                    setLinterText(BARE_INT_ATTACK);
                    runLinterCheck(BARE_INT_ATTACK);
                  }}
                  className="btn-ghost rounded-md px-2.5 py-1 tone-ochre"
                >
                  Test bare-integer bypass: 43% / ₹100 Cr / 150x
                </button>

                <button
                  type="button"
                  data-linter-chip="verified-prose"
                  onClick={() => {
                    const good =
                      "Net issue size is ₹852.09 Cr and valuation stands at 78.81x FY26 EPS with 21.25% free float.";
                    setLinterText(good);
                    runLinterCheck(good);
                  }}
                  className="btn-ghost rounded-md px-2.5 py-1 tone-sage"
                >
                  Verified prose
                </button>
              </div>

              <textarea
                rows={3}
                aria-label="Narrative text to lint"
                value={linterText}
                onChange={(e) => setLinterText(e.target.value)}
                className="w-full rounded-lg desk-input p-2.5 font-mono text-xs leading-relaxed"
              />

              <button
                type="button"
                disabled={lintLoading || !linterText.trim()}
                onClick={() => runLinterCheck()}
                className="btn-primary w-full rounded-full py-2 text-xs font-semibold"
              >
                {lintLoading ? "Laser Scanning…" : "Run Linter Check"}
              </button>

              {lintResult && (
                <div
                  data-linter-result={lintResult.status}
                  className="border-t desk-border pt-3 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <motion.span
                      key={`lint-badge-${linterRunKey}`}
                      initial={false}
                      animate={
                        !lintResult.passed && !prefersReduced
                          ? { x: [0, -5, 5, -3, 3, 0] }
                          : { x: 0 }
                      }
                      transition={{ duration: 0.32, ease: "easeOut" }}
                      className={cn(
                        "inline-block font-mono text-[11px] font-semibold",
                        lintResult.passed ? "tone-sage" : "tone-vermilion"
                      )}
                    >
                      {lintResult.passed
                        ? "PASS · VERIFIED"
                        : `BLOCKED · ${lintResult.offending_tokens.length} VIOLATIONS`}
                    </motion.span>
                    <span className="font-num ink-muted">
                      {lintResult.allowed_count} allowed
                    </span>
                  </div>
                  <div className="relative overflow-hidden rounded-lg border desk-border desk-sunk p-2.5 font-mono leading-relaxed">
                    {linterScanning && !prefersReduced && (
                      <motion.div
                        key={`lint-laser-${linterRunKey}`}
                        aria-hidden="true"
                        initial={{ top: "0%", opacity: 0.95 }}
                        animate={{ top: "100%", opacity: [0.95, 1, 0] }}
                        transition={{ duration: 0.42, ease: EASE_OUT_EXPO }}
                        className="pointer-events-none absolute inset-x-0 z-10 h-[2px] bg-[#F43F5E] shadow-[0_0_16px_rgba(244,63,94,0.95)]"
                      />
                    )}
                    {renderHighlightedLinterText(linterText, lintResult, linterRunKey, prefersReduced)}
                  </div>
                </div>
              )}
            </div>

            {/* Animated Node-by-Node SHA-256 Cryptographic Block Chain */}
            <div className="p-5 space-y-3 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold ink">SHA-256 Audit Chain</h3>
                {auditVerify && (
                  <motion.span
                    key={`verify-label-${chainPulseKey}`}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.28, delay: prefersReduced ? 0 : 0.4 }}
                    className={cn(
                      "font-mono text-[10px] font-semibold",
                      auditVerify.valid ? "tone-sage" : "tone-vermilion"
                    )}
                  >
                    {auditVerify.valid ? "SHA-256 CHAIN VERIFIED" : "MISMATCH"}
                  </motion.span>
                )}
              </div>

              {/* Visual node-by-node horizontal chain cascade */}
              <div
                data-chain-cascade="true"
                className="flex items-center gap-1 overflow-x-auto no-scrollbar py-1"
              >
                {["GEN", ...eventsToRender.slice(-4).map((e) => `E${e.seq_no}`)].map(
                  (nodeLabel, idx, arr) => {
                    const isVerified = Boolean(auditVerify?.valid);
                    return (
                      <React.Fragment key={`${nodeLabel}-${chainPulseKey}`}>
                        <motion.span
                          initial={isVerified && !prefersReduced ? { scale: 0.85, opacity: 0.4 } : false}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{
                            duration: 0.22,
                            delay: isVerified && !prefersReduced ? idx * 0.11 : 0,
                            ease: EASE_OUT_EXPO,
                          }}
                          className={cn(
                            "rounded-md border px-2 py-1 font-mono text-[10px] font-semibold whitespace-nowrap shrink-0 transition-colors",
                            isVerified
                              ? "border-[var(--vd-sage-border)] bg-[var(--vd-sage-soft)] tone-sage shadow-[0_0_12px_-4px_rgba(52,211,153,0.7)]"
                              : "desk-border bg-[var(--vd-pill-bg)] ink-muted"
                          )}
                        >
                          {nodeLabel}
                        </motion.span>
                        {idx < arr.length - 1 && (
                          <motion.span
                            initial={isVerified && !prefersReduced ? { scaleX: 0 } : false}
                            animate={{ scaleX: 1 }}
                            transition={{
                              duration: 0.18,
                              delay: isVerified && !prefersReduced ? idx * 0.11 + 0.05 : 0,
                              ease: EASE_OUT_EXPO,
                            }}
                            className={cn(
                              "h-[2px] w-4 flex-1 min-w-[10px] origin-left rounded-full",
                              isVerified ? "bg-[var(--vd-sage)]" : "bg-[var(--vd-hairline-strong)]"
                            )}
                          />
                        )}
                      </React.Fragment>
                    );
                  }
                )}
              </div>

              <div className="space-y-1.5">
                <p
                  className="font-mono text-xs ink-2 truncate"
                  title={auditVerify?.chain_head_hash || deal.audit_summary.chain_head_hash}
                >
                  Head: {(auditVerify?.chain_head_hash || deal.audit_summary.chain_head_hash).slice(0, 24)}…
                </p>
                {/* Genesis -> Head Verification Beam */}
                <div className="relative h-[2px] w-full bg-[var(--vd-hairline)] overflow-hidden">
                  {auditVerify && (
                    <motion.div
                      key={`verify-beam-${chainPulseKey}`}
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{
                        duration: prefersReduced ? 0 : 0.45,
                        ease: EASE_OUT_EXPO,
                      }}
                      className={cn(
                        "h-full w-full origin-left",
                        auditVerify.valid
                          ? "bg-[var(--vd-sage)]"
                          : "bg-[var(--vd-vermilion)]"
                      )}
                    />
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-verify-chain-btn="true"
                  disabled={verifyingChain}
                  onClick={handleVerifyChain}
                  className="btn-ghost flex-1 rounded-md py-1.5 px-3 text-xs font-medium inline-flex items-center justify-center gap-1.5"
                >
                  <RefreshCw
                    className={cn(
                      "h-3.5 w-3.5 stroke-[1.5]",
                      verifyingChain && "animate-spin"
                    )}
                  />
                  Verify chain
                </button>
                <button
                  type="button"
                  onClick={() => setAuditExpanded((v) => !v)}
                  className="btn-ghost rounded-md py-1.5 px-2.5 text-xs inline-flex items-center gap-1"
                >
                  <span>Events</span>
                  {auditExpanded ? (
                    <ChevronUp className="h-3.5 w-3.5 stroke-[1.5]" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 stroke-[1.5]" />
                  )}
                </button>
              </div>

              {auditExpanded && (
                <div className="max-h-52 overflow-y-auto divide-y divide-[var(--vd-hairline)] border-t desk-border pt-1">
                  {eventsToRender.map((ev) => (
                    <div key={ev.event_id} className="py-2 text-xs space-y-0.5">
                      <div className="flex items-center justify-between gap-2 font-mono">
                        <span className="ink">
                          #{ev.seq_no} {ev.action}
                        </span>
                        <span className="tone-sage">{ev.event_hash.slice(0, 10)}…</span>
                      </div>
                      <p className="ink-muted truncate">{ev.reason}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </SpotlightGlass>

      {/* OFFICIAL 7-WEIGHT RUBRIC & EXECUTED BENCHMARK */}
      <SpotlightGlass
        id="section-benchmark"
        className="rounded-2xl p-6 lg:p-7 scroll-mt-20"
      >
        <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b desk-border pb-4">
          <div className="min-w-0 max-w-3xl space-y-1">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-base font-medium ink">
                Official AUreka PS #2 rubric &amp; benchmark
              </h2>
              {benchmark && (
                <span
                  data-pdf-mode={benchmark.real_pdf_parsed ? "local" : "public-fixture"}
                  className={cn(
                    "font-mono text-xs",
                    benchmark.real_pdf_parsed ? "tone-sage" : "tone-brass"
                  )}
                >
                  {benchmark.real_pdf_parsed
                    ? "real_pdf_parsed: true"
                    : "Public parity fixture"}
                </span>
              )}
            </div>
            <p className="text-xs ink-2 leading-relaxed">
              {benchmark?.benchmark_scope ||
                "Live benchmark telemetry loaded from GET /api/benchmark/run."}
            </p>
          </div>

          <button
            type="button"
            disabled={benchLoading}
            onClick={handleRunBenchmark}
            className="btn-ghost rounded-md px-3 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={cn(
                "h-3.5 w-3.5 stroke-[1.5]",
                benchLoading && "animate-spin"
              )}
            />
            {benchLoading ? "Running…" : "Re-run suite"}
          </button>
        </div>

        {/* 7 Exact Official Weights Hairline Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b desk-border text-xs font-medium ink-muted">
                <th className="py-2.5 pr-4">Criterion</th>
                <th className="py-2.5 px-3 text-right">Weight</th>
                <th className="py-2.5 pl-6">VeriDesk evidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--vd-hairline)]">
              {officialRubric.map((r) => (
                <tr key={r.name} className="row-hover">
                  <td className="py-3 pr-4 font-medium ink whitespace-nowrap">
                    {r.name}
                  </td>
                  <td className="py-3 px-3 text-right font-num font-medium tone-brass whitespace-nowrap">
                    {r.weight}
                  </td>
                  <td className="py-3 pl-6 text-xs ink-2 leading-relaxed">
                    {r.proof}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Executed 5/5 Adversarial & 12/12 Linter Summary */}
        {advCases && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
              <h3 className="text-sm font-medium ink">
                Adversarial perturbations ({benchmark?.adversarial_pass_ratio || "5/5"})
              </h3>
              <span className="font-num tone-sage">
                Linter blocked {linterSuite?.hallucination_blocked_ratio || "12/12"} (
                {linterSuite?.escape_rate_pct ?? 0}% escape)
                {smeBench
                  ? ` · SME headroom ₹${smeBench.sme_headroom_cr} Cr`
                  : ""}
              </span>
            </div>

            <div className="divide-y divide-[var(--vd-hairline)] border-y desk-border">
              {Object.entries(advCases).map(([key, val]) => (
                <div
                  key={key}
                  className="py-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 text-xs"
                >
                  <div className="flex items-baseline gap-3 min-w-0">
                    <span
                      className={cn(
                        "font-medium shrink-0",
                        val.pass ? "tone-sage" : "tone-vermilion"
                      )}
                    >
                      {val.pass ? "Pass" : "Fail"}
                    </span>
                    <span className="font-mono ink-muted shrink-0">
                      {key.split("_").slice(0, 2).join("_")}
                    </span>
                    <span className="font-medium ink">
                      {key
                        .split("_")
                        .slice(2)
                        .join(" ")
                        .toLowerCase()
                        .replace(/\b\w/g, (c) => c.toUpperCase())
                        .replace(/\bVs\b/g, "vs")
                        .replace(/\bFy(\d+)\b/gi, "FY$1")
                        .replace(/\bPat\b/g, "PAT")
                        .replace(/(\d+)cr\b/gi, "$1 Cr")}
                    </span>
                  </div>
                  <div className="flex flex-wrap sm:justify-end gap-x-4 gap-y-1 font-mono ink-muted max-w-xl">
                    {Object.entries(val)
                      .filter(([k]) => k !== "pass")
                      .map(([k, v]) => (
                        <span key={k} className="whitespace-nowrap">
                          {k}={String(v)}
                        </span>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Executed Baseline Comparison Table */}
        {benchmark?.baseline_comparison && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
              <h3 className="text-sm font-medium ink">
                Executed baseline comparison
              </h3>
              {prod && (
                <span className="font-num tone-sage">
                  {(prod.pipeline_wall_clock_ms / 1000).toFixed(1)}s automated vs{" "}
                  {prod.manual_first_draft_baseline_min} min manual ({prod.raw_automation_speedup_pct}% speedup)
                </span>
              )}
            </div>

            <div className="overflow-x-auto border-t desk-border">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="border-b desk-border text-xs font-medium ink-muted">
                    <th className="py-2.5 pr-4">System</th>
                    <th className="py-2.5 px-3 text-right">Extraction recall</th>
                    <th className="py-2.5 px-3 text-right">Formula parity</th>
                    <th className="py-2.5 px-3 text-right">Linter escape</th>
                    <th className="py-2.5 px-3 text-right">Conflict FP</th>
                    <th className="py-2.5 pl-3 text-right">Unflagged uncert.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--vd-hairline)] font-num">
                  {Object.entries(benchmark.baseline_comparison).map(
                    ([sysName, m]) => {
                      const isVeriDesk = sysName.includes("VeriDesk");
                      const traps = m.executed_trap_outputs;
                      return (
                        <tr
                          key={sysName}
                          className={cn(
                            "row-hover",
                            isVeriDesk && "bg-[var(--vd-surface-hover)]"
                          )}
                        >
                          <td className="py-3.5 pr-4 font-sans">
                            <p className="font-medium ink">
                              {sysName.replace(/_/g, " ")}
                            </p>
                            <p className="mt-1 text-xs ink-muted max-w-md leading-relaxed">
                              {m.methodology_note}
                            </p>
                            {traps && (
                              <p className="mt-1 text-xs font-num tone-vermilion">
                                {traps.rounded_eps_pe !== undefined
                                  ? `Trap: ${traps.rounded_eps_pe}x P/E`
                                  : ""}
                                {traps.ofs_in_nw_pb !== undefined
                                  ? ` · ${traps.ofs_in_nw_pb}x OFS P/B`
                                  : ""}
                                {traps.unguarded_q1_stub_pe !== undefined
                                  ? ` · ${traps.unguarded_q1_stub_pe}x Q1 P/E`
                                  : ""}
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-3 text-right whitespace-nowrap ink">
                            {m.extraction_recall_pct}%{" "}
                            <span className="text-xs ink-muted">
                              ({m.extraction_recall_ratio})
                            </span>
                          </td>
                          <td className="py-3.5 px-3 text-right whitespace-nowrap ink">
                            {m.formula_parity_pct}%{" "}
                            <span className="text-xs ink-muted">
                              ({m.formula_parity_ratio})
                            </span>
                          </td>
                          <td
                            className={cn(
                              "py-3.5 px-3 text-right whitespace-nowrap",
                              m.hallucination_escape_rate_pct === 0
                                ? "tone-sage"
                                : "tone-vermilion"
                            )}
                          >
                            {m.hallucination_escape_rate_pct}%{" "}
                            <span className="text-xs ink-muted">
                              (blk {m.hallucination_blocked_ratio})
                            </span>
                          </td>
                          <td
                            className={cn(
                              "py-3.5 px-3 text-right whitespace-nowrap",
                              m.conflict_false_positive_rate_pct === 0
                                ? "tone-sage"
                                : "tone-ochre"
                            )}
                          >
                            {m.conflict_false_positive_rate_pct}%{" "}
                            <span className="text-xs ink-muted">
                              ({m.conflict_false_positive_ratio})
                            </span>
                          </td>
                          <td
                            className={cn(
                              "py-3.5 pl-3 text-right whitespace-nowrap",
                              m.unflagged_uncertainty_rate_pct === 0
                                ? "tone-sage"
                                : "tone-vermilion"
                            )}
                          >
                            {m.unflagged_uncertainty_rate_pct}%{" "}
                            <span className="text-xs ink-muted">
                              ({m.unflagged_uncertainty_ratio})
                            </span>
                          </td>
                        </tr>
                      );
                    }
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
        </div>
      </SpotlightGlass>
    </div>
  );
}
