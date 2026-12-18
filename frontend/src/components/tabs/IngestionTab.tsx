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
        existing_equity_cr: "10",
        existing_mainboard_pipeline_cr: "500",
        existing_sme_exposure_cr: "0",
      },
    };
    setDealName("AstraNova Defence Optics Limited");
    setDealProfile("MAINBOARD");
    setProposedBidCr("75.00");
    setSnapshotJson(JSON.stringify(sample, null, 2));
    pushToast({
      tone: "info",
      title: "Loaded sample Mainboard deal snapshot",
      description: "Ready to run live multipart ingestion against FastAPI.",
    });
  };

  const handleIngestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (queued.length === 0 && !snapshotJson.trim()) {
      pushToast({
        tone: "warning",
        title: "No files or snapshot JSON queued",
        description:
          "Drop PDF/PPTX/JSON files or click Load Sample Deal Pack first.",
      });
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      queued.forEach((q) => fd.append("files", q.file));
      if (dealName.trim()) fd.append("deal_name", dealName.trim());
      fd.append("deal_profile", dealProfile);
      fd.append("proposed_bid_cr", proposedBidCr || "50.00");
      if (snapshotJson.trim()) fd.append("snapshot_json", snapshotJson.trim());

      const nextDeal = await ingestCustomDeal(fd, role);
      onDealUpdated(nextDeal);
      setQueued([]);
      pushToast({
        tone: "success",
        title: `Ingested ${nextDeal.deal_id}`,
        description: `${nextDeal.document_registry.length} document(s) hashed & evaluated via 28-digit DecimalDAG.`,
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
    <div className="space-y-5">
      {/* Row 1: Upload Zone + Dual-Firewall Visualizer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Upload & Deal Pack Builder */}
        <form
          onSubmit={handleIngestSubmit}
          className={cn(
            "surface-card rounded-xl p-5 xl:col-span-5 flex flex-col justify-between gap-4",
            uploadFocused && "ring-2 ring-[#5B2C6F] border-[#5B2C6F]"
          )}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <UploadCloud className="h-4 w-4 text-[#5B2C6F]" />
                  Multi-File Deal Pack Ingestor
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Auto-tags RHP, Anchor, Rating, CME PPTX &amp; Policy PDFs with SHA-256 hashing.
                </p>
              </div>
              <button
                type="button"
                onClick={handleLoadQuickJson}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
              >
                Load Sample JSON
              </button>
            </div>

            {/* Confidentiality Default Toggle */}
            <div className="mt-3 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 border border-slate-200/80">
              <span className="text-[11px] font-semibold text-slate-600">
                Default Upload Zone
              </span>
              <div className="inline-flex rounded-md bg-white p-0.5 border border-slate-200">
                {(["PUBLIC", "LOCAL_RESTRICTED"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setDefaultConfMode(mode)}
                    className={cn(
                      "rounded px-2 py-0.5 text-[10px] font-mono font-semibold transition-colors",
                      defaultConfMode === mode
                        ? mode === "LOCAL_RESTRICTED"
                          ? "bg-[#BE123C] text-white"
                          : "bg-[#047857] text-white"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            {/* Drag & Drop Zone */}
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
                "mt-3 rounded-xl border-2 border-dashed p-5 text-center cursor-pointer transition-all",
                dragging
                  ? "border-[#5B2C6F] bg-[#5B2C6F]/5"
                  : "border-slate-300 bg-slate-50/70 hover:border-slate-400 hover:bg-slate-50"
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
              <FileCheck2 className="mx-auto h-7 w-7 text-[#312E81] stroke-[1.5]" />
              <p className="mt-2 text-xs font-semibold text-slate-800">
                Drop RHP / Anchor / Rating PDFs, CME .pptx, or JSON here
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                or click to browse · EgressGuard enforces local-only processing on restricted files
              </p>
            </div>

            {/* Queued Files */}
            {queued.length > 0 && (
              <div className="mt-3 space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {queued.map((q) => (
                  <div
                    key={q.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-slate-800">
                        {q.file.name}
                      </p>
                      <p className="text-[10px] font-mono text-slate-500">
                        {q.autoTag} · {(q.file.size / 1024).toFixed(1)} KB
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleFileConf(q.id)}
                      className={cn(
                        "rounded border px-1.5 py-0.5 text-[10px] font-mono font-semibold",
                        q.confidentiality === "LOCAL_RESTRICTED"
                          ? "bg-[#FFF1F2] text-[#BE123C] border-rose-200"
                          : "bg-[#ECFDF5] text-[#047857] border-emerald-200"
                      )}
                    >
                      {q.confidentiality}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeQueued(q.id)}
                      className="text-slate-400 hover:text-rose-600 p-0.5"
                      aria-label="Remove queued file"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Metadata Inputs */}
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-1">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Profile
                </label>
                <div className="mt-1 grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                  {(["MAINBOARD", "SME"] as DealProfile[]).map((pf) => (
                    <button
                      key={pf}
                      type="button"
                      onClick={() => setDealProfile(pf)}
                      className={cn(
                        "rounded-md py-1 text-[10px] font-mono font-semibold transition-colors",
                        dealProfile === pf
                          ? "bg-[#0F1429] text-white"
                          : "text-slate-600 hover:text-slate-900"
                      )}
                    >
                      {pf}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Issuer Name (Optional)
                </label>
                <input
                  type="text"
                  value={dealName}
                  onChange={(e) => setDealName(e.target.value)}
                  placeholder="Auto from RHP/JSON"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-[#312E81]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Proposed Bid (₹ Cr)
                </label>
                <input
                  type="text"
                  value={proposedBidCr}
                  onChange={(e) => setProposedBidCr(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-num text-slate-800 outline-none focus:border-[#312E81]"
                />
              </div>
            </div>

            {snapshotJson.trim().length > 0 && (
              <div className="mt-2.5">
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                  <span>Structured JSON Deal Pack Attached</span>
                  <button
                    type="button"
                    onClick={() => setSnapshotJson("")}
                    className="text-rose-600 hover:underline"
                  >
                    Clear JSON
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={snapshotJson}
                  onChange={(e) => setSnapshotJson(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 p-2 font-mono text-[10px] text-slate-700 outline-none focus:border-[#312E81]"
                />
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-gradient-to-r from-[#0F1429] via-[#312E81] to-[#5B2C6F] px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:brightness-110 disabled:opacity-60 transition-all flex items-center justify-center gap-2"
          >
            <UploadCloud className="h-4 w-4" />
            <span>
              {submitting
                ? "Running Ingestion & 28-Digit DAG..."
                : "Ingest Deal Pack & Evaluate Policy"}
            </span>
          </button>
        </form>

        {/* Interactive Dual-Firewall Architecture Card */}
        <div className="surface-card rounded-xl p-5 xl:col-span-7 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#047857]" />
                Dual-Firewall Architecture &amp; Privacy Boundary
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Firewall 1 separates AI extraction from deterministic math; Firewall 2 blocks restricted egress.
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenRegistry}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#312E81]/25 bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-100/70 transition-colors"
            >
              <Cpu className="h-3.5 w-3.5" />
              <span>Model &amp; API Registry</span>
            </button>
          </div>

          {/* Two-Lane Live Status Panel with Animated EgressGuard Divider */}
          <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-stretch">
            {/* PUBLIC ZONE */}
            <div className="md:col-span-5 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-[#ECFDF5] border border-emerald-200 px-2 py-0.5 text-[10px] font-mono font-bold text-[#047857]">
                    <Network className="h-3 w-3" />
                    PUBLIC ZONE
                  </span>
                  <span className="font-num text-[11px] font-semibold text-emerald-800">
                    {publicDocs.length} doc{publicDocs.length === 1 ? "" : "s"}
                  </span>
                </div>
                <h3 className="mt-2.5 text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[#1D4ED8]" />
                  AI-Driven Extraction &amp; Narrative
                </h3>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                  Swappable LLM scope strictly bounded to PUBLIC filings (RHP prose, Risk Factors, Exchange notices, Anchor &amp; Rating letters). All numbers gated by <code className="font-mono text-[10px] bg-white px-1 rounded border border-emerald-200">NumericLinter</code>.
                </p>
              </div>
              <div className="mt-3 pt-2.5 border-t border-emerald-200/70 flex flex-wrap gap-1">
                {publicDocs.slice(0, 4).map((d) => (
                  <span
                    key={d.doc_id}
                    className="rounded bg-white px-1.5 py-0.5 text-[10px] font-mono text-slate-700 border border-emerald-200/70 truncate max-w-[160px]"
                  >
                    [{d.source_tier}] {d.doc_type}
                  </span>
                ))}
              </div>
            </div>

            {/* Animated Red-Shielded EgressGuard Boundary */}
            <div className="md:col-span-1 flex md:flex-col items-center justify-center py-2 md:py-0 relative">
              <div className="hidden md:block w-0.5 h-full bg-gradient-to-b from-rose-300 via-[#BE123C] to-rose-300 rounded-full" />
              <div className="md:hidden h-0.5 w-full bg-gradient-to-r from-rose-300 via-[#BE123C] to-rose-300 rounded-full" />
              <motion.div
                animate={{ scale: [1, 1.06, 1] }}
                transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
                className="md:absolute z-10 flex flex-col items-center justify-center rounded-xl bg-[#BE123C] text-white px-2.5 py-2 shadow-md border-2 border-white"
                title="EgressGuard Privacy Boundary: 0 restricted bytes transmitted externally"
              >
                <ShieldAlert className="h-4 w-4" />
                <span className="mt-0.5 text-[9px] font-mono font-bold tracking-wider uppercase whitespace-nowrap">
                  EgressGuard
                </span>
              </motion.div>
            </div>

            {/* LOCAL BANK VPC ZONE */}
            <div className="md:col-span-5 rounded-xl border border-rose-200 bg-rose-50/40 p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-[#FFF1F2] border border-rose-200 px-2 py-0.5 text-[10px] font-mono font-bold text-[#BE123C]">
                    <Lock className="h-3 w-3" />
                    LOCAL BANK VPC ZONE
                  </span>
                  <span className="font-num text-[11px] font-semibold text-rose-800">
                    0 B egress
                  </span>
                </div>
                <h3 className="mt-2.5 text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <Server className="h-3.5 w-3.5 text-[#5B2C6F]" />
                  100% On-Box Policy, CME &amp; SQLite WAL
                </h3>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                  13-p scanned Investment Policy, 30-Sep-2026 CME <code className="font-mono text-[10px] bg-white px-1 rounded border border-rose-200">.pptx</code>, 28-digit DecimalDAG, and trigger-locked SQLite WAL audit ledger never touch external networks.
                </p>
              </div>
              <div className="mt-3 pt-2.5 border-t border-rose-200/70 flex flex-wrap gap-1">
                {restrictedDocs.length > 0 ? (
                  restrictedDocs.map((d) => (
                    <span
                      key={d.doc_id}
                      className="rounded bg-white px-1.5 py-0.5 text-[10px] font-mono text-[#BE123C] border border-rose-200 truncate max-w-[175px]"
                    >
                      [{d.source_tier}] {d.doc_type}
                    </span>
                  ))
                ) : (
                  <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-mono text-slate-600 border border-rose-200">
                    Local PolicyConfig + SQLite WAL Active
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Privacy Guarantee Footer */}
          <div className="rounded-lg bg-slate-950 text-slate-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span>
                EgressGuard Status: <strong className="text-emerald-300">0 restricted bytes transmitted externally</strong>
              </span>
            </span>
            <span className="text-slate-400">
              {rhpDoc
                ? `Calibrated TOC Offset: +${rhpDoc.toc_page_offset} (pdf_page = folio + ${rhpDoc.toc_page_offset})`
                : `Active Profile: ${deal.deal_profile}`}
            </span>
          </div>
        </div>
      </div>

      {/* Row 2: Document Registry Table */}
      <div className="surface-card rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Database className="h-4 w-4 text-[#312E81]" />
              Document Registry &amp; Cryptographic Checksums
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Strict 6-tier source authority (T1 highest) with SHA-256 verification, ingestion timestamp, and TOC offset calibration.
            </p>
          </div>
          <span className="rounded-md bg-slate-100 border border-slate-200 px-2.5 py-1 text-xs font-num font-semibold text-slate-700">
            {deal.document_registry.length} Registered Sources
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-4">Tier</th>
                <th className="py-2.5 px-4">Document &amp; Type</th>
                <th className="py-2.5 px-4">Owner &amp; Date</th>
                <th className="py-2.5 px-4">Confidentiality</th>
                <th className="py-2.5 px-4">Pages / TOC</th>
                <th className="py-2.5 px-4">SHA-256 Prefix</th>
                <th className="py-2.5 px-4">Ingested (UTC)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {deal.document_registry.map((doc) => (
                <tr
                  key={doc.doc_id}
                  className="hover:bg-slate-50/80 transition-colors"
                >
                  <td className="py-3 px-4 align-middle">
                    <TierBadge tier={doc.source_tier} />
                  </td>
                  <td className="py-3 px-4 align-middle">
                    <div className="flex items-center gap-2">
                      <FileText className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <div>
                        <p className="font-semibold text-slate-900">
                          {doc.file_name}
                        </p>
                        <p className="text-[10px] font-mono text-slate-500">
                          {doc.doc_type}
                          {doc.is_scanned ? " · SCANNED_OCR" : " · DIGITAL"}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 align-middle">
                    <p
                      className={cn(
                        "font-medium",
                        doc.role_masked
                          ? "font-mono text-amber-700"
                          : "text-slate-700"
                      )}
                    >
                      {doc.source_owner}
                    </p>
                    <p className="text-[10px] font-num text-slate-500">
                      {doc.version_or_date}
                    </p>
                  </td>
                  <td className="py-3 px-4 align-middle">
                    <ConfidentialityBadge level={doc.confidentiality} />
                  </td>
                  <td className="py-3 px-4 align-middle font-num text-slate-700">
                    <span>{doc.page_count} pp</span>
                    {doc.toc_page_offset > 0 && (
                      <span className="ml-1.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#312E81] border border-indigo-200">
                        +{doc.toc_page_offset} TOC
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 align-middle">
                    <button
                      type="button"
                      onClick={() => copyChecksum(doc.doc_id, doc.sha256_checksum)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-num text-[11px] text-slate-700 hover:bg-slate-100 transition-colors"
                      title="Copy SHA-256 checksum"
                    >
                      <span>{doc.sha256_checksum.slice(0, 14)}...</span>
                      {copiedId === doc.doc_id ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3 text-slate-400" />
                      )}
                    </button>
                  </td>
                  <td className="py-3 px-4 align-middle font-num text-[11px] text-slate-500 whitespace-nowrap">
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
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setRegistryOpen(false)}
              className="absolute inset-0 bg-slate-950/55 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="relative z-10 w-full max-w-4xl max-h-[85vh] flex flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
            >
              <div className="hero-grid-bg text-white px-5 py-4 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold flex items-center gap-2">
                    <Cpu className="h-4 w-4 text-indigo-300" />
                    Model, API, Library &amp; Dataset Registry
                  </h3>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Governance manifest (`GET /api/governance/model-registry`) enforcing confidentiality ceilings.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRegistryOpen(false)}
                  className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                  aria-label="Close modal"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-4">
                {registryLoading ? (
                  <p className="text-xs text-slate-500">
                    Loading governance manifest...
                  </p>
                ) : registryData ? (
                  <>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-emerald-900">
                        EgressGuard: {registryData.privacy_boundary.egress_guard} ·
                        External LLM Ceiling:{" "}
                        <span className="font-mono">
                          {registryData.privacy_boundary.external_llm_allowed_ceiling}
                        </span>
                      </span>
                      <span className="font-mono text-[11px] text-rose-700">
                        Restricted Tiers:{" "}
                        {registryData.privacy_boundary.restricted_tiers.join(", ")}
                      </span>
                    </div>

                    <div className="overflow-x-auto border border-slate-200 rounded-xl">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-mono uppercase text-slate-500">
                            <th className="py-2.5 px-3">Component</th>
                            <th className="py-2.5 px-3">Kind</th>
                            <th className="py-2.5 px-3">Locality</th>
                            <th className="py-2.5 px-3">Max Ceiling</th>
                            <th className="py-2.5 px-3">Purpose</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {registryData.entries.map((entry) => (
                            <tr key={entry.component_id}>
                              <td className="py-2.5 px-3">
                                <p className="font-semibold text-slate-900">
                                  {entry.name}
                                </p>
                                <p className="text-[10px] font-mono text-slate-500">
                                  {entry.component_id} · v{entry.version}
                                </p>
                              </td>
                              <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700">
                                {entry.kind}
                              </td>
                              <td className="py-2.5 px-3">
                                <span
                                  className={cn(
                                    "rounded px-1.5 py-0.5 text-[10px] font-mono font-semibold border",
                                    entry.locality === "LOCAL_ONBOX"
                                      ? "bg-slate-900 text-white border-slate-900"
                                      : "bg-blue-50 text-blue-700 border-blue-200"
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
                              <td className="py-2.5 px-3 text-slate-600">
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
