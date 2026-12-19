"use client";

import React, { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Copy,
  Cpu,
  Database,
  FileCheck2,
  FileText,
  Lock,
  Network,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import {
  ConfidentialityBadge,
  TierBadge,
} from "@/components/common/StatusBadges";
import { useToast } from "@/components/common/ToastProvider";
import { fetchModelRegistry, ingestCustomDeal } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  Confidentiality,
  DealProfile,
  DealState,
  ModelRegistryResponse,
  UserRole,
} from "@/types/veridesk";

interface IngestionTabProps {
  deal: DealState;
  role: UserRole;
  uploadFocused?: boolean;
  onDealUpdated: (nextDeal: DealState) => void;
}

interface QueuedFile {
  id: string;
  file: File;
  autoTag: string;
  confidentiality: "PUBLIC" | "LOCAL_RESTRICTED";
}

function inferAutoTag(name: string): {
  tag: string;
  defaultConf: "PUBLIC" | "LOCAL_RESTRICTED";
} {
  const low = name.toLowerCase();
  if (low.endsWith(".pptx") || low.includes("cme")) {
    return { tag: "CME Exposure (T4)", defaultConf: "LOCAL_RESTRICTED" };
  }
  if (low.includes("policy")) {
    return { tag: "Investment Policy (T4)", defaultConf: "LOCAL_RESTRICTED" };
  }
  if (low.includes("anchor")) {
    return { tag: "Anchor Letter (T3)", defaultConf: "PUBLIC" };
  }
  if (low.includes("rating")) {
    return { tag: "Credit Rating (T2)", defaultConf: "PUBLIC" };
  }
  if (low.includes("postanchor") || low.includes("nse")) {
    return { tag: "NSE Parameters (T2)", defaultConf: "PUBLIC" };
  }
  if (low.endsWith(".json")) {
    return { tag: "Deal Snapshot JSON (T1)", defaultConf: "PUBLIC" };
  }
  if (low.includes("rhp")) {
    return { tag: "Red Herring Prospectus (T1)", defaultConf: "PUBLIC" };
  }
  return { tag: "Offer Document (T1)", defaultConf: "PUBLIC" };
}

