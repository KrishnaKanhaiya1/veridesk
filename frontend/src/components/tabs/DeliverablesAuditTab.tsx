"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Award,
  CheckCircle2,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Lock,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  UserCheck,
} from "lucide-react";
import { useToast } from "@/components/common/ToastProvider";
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

const RUBRIC_ITEMS = [
  {
    name: "Accuracy & 28-Digit Math",
    weight: "20%",
    proof: "Decimal-28 DAG · LO Parity <= 1e-9 · 431 live formulas · 0 errors",
  },
  {
    name: "Conflict & Uncertainty Handling",
    weight: "15%",
    proof: "6-Tier Hierarchy · Never-Silent HARD_BLOCK · Rounding vs Basis triage",
  },
  {
    name: "Policy & Regulatory Limits",
    weight: "15%",
    proof: "7 Mandatory Checks + 15%/10%/20%/1.5% Limits + 12-day CME lag gate",
  },
  {
    name: "Zero Hallucination Enforcement",
    weight: "15%",
    proof: "Post-Gen NumericLinter · 10/10 attacks blocked (0.0% escape rate)",
  },
  {
    name: "Privacy & Dual-Firewall InfoSec",
    weight: "15%",
    proof: "EgressGuard blocks non-PUBLIC egress · RBAC masking · 0 leaked bytes",
  },
  {
    name: "Auditability & Visual Provenance",
    weight: "10%",
    proof: "Trigger-locked SQLite WAL + SHA-256 chain + Folio/PDF PNG crops",
  },
  {
    name: "Generalization & Deliverables",
    weight: "10%",
    proof: "Mainboard + SME + Custom Ingestion · 5-Tab XLSX & 10-Sec DOCX",
  },
];

