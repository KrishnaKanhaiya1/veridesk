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
  group: "Actions" | "Deals" | "Navigate" | "Extracted slots";
  label: string;
  subtitle: string;
  meta?: string;
  keywords: string;
  priority?: number;
  Icon: React.ComponentType<{ className?: string }>;
  execute: () => void;
}

function norm(s: string): string {
  return s.toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
}

function fuzzyScore(query: string, hay: string, label = "", priority = 0): number {
  if (!query) return 1;
  const q = norm(query);
  const h = norm(hay);
  const l = norm(label);
  let score = 0;
  if (l === q) score = 180;
  else if (l.includes(`(${q})`) || h.startsWith(`${q} `) || h === q) score = 140;
  else if (l.startsWith(q)) score = 115;
  else if (l.includes(q)) score = 95;
  else if (h.includes(q)) score = 80;
  else {
    let qi = 0;
    for (let i = 0; i < h.length && qi < q.length; i++) {
      if (h[i] === q[qi]) {
        score += 1;
        qi++;
      }
    }
    if (qi !== q.length) return 0;
  }
  return score + priority;
}

const GROUP_ORDER: PaletteItem["group"][] = [
  "Actions",
  "Deals",
  "Navigate",
  "Extracted slots",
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
        inputRef.current?.focus();
      }, 0);
      return () => window.clearTimeout(t);
    }
    const reset = window.setTimeout(() => {
      setQuery("");
      setActiveIndex(0);
    }, 0);
    return () => window.clearTimeout(reset);
  }, [open]);

  const allItems = useMemo<PaletteItem[]>(() => {
    const isSme = deal.deal_profile === "SME";
    const actions: PaletteItem[] = [
      {
        id: "act-breach",
        group: "Actions",
        label: isSme ? "Simulate SME cap breach" : "Simulate ₹700 Cr breach",
        subtitle: "Test policy headroom ceiling and trigger blocked gate",
        keywords: "simulate breach 700 cr limit fail stress test",
        Icon: Zap,
        execute: () => onRunAction("simulate_breach"),
      },
      {
        id: "act-inject",
        group: "Actions",
        label: "Inject adversarial conflict",
        subtitle: "Pit an unverified portal value against the RHP listing exchange",
        keywords: "inject adversarial conflict hard block t5",
        Icon: ShieldAlert,
        execute: () => onRunAction("inject_conflict"),
      },
      {
        id: "act-linter",
        group: "Actions",
        label: "Test bare-integer linter bypass",
        subtitle: "Scan 43% / ₹100 Cr / 150x tokens on IC Note & Audit",
        keywords: "test numericlinter bypass bare integer hallucination attack",
        Icon: Terminal,
        execute: () => onRunAction("test_linter"),
      },
      {
        id: "act-verify",
        group: "Actions",
        label: "Verify SHA-256 audit chain",
        subtitle: "Re-hash SQLite ledger from genesis to current head",
        keywords: "verify sha256 audit chain integrity ledger",
        Icon: ShieldCheck,
        execute: () => onRunAction("verify_chain"),
      },
      {
        id: "act-xlsx",
        group: "Actions",
        label: "Download IPO_Working.xlsx",
        subtitle: `${deal.excel_formula_count ?? 0} live formulas across 5 sheets`,
        meta: ".xlsx",
        keywords: "download excel xlsx workbook ipo working",
        Icon: Download,
        execute: () => onRunAction("download_excel"),
      },
      {
        id: "act-docx",
        group: "Actions",
        label: "Download IC_Note.docx",
        subtitle: "10-section committee memo with source citations",
        meta: ".docx",
        keywords: "download word docx ic note memo",
        Icon: Download,
        execute: () => onRunAction("download_word"),
      },
      {
        id: "act-tour",
        group: "Actions",
        label: "Toggle walkthrough",
        subtitle: "Show or hide the 5-step checkpoint bar",
        keywords: "tour walkthrough checkpoints guide",
        Icon: Compass,
        execute: () => onRunAction("toggle_tour"),
      },
    ];

    const deals: PaletteItem[] = [
      {
        id: "deal-tonbo",
        group: "Deals",
        label: "Tonbo Imaging India Limited",
        subtitle: "Mainboard · 43-row anchor book · Q1 FY27 loss stub",
        keywords: "tonbo mainboard rhp ofs imaging",
        Icon: Layers,
        execute: () => onSelectProfile("tonbo_mainboard"),
      },
      {
        id: "deal-sme",
        group: "Deals",
        label: "Precision Aero (SME)",
        subtitle: "Synthetic SME · 5.0% market maker · ₹150 Cr envelope",
        keywords: "precision aero synthetic sme market maker",
        Icon: Layers,
        execute: () => onSelectProfile("synthetic_sme"),
      },
      {
        id: "deal-adv",
        group: "Deals",
        label: "Adversarial fixture",
        subtitle: "Missing critical slot and open T4/T6 variance",
        keywords: "adversarial hard block conflict redacted dispute",
        Icon: ShieldAlert,
        execute: () => onSelectProfile("adversarial_hard_block"),
      },
    ];

    const nav: PaletteItem[] = [
      {
        id: "nav-ingestion",
        group: "Navigate",
        label: "Ingestion & Firewall",
        subtitle: "Dual-firewall blueprint, upload dropzone, and document registry",
        keywords: "tab 1 ingestion upload firewall registry egressguard",
        Icon: UploadCloud,
        execute: () => onJumpTab("ingestion"),
      },
      {
        id: "nav-facts",
        group: "Navigate",
        label: "Evidence X-Ray",
        subtitle: "Extracted slot ledger and archival folio crops",
        keywords: "tab 2 facts cited x-ray crops evidence folio",
        Icon: FileSearch,
        execute: () => onJumpTab("facts"),
      },
      {
        id: "nav-sim",
        group: "Navigate",
        label: "Bid simulator & headroom ruler",
        subtitle: "What-if sliders, calibrated ruler, and sensitivity table",
        keywords: "tab 3 analytics bid simulator headroom ruler sliders",
        Icon: Sliders,
        execute: () => onJumpTab("analytics", "section-simulator"),
      },
      {
        id: "nav-policy",
        group: "Navigate",
        label: "Policy checks & error autopsy",
        subtitle: "Expandable policy ledger, drafting traps, and peers",
        keywords: "tab 3 policy gate checks traps autopsy peer table dag",
        Icon: Scale,
        execute: () => onJumpTab("analytics", "section-policy"),
      },
      {
        id: "nav-conflicts",
        group: "Navigate",
        label: "Conflicts",
        subtitle: "Side-by-side variance resolution and override lineage",
        keywords: "tab 4 conflicts override hard block queue",
        Icon: GitCompare,
        execute: () => onJumpTab("conflicts"),
      },
      {
        id: "nav-ic",
        group: "Navigate",
        label: "IC Note & Audit",
        subtitle: "10-section reader, linter playground, and rubric",
        keywords: "tab 5 deliverables ic note studio docx xlsx linter",
        Icon: Terminal,
        execute: () => onJumpTab("deliverables", "section-ic-studio"),
      },
      {
        id: "nav-bench",
        group: "Navigate",
        label: "Official rubric & benchmark",
        subtitle: "7 PS #2 weights, adversarial proofs, and baseline comparison",
        keywords: "tab 5 benchmark scorecard rubric aureka baseline",
        Icon: ShieldCheck,
        execute: () => onJumpTab("deliverables", "section-benchmark"),
      },
    ];

    const slotItems: PaletteItem[] = Object.values(deal.slots).map((slot) => {
      const cleanId = slot.slot_id.replace(/_(cr|pct|inr|shares|days)$/i, "");
      return {
        id: `slot-${slot.slot_id}`,
        group: "Extracted slots",
        label: slot.field_name,
        subtitle: `${slot.slot_id} · ${
          slot.decimal_value !== null
            ? `${slot.decimal_value} ${slot.unit}`
            : slot.text_value || slot.state
        }${slot.printed_folio !== null ? ` · Folio ${slot.printed_folio}` : ""}`,
        meta: slot.source_tier,
        keywords: `${cleanId} ${slot.slot_id} ${slot.field_name} ${slot.raw_text} ${slot.section} ${slot.source_file} ${slot.state}`,
        priority:
          (slot.is_critical ? 24 : 0) +
          (norm(cleanId) === norm(query) ? 55 : 0),
        Icon: FileSearch,
        execute: () => onInspectSlot(slot.slot_id),
      };
    });

    return [...actions, ...deals, ...nav, ...slotItems];
  }, [deal, onInspectSlot, onJumpTab, onRunAction, onSelectProfile, query]);

  const filtered = useMemo(() => {
    const q = query.trim();
    if (!q) {
      const topSlots = allItems
        .filter((i) => i.group === "Extracted slots")
        .slice(0, 8);
      return [
        ...allItems.filter((i) => i.group !== "Extracted slots"),
        ...topSlots,
      ];
    }
    return allItems
      .map((item) => ({
        item,
        score: fuzzyScore(
          q,
          `${item.keywords} ${item.label} ${item.subtitle} ${item.group}`,
          item.label,
          item.priority ?? 0
        ),
      }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 26)
      .map((x) => x.item);
  }, [allItems, query]);

  const grouped = useMemo(() => {
    const q = query.trim();
    const order = q
      ? Array.from(new Set(filtered.map((i) => i.group)))
      : GROUP_ORDER;
    const ordered: Array<{ group: PaletteItem["group"]; items: PaletteItem[] }> = [];
    for (const g of order) {
      const items = filtered.filter((i) => i.group === g);
      if (items.length > 0) ordered.push({ group: g, items });
    }
    return ordered;
  }, [filtered, query]);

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
    if (el instanceof HTMLElement) el.scrollIntoView({ block: "nearest" });
  }, [safeIndex]);

  let runningIdx = 0;

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[80] flex items-start justify-center pt-[12vh] px-4"
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
          data-command-palette="true"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-xs"
          />

          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-[620px] overflow-hidden rounded-lg border desk-border-strong desk-surface"
            style={{ boxShadow: "var(--vd-shadow-float)" }}
          >
            <div className="flex items-center gap-3 border-b desk-border px-4 py-3.5">
              <Search className="h-4 w-4 ink-muted shrink-0 stroke-[1.5]" />
              <input
                ref={inputRef}
                autoFocus
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                placeholder="Search slots, deals, views, or run an action…"
                className="flex-1 bg-transparent text-sm ink placeholder:text-[var(--vd-ink-muted)] outline-none"
              />
              <kbd className="font-mono text-xs ink-muted">Esc</kbd>
            </div>

            <div
              ref={listRef}
              className="max-h-[420px] overflow-y-auto py-2 divide-y divide-[var(--vd-hairline)]"
            >
              {grouped.length === 0 ? (
                <div className="py-10 text-center text-xs ink-muted">
                  No matches for &ldquo;{query}&rdquo;. Try FY26 PAT, 700 Cr, or Linter.
                </div>
              ) : (
                grouped.map((section) => (
                  <div key={section.group} className="py-1.5">
                    <div className="px-4 py-1 text-xs font-medium ink-muted">
                      {section.group}
                    </div>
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
                            "w-full flex items-center gap-3 px-4 py-2 text-left transition-colors duration-100",
                            isSelected
                              ? "bg-[var(--vd-surface-hover)]"
                              : "hover:bg-[var(--vd-surface-hover)]"
                          )}
                        >
                          <Icon
                            className={cn(
                              "h-4 w-4 shrink-0 stroke-[1.5]",
                              isSelected ? "tone-brass" : "ink-muted"
                            )}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-medium ink truncate">
                                {item.label}
                              </span>
                              {item.meta && (
                                <span className="font-mono text-xs ink-muted shrink-0">
                                  {item.meta}
                                </span>
                              )}
                            </div>
                            <p className="text-xs ink-muted truncate">
                              {item.subtitle}
                            </p>
                          </div>
                          {isSelected && (
                            <ArrowRight className="h-3.5 w-3.5 shrink-0 tone-brass" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            <div className="flex items-center justify-between border-t desk-border px-4 py-2 text-xs ink-muted">
              <div className="flex items-center gap-3">
                <span>
                  <kbd className="font-mono">↑↓</kbd> Navigate
                </span>
                <span>
                  <kbd className="font-mono">Enter</kbd> Run
                </span>
              </div>
              <span className="font-num">
                {Object.keys(deal.slots).length} slots indexed
              </span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
