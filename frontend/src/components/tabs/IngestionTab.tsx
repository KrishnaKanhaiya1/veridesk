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

function humanizeDocType(docType: string): string {
  const map: Record<string, string> = {
    RHP: "RHP",
    ANCHOR_LETTER: "Anchor Letter",
    ANCHOR_INTIMATION: "Anchor Letter",
    NSE_POSTANCHOR: "NSE Params",
    RATING_RATIONALE: "Rating Rationale",
    CREDIT_RATING: "Credit Rating",
    PRICE_BAND_AD_LO: "Price Band (LO)",
    PRICE_BAND_AD_HI: "Price Band (HI)",
    INVESTMENT_POLICY: "Investment Policy",
    CME_SUMMARY: "CME Summary",
    CME_PPTX: "CME Summary",
  };
  if (map[docType]) return map[docType];
  return docType
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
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
      {/* Row 1: Asymmetric 12-Col Bento — Dropzone (5) + Dual-Firewall Blueprint (7) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Multi-File Dropzone */}
        <form
          onSubmit={handleIngestSubmit}
          className={cn(
            "surface-card rounded-2xl p-5 lg:col-span-5 flex flex-col justify-between gap-4",
            uploadFocused && "ring-2 ring-indigo-400 border-indigo-400/70"
          )}
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold vd-text flex items-center gap-2">
                  <UploadCloud className="h-4 w-4 vd-accent stroke-[1.6]" />
                  Deal Pack Ingestor
                </h2>
                <p className="text-xs vd-muted mt-0.5">
                  Auto-classifies RHP, Anchor, Rating, CME &amp; Policy with SHA-256.
                </p>
              </div>
              <button
                type="button"
                onClick={handleLoadQuickJson}
                className="rounded-lg surface-sub-interactive px-2.5 py-1.5 text-xs font-medium vd-text-2 hover:vd-text whitespace-nowrap shrink-0"
              >
                Sample JSON
              </button>
            </div>

            {/* Confidentiality Zone Selector */}
            <div className="flex items-center justify-between rounded-xl surface-sub px-3 py-2">
              <span className="text-xs font-medium vd-muted">
                Default Confidentiality
              </span>
              <div className="inline-flex rounded-lg border border-[var(--vd-border)] p-0.5" style={{ background: "var(--vd-pill-track)" }}>
                {(["PUBLIC", "LOCAL_RESTRICTED"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setDefaultConfMode(mode)}
                    className={cn(
                      "rounded-md px-2.5 py-0.5 text-xs font-medium transition-colors",
                      defaultConfMode === mode
                        ? mode === "LOCAL_RESTRICTED"
                          ? "bg-rose-600 text-white"
                          : "bg-emerald-600 text-white"
                        : "vd-muted hover:vd-text"
                    )}
                  >
                    {mode === "LOCAL_RESTRICTED" ? "LOCAL" : "PUBLIC"}
                  </button>
                ))}
              </div>
            </div>

            {/* Glass Dropzone */}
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
                "rounded-2xl border border-dashed px-4 py-6 text-center cursor-pointer transition-all",
                dragging
                  ? "border-indigo-400 bg-[var(--vd-accent-soft)]"
                  : "border-[var(--vd-border-strong)] surface-sub hover:border-indigo-400/55"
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
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--vd-accent-soft)] border border-[var(--vd-accent-border)]">
                <FileCheck2 className="h-5 w-5 vd-accent stroke-[1.5]" />
              </div>
              <p className="mt-2.5 text-xs font-semibold vd-text">
                Drop RHP, Anchor, Rating PDFs, CME .pptx, or JSON
              </p>
              <p className="mt-0.5 text-xs vd-muted">
                Restricted sources stay on-box behind EgressGuard
              </p>
            </div>

            {/* Queued Files */}
            {queued.length > 0 && (
              <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
                {queued.map((q) => (
                  <div
                    key={q.id}
                    className="flex items-center justify-between gap-2 rounded-xl surface-sub px-3 py-1.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium vd-text">{q.file.name}</p>
                      <p className="text-xs font-num vd-muted">
                        {q.autoTag} · {(q.file.size / 1024).toFixed(1)} KB
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleFileConf(q.id)}
                      className={cn(
                        "rounded-md border px-2 py-0.5 text-xs font-medium",
                        q.confidentiality === "LOCAL_RESTRICTED"
                          ? "bg-[var(--vd-rose-soft)] vd-rose border-[var(--vd-rose-border)]"
                          : "bg-[var(--vd-emerald-soft)] vd-emerald border-[var(--vd-emerald-border)]"
                      )}
                    >
                      {q.confidentiality === "LOCAL_RESTRICTED" ? "LOCAL" : "PUBLIC"}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeQueued(q.id)}
                      className="vd-dim hover:vd-rose p-0.5"
                      aria-label="Remove queued file"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Profile + SEBI Issue Route + Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium vd-muted mb-1">
                  Deal Profile
                </label>
                <div className="grid grid-cols-2 rounded-lg surface-sub p-0.5">
                  {(["MAINBOARD", "SME"] as DealProfile[]).map((pf) => (
                    <button
                      key={pf}
                      type="button"
                      onClick={() => setDealProfile(pf)}
                      className={cn(
                        "rounded-md py-1 text-xs font-medium transition-colors",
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
                <label className="block text-xs font-medium vd-muted mb-1">
                  SEBI Issue Route
                </label>
                <div className="grid grid-cols-2 rounded-lg surface-sub p-0.5">
                  {(
                    [
                      { id: "REG_6_1", label: "Reg 6(1)" },
                      { id: "REG_6_2", label: "Reg 6(2)" },
                    ] as const
                  ).map((rt) => (
                    <button
                      key={rt.id}
                      type="button"
                      onClick={() => setIssueRoute(rt.id)}
                      className={cn(
                        "rounded-md py-1 text-xs font-medium transition-colors",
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
                <label className="block text-xs font-medium vd-muted mb-1">
                  Issuer Name
                </label>
                <input
                  type="text"
                  value={dealName}
                  onChange={(e) => setDealName(e.target.value)}
                  placeholder="Auto-parsed from RHP"
                  className="w-full rounded-lg vd-input px-3 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium vd-muted mb-1">
                  Proposed Bid (₹ Cr)
                </label>
                <input
                  type="text"
                  value={proposedBidCr}
                  onChange={(e) => setProposedBidCr(e.target.value)}
                  className="w-full rounded-lg vd-input px-3 py-1.5 text-xs font-num"
                />
              </div>
            </div>

            {snapshotJson.trim().length > 0 && (
              <div>
                <div className="flex items-center justify-between text-xs vd-muted mb-1">
                  <span className="font-medium">Staged JSON Snapshot</span>
                  <button
                    type="button"
                    onClick={() => setSnapshotJson("")}
                    className="vd-rose hover:underline"
                  >
                    Clear
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={snapshotJson}
                  onChange={(e) => setSnapshotJson(e.target.value)}
                  className="w-full rounded-lg vd-input p-2.5 font-mono text-xs"
                />
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-xs font-semibold text-white shadow-[0_10px_28px_-10px_rgba(99,102,241,0.7)] hover:brightness-110 disabled:opacity-60 transition-all flex items-center justify-center gap-2"
          >
            <UploadCloud className="h-4 w-4 stroke-[1.75]" />
            <span>
              {submitting
                ? "Running Ingestion & 28-Digit DAG..."
                : "Ingest Deal Pack & Evaluate Policy"}
            </span>
          </button>
        </form>

        {/* Architectural Dual-Firewall Blueprint */}
        <div className="surface-card rounded-2xl p-5 lg:col-span-7 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold vd-text flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 vd-emerald stroke-[1.6]" />
                Dual-Firewall Architecture Blueprint
              </h2>
              <p className="text-xs vd-muted mt-0.5">
                Decouples public AI extraction from local 28-digit Decimal math &amp; bank data.
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenRegistry}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--vd-accent-border)] bg-[var(--vd-accent-soft)] px-3 py-1.5 text-xs font-medium vd-accent hover:brightness-110 transition-all shrink-0"
            >
              <Cpu className="h-3.5 w-3.5 stroke-[1.75]" />
              <span>Model &amp; API Registry</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-4 items-stretch flex-1">
            {/* PUBLIC ZONE */}
            <div className="rounded-2xl border border-[var(--vd-emerald-border)] bg-[var(--vd-emerald-soft)] p-4 flex flex-col justify-between gap-3">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--vd-emerald-border)] surface-inset px-2 py-0.5 text-xs font-semibold vd-emerald">
                    <Network className="h-3.5 w-3.5 stroke-[1.6]" />
                    PUBLIC AI
                  </span>
                  <span className="font-num text-xs font-semibold vd-emerald">
                    {publicDocs.length} doc{publicDocs.length === 1 ? "" : "s"}
                  </span>
                </div>

                <div>
                  <h3 className="text-sm font-semibold vd-text flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 vd-accent shrink-0 stroke-[1.6]" />
                    Extraction &amp; Narrative
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed vd-text-2">
                    Swappable LLM adapter strictly scoped to public filings. Zero unverified digits pass{" "}
                    <code className="font-mono text-xs rounded surface-inset px-1 py-0.5 vd-accent">
                      NumericLinter
                    </code>
                    .
                  </p>
                  <ul className="mt-2.5 space-y-1 text-xs vd-muted">
                    <li className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                      Structured table &amp; prose extraction
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                      Citation-tagged narrative drafting
                    </li>
                  </ul>
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--vd-emerald-border)] flex flex-wrap gap-1.5">
                {publicDocs.map((d) => (
                  <span
                    key={d.doc_id}
                    className="inline-flex items-center gap-1.5 rounded-md surface-inset px-2 py-0.5 text-xs vd-text-2 whitespace-nowrap"
                  >
                    <span className="font-mono vd-emerald font-semibold">
                      {d.source_tier}
                    </span>
                    <span>{humanizeDocType(d.doc_type)}</span>
                  </span>
                ))}
              </div>
            </div>

            {/* Vertical Animated EgressGuard Laser Boundary */}
            <div className="flex md:flex-col items-center justify-center relative py-2 md:py-0 min-w-[96px]">
              <div className="hidden md:block w-[2px] h-full egress-laser rounded-full shadow-[0_0_18px_rgba(244,63,94,0.55)]" />
              <div className="md:hidden h-[2px] w-full bg-gradient-to-r from-emerald-500/40 via-rose-500 to-emerald-500/40 rounded-full" />
              <div className="md:absolute z-10 flex flex-col items-center justify-center rounded-xl border border-rose-400/60 bg-rose-600 px-3 py-2.5 text-white shadow-[0_0_28px_rgba(225,29,72,0.45)]">
                <ShieldAlert className="h-4 w-4 stroke-[1.75]" />
                <span className="mt-1 text-xs font-semibold tracking-tight whitespace-nowrap">
                  EgressGuard
                </span>
                <span className="text-xs font-num text-rose-100 whitespace-nowrap">
                  0B Out
                </span>
              </div>
            </div>

            {/* LOCAL RESTRICTED ZONE */}
            <div className="rounded-2xl border border-[var(--vd-rose-border)] bg-[var(--vd-rose-soft)] p-4 flex flex-col justify-between gap-3">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--vd-rose-border)] surface-inset px-2 py-0.5 text-xs font-semibold vd-rose">
                    <Lock className="h-3.5 w-3.5 stroke-[1.6]" />
                    LOCAL VPC
                  </span>
                  <span className="font-num text-xs font-semibold vd-rose">
                    {restrictedDocs.length} restricted
                  </span>
                </div>

                <div>
                  <h3 className="text-sm font-semibold vd-text flex items-center gap-1.5">
                    <Server className="h-4 w-4 vd-violet shrink-0 stroke-[1.6]" />
                    Decimal DAG &amp; SQLite WAL
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed vd-text-2">
                    Internal Policy PDFs, CME decks, 28-digit DecimalDAG, and trigger-locked SQLite WAL audit chain run exclusively on-box.
                  </p>
                  <ul className="mt-2.5 space-y-1 text-xs vd-muted">
                    <li className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-rose-400 shrink-0" />
                      Decimal(28) DAG &amp; PolicyConfig limits
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-rose-400 shrink-0" />
                      Trigger-locked SQLite WAL + SHA-256
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-rose-400 shrink-0" />
                      RBAC masking for T4 capital base
                    </li>
                  </ul>
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--vd-rose-border)] flex flex-wrap gap-1.5">
                {restrictedDocs.length > 0 ? (
                  restrictedDocs.map((d) => (
                    <span
                      key={d.doc_id}
                      className="inline-flex items-center gap-1.5 rounded-md surface-inset px-2 py-0.5 text-xs vd-rose whitespace-nowrap"
                    >
                      <span className="font-mono font-semibold">{d.source_tier}</span>
                      <span>{humanizeDocType(d.doc_type)}</span>
                    </span>
                  ))
                ) : (
                  <span className="rounded-md surface-inset px-2 py-0.5 text-xs vd-muted">
                    Local PolicyConfig + SQLite WAL Active
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Live Boundary Telemetry Footer */}
          <div className="rounded-xl surface-inset px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-num">
            <span className="inline-flex items-center gap-2 vd-text-2">
              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]" />
              <span className="font-semibold vd-emerald">
                0 Restricted Bytes Sent Externally
              </span>
            </span>
            <span className="font-mono text-xs vd-muted">
              {rhpDoc
                ? `TOC Offset +${rhpDoc.toc_page_offset} (pdf_page = folio + ${rhpDoc.toc_page_offset})`
                : `Active Profile: ${deal.deal_profile}`}
            </span>
          </div>
        </div>
      </div>

      {/* Row 2: Document Registry Ledger */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--vd-border)] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold vd-text flex items-center gap-2">
              <Database className="h-4 w-4 vd-accent stroke-[1.6]" />
              Document Registry &amp; SHA-256 Checksums
            </h2>
            <p className="text-xs vd-muted mt-0.5">
              6-tier authority hierarchy (T1 highest) with calibrated folio offsets.
            </p>
          </div>
          <span className="rounded-lg surface-sub px-2.5 py-1 text-xs font-num font-medium vd-text-2">
            {deal.document_registry.length} Registered Sources
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="vd-thead border-b border-[var(--vd-border)] font-medium vd-muted">
                <th className="py-2.5 px-4">Tier</th>
                <th className="py-2.5 px-4">Document &amp; Type</th>
                <th className="py-2.5 px-4">Owner &amp; Date</th>
                <th className="py-2.5 px-4">Confidentiality</th>
                <th className="py-2.5 px-4">Pages / TOC</th>
                <th className="py-2.5 px-4">SHA-256 Checksum</th>
                <th className="py-2.5 px-4">Ingested (UTC)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--vd-border-soft)]">
              {deal.document_registry.map((doc) => (
                <tr
                  key={doc.doc_id}
                  className="hover:bg-[var(--vd-surface-hover)] transition-colors"
                >
                  <td className="py-3 px-4 align-middle">
                    <TierBadge tier={doc.source_tier} />
                  </td>
                  <td className="py-3 px-4 align-middle">
                    <div className="flex items-center gap-2.5">
                      <FileText className="h-4 w-4 vd-dim shrink-0 stroke-[1.5]" />
                      <div>
                        <p className="font-semibold vd-text">{doc.file_name}</p>
                        <p className="text-xs vd-muted">
                          {doc.doc_type} · {doc.is_scanned ? "Scanned OCR" : "Digital"}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 align-middle">
                    <p
                      className={cn(
                        "font-medium",
                        doc.role_masked ? "font-mono vd-amber" : "vd-text-2"
                      )}
                    >
                      {doc.source_owner}
                    </p>
                    <p className="text-xs font-num vd-muted">{doc.version_or_date}</p>
                  </td>
                  <td className="py-3 px-4 align-middle">
                    <ConfidentialityBadge level={doc.confidentiality} />
                  </td>
                  <td className="py-3 px-4 align-middle font-num vd-text-2 whitespace-nowrap">
                    <span>{doc.page_count} pp</span>
                    {doc.toc_page_offset > 0 && (
                      <span className="ml-2 rounded-md border border-[var(--vd-accent-border)] bg-[var(--vd-accent-soft)] px-1.5 py-0.5 font-mono text-xs font-medium vd-accent">
                        +{doc.toc_page_offset} TOC
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 align-middle">
                    <button
                      type="button"
                      onClick={() => copyChecksum(doc.doc_id, doc.sha256_checksum)}
                      className="inline-flex items-center gap-1.5 rounded-lg surface-sub-interactive px-2.5 py-1 font-mono text-xs vd-text-2"
                      title="Copy full SHA-256 checksum"
                    >
                      <span>{doc.sha256_checksum.slice(0, 14)}…</span>
                      {copiedId === doc.doc_id ? (
                        <Check className="h-3.5 w-3.5 vd-emerald" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 vd-dim" />
                      )}
                    </button>
                  </td>
                  <td className="py-3 px-4 align-middle font-num vd-muted whitespace-nowrap">
                    {doc.ingestion_ts}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Model & API Registry Modal */}
      <AnimatePresence>
        {registryOpen && (
          <div className="fixed inset-0 z-[75] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setRegistryOpen(false)}
              className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-full max-w-4xl max-h-[85vh] flex flex-col rounded-2xl border border-[var(--vd-border-strong)] bg-[var(--vd-surface-solid)] shadow-2xl overflow-hidden"
            >
              <div className="border-b border-[var(--vd-border)] px-5 py-4 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold flex items-center gap-2 vd-text">
                    <Cpu className="h-4 w-4 vd-accent" />
                    Model, API, Library &amp; Dataset Registry
                  </h3>
                  <p className="text-xs vd-muted mt-0.5">
                    Live governance manifest from{" "}
                    <code className="font-mono vd-accent">
                      GET /api/governance/model-registry
                    </code>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRegistryOpen(false)}
                  className="rounded-lg p-1.5 vd-muted hover:bg-[var(--vd-surface-hover)] hover:vd-text"
                  aria-label="Close modal"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-4">
                {registryLoading ? (
                  <p className="text-xs vd-muted">Loading governance manifest...</p>
                ) : registryData ? (
                  <>
                    <div className="rounded-xl border border-[var(--vd-emerald-border)] bg-[var(--vd-emerald-soft)] p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold vd-emerald">
                        EgressGuard: {registryData.privacy_boundary.egress_guard} · Ceiling:{" "}
                        <span className="font-mono">
                          {registryData.privacy_boundary.external_llm_allowed_ceiling}
                        </span>
                      </span>
                      <span className="font-mono text-xs vd-rose">
                        Restricted: {registryData.privacy_boundary.restricted_tiers.join(", ")}
                      </span>
                    </div>

                    <div className="overflow-x-auto border border-[var(--vd-border)] rounded-xl">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="vd-thead border-b border-[var(--vd-border)] font-medium vd-muted">
                            <th className="py-2.5 px-3">Component</th>
                            <th className="py-2.5 px-3">Kind</th>
                            <th className="py-2.5 px-3">Locality</th>
                            <th className="py-2.5 px-3">Max Ceiling</th>
                            <th className="py-2.5 px-3">Purpose</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--vd-border-soft)]">
                          {registryData.entries.map((entry) => (
                            <tr
                              key={entry.component_id}
                              className="hover:bg-[var(--vd-surface-hover)]"
                            >
                              <td className="py-2.5 px-3">
                                <p className="font-semibold vd-text">{entry.name}</p>
                                <p className="text-xs font-mono vd-muted">
                                  {entry.component_id} · v{entry.version}
                                </p>
                              </td>
                              <td className="py-2.5 px-3 font-mono text-xs vd-text-2">
                                {entry.kind}
                              </td>
                              <td className="py-2.5 px-3">
                                <span
                                  className={cn(
                                    "rounded-md px-2 py-0.5 text-xs font-mono font-medium border whitespace-nowrap",
                                    entry.locality === "LOCAL_ONBOX"
                                      ? "bg-[var(--vd-emerald-soft)] vd-emerald border-[var(--vd-emerald-border)]"
                                      : "bg-[var(--vd-accent-soft)] vd-accent border-[var(--vd-accent-border)]"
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
                              <td className="py-2.5 px-3 vd-text-2">{entry.purpose}</td>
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
