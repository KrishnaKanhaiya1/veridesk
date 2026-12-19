"use client";

import React, { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Copy,
  Cpu,
  FileText,
  UploadCloud,
  X,
} from "lucide-react";
import {
  ConfidentialityBadge,
  TierBadge,
} from "@/components/common/StatusBadges";
import { useToast } from "@/components/common/ToastProvider";
import { DualFirewallBlueprint } from "@/components/tabs/DualFirewallBlueprint";
import { SpotlightGlass } from "@/components/motion/SpotlightGlass";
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
  egressTriggerCount?: number;
  onDealUpdated: (nextDeal: DealState) => void;
}

const BAND_VARIANTS = {
  hidden: { opacity: 0, y: 10 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] as const },
  },
};

const CONTAINER_VARIANTS = {
  hidden: {},
  show: {
    transition: { staggerChildren: 0.05 },
  },
};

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
    return { tag: "CME exposure (T4)", defaultConf: "LOCAL_RESTRICTED" };
  }
  if (low.includes("policy")) {
    return { tag: "Investment policy (T4)", defaultConf: "LOCAL_RESTRICTED" };
  }
  if (low.includes("anchor")) {
    return { tag: "Anchor letter (T3)", defaultConf: "PUBLIC" };
  }
  if (low.includes("rating")) {
    return { tag: "Credit rating (T2)", defaultConf: "PUBLIC" };
  }
  if (low.includes("postanchor") || low.includes("nse")) {
    return { tag: "NSE parameters (T2)", defaultConf: "PUBLIC" };
  }
  if (low.endsWith(".json")) {
    return { tag: "Deal snapshot JSON (T1)", defaultConf: "PUBLIC" };
  }
  if (low.includes("rhp")) {
    return { tag: "Red herring prospectus (T1)", defaultConf: "PUBLIC" };
  }
  return { tag: "Offer document (T1)", defaultConf: "PUBLIC" };
}