export function IngestionTab({
  deal,
  role,
  uploadFocused,
  onDealUpdated,
}: IngestionTabProps) {
  const { pushToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [queued, setQueued] = useState<QueuedFile[]>([]);
  const [dragging, setDragging] = useState(false);
  const [defaultConfMode, setDefaultConfMode] = useState<
    "PUBLIC" | "LOCAL_RESTRICTED"
  >("PUBLIC");
  const [dealName, setDealName] = useState("");
  const [dealProfile, setDealProfile] = useState<DealProfile>("MAINBOARD");
  const [issueRoute, setIssueRoute] = useState<"REG_6_1" | "REG_6_2">("REG_6_1");
  const [proposedBidCr, setProposedBidCr] = useState("75.00");
  const [snapshotJson, setSnapshotJson] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [registryOpen, setRegistryOpen] = useState(false);
  const [registryLoading, setRegistryLoading] = useState(false);
  const [registryData, setRegistryData] =
    useState<ModelRegistryResponse | null>(null);

  const publicDocs = useMemo(
    () => deal.document_registry.filter((d) => d.confidentiality === "PUBLIC"),
    [deal.document_registry]
  );
  const restrictedDocs = useMemo(
    () => deal.document_registry.filter((d) => d.confidentiality !== "PUBLIC"),
    [deal.document_registry]
  );

  const handleFilesAdded = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const next: QueuedFile[] = Array.from(fileList).map((f) => {
      const inf = inferAutoTag(f.name);
      return {
        id: `${f.name}-${f.size}-${Math.random().toString(36).slice(2, 6)}`,
        file: f,
        autoTag: inf.tag,
        confidentiality:
          inf.defaultConf === "LOCAL_RESTRICTED"
            ? "LOCAL_RESTRICTED"
            : defaultConfMode,
      };
    });
    setQueued((prev) => [...prev, ...next]);
  };

  const toggleFileConf = (id: string) => {
    setQueued((prev) =>
      prev.map((q) =>
        q.id === id
          ? {
              ...q,
              confidentiality:
                q.confidentiality === "PUBLIC" ? "LOCAL_RESTRICTED" : "PUBLIC",
            }
          : q
      )
    );
  };

  const removeQueued = (id: string) => {
    setQueued((prev) => prev.filter((q) => q.id !== id));
  };

  const handleLoadQuickJson = () => {
    const sample = {
      deal_profile: "MAINBOARD",
      issue_route: issueRoute,
      issuer_name: "AstraNova Defence Optics Limited",
      symbol: "ASTRANOVA",
      sector: "Aerospace & Defence Avionics",
      listing_exchange: "NSE, BSE",
      issue_dates: { open: "2026-11-02", close: "2026-11-04" },
      offer_structure: {
        fresh_issue_shares: "10000000",
        ofs_shares: "5000000",
        employee_reservation_shares: "0",
        employee_discount: "0",
        market_maker_shares: "0",
        pre_issue_shares: "40000000",
        face_value: "5",
        lower_price_band: "480",
        upper_price_band: "500",
        lot_size: "30",
      },
      financials_cr: {
        FY24: {
          revenue: "300",
          total_income: "305",
          ebitda: "60",
          pat: "35",
          networth: "180",
          short_term_debt: "20",
          long_term_debt: "10",
          cash: "25",
          ocf: "28",
        },
        FY25: {
          revenue: "380",
          total_income: "386",
          ebitda: "80",
          pat: "48",
          networth: "228",
          short_term_debt: "18",
          long_term_debt: "8",
          cash: "35",
          ocf: "40",
        },
        FY26: {
          revenue: "460",
          total_income: "468",
          ebitda: "105",
          pat: "65",
          networth: "293",
          short_term_debt: "15",
          long_term_debt: "5",
          cash: "50",
          ocf: "52",
        },
      },
      rating: {
        agency: "CRISIL",
        long_term_rating: "A-",
        outlook: "Stable",
        license_cleared: true,
      },
      exposure_and_bid: {
        proposed_bid_cr: "75.00",
        cme_as_of_date: "2026-10-29",
        existing_equity_cr: "0",
        existing_mainboard_pipeline_cr: "0",
        existing_sme_exposure_cr: "0",
      },
    };
    setDealName("AstraNova Defence Optics Limited");
    setDealProfile("MAINBOARD");
    setProposedBidCr("75.00");
    setSnapshotJson(JSON.stringify(sample, null, 2));
    pushToast({
      tone: "info",
      title: "Sample Mainboard snapshot staged",
      description: `Configured for ${issueRoute === "REG_6_1" ? "Reg 6(1) 50/15/35" : "Reg 6(2) 75/15/10"}.`,
    });
  };

  const handleIngestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (queued.length === 0 && !snapshotJson.trim()) {
      pushToast({
        tone: "warning",
        title: "No files or snapshot JSON queued",
        description: "Drop PDF/PPTX/JSON files or click Load Sample JSON first.",
      });
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      queued.forEach((q) => fd.append("files", q.file));
      if (dealName.trim()) fd.append("deal_name", dealName.trim());
      fd.append("deal_profile", dealProfile);
      fd.append("issue_route", issueRoute);
      fd.append("proposed_bid_cr", proposedBidCr || "50.00");
      if (snapshotJson.trim()) fd.append("snapshot_json", snapshotJson.trim());

      const nextDeal = await ingestCustomDeal(fd, role);
      onDealUpdated(nextDeal);
      setQueued([]);
      pushToast({
        tone: "success",
        title: `Ingested ${nextDeal.deal_id}`,
        description: `${nextDeal.document_registry.length} source(s) hashed & evaluated (${issueRoute.replace(/^REG_(\d+)_(\d+)$/, "Reg $1($2)")}).`,
        hash: nextDeal.audit_summary.chain_head_hash,
      });
    } catch (err) {
      pushToast({
        tone: "error",
        title: "Ingestion failed",
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenRegistry = async () => {
    setRegistryOpen(true);
    if (!registryData) {
      setRegistryLoading(true);
      try {
        const res = await fetchModelRegistry();
        setRegistryData(res);
      } catch (err) {
        pushToast({
          tone: "error",
          title: "Failed to load Model & API Registry",
          description: err instanceof Error ? err.message : String(err),
        });
      } finally {
        setRegistryLoading(false);
      }
    }
  };

  const copyChecksum = async (docId: string, hash: string) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedId(docId);
      pushToast({
        tone: "info",
        title: "SHA-256 checksum copied",
        description: `${docId}: ${hash.slice(0, 20)}...`,
      });
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      pushToast({
        tone: "warning",
        title: "Clipboard unavailable",
        description: hash,
      });
    }
  };

  const rhpDoc = deal.document_registry.find((d) => d.doc_type === "RHP");

  return (
    <div className="space-y-4">
      {/* Row 1: Upload Zone + Dual-Firewall Architecture */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Multi-File Dropzone */}
        <form
          onSubmit={handleIngestSubmit}
          className={cn(
            "surface-card rounded-2xl p-5 xl:col-span-5 flex flex-col justify-between gap-4",
            uploadFocused && "ring-2 ring-indigo-400 border-indigo-400/70"
          )}
        >
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-[13.5px] font-bold vd-text flex items-center gap-2">
                  <UploadCloud className="h-4 w-4 text-indigo-400 stroke-[1.75]" />
                  Multi-File Deal Pack Ingestor
                </h2>
                <p className="text-[11.5px] vd-muted mt-0.5">
                  Auto-tags RHP, Anchor, Rating, CME &amp; Policy files with SHA-256 checksums.
                </p>
              </div>
              <button
                type="button"
                onClick={handleLoadQuickJson}
                className="rounded-lg surface-sub px-2.5 py-1 text-[11px] font-semibold vd-text-2 hover:border-indigo-400/50 hover:vd-text transition-colors whitespace-nowrap shrink-0"
              >
                Load Sample JSON
              </button>
            </div>

            {/* Default Confidentiality Zone */}
            <div className="mt-3 flex items-center justify-between rounded-xl surface-sub px-3 py-2">
              <span className="text-[11px] font-semibold vd-muted">
                Default Zone
              </span>
              <div className="inline-flex rounded-lg bg-black/20 p-0.5 border border-[var(--vd-border)]">
                {(["PUBLIC", "LOCAL_RESTRICTED"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setDefaultConfMode(mode)}
                    className={cn(
                      "rounded-md px-2 py-0.5 text-[10.5px] font-mono font-semibold transition-colors",
                      defaultConfMode === mode
                        ? mode === "LOCAL_RESTRICTED"
                          ? "bg-rose-600 text-white"
                          : "bg-emerald-600 text-white"
                        : "vd-muted hover:vd-text"
                    )}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            {/* Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                handleFilesAdded(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                "mt-3 rounded-2xl border-2 border-dashed p-5 text-center cursor-pointer transition-all",
                dragging
                  ? "border-indigo-400 bg-indigo-500/12"
                  : "border-[var(--vd-border-strong)] bg-[var(--vd-surface-2)] hover:border-indigo-400/55"
              )}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.pptx,.json"
                className="hidden"
                onChange={(e) => handleFilesAdded(e.target.files)}
              />
              <FileCheck2 className="mx-auto h-7 w-7 text-indigo-400 stroke-[1.5]" />
              <p className="mt-2 text-[12.5px] font-semibold vd-text">
                Drop RHP / Anchor / Rating PDFs, CME .pptx, or JSON
              </p>
              <p className="mt-0.5 text-[11px] vd-muted">
                Restricted sources stay strictly on-box behind EgressGuard
              </p>
            </div>

            {/* Queued Files */}
            {queued.length > 0 && (
              <div className="mt-3 space-y-1.5 max-h-32 overflow-y-auto pr-1">
                {queued.map((q) => (
                  <div
                    key={q.id}
                    className="flex items-center justify-between gap-2 rounded-xl surface-sub px-2.5 py-1.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium vd-text">{q.file.name}</p>
                      <p className="text-[10.5px] font-num vd-muted">
                        {q.autoTag} · {(q.file.size / 1024).toFixed(1)} KB
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleFileConf(q.id)}
                      className={cn(
                        "rounded-md border px-1.5 py-0.5 text-[10px] font-mono font-semibold",
                        q.confidentiality === "LOCAL_RESTRICTED"
                          ? "bg-rose-500/15 text-rose-400 border-rose-400/35"
                          : "bg-emerald-500/15 text-emerald-400 border-emerald-400/35"
                      )}
                    >
                      {q.confidentiality}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeQueued(q.id)}
                      className="vd-dim hover:text-rose-400 p-0.5"
                      aria-label="Remove queued file"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Profile + SEBI Issue Route + Metadata */}
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider vd-muted">
                  Deal Profile
                </label>
                <div className="mt-1 grid grid-cols-2 rounded-lg surface-sub p-0.5">
                  {(["MAINBOARD", "SME"] as DealProfile[]).map((pf) => (
                    <button
                      key={pf}
                      type="button"
                      onClick={() => setDealProfile(pf)}
                      className={cn(
                        "rounded-md py-1 text-[10.5px] font-semibold transition-colors",
                        dealProfile === pf
                          ? "bg-indigo-600 text-white"
                          : "vd-muted hover:vd-text"
                      )}
                    >
                      {pf}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider vd-muted">
                  SEBI Issue Route
                </label>
                <div className="mt-1 grid grid-cols-2 rounded-lg surface-sub p-0.5">
                  {(
                    [
                      { id: "REG_6_1", label: "6(1) · 50/15/35" },
                      { id: "REG_6_2", label: "6(2) · 75/15/10" },
                    ] as const
                  ).map((rt) => (
                    <button
                      key={rt.id}
                      type="button"
                      onClick={() => setIssueRoute(rt.id)}
                      className={cn(
                        "rounded-md py-1 text-[10.5px] font-num font-semibold transition-colors",
                        issueRoute === rt.id
                          ? "bg-violet-600 text-white"
                          : "vd-muted hover:vd-text"
                      )}
                    >
                      {rt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider vd-muted">
                  Issuer Name (Optional)
                </label>
                <input
                  type="text"
                  value={dealName}
                  onChange={(e) => setDealName(e.target.value)}
                  placeholder="Auto-parsed from RHP"
                  className="mt-1 w-full rounded-lg vd-input px-2.5 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider vd-muted">
                  Proposed Bid (₹ Cr)
                </label>
                <input
                  type="text"
                  value={proposedBidCr}
                  onChange={(e) => setProposedBidCr(e.target.value)}
                  className="mt-1 w-full rounded-lg vd-input px-2.5 py-1.5 text-xs font-num"
                />
              </div>
            </div>

            {snapshotJson.trim().length > 0 && (
              <div className="mt-2.5">
                <div className="flex items-center justify-between text-[10.5px] font-mono vd-muted">
                  <span>Structured JSON Deal Pack Attached</span>
                  <button
                    type="button"
                    onClick={() => setSnapshotJson("")}
                    className="text-rose-400 hover:underline"
                  >
                    Clear JSON
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={snapshotJson}
                  onChange={(e) => setSnapshotJson(e.target.value)}
                  className="mt-1 w-full rounded-lg vd-input p-2 font-mono text-[10.5px]"
                />
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-[12.5px] font-semibold text-white shadow-[0_8px_24px_-8px_rgba(99,102,241,0.65)] hover:brightness-110 disabled:opacity-60 transition-all flex items-center justify-center gap-2"
          >
            <UploadCloud className="h-4 w-4" />
            <span>
              {submitting
                ? "Running Ingestion & 28-Digit DAG..."
                : "Ingest Deal Pack & Evaluate Policy"}
            </span>
          </button>
        </form>

        {/* Dual-Firewall Architecture Diagram */}
        <div className="surface-card rounded-2xl p-5 xl:col-span-7 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-[13.5px] font-bold vd-text flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-400 stroke-[1.75]" />
                Dual-Firewall Architecture &amp; Privacy Boundary
              </h2>
              <p className="text-[11.5px] vd-muted mt-0.5">
                Firewall 1 decouples AI extraction from Decimal math; Firewall 2 blocks restricted egress.
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenRegistry}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/35 bg-indigo-500/12 px-3 py-1.5 text-[11.5px] font-semibold text-indigo-300 hover:bg-indigo-500/20 transition-colors"
            >
              <Cpu className="h-3.5 w-3.5" />
              <span>Model &amp; API Registry</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-4 items-stretch">
            {/* PUBLIC ZONE */}
            <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.06] p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/15 border border-emerald-400/30 px-2 py-0.5 text-[10.5px] font-mono font-bold text-emerald-300">
                    <Network className="h-3 w-3" />
                    PUBLIC ZONE
                  </span>
                  <span className="font-num text-[11.5px] font-semibold text-emerald-300">
                    {publicDocs.length} doc{publicDocs.length === 1 ? "" : "s"}
                  </span>
                </div>
                <h3 className="mt-3 text-[12.5px] font-bold vd-text flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                  Optional AI Extraction &amp; Narrative
                </h3>
                <p className="mt-1.5 text-[11.5px] leading-relaxed vd-text-2">
                  Swappable OpenRouter / Groq adapter strictly bounded to PUBLIC filings (RHP, Anchor, Rating, NSE). Every digit is validated by{" "}
                  <code className="font-mono text-[10.5px] rounded surface-sub px-1 py-0.2 text-indigo-300">
                    NumericLinter
                  </code>
                  .
                </p>
              </div>
              <div className="mt-3 pt-2.5 border-t border-emerald-400/20 flex flex-wrap gap-1.5">
                {publicDocs.slice(0, 4).map((d) => (
                  <span
                    key={d.doc_id}
                    className="rounded-md surface-sub px-2 py-0.5 text-[10.5px] font-mono vd-text-2 truncate max-w-[165px]"
                  >
                    [{d.source_tier}] {d.doc_type}
                  </span>
                ))}
              </div>
            </div>

            {/* Glowing Crimson EgressGuard Laser Divider */}
            <div className="flex md:flex-col items-center justify-center py-2 md:py-0 px-1 relative min-w-[92px]">
              <div className="hidden md:block w-[2px] h-full egress-laser rounded-full shadow-[0_0_16px_rgba(244,63,94,0.65)]" />
              <div className="md:hidden h-[2px] w-full bg-gradient-to-r from-rose-500/20 via-rose-500 to-rose-500/20 rounded-full" />
              <motion.div
                animate={{ scale: [1, 1.04, 1] }}
                transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
                className="md:absolute z-10 flex flex-col items-center justify-center rounded-xl bg-rose-600 text-white px-2.5 py-2 shadow-[0_0_24px_rgba(225,29,72,0.55)] border border-rose-300/60"
                title="EgressGuard Firewall: 0 restricted bytes transmitted externally"
              >
                <ShieldAlert className="h-4 w-4" />
                <span className="mt-0.5 text-[9px] font-mono font-bold tracking-wider uppercase whitespace-nowrap">
                  EgressGuard
                </span>
              </motion.div>
            </div>

            {/* LOCAL BANK VPC ZONE */}
            <div className="rounded-2xl border border-rose-400/25 bg-rose-500/[0.06] p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-rose-500/15 border border-rose-400/30 px-2 py-0.5 text-[10.5px] font-mono font-bold text-rose-300">
                    <Lock className="h-3 w-3" />
                    LOCAL BANK VPC
                  </span>
                  <span className="font-num text-[11.5px] font-semibold text-rose-300">
                    0 B egress
                  </span>
                </div>
                <h3 className="mt-3 text-[12.5px] font-bold vd-text flex items-center gap-1.5">
                  <Server className="h-3.5 w-3.5 text-violet-400" />
                  Deterministic Math, Policy &amp; Ledger
                </h3>
                <p className="mt-1.5 text-[11.5px] leading-relaxed vd-text-2">
                  Internal Policy PDFs, CME <code className="font-mono text-[10.5px] rounded surface-sub px-1 py-0.2 text-rose-300">.pptx</code>, 28-digit DecimalDAG, and trigger-locked SQLite WAL audit chain execute strictly inside the bank boundary.
                </p>
              </div>
              <div className="mt-3 pt-2.5 border-t border-rose-400/20 flex flex-wrap gap-1.5">
                {restrictedDocs.length > 0 ? (
                  restrictedDocs.map((d) => (
                    <span
                      key={d.doc_id}
                      className="rounded-md bg-rose-500/10 border border-rose-400/30 px-2 py-0.5 text-[10.5px] font-mono text-rose-300 truncate max-w-[175px]"
                    >
                      [{d.source_tier}] {d.doc_type}
                    </span>
                  ))
                ) : (
                  <span className="rounded-md surface-sub px-2 py-0.5 text-[10.5px] font-mono vd-muted">
                    Local PolicyConfig + SQLite WAL Active
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Telemetry Footer */}
          <div className="rounded-xl bg-black/35 border border-[var(--vd-border)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px] font-num">
            <span className="flex items-center gap-2 vd-text-2">
              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
              <span>
                EgressGuard:{" "}
                <strong className="text-emerald-400 font-semibold">
                  0 restricted bytes transmitted externally
                </strong>
              </span>
            </span>
            <span className="vd-muted font-mono text-[11px]">
              {rhpDoc
                ? `TOC Offset +${rhpDoc.toc_page_offset} (pdf_page = folio + ${rhpDoc.toc_page_offset})`
                : `Active Profile: ${deal.deal_profile}`}
            </span>
          </div>
        </div>
      </div>

      {/* Row 2: Document Registry */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--vd-border)] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[13.5px] font-bold vd-text flex items-center gap-2">
              <Database className="h-4 w-4 text-indigo-400 stroke-[1.75]" />
              Document Registry &amp; Cryptographic Checksums
            </h2>
            <p className="text-[11.5px] vd-muted mt-0.5">
              6-tier authority hierarchy (T1 highest) with SHA-256 verification and calibrated folio offsets.
            </p>
          </div>
          <span className="rounded-lg surface-sub px-2.5 py-1 text-[11.5px] font-num font-semibold vd-text-2">
            {deal.document_registry.length} Registered Sources
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="surface-sub border-b border-[var(--vd-border)] text-[10.5px] font-mono uppercase tracking-wider vd-muted">
                <th className="py-2.5 px-4">Tier</th>
                <th className="py-2.5 px-4">Document &amp; Type</th>
                <th className="py-2.5 px-4">Owner &amp; Date</th>
                <th className="py-2.5 px-4">Confidentiality</th>
                <th className="py-2.5 px-4">Pages / TOC</th>
                <th className="py-2.5 px-4">SHA-256 Prefix</th>
                <th className="py-2.5 px-4">Ingested (UTC)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--vd-border)] text-xs">
              {deal.document_registry.map((doc) => (
                <tr
                  key={doc.doc_id}
                  className="hover:bg-[var(--vd-surface-hover)] transition-colors"
                >
                  <td className="py-2.5 px-4 align-middle">
                    <TierBadge tier={doc.source_tier} />
                  </td>
                  <td className="py-2.5 px-4 align-middle">
                    <div className="flex items-center gap-2">
                      <FileText className="h-3.5 w-3.5 vd-dim shrink-0" />
                      <div>
                        <p className="font-semibold vd-text">{doc.file_name}</p>
                        <p className="text-[11px] font-mono vd-muted">
                          {doc.doc_type}
                          {doc.is_scanned ? " · SCANNED_OCR" : " · DIGITAL"}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-4 align-middle">
                    <p
                      className={cn(
                        "font-medium",
                        doc.role_masked
                          ? "font-mono text-amber-400"
                          : "vd-text-2"
                      )}
                    >
                      {doc.source_owner}
                    </p>
                    <p className="text-[11px] font-num vd-muted">
                      {doc.version_or_date}
                    </p>
                  </td>
                  <td className="py-2.5 px-4 align-middle">
                    <ConfidentialityBadge level={doc.confidentiality} />
                  </td>
                  <td className="py-2.5 px-4 align-middle font-num text-[11.5px] vd-text-2 whitespace-nowrap">
                    <span>{doc.page_count} pp</span>
                    {doc.toc_page_offset > 0 && (
                      <span className="ml-1.5 rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10.5px] font-semibold text-indigo-300 border border-indigo-400/30">
                        +{doc.toc_page_offset} TOC
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 align-middle">
                    <button
                      type="button"
                      onClick={() => copyChecksum(doc.doc_id, doc.sha256_checksum)}
                      className="inline-flex items-center gap-1.5 rounded-lg surface-sub px-2 py-1 font-mono text-[11px] vd-text-2 hover:border-indigo-400/45 transition-colors"
                      title="Copy full SHA-256 checksum"
                    >
                      <span>{doc.sha256_checksum.slice(0, 14)}...</span>
                      {copiedId === doc.doc_id ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3 vd-dim" />
                      )}
                    </button>
                  </td>
                  <td className="py-2.5 px-4 align-middle font-num text-[11px] vd-muted whitespace-nowrap">
                    {doc.ingestion_ts}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Dark-Glass Model & API Registry Modal */}
      <AnimatePresence>
        {registryOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setRegistryOpen(false)}
              className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="relative z-10 w-full max-w-4xl max-h-[85vh] flex flex-col rounded-2xl border border-white/[0.14] bg-[#0B1120] shadow-2xl overflow-hidden text-slate-100"
            >
              <div className="border-b border-white/[0.08] px-5 py-4 flex items-center justify-between bg-white/[0.02]">
                <div>
                  <h3 className="text-sm font-bold flex items-center gap-2 text-white">
                    <Cpu className="h-4 w-4 text-indigo-400" />
                    Model, API, Library &amp; Dataset Registry
                  </h3>
                  <p className="text-[11.5px] text-slate-400 mt-0.5">
                    Live governance manifest (
                    <code className="font-mono text-indigo-300">
                      GET /api/governance/model-registry
                    </code>
                    ) enforcing confidentiality ceilings.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRegistryOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                  aria-label="Close modal"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-4">
                {registryLoading ? (
                  <p className="text-xs text-slate-400">
                    Loading governance manifest...
                  </p>
                ) : registryData ? (
                  <>
                    <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-emerald-300">
                        EgressGuard: {registryData.privacy_boundary.egress_guard} · External LLM Ceiling:{" "}
                        <span className="font-mono text-emerald-200">
                          {registryData.privacy_boundary.external_llm_allowed_ceiling}
                        </span>
                      </span>
                      <span className="font-mono text-[11px] text-rose-300">
                        Restricted:{" "}
                        {registryData.privacy_boundary.restricted_tiers.join(", ")}
                      </span>
                    </div>

                    <div className="overflow-x-auto border border-white/[0.1] rounded-xl">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-white/[0.04] border-b border-white/[0.08] text-[10.5px] font-mono uppercase text-slate-400">
                            <th className="py-2.5 px-3">Component</th>
                            <th className="py-2.5 px-3">Kind</th>
                            <th className="py-2.5 px-3">Locality</th>
                            <th className="py-2.5 px-3">Max Ceiling</th>
                            <th className="py-2.5 px-3">Purpose</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06]">
                          {registryData.entries.map((entry) => (
                            <tr
                              key={entry.component_id}
                              className="hover:bg-white/[0.03]"
                            >
                              <td className="py-2.5 px-3">
                                <p className="font-semibold text-slate-100">
                                  {entry.name}
                                </p>
                                <p className="text-[10.5px] font-mono text-slate-400">
                                  {entry.component_id} · v{entry.version}
                                </p>
                              </td>
                              <td className="py-2.5 px-3 font-mono text-[11px] text-slate-300">
                                {entry.kind}
                              </td>
                              <td className="py-2.5 px-3">
                                <span
                                  className={cn(
                                    "rounded-md px-2 py-0.5 text-[10.5px] font-mono font-semibold border whitespace-nowrap",
                                    entry.locality === "LOCAL_ONBOX"
                                      ? "bg-emerald-500/12 text-emerald-300 border-emerald-400/30"
                                      : "bg-indigo-500/15 text-indigo-300 border-indigo-400/30"
                                  )}
                                >
                                  {entry.locality}
                                </span>
                              </td>
                              <td className="py-2.5 px-3">
                                <ConfidentialityBadge
                                  level={entry.max_confidentiality as Confidentiality}
                                />
                              </td>
                              <td className="py-2.5 px-3 text-slate-300">
                                {entry.purpose}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : null}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