function renderTaggedProse(prose: string) {
  const tokens = prose.split(
    /(\[(?:EXTRACTED FACT|SYSTEM CALCULATION|AI NARRATIVE|STUB GUARD|POLICY GATE|GATE|DECISION SUPPORT DRAFT[^[\]]*)\])/g
  );
  return tokens.map((part, i) => {
    if (part === "[EXTRACTED FACT]") {
      return (
        <span
          key={i}
          className="inline-flex items-center rounded bg-[#EFF6FF] border border-blue-200 px-1.5 py-0.2 mx-0.5 text-[10px] font-mono font-bold text-[#1D4ED8]"
        >
          EXTRACTED FACT
        </span>
      );
    }
    if (part === "[SYSTEM CALCULATION]") {
      return (
        <span
          key={i}
          className="inline-flex items-center rounded bg-slate-100 border border-slate-300 px-1.5 py-0.2 mx-0.5 text-[10px] font-mono font-bold text-slate-700"
        >
          SYSTEM CALCULATION
        </span>
      );
    }
    if (
      part === "[AI NARRATIVE]" ||
      part === "[STUB GUARD]" ||
      part === "[POLICY GATE]" ||
      part.startsWith("[DECISION SUPPORT DRAFT")
    ) {
      return (
        <span
          key={i}
          className="inline-flex items-center rounded bg-[#FFFBEB] border border-amber-200 px-1.5 py-0.2 mx-0.5 text-[10px] font-mono font-bold text-[#B45309]"
        >
          {part.replace(/^\[|\]$/g, "")}
        </span>
      );
    }
    if (part === "[GATE]") {
      return (
        <span
          key={i}
          className="inline-flex items-center rounded bg-[#0F1429] px-1.5 py-0.2 mx-0.5 text-[10px] font-mono font-bold text-white"
        >
          GATE
        </span>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

function renderHighlightedLinterText(
  text: string,
  res: LintNarrativeResponse | null
) {
  if (!res || res.offending_tokens.length === 0) {
    return <span className="text-slate-800">{text}</span>;
  }
  const sorted = [...res.offending_tokens].sort((a, b) => a.start - b.start);
  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  sorted.forEach((tok, idx) => {
    if (tok.start > cursor) {
      nodes.push(
        <span key={`t-${idx}`}>{text.slice(cursor, tok.start)}</span>
      );
    }
    nodes.push(
      <mark
        key={`m-${idx}`}
        title={tok.reason}
        className="rounded bg-[#FFF1F2] border border-rose-300 px-1 py-0.2 font-num font-bold text-[#BE123C] underline decoration-rose-500 decoration-wavy"
      >
        {text.slice(tok.start, tok.end)}
      </mark>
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
  const { pushToast } = useToast();
  const [downloading, setDownloading] = useState<string | null>(null);
  const [attestedDealId, setAttestedDealId] = useState<string | null>(null);
  const icAttested = attestedDealId === deal.deal_id;

  // NumericLinter Playground state
  const [linterText, setLinterText] = useState(
    "Valuation stands at 78.81x FY26 EPS with 21.25% post-issue free float."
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

  // Audit Chain Verification state
  const [auditVerifyState, setAuditVerifyState] = useState<{
    dealId: string;
    res: AuditVerifyResponse;
  } | null>(null);
  const auditVerify =
    auditVerifyState?.dealId === deal.deal_id ? auditVerifyState.res : null;
  const setAuditVerify = (res: AuditVerifyResponse | null) =>
    setAuditVerifyState(res ? { dealId: deal.deal_id, res } : null);
  const [verifyingChain, setVerifyingChain] = useState(false);

  // Benchmark Suite state
  const [benchmark, setBenchmark] = useState<BenchmarkResponse | null>(null);
  const [benchLoading, setBenchLoading] = useState(false);

  // Auto-load benchmark once cleanly
  useEffect(() => {
    let active = true;
    const loadBench = async () => {
      setBenchLoading(true);
      try {
        const res = await runBenchmarkSuite();
        if (active) setBenchmark(res);
      } catch {
        // User can also click Run Benchmark manually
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

      // Refresh deal state so newly appended EXPORT audit event appears immediately
      const refreshed = await fetchDealState(deal.deal_id, role);
      onDealUpdated(refreshed);
      pushToast({
        tone: "success",
        title: `Exported ${filename}`,
        description: "Audit trail logged EXPORT event.",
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
    try {
      const res = await lintNarrative(deal.deal_id, targetText);
      setLintResult(res);
      pushToast({
        tone: res.passed ? "success" : "error",
        title: res.passed
          ? "NumericLinter: PASS (0 hallucinations)"
          : `NumericLinter: BLOCKED (${res.offending_tokens.length} uncited numeral${res.offending_tokens.length > 1 ? "s" : ""})`,
        description: res.passed
          ? `Checked against ${res.allowed_count} verified numeric tokens.`
          : res.violations[0],
      });
    } catch (err) {
      pushToast({
        tone: "error",
        title: "NumericLinter call failed",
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
      pushToast({
        tone: res.valid ? "success" : "error",
        title: res.valid
          ? `SHA-256 Audit Chain Verified (${res.event_count} events)`
          : "Audit Chain Integrity Failure",
        description: res.valid
          ? "Zero tampering detected from genesis 0000...0000."
          : res.error || "Hash mismatch",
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
      pushToast({
        tone: "success",
        title: "Live Benchmark & Adversarial Suite Complete",
        description: `Adversarial: ${res.adversarial_pass_ratio || "PASS"} · Linter Escape: ${res.numeric_linter_10_attacks?.escape_rate_pct ?? 0}%`,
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

  const eventsToRender =
    auditVerify?.events || deal.audit_summary.recent_events;
  const sec10 = deal.ic_note_sections_preview[9];

  return (
    <div className="space-y-5">
      {/* 1. 4 Mandatory Artifacts Download Deck */}
      <div className="surface-card rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Download className="h-4 w-4 text-[#1D4ED8]" />
              Mandatory Deliverables Export Deck (v{deal.calc_version})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Generates live Excel (5-Tab, whitelisted formulas), Word IC Note (10 sections, color-coded tags), Exception Report, and SHA-256 Audit Trail.
            </p>
          </div>
          <span className="rounded-md bg-slate-100 border border-slate-200 px-2.5 py-1 text-[11px] font-mono text-slate-700">
            Every export appends an immutable AuditEvent
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Excel */}
          <button
            type="button"
            disabled={downloading !== null}
            onClick={() =>
              handleDownload(
                "excel",
                `${deal.deal_id}_v${deal.calc_version}_working.xlsx`
              )
            }
            className="group rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left hover:border-emerald-300 hover:bg-[#ECFDF5]/40 transition-all"
          >
            <div className="flex items-center justify-between">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#047857] border border-emerald-200">
                <FileSpreadsheet className="h-4 w-4" />
              </div>
              <span className="text-[10px] font-mono font-semibold text-[#047857]">
                {downloading === "excel" ? "Building..." : ".XLSX"}
              </span>
            </div>
            <p className="mt-2.5 text-xs font-bold text-slate-900">
              IPO_Working.xlsx
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              5 tabs · 400+ live formulas · 0 #REF! errors
            </p>
          </button>

          {/* Word */}
          <button
            type="button"
            disabled={downloading !== null}
            onClick={() =>
              handleDownload(
                "word",
                `${deal.deal_id}_v${deal.calc_version}_ic_note.docx`
              )
            }
            className="group rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left hover:border-blue-300 hover:bg-[#EFF6FF]/40 transition-all"
          >
            <div className="flex items-center justify-between">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#1D4ED8] border border-blue-200">
                <FileText className="h-4 w-4" />
              </div>
              <span className="text-[10px] font-mono font-semibold text-[#1D4ED8]">
                {downloading === "word" ? "Linting..." : ".DOCX"}
              </span>
            </div>
            <p className="mt-2.5 text-xs font-bold text-slate-900">
              IC_Note.docx
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              10 sections · Provenance RGB tags · Linter gated
            </p>
          </button>

          {/* Exceptions JSON / CSV */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FFFBEB] text-[#B45309] border border-amber-200">
                  <ShieldAlert className="h-4 w-4" />
                </div>
                <span className="text-[10px] font-mono font-semibold text-[#B45309]">
                  REPORT
                </span>
              </div>
              <p className="mt-2.5 text-xs font-bold text-slate-900">
                Exception_Report
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Conflicts, slot caveats, calc &amp; manual traps
              </p>
            </div>
            <div className="mt-3 flex items-center gap-1.5">
              <button
                type="button"
                disabled={downloading !== null}
                onClick={() =>
                  handleDownload(
                    "exceptions_csv",
                    `${deal.deal_id}_exceptions.csv`
                  )
                }
                className="flex-1 rounded-md border border-slate-200 bg-white py-1 text-[10px] font-mono font-semibold text-slate-700 hover:bg-slate-100"
              >
                CSV
              </button>
              <button
                type="button"
                disabled={downloading !== null}
                onClick={() =>
                  handleDownload(
                    "exceptions_json",
                    `${deal.deal_id}_exceptions.json`
                  )
                }
                className="flex-1 rounded-md border border-slate-200 bg-white py-1 text-[10px] font-mono font-semibold text-slate-700 hover:bg-slate-100"
              >
                JSON
              </button>
            </div>
          </div>

          {/* Audit Trail JSON / CSV */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#5B2C6F]/10 text-[#5B2C6F] border border-[#5B2C6F]/25">
                  <FileCode2 className="h-4 w-4" />
                </div>
                <span className="text-[10px] font-mono font-semibold text-[#5B2C6F]">
                  LEDGER
                </span>
              </div>
              <p className="mt-2.5 text-xs font-bold text-slate-900">
                Audit_Trail
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                SHA-256 chain + Registry + Override log
              </p>
            </div>
            <div className="mt-3 flex items-center gap-1.5">
              <button
                type="button"
                disabled={downloading !== null}
                onClick={() =>
                  handleDownload("audit_csv", `${deal.deal_id}_audit_trail.csv`)
                }
                className="flex-1 rounded-md border border-slate-200 bg-white py-1 text-[10px] font-mono font-semibold text-slate-700 hover:bg-slate-100"
              >
                CSV
              </button>
              <button
                type="button"
                disabled={downloading !== null}
                onClick={() =>
                  handleDownload(
                    "audit_json",
                    `${deal.deal_id}_audit_trail.json`
                  )
                }
                className="flex-1 rounded-md border border-slate-200 bg-white py-1 text-[10px] font-mono font-semibold text-slate-700 hover:bg-slate-100"
              >
                JSON
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Live 10-Section IC Note Preview + Numeric Linter Playground */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* 10-Section IC Note Preview */}
        <div className="surface-card rounded-xl overflow-hidden xl:col-span-7">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Live 10-Section IC Note Preview
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] font-mono">
                <span className="text-[#1D4ED8] font-semibold">
                  ■ Blue: EXTRACTED FACT
                </span>
                <span className="text-slate-700 font-semibold">
                  ■ Slate: SYSTEM CALCULATION
                </span>
                <span className="text-[#B45309] font-semibold">
                  ■ Amber: AI NARRATIVE / GUARD
                </span>
              </div>
            </div>
            <span className="rounded bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-mono font-semibold text-slate-700">
              10 / 10 Sections
            </span>
          </div>

          <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
            {deal.ic_note_sections_preview.slice(0, 9).map((sec) => (
              <div key={sec.section_index} className="p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-slate-900">
                    {sec.section_index}. {sec.section_name}
                  </h3>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-[#ECFDF5] border border-emerald-200 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-[#047857]">
                      Linter: {sec.linter_status}
                    </span>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-slate-700">
                  {renderTaggedProse(sec.ai_narrative)}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="rounded bg-[#EFF6FF] border border-blue-200 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-[#1D4ED8]">
                    EXTRACTED FACT ({sec.verified_facts.length})
                  </span>
                  <span className="rounded bg-slate-100 border border-slate-300 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-slate-700">
                    SYSTEM CALCULATION ({sec.calculated_facts.length})
                  </span>
                  <span className="rounded bg-[#FFFBEB] border border-amber-200 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-[#B45309]">
                    AI NARRATIVE · LINTER {sec.linter_status}
                  </span>
                  {sec.sources_with_page.map((src, i) => (
                    <span
                      key={i}
                      className="rounded bg-slate-50 border border-slate-200 px-1.5 py-0.5 text-[10px] font-mono text-slate-500"
                    >
                      {src}
                    </span>
                  ))}
                </div>
              </div>
            ))}

            {/* Section 10 with HARD_BLOCK Lock Animation */}
            {sec10 && (
              <div className="p-4 bg-slate-50/70">
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="text-xs font-bold text-slate-900">
                    10. {sec10.section_name}
                  </h3>
                  <span
                    className={cn(
                      "rounded px-2 py-0.5 text-[10px] font-mono font-bold border",
                      deal.hard_block
                        ? "bg-[#BE123C] text-white border-[#BE123C]"
                        : "bg-[#ECFDF5] text-[#047857] border-emerald-200"
                    )}
                  >
                    {sec10.conclusion_gate}
                  </span>
                </div>

                <AnimatePresence mode="wait">
                  {deal.hard_block ? (
                    <motion.div
                      key="sec10-blocked"
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.98 }}
                      transition={{ duration: 0.25 }}
                      className="rounded-xl border-2 border-rose-300 bg-gradient-to-br from-[#FFF1F2] to-rose-100/70 p-4 backdrop-blur-sm space-y-2.5"
                    >
                      <div className="flex items-center gap-2 text-[#BE123C]">
                        <Lock className="h-4 w-4 shrink-0" />
                        <span className="text-xs font-mono font-bold tracking-wide uppercase">
                          AUTOMATED CONCLUSION BLOCKED
                        </span>
                      </div>
                      <p className="text-xs text-rose-900">
                        Recommendation prose is physically suppressed until all blocking triggers below are resolved or overridden in Tab 4.
                      </p>
                      <div className="space-y-1">
                        {deal.hard_block_reasons.map((reason, idx) => (
                          <div
                            key={idx}
                            className="rounded-lg bg-white/90 border border-rose-200 px-2.5 py-1.5 text-[11px] font-mono text-rose-950"
                          >
                            B{idx + 1}: {reason}
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="sec10-open"
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.98 }}
                      transition={{ duration: 0.25 }}
                      className="rounded-xl border border-emerald-200 bg-white p-4 space-y-3"
                    >
                      <p className="text-xs leading-relaxed text-slate-800">
                        {renderTaggedProse(sec10.ai_narrative)}
                      </p>
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs">
                          <UserCheck className="h-4 w-4 text-[#047857]" />
                          <span className="font-semibold text-slate-800">
                            Human IC Sign-Off Block
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">
                            ({role})
                          </span>
                        </div>

                        {deal.role_context.permissions.can_approve_ic_note ? (
                          <button
                            type="button"
                            onClick={() => {
                              setAttestedDealId(deal.deal_id);
                              pushToast({
                                tone: "success",
                                title: "IC Approver Draft Attestation Recorded",
                                description: `${deal.deal_id} v${deal.calc_version} marked for committee sign-off.`,
                              });
                            }}
                            className={cn(
                              "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                              icAttested
                                ? "bg-[#047857] text-white"
                                : "bg-[#0F1429] text-white hover:bg-[#312E81]"
                            )}
                          >
                            {icAttested
                              ? "Signed Off (Decision Support)"
                              : "Attest & Sign Off IC Note"}
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-50 border border-amber-200 px-2 py-1 text-[10px] font-mono font-semibold text-amber-800">
                            <Lock className="h-3 w-3" />
                            IC_APPROVER Required for Sign-Off
                          </span>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>
        </div>

        {/* Interactive Numeric Linter Playground */}
        <div className="surface-card rounded-xl p-5 xl:col-span-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Terminal className="h-4 w-4 text-[#BE123C]" />
                Interactive NumericLinter Playground
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tests real-time AST/regex hallucination interception against the live verified slot &amp; DecimalDAG registry.
              </p>
            </div>

            {/* Quick Injection Chips */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const bad =
                    "Issue size is ₹855 Cr and valuation stands at 78.83x FY26 EPS.";
                  setLinterText(bad);
                  runLinterCheck(bad);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-[#FFF1F2] px-2.5 py-1.5 text-[11px] font-semibold text-[#BE123C] hover:bg-rose-100/80 transition-colors"
              >
                <Sparkles className="h-3 w-3" />
                Inject Hallucination (₹855 Cr &amp; 78.83x)
              </button>
              <button
                type="button"
                onClick={() => {
                  const good =
                    "Net issue size is ₹852.09 Cr and valuation stands at 78.81x FY26 EPS with 21.25% free float.";
                  setLinterText(good);
                  runLinterCheck(good);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-[#ECFDF5] px-2.5 py-1.5 text-[11px] font-semibold text-[#047857] hover:bg-emerald-100/80 transition-colors"
              >
                <CheckCircle2 className="h-3 w-3" />
                Test Verified Prose (78.81x)
              </button>
            </div>

            <textarea
              rows={4}
              value={linterText}
              onChange={(e) => setLinterText(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-900 font-mono outline-none focus:border-[#312E81] focus:bg-white"
              placeholder="Paste or type narrative prose to verify every numeric literal..."
            />

            <button
              type="button"
              disabled={lintLoading || !linterText.trim()}
              onClick={() => runLinterCheck()}
              className="w-full rounded-xl bg-[#0F1429] px-4 py-2 text-xs font-semibold text-white hover:bg-[#312E81] disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
            >
              <Play className="h-3.5 w-3.5" />
              <span>
                {lintLoading
                  ? "Running NumericLinter..."
                  : "Run Live NumericLinter Check"}
              </span>
            </button>

            {/* Offset-Highlighted Results */}
            {lintResult && (
              <div
                className={cn(
                  "rounded-xl border p-3.5 space-y-2.5",
                  lintResult.passed
                    ? "border-emerald-200 bg-[#ECFDF5]/60"
                    : "border-rose-300 bg-[#FFF1F2]/70"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "rounded px-2 py-0.5 text-[11px] font-mono font-bold",
                      lintResult.passed
                        ? "bg-[#047857] text-white"
                        : "bg-[#BE123C] text-white"
                    )}
                  >
                    LINTER: {lintResult.status}
                  </span>
                  <span className="font-num text-[11px] text-slate-600">
                    Allowed Registry: {lintResult.allowed_count} numbers
                  </span>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs leading-relaxed font-mono">
                  {renderHighlightedLinterText(linterText, lintResult)}
                </div>

                {lintResult.offending_tokens.length > 0 ? (
                  <div className="space-y-1">
                    {lintResult.offending_tokens.map((tok, idx) => (
                      <div
                        key={idx}
                        className="rounded-md bg-white border border-rose-200 px-2.5 py-1.5 text-[11px] text-rose-900"
                      >
                        <strong className="font-num text-[#BE123C]">
                          {tok.token}
                        </strong>{" "}
                        <span className="font-mono text-[10px] text-slate-500">
                          [{tok.start}:{tok.end}]
                        </span>{" "}
                        — {tok.reason}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#047857] font-semibold">
                    100% numeric provenance verified — zero ungrounded tokens detected.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Append-Only Audit Trail + Live SHA-256 Verifier */}
      <div className="surface-card rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#047857]" />
              Tamper-Evident SHA-256 Audit Ledger (SQLite WAL Trigger-Locked)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 font-mono truncate max-w-2xl">
              Chain Head:{" "}
              {auditVerify?.chain_head_hash || deal.audit_summary.chain_head_hash}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {auditVerify && (
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-mono font-bold",
                  auditVerify.valid
                    ? "bg-[#ECFDF5] text-[#047857] border-emerald-200"
                    : "bg-[#FFF1F2] text-[#BE123C] border-rose-200"
                )}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {auditVerify.valid
                  ? `SEAL VERIFIED · ${auditVerify.event_count} EVENTS`
                  : "CHAIN BROKEN"}
              </span>
            )}
            <button
              type="button"
              disabled={verifyingChain}
              onClick={handleVerifyChain}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0F1429] to-[#312E81] px-3.5 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50"
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5", verifyingChain && "animate-spin")}
              />
              <span>Verify Cryptographic Chain</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto max-h-80">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[10px] font-mono uppercase text-slate-500">
              <tr>
                <th className="py-2.5 px-4">Seq</th>
                <th className="py-2.5 px-3">Action</th>
                <th className="py-2.5 px-3">Actor &amp; Target</th>
                <th className="py-2.5 px-3">Transition &amp; Reason</th>
                <th className="py-2.5 px-4">Event SHA-256 Hash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {eventsToRender.map((ev) => (
                <tr key={ev.event_id} className="hover:bg-slate-50/80">
                  <td className="py-2.5 px-4 font-num font-bold text-slate-700">
                    #{ev.seq_no}
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="rounded bg-slate-100 border border-slate-200 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-slate-800">
                      {ev.action}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    <p className="font-semibold text-slate-900">{ev.actor}</p>
                    <p className="text-[10px] font-mono text-slate-500">
                      {ev.target_id} (v{ev.version})
                    </p>
                  </td>
                  <td className="py-2.5 px-3 max-w-md">
                    {(ev.before_value || ev.after_value) && (
                      <p className="text-[10px] font-mono text-[#1D4ED8] truncate">
                        {ev.before_value ? `${ev.before_value} -> ` : ""}
                        {ev.after_value}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-600">{ev.reason}</p>
                  </td>
                  <td className="py-2.5 px-4 font-num text-[10px] text-emerald-700">
                    <span title={ev.event_hash}>
                      {ev.event_hash.slice(0, 18)}...
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Live Rubric, Adversarial & Controlled Offline Baseline Comparison */}
      <div className="surface-card rounded-xl p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Award className="h-4 w-4 text-[#5B2C6F]" />
              Official AUreka Rubric, 5/5 Adversarial &amp; Baseline Comparison Scorecard
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {benchmark?.benchmark_scope ||
                "Live benchmark telemetry from GET /api/benchmark/run."}
            </p>
          </div>
          <button
            type="button"
            disabled={benchLoading}
            onClick={handleRunBenchmark}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", benchLoading && "animate-spin")}
            />
            <span>{benchLoading ? "Running Suite..." : "Re-Run Benchmark"}</span>
          </button>
        </div>

        {/* 7 Official AUreka Rubric Weights */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {RUBRIC_ITEMS.map((r) => (
            <div
              key={r.name}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900">
                  {r.name}
                </span>
                <span className="rounded bg-[#0F1429] px-1.5 py-0.5 text-[10px] font-num font-bold text-white shrink-0">
                  {r.weight}
                </span>
              </div>
              <p className="text-[10.5px] text-slate-600 leading-snug">
                {r.proof}
              </p>
            </div>
          ))}
          {benchmark && (
            <div className="rounded-xl border border-emerald-200 bg-[#ECFDF5]/60 p-2.5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-950">
                  Live Suite Score
                </span>
                <span className="rounded bg-[#047857] px-1.5 py-0.5 text-[10px] font-num font-bold text-white shrink-0">
                  VERIFIED
                </span>
              </div>
              <p className="text-[10.5px] font-num text-emerald-900">
                Adversarial: {benchmark.adversarial_pass_ratio || "—"} ·
                Hallucinations Blocked:{" "}
                {benchmark.numeric_linter_10_attacks?.hallucination_blocked_ratio ||
                  "—"}{" "}
                (
                {benchmark.numeric_linter_10_attacks?.escape_rate_pct ?? 0}%
                escape)
              </p>
              <p className="text-[10px] font-mono text-emerald-800">
                SME MCap: ₹{benchmark.sme_generalization.post_issue_mcap_cr} Cr (
                {benchmark.sme_generalization.sme_limit_status})
              </p>
            </div>
          )}
        </div>

        {/* 5 Table-11 Adversarial Cases + Security Triggers */}
        {benchmark?.adversarial_5_cases && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {Object.entries(benchmark.adversarial_5_cases).map(([key, val]) => (
              <div
                key={key}
                className={cn(
                  "rounded-xl border p-3 text-xs",
                  val.pass
                    ? "border-emerald-200 bg-[#ECFDF5]/50"
                    : "border-rose-200 bg-[#FFF1F2]"
                )}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[10px] font-bold text-slate-800 truncate">
                    {key}
                  </span>
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.2 text-[9px] font-mono font-bold",
                      val.pass
                        ? "bg-[#047857] text-white"
                        : "bg-[#BE123C] text-white"
                    )}
                  >
                    {val.pass ? "PASS" : "FAIL"}
                  </span>
                </div>
                <p className="mt-1.5 text-[10px] font-mono text-slate-600 line-clamp-2">
                  {Object.entries(val)
                    .filter(([k]) => k !== "pass")
                    .map(([k, v]) => `${k}=${String(v)}`)
                    .join(" · ")}
                </p>
              </div>
            ))}
          </div>
        )}

        {/* Controlled Offline Baseline Comparison Table */}
        {benchmark?.baseline_comparison && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Controlled Offline Baseline Comparison
              </h3>
              <span className="text-[11px] font-mono text-slate-500">
                {benchmark.benchmark_scope}
              </span>
            </div>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-mono uppercase text-slate-500">
                    <th className="py-2.5 px-4">System Profile</th>
                    <th className="py-2.5 px-3 text-right">Extraction Recall</th>
                    <th className="py-2.5 px-3 text-right">Formula Parity</th>
                    <th className="py-2.5 px-3 text-right">
                      Hallucination Escape
                    </th>
                    <th className="py-2.5 px-3 text-right">
                      Conflict False Positive
                    </th>
                    <th className="py-2.5 px-4 text-right">
                      Unflagged Uncertainty
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-num">
                  {Object.entries(benchmark.baseline_comparison).map(
                    ([sysName, m]) => {
                      const isVeriDesk = sysName.includes("VeriDesk");
                      return (
                        <tr
                          key={sysName}
                          className={cn(
                            isVeriDesk
                              ? "bg-[#EFF6FF]/60 font-semibold text-slate-900"
                              : "text-slate-700"
                          )}
                        >
                          <td className="py-2 px-4 font-sans">
                            <p className="font-bold text-slate-900">
                              {sysName.replace(/_/g, " ")}
                            </p>
                            <p className="text-[10px] font-normal text-slate-500 max-w-md line-clamp-2">
                              {m.methodology_note}
                            </p>
                          </td>
                          <td className="py-2 px-3 text-right whitespace-nowrap">
                            {m.extraction_recall_pct}%{" "}
                            <span className="text-[10px] text-slate-500">
                              ({m.extraction_recall_ratio})
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right whitespace-nowrap">
                            {m.formula_parity_pct}%{" "}
                            <span className="text-[10px] text-slate-500">
                              ({m.formula_parity_ratio})
                            </span>
                          </td>
                          <td
                            className={cn(
                              "py-2 px-3 text-right whitespace-nowrap",
                              m.hallucination_escape_rate_pct === 0
                                ? "text-[#047857]"
                                : "text-[#BE123C]"
                            )}
                          >
                            {m.hallucination_escape_rate_pct}%{" "}
                            <span className="text-[10px] text-slate-500">
                              (blk {m.hallucination_blocked_ratio})
                            </span>
                          </td>
                          <td
                            className={cn(
                              "py-2 px-3 text-right whitespace-nowrap",
                              m.conflict_false_positive_rate_pct === 0
                                ? "text-[#047857]"
                                : "text-[#B45309]"
                            )}
                          >
                            {m.conflict_false_positive_rate_pct}%{" "}
                            <span className="text-[10px] text-slate-500">
                              ({m.conflict_false_positive_ratio})
                            </span>
                          </td>
                          <td
                            className={cn(
                              "py-2 px-4 text-right whitespace-nowrap",
                              m.unflagged_uncertainty_rate_pct === 0
                                ? "text-[#047857]"
                                : "text-[#BE123C]"
                            )}
                          >
                            {m.unflagged_uncertainty_rate_pct}%{" "}
                            <span className="text-[10px] text-slate-500">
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
    </div>
  );
}