function humanizeDocType(docType: string): string {
  const map: Record<string, string> = {
    RHP: "RHP",
    ANCHOR_LETTER: "Anchor letter",
    ANCHOR_INTIMATION: "Anchor letter",
    NSE_POSTANCHOR: "NSE parameters",
    RATING_RATIONALE: "Rating rationale",
    CREDIT_RATING: "Credit rating",
    PRICE_BAND_AD_LO: "Price band ad (LO)",
    PRICE_BAND_AD_HI: "Price band ad (HI)",
    INVESTMENT_POLICY: "Investment policy",
    CME_SUMMARY: "CME summary",
    CME_PPTX: "CME summary",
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
  egressTriggerCount = 0,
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
      title: "Sample snapshot staged",
      description: `Configured for ${issueRoute === "REG_6_1" ? "Reg 6(1)" : "Reg 6(2)"}.`,
    });
  };

  const handleIngestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (queued.length === 0 && !snapshotJson.trim()) {
      pushToast({
        tone: "warning",
        title: "No files staged",
        description: "Drop PDF, PPTX, or JSON files, or load the sample snapshot.",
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
        title: "Deal pack ingested",
        description: `${nextDeal.document_registry.length} source(s) hashed and evaluated.`,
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
          title: "Registry unavailable",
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
        title: "Checksum copied",
        description: `${hash.slice(0, 20)}…`,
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
    <motion.div
      variants={CONTAINER_VARIANTS}
      initial="hidden"
      animate="show"
      className="space-y-8"
    >
      {/* Centerpiece: Architectural SVG Dual-Firewall Blueprint */}
      <motion.div variants={BAND_VARIANTS}>
        <DualFirewallBlueprint
          publicCount={publicDocs.length}
          restrictedCount={restrictedDocs.length}
          tocOffset={rhpDoc ? rhpDoc.toc_page_offset : null}
          profileLabel={deal.deal_profile === "SME" ? "SME" : "Mainboard"}
          externalTriggerCount={egressTriggerCount}
        />
      </motion.div>

      {/* Clean 2-Column Glass Split */}
      <motion.div variants={BAND_VARIANTS}>
        <SpotlightGlass className="rounded-2xl p-6 lg:p-7">
          <div className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x divide-[var(--vd-hairline)] gap-8 lg:gap-0">
        {/* Left 6: Multi-File Upload & Route Controls */}
        <form
          onSubmit={handleIngestSubmit}
          className={cn(
            "lg:col-span-6 px-2 sm:px-3 lg:pl-2 lg:pr-8 py-2 space-y-6 rounded-md transition-shadow",
            uploadFocused && "ring-1 ring-[var(--vd-brass)]"
          )}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-medium ink">Ingest deal pack</h2>
              <p className="mt-0.5 text-xs ink-2">
                Stage RHP, anchor, rating, policy, or CME files for SHA-256 registration.
              </p>
            </div>
            <button
              type="button"
              onClick={handleLoadQuickJson}
              className="btn-ghost rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0"
            >
              Load sample JSON
            </button>
          </div>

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
              "rounded-md border border-dashed px-5 py-7 text-center cursor-pointer transition-colors duration-150",
              dragging
                ? "border-[var(--vd-brass)] bg-[var(--vd-brass-soft)]"
                : "desk-border-strong desk-sunk hover:border-[var(--vd-brass)]"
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
            <UploadCloud className="mx-auto h-5 w-5 tone-brass stroke-[1.5]" />
            <p className="mt-2 text-sm font-medium ink">
              Drop PDF, PPTX, or JSON files here
            </p>
            <p className="mt-1 text-xs ink-muted">
              Click to browse · restricted sources remain inside local VPC
            </p>
          </div>

          {queued.length > 0 && (
            <div className="divide-y divide-[var(--vd-hairline)] border-y desk-border max-h-36 overflow-y-auto">
              {queued.map((q) => (
                <div
                  key={q.id}
                  className="flex items-center justify-between gap-3 py-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium ink">{q.file.name}</p>
                    <p className="font-num ink-muted">
                      {q.autoTag} · {(q.file.size / 1024).toFixed(1)} KB
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleFileConf(q.id)}
                    className={cn(
                      "text-xs font-medium whitespace-nowrap",
                      q.confidentiality === "LOCAL_RESTRICTED"
                        ? "tone-vermilion"
                        : "tone-sage"
                    )}
                  >
                    {q.confidentiality === "LOCAL_RESTRICTED"
                      ? "Local restricted"
                      : "Public"}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeQueued(q.id)}
                    className="ink-muted hover:ink p-0.5"
                    aria-label="Remove file"
                  >
                    <X className="h-3.5 w-3.5 stroke-[1.5]" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-5">
            <div>
              <label className="block text-xs font-medium ink-2 mb-2">
                Default confidentiality
              </label>
              <div className="inline-flex w-full rounded-md border desk-border p-0.5">
                {(
                  [
                    { id: "PUBLIC", label: "Public" },
                    { id: "LOCAL_RESTRICTED", label: "Local restricted" },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setDefaultConfMode(mode.id)}
                    className={cn(
                      "flex-1 rounded-sm py-1.5 px-2 text-xs font-medium transition-colors duration-150",
                      defaultConfMode === mode.id
                        ? "bg-[var(--vd-surface-hover)] ink"
                        : "ink-muted hover:ink"
                    )}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium ink-2 mb-2">
                SEBI issue route
              </label>
              <div className="inline-flex w-full rounded-md border desk-border p-0.5">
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
                      "flex-1 rounded-sm py-1.5 px-2 text-xs font-medium transition-colors duration-150",
                      issueRoute === rt.id
                        ? "bg-[var(--vd-surface-hover)] ink"
                        : "ink-muted hover:ink"
                    )}
                  >
                    {rt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium ink-2 mb-2">
                Deal profile
              </label>
              <div className="inline-flex w-full rounded-md border desk-border p-0.5">
                {(["MAINBOARD", "SME"] as DealProfile[]).map((pf) => (
                  <button
                    key={pf}
                    type="button"
                    onClick={() => setDealProfile(pf)}
                    className={cn(
                      "flex-1 rounded-sm py-1.5 px-2 text-xs font-medium transition-colors duration-150",
                      dealProfile === pf
                        ? "bg-[var(--vd-surface-hover)] ink"
                        : "ink-muted hover:ink"
                    )}
                  >
                    {pf === "SME" ? "SME" : "Mainboard"}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium ink-2 mb-2">
                Proposed bid (₹ Cr)
              </label>
              <input
                type="text"
                value={proposedBidCr}
                onChange={(e) => setProposedBidCr(e.target.value)}
                className="w-full rounded-md desk-input px-3 py-2 text-xs font-num"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium ink-2 mb-2">
                Issuer name (optional)
              </label>
              <input
                type="text"
                value={dealName}
                onChange={(e) => setDealName(e.target.value)}
                placeholder="Auto-parsed from RHP cover page"
                className="w-full rounded-md desk-input px-3 py-2 text-xs"
              />
            </div>
          </div>

          {snapshotJson.trim().length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs ink-2">
                <span>Staged snapshot JSON</span>
                <button
                  type="button"
                  onClick={() => setSnapshotJson("")}
                  className="tone-vermilion hover:underline"
                >
                  Clear
                </button>
              </div>
              <textarea
                rows={4}
                value={snapshotJson}
                onChange={(e) => setSnapshotJson(e.target.value)}
                className="w-full rounded-md desk-input p-3 font-mono text-xs"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary rounded-md px-4 py-2 text-xs font-medium"
          >
            {submitting ? "Ingesting deal pack…" : "Ingest deal pack"}
          </button>
        </form>

        {/* Right 6: Zone Governance Notes & Model Registry */}
        <div className="lg:col-span-6 lg:pl-8 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-medium ink">Governance &amp; model registry</h2>
                <p className="mt-0.5 text-xs ink-2">
                  Every library, adapter, and dataset carries an explicit confidentiality ceiling.
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenRegistry}
                className="btn-ghost rounded-md px-3 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Cpu className="h-3.5 w-3.5 stroke-[1.5]" />
                Model &amp; API registry
              </button>
            </div>

            <div className="divide-y divide-[var(--vd-hairline)] border-y desk-border">
              <div className="py-4 space-y-1.5">
                <p className="text-xs font-medium tone-sage">
                  Public AI extraction zone ({publicDocs.length} registered)
                </p>
                <p className="text-xs ink-2 leading-relaxed max-w-[58ch]">
                  Handles table parsing and draft prose strictly from public filings. Any numeral not backed by an extracted slot or DAG output is rejected by the citation linter before export.
                </p>
              </div>

              <div className="py-4 space-y-1.5">
                <p className="text-xs font-medium tone-vermilion">
                  Local bank VPC zone ({restrictedDocs.length} restricted)
                </p>
                <p className="text-xs ink-2 leading-relaxed max-w-[58ch]">
                  Houses internal investment policies, CME exposure decks, 28-digit Decimal evaluation, role-based masking, and the append-only SHA-256 SQLite audit chain.
                </p>
              </div>

              <div className="py-4 space-y-1.5">
                <p className="text-xs font-medium tone-brass">
                  Page-offset calibration
                </p>
                <p className="text-xs ink-2 leading-relaxed font-num max-w-[58ch]">
                  {rhpDoc
                    ? `RHP folio offset is calibrated at +${rhpDoc.toc_page_offset} pages, mapping printed folio citations directly to exact PDF page numbers.`
                    : `Active deal profile: ${deal.deal_profile}. Printed folio offsets calibrate automatically when an RHP PDF is ingested.`}
                </p>
              </div>
            </div>
          </div>

          <p className="text-xs ink-muted">
            Tip: Use <kbd className="font-mono ink-2">⌘K</kbd> to jump straight to any extracted slot or trigger live policy checks.
          </p>
        </div>
          </div>
        </SpotlightGlass>
      </motion.div>

      {/* Frosted-Glass Document Registry Table */}
      <motion.div variants={BAND_VARIANTS}>
        <SpotlightGlass className="rounded-2xl p-6 lg:p-7">
          <div className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-base font-medium ink">Document registry</h2>
          <span className="text-xs font-num ink-muted">
            {deal.document_registry.length} sources registered
          </span>
        </div>

        <div className="overflow-x-auto border-t desk-border">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b desk-border text-xs font-medium ink-muted">
                <th className="py-3 pr-4">Tier</th>
                <th className="py-3 pr-4">Document</th>
                <th className="py-3 pr-4">Owner &amp; date</th>
                <th className="py-3 pr-4">Confidentiality</th>
                <th className="py-3 pr-4">Pages</th>
                <th className="py-3 pr-4">SHA-256</th>
                <th className="py-3">Ingested (UTC)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--vd-hairline)]">
              {deal.document_registry.map((doc) => (
                <tr key={doc.doc_id} className="row-hover">
                  <td className="py-3.5 pr-4 align-middle">
                    <TierBadge tier={doc.source_tier} />
                  </td>
                  <td className="py-3.5 pr-4 align-middle">
                    <div className="flex items-center gap-2.5">
                      <FileText className="h-4 w-4 ink-muted shrink-0 stroke-[1.5]" />
                      <div>
                        <p className="font-medium ink">{doc.file_name}</p>
                        <p className="text-xs ink-muted">
                          {humanizeDocType(doc.doc_type)} ·{" "}
                          {doc.is_scanned ? "Scanned OCR" : "Digital"}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 pr-4 align-middle">
                    <p
                      className={cn(
                        doc.role_masked ? "font-mono text-xs tone-ochre" : "ink-2"
                      )}
                    >
                      {doc.source_owner}
                    </p>
                    <p className="text-xs font-num ink-muted">
                      {doc.version_or_date}
                    </p>
                  </td>
                  <td className="py-3.5 pr-4 align-middle">
                    <ConfidentialityBadge level={doc.confidentiality} />
                  </td>
                  <td className="py-3.5 pr-4 align-middle font-num ink-2 whitespace-nowrap">
                    {doc.page_count} pp
                    {doc.toc_page_offset > 0 && (
                      <span className="ml-2 font-mono text-xs tone-brass">
                        +{doc.toc_page_offset}
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 pr-4 align-middle">
                    <button
                      type="button"
                      onClick={() => copyChecksum(doc.doc_id, doc.sha256_checksum)}
                      className="inline-flex items-center gap-1.5 font-mono text-xs ink-2 hover:ink transition-colors"
                      title="Copy full SHA-256 checksum"
                    >
                      <span>{doc.sha256_checksum.slice(0, 12)}…</span>
                      {copiedId === doc.doc_id ? (
                        <Check className="h-3.5 w-3.5 tone-sage stroke-[1.5]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 ink-muted stroke-[1.5]" />
                      )}
                    </button>
                  </td>
                  <td className="py-3.5 align-middle font-num text-xs ink-muted whitespace-nowrap">
                    {doc.ingestion_ts}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
          </div>
        </SpotlightGlass>
      </motion.div>

      {/* Model & API Registry Modal */}
      <AnimatePresence>
        {registryOpen && (
          <div className="fixed inset-0 z-[75] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setRegistryOpen(false)}
              className="absolute inset-0 bg-black/65 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-full max-w-4xl max-h-[84vh] flex flex-col rounded-lg border desk-border-strong desk-surface overflow-hidden"
              style={{ boxShadow: "var(--vd-shadow-float)" }}
            >
              <div className="border-b desk-border px-6 py-4 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold ink">
                    Model, API, library &amp; dataset registry
                  </h3>
                  <p className="text-xs ink-muted mt-0.5 font-mono">
                    GET /api/governance/model-registry
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRegistryOpen(false)}
                  className="p-1.5 ink-muted hover:ink transition-colors"
                  aria-label="Close modal"
                >
                  <X className="h-4 w-4 stroke-[1.5]" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-4">
                {registryLoading ? (
                  <p className="text-xs ink-muted">Loading registry…</p>
                ) : registryData ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b desk-border pb-3 text-xs">
                      <span className="tone-sage font-medium">
                        EgressGuard: {registryData.privacy_boundary.egress_guard} · Ceiling:{" "}
                        <span className="font-mono">
                          {registryData.privacy_boundary.external_llm_allowed_ceiling}
                        </span>
                      </span>
                      <span className="font-mono tone-vermilion">
                        Restricted: {registryData.privacy_boundary.restricted_tiers.join(", ")}
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b desk-border font-medium ink-muted">
                            <th className="py-2.5 pr-4">Component</th>
                            <th className="py-2.5 pr-4">Kind</th>
                            <th className="py-2.5 pr-4">Locality</th>
                            <th className="py-2.5 pr-4">Ceiling</th>
                            <th className="py-2.5">Purpose</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--vd-hairline)]">
                          {registryData.entries.map((entry) => (
                            <tr key={entry.component_id} className="row-hover">
                              <td className="py-3 pr-4">
                                <p className="font-medium ink">{entry.name}</p>
                                <p className="font-mono ink-muted">
                                  {entry.component_id} · v{entry.version}
                                </p>
                              </td>
                              <td className="py-3 pr-4 ink-2">{entry.kind}</td>
                              <td className="py-3 pr-4">
                                <span
                                  className={cn(
                                    "font-mono",
                                    entry.locality === "LOCAL_ONBOX"
                                      ? "tone-sage"
                                      : "tone-brass"
                                  )}
                                >
                                  {entry.locality}
                                </span>
                              </td>
                              <td className="py-3 pr-4">
                                <ConfidentialityBadge
                                  level={entry.max_confidentiality as Confidentiality}
                                />
                              </td>
                              <td className="py-3 ink-2">{entry.purpose}</td>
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
    </motion.div>
  );
}
