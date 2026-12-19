"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Compass,
  Download,
  FileSearch,
  GitCompare,
  Layers,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Terminal,
  UploadCloud,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { DealState, DemoProfile, TabKey } from "@/types/veridesk";

export type PaletteAction =
  | "simulate_breach"
  | "inject_conflict"
  | "test_linter"
  | "verify_chain"
  | "download_excel"
  | "download_word"
  | "open_upload"
  | "toggle_tour";

interface CommandPaletteProps {
  open: boolean;
  deal: DealState;
  onClose: () => void;
  onSelectProfile: (profile: DemoProfile) => void;
  onJumpTab: (tab: TabKey, sectionId?: string) => void;
  onInspectSlot: (slotId: string) => void;
  onRunAction: (action: PaletteAction) => void;
}

interface PaletteItem {
  id: string;
  group: "Deals" | "Actions" | "Navigate" | "Extracted Slots";
  label: string;
  subtitle: string;
  badge?: string;
  keywords: string;
  Icon: React.ComponentType<{ className?: string }>;
  tone?: "default" | "emerald" | "rose" | "indigo" | "amber";
  execute: () => void;
}

function fuzzyScore(query: string, hay: string): number {
  if (!query) return 1;
  const q = query.toLowerCase().trim();
  const h = hay.toLowerCase();
  if (h.includes(q)) return h.startsWith(q) ? 100 : 80;
  let qi = 0;
  let score = 0;
  for (let i = 0; i < h.length && qi < q.length; i++) {
    if (h[i] === q[qi]) {
      score += 1;
      qi++;
    }
  }
  return qi === q.length ? score : 0;
}

const GROUP_ORDER: PaletteItem["group"][] = [
  "Actions",
  "Deals",
  "Navigate",
  "Extracted Slots",
];

export function CommandPalette({
  open,
  deal,
  onClose,
  onSelectProfile,
  onJumpTab,
  onInspectSlot,
  onRunAction,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      const t = window.setTimeout(() => {
        setQuery("");
        setActiveIndex(0);
        inputRef.current?.focus();
      }, 10);
      return () => window.clearTimeout(t);
    }
  }, [open]);

  const allItems = useMemo<PaletteItem[]>(() => {
    const deals: PaletteItem[] = [
      {
        id: "deal-tonbo",
        group: "Deals",
        label: "Tonbo Mainboard",
        subtitle: "Verified RHP · 43-Row Anchor Book · Q1 FY27 Loss Stub",
        badge: "MAINBOARD",
        keywords: "tonbo mainboard rhp ofs imaging",
        Icon: Layers,
        tone: "indigo",
        execute: () => onSelectProfile("tonbo_mainboard"),
      },
      {
        id: "deal-sme",
        group: "Deals",
        label: "Precision Aero (Synthetic SME)",
        subtitle: "SEBI SME · 5.0% Market Maker · ₹150 Cr Envelope",
        badge: "SME",
        keywords: "precision aero synthetic sme market maker",
        Icon: Layers,
        tone: "emerald",
        execute: () => onSelectProfile("synthetic_sme"),
      },
      {
        id: "deal-adv",
        group: "Deals",
        label: "Adversarial HARD_BLOCK",
        subtitle: "Redacted critical slot + T4/T6 dispute fixture",
        badge: "BLOCKED",
        keywords: "adversarial hard block conflict redacted dispute",
        Icon: ShieldAlert,
        tone: "rose",
        execute: () => onSelectProfile("adversarial_hard_block"),
      },
    ];

    const nav: PaletteItem[] = [
      {
        id: "nav-ingestion",
        group: "Navigate",
        label: "Ingestion & Firewall Blueprint",
        subtitle: "Tab 01 · Dropzone, EgressGuard boundary & Document Registry",
        keywords: "tab 1 ingestion upload firewall registry egressguard",
        Icon: UploadCloud,
        execute: () => onJumpTab("ingestion"),
      },
      {
        id: "nav-facts",
        group: "Navigate",
        label: "X-Ray Evidence Verifier",
        subtitle: "Tab 02 · Master-detail slot ledger & folio bounding-box crops",
        keywords: "tab 2 facts cited x-ray crops evidence folio",
        Icon: FileSearch,
        execute: () => onJumpTab("facts"),
      },
      {
        id: "nav-sim",
        group: "Navigate",
        label: "Bid Simulator & Headroom Reactor",
        subtitle: "Tab 03 · Sliders, 32-segment LED gauge & 25x–200x strip",
        keywords: "tab 3 analytics bid simulator headroom gauge sliders",
        Icon: Sliders,
        execute: () => onJumpTab("analytics", "section-simulator"),
      },
      {
        id: "nav-policy",
        group: "Navigate",
        label: "Policy Gate & Manual Error Autopsy",
        subtitle: "Tab 03 · 7 checks, TRAP_01–04 diff board & Folio 141 peers",
        keywords: "tab 3 policy gate checks traps autopsy peer table dag",
        Icon: Scale,
        execute: () => onJumpTab("analytics", "section-policy"),
      },
      {
        id: "nav-conflicts",
        group: "Navigate",
        label: "Conflict Queue & Override Theater",
        subtitle: "Tab 04 · Side-by-side T4 vs T6 triage & gate unlock",
        keywords: "tab 4 conflicts override hard block queue",
        Icon: GitCompare,
        execute: () => onJumpTab("conflicts"),
      },
      {
        id: "nav-ic",
        group: "Navigate",
        label: "IC Note Studio & Linter",
        subtitle: "Tab 05 · 10-section Stripe-docs reader & exports",
        keywords: "tab 5 deliverables ic note studio docx xlsx linter",
        Icon: Terminal,
        execute: () => onJumpTab("deliverables", "section-ic-studio"),
      },
      {
        id: "nav-bench",
        group: "Navigate",
        label: "Benchmark Scorecard & Official Rubric",
        subtitle: "Tab 05 · 7 PS #2 weights, 5/5 adversarial & baseline diff",
        keywords: "tab 5 benchmark scorecard rubric aureka baseline",
        Icon: ShieldCheck,
        execute: () => onJumpTab("deliverables", "section-benchmark"),
      },
    ];

    const isSme = deal.deal_profile === "SME";
    const actions: PaletteItem[] = [
      {
        id: "act-breach",
        group: "Actions",
        label: isSme ? "Simulate SME Cap Breach" : "Simulate ₹700 Cr Breach",
        subtitle: "Stress test exposure cap and flip gate to HARD_BLOCK",
        badge: "LIVE API",
        keywords: "simulate breach 700 cr limit fail stress test",
        Icon: Zap,
        tone: "rose",
        execute: () => onRunAction("simulate_breach"),
      },
      {
        id: "act-inject",
        group: "Actions",
        label: "Inject Adversarial Conflict",
        subtitle: "Pit T5 unverified portal against RHP listing exchange",
        badge: "LIVE API",
        keywords: "inject adversarial conflict hard block t5",
        Icon: ShieldAlert,
        tone: "rose",
        execute: () => onRunAction("inject_conflict"),
      },
      {
        id: "act-linter",
        group: "Actions",
        label: "Test NumericLinter Bypass",
        subtitle: "Fire bare-integer attack (43% / ₹100 Cr / 150x) on Tab 5",
        badge: "SECURITY",
        keywords: "test numericlinter bypass bare integer hallucination attack",
        Icon: Terminal,
        tone: "amber",
        execute: () => onRunAction("test_linter"),
      },
      {
        id: "act-verify",
        group: "Actions",
        label: "Verify SHA-256 Audit Chain",
        subtitle: "Re-hash SQLite WAL ledger from genesis to head",
        badge: "AUDIT",
        keywords: "verify sha256 audit chain integrity ledger",
        Icon: ShieldCheck,
        tone: "emerald",
        execute: () => onRunAction("verify_chain"),
      },
      {
        id: "act-xlsx",
        group: "Actions",
        label: "Download IPO_Working.xlsx",
        subtitle: `${deal.excel_formula_count ?? 0} live formulas · 5 institutional tabs`,
        badge: ".XLSX",
        keywords: "download excel xlsx workbook ipo working",
        Icon: Download,
        tone: "emerald",
        execute: () => onRunAction("download_excel"),
      },
      {
        id: "act-docx",
        group: "Actions",
        label: "Download IC_Note.docx",
        subtitle: "10-section committee memo with provenance tags",
        badge: ".DOCX",
        keywords: "download word docx ic note memo",
        Icon: Download,
        tone: "indigo",
        execute: () => onRunAction("download_word"),
      },
      {
        id: "act-tour",
        group: "Actions",
        label: "Toggle 90-Second Judge Tour",
        subtitle: "Open floating dock for all 5 Section 11 checkpoints",
        keywords: "tour walkthrough checkpoints guide 90s",
        Icon: Compass,
        execute: () => onRunAction("toggle_tour"),
      },
    ];

    const slotItems: PaletteItem[] = Object.values(deal.slots).map((slot) => ({
      id: `slot-${slot.slot_id}`,
      group: "Extracted Slots",
      label: slot.field_name,
      subtitle: `${slot.slot_id} · ${
        slot.decimal_value !== null
          ? `${slot.decimal_value} ${slot.unit}`
          : slot.text_value || slot.state
      }${slot.printed_folio !== null ? ` · Folio ${slot.printed_folio}` : ""}`,
      badge: slot.source_tier,
      keywords: `${slot.slot_id} ${slot.field_name} ${slot.raw_text} ${slot.section} ${slot.source_file} ${slot.state}`,
      Icon: FileSearch,
      tone:
        slot.state === "CONFLICT" || slot.state === "NOT_FOUND"
          ? "rose"
          : slot.is_critical
            ? "indigo"
            : "default",
      execute: () => onInspectSlot(slot.slot_id),
    }));

    return [...actions, ...deals, ...nav, ...slotItems];
  }, [deal, onInspectSlot, onJumpTab, onRunAction, onSelectProfile]);

  const filtered = useMemo(() => {
    const q = query.trim();
    if (!q) {
      // Compact curated view before typing: show actions, deals, nav, and top 8 critical slots
      const topSlots = allItems
        .filter((i) => i.group === "Extracted Slots")
        .slice(0, 8);
      return [
        ...allItems.filter((i) => i.group !== "Extracted Slots"),
        ...topSlots,
      ];
    }
    return allItems
      .map((item) => ({
        item,
        score: fuzzyScore(
          q,
          `${item.label} ${item.subtitle} ${item.keywords} ${item.group}`
        ),
      }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 28)
      .map((x) => x.item);
  }, [allItems, query]);

  const grouped = useMemo(() => {
    const ordered: Array<{ group: PaletteItem["group"]; items: PaletteItem[] }> = [];
    for (const g of GROUP_ORDER) {
      const items = filtered.filter((i) => i.group === g);
      if (items.length > 0) ordered.push({ group: g, items });
    }
    return ordered;
  }, [filtered]);

  const flatOrdered = useMemo(
    () => grouped.flatMap((g) => g.items),
    [grouped]
  );

  const safeIndex = Math.min(activeIndex, Math.max(0, flatOrdered.length - 1));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((prev) =>
          flatOrdered.length > 0 ? (prev + 1) % flatOrdered.length : 0
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((prev) =>
          flatOrdered.length > 0
            ? (prev - 1 + flatOrdered.length) % flatOrdered.length
            : 0
        );
      } else if (e.key === "Enter" && flatOrdered[safeIndex]) {
        e.preventDefault();
        const chosen = flatOrdered[safeIndex];
        onClose();
        chosen.execute();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flatOrdered, onClose, open, safeIndex]);

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-palette-idx="${safeIndex}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ block: "nearest" });
    }
  }, [safeIndex]);

  const iconTone = (tone?: PaletteItem["tone"]) => {
    switch (tone) {
      case "emerald":
        return "text-emerald-400 bg-emerald-500/12 border-emerald-400/25";
      case "rose":
        return "text-rose-400 bg-rose-500/12 border-rose-400/30";
      case "amber":
        return "text-amber-400 bg-amber-500/12 border-amber-400/30";
      case "indigo":
        return "text-indigo-400 bg-indigo-500/12 border-indigo-400/30";
      default:
        return "vd-muted bg-white/[0.04] border-[var(--vd-border)]";
    }
  };

  let runningIdx = 0;

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[80] flex items-start justify-center pt-[11vh] px-4"
          role="dialog"
          aria-modal="true"
          aria-label="VeriDesk Command Palette"
          data-command-palette="true"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/65 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -6 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-[640px] overflow-hidden rounded-2xl border border-[var(--vd-border-strong)] bg-[var(--vd-surface-solid)] shadow-[0_32px_90px_-16px_rgba(0,0,0,0.85)]"
          >
            {/* Input Row */}
            <div className="flex items-center gap-3 border-b border-[var(--vd-border)] px-4 py-3.5">
              <Search className="h-4 w-4 vd-muted shrink-0 stroke-[1.75]" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                placeholder="Jump to a slot, deal, tab, or run an executive action..."
                className="flex-1 bg-transparent text-sm vd-text placeholder:text-[var(--vd-dim)] outline-none"
              />
              <kbd className="rounded-md border border-[var(--vd-border)] surface-sub px-2 py-0.5 font-mono text-xs vd-muted">
                Esc
              </kbd>
            </div>

            {/* Results */}
            <div ref={listRef} className="max-h-[420px] overflow-y-auto p-2 space-y-2.5">
              {grouped.length === 0 ? (
                <div className="py-10 text-center text-xs vd-muted">
                  No matches for &ldquo;{query}&rdquo;. Try searching for{" "}
                  <span className="vd-text font-medium">FY26 PAT</span>,{" "}
                  <span className="vd-text font-medium">700 Cr</span>, or{" "}
                  <span className="vd-text font-medium">Linter</span>.
                </div>
              ) : (
                grouped.map((section) => (
                  <div key={section.group}>
                    <div className="px-2.5 pb-1 text-xs font-medium vd-dim">
                      {section.group}
                    </div>
                    <div className="space-y-0.5">
                      {section.items.map((item) => {
                        const myIdx = runningIdx++;
                        const isSelected = myIdx === safeIndex;
                        const Icon = item.Icon;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            data-palette-idx={myIdx}
                            onMouseEnter={() => setActiveIndex(myIdx)}
                            onClick={() => {
                              onClose();
                              item.execute();
                            }}
                            className={cn(
                              "w-full flex items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors",
                              isSelected
                                ? "bg-[var(--vd-accent-soft)] border border-[var(--vd-accent-border)]"
                                : "border border-transparent hover:bg-[var(--vd-surface-hover)]"
                            )}
                          >
                            <span
                              className={cn(
                                "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                                iconTone(item.tone)
                              )}
                            >
                              <Icon className="h-4 w-4 stroke-[1.6]" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold vd-text truncate">
                                  {item.label}
                                </span>
                                {item.badge && (
                                  <span className="rounded px-1.5 py-0.5 font-mono text-[11px] font-medium surface-sub vd-muted shrink-0">
                                    {item.badge}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs vd-muted truncate">
                                {item.subtitle}
                              </p>
                            </div>
                            <ArrowRight
                              className={cn(
                                "h-3.5 w-3.5 shrink-0 transition-opacity",
                                isSelected
                                  ? "vd-accent opacity-100"
                                  : "opacity-0"
                              )}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Footer Hints */}
            <div className="flex items-center justify-between border-t border-[var(--vd-border)] px-4 py-2 text-xs vd-dim">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <kbd className="rounded border border-[var(--vd-border)] px-1.5 font-mono text-[11px]">
                    ↑↓
                  </kbd>{" "}
                  Navigate
                </span>
                <span className="inline-flex items-center gap-1">
                  <kbd className="rounded border border-[var(--vd-border)] px-1.5 font-mono text-[11px]">
                    ↵
                  </kbd>{" "}
                  Run
                </span>
              </div>
              <span className="font-mono text-[11px] vd-muted">
                {Object.keys(deal.slots).length} slots indexed
              </span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
