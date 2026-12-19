"use client";

import React, {
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { TerminalSkeleton } from "@/components/common/SkeletonCard";
import { useToast } from "@/components/common/ToastProvider";
import { AmbientCanvas, AuraVariant } from "@/components/layout/AmbientCanvas";
import { BootReveal } from "@/components/layout/BootReveal";
import { CommandHeader } from "@/components/layout/CommandHeader";
import {
  CommandPalette,
  PaletteAction,
} from "@/components/layout/CommandPalette";
import {
  GuidedTourOverlay,
  TourCheckpoint,
} from "@/components/layout/GuidedTourOverlay";
import { AnalyticsPolicyTab } from "@/components/tabs/AnalyticsPolicyTab";
import { CitedFactsTab } from "@/components/tabs/CitedFactsTab";
import { ConflictsOverrideTab } from "@/components/tabs/ConflictsOverrideTab";
import { DeliverablesAuditTab } from "@/components/tabs/DeliverablesAuditTab";
import { IngestionTab } from "@/components/tabs/IngestionTab";
import {
  API_BASE,
  createDemoDeal,
  exportArtifactUrl,
  fetchDealState,
  injectConflict,
  simulateBid,
} from "@/lib/api";
import { cn, deriveLiveExposure } from "@/lib/utils";
import { DealState, DemoProfile, TabKey, UserRole } from "@/types/veridesk";

const VALID_PRESETS: DemoProfile[] = [
  "tonbo_mainboard",
  "synthetic_sme",
  "adversarial_hard_block",
];

function getInitialPreset(): DemoProfile {
  if (typeof window === "undefined") return "tonbo_mainboard";
  const params = new URLSearchParams(window.location.search);
  const urlPreset = params.get("preset") as DemoProfile | null;
  if (urlPreset && VALID_PRESETS.includes(urlPreset)) return urlPreset;
  const stored = window.sessionStorage.getItem(
    "veridesk_active_preset"
  ) as DemoProfile | null;
  if (stored && VALID_PRESETS.includes(stored)) return stored;
  return "tonbo_mainboard";
}

function persistPreset(profile: DemoProfile) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem("veridesk_active_preset", profile);
  const url = new URL(window.location.href);
  url.searchParams.set("preset", profile);
  window.history.replaceState({}, "", url.toString());
}

const THEME_EVENT = "veridesk-theme-change";

function subscribeTheme(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(THEME_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(THEME_EVENT, onChange);
  };
}

function getThemeSnapshot(): "obsidian" | "light" {
  return window.localStorage.getItem("veridesk_theme") === "light"
    ? "light"
    : "obsidian";
}

function getThemeServerSnapshot(): "obsidian" | "light" {
  return "obsidian";
}

export function TerminalApp() {
  const { pushToast } = useToast();

  const [deal, setDeal] = useState<DealState | null>(null);
  const [activeProfile, setActiveProfile] = useState<DemoProfile | "custom">(
    "tonbo_mainboard"
  );
  const [activeRole, setActiveRole] = useState<UserRole>("IC_APPROVER");
  const [activeTab, setActiveTab] = useState<TabKey>("analytics");
  const theme = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getThemeServerSnapshot
  );
  const [loading, setLoading] = useState(true);
  const [wakingSlow, setWakingSlow] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [uploadFocused, setUploadFocused] = useState(false);
  const [inspectSlotId, setInspectSlotId] = useState<string | null>(null);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState(0);
  const [paletteOpen, setPaletteOpen] = useState(false);

  // Sync HTML theme class
  useEffect(() => {
    document.documentElement.classList.toggle("theme-light", theme === "light");
  }, [theme]);

  // Global Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleToggleTheme = () => {
    const next = theme === "obsidian" ? "light" : "obsidian";
    window.localStorage.setItem("veridesk_theme", next);
    document.documentElement.classList.toggle("theme-light", next === "light");
    window.dispatchEvent(new Event(THEME_EVENT));
  };

  const loadDemoProfile = useCallback(
    async (profile: DemoProfile, role: UserRole) => {
      setLoading(true);
      setErrorMsg(null);
      setWakingSlow(false);
      const wakeTimer = window.setTimeout(() => setWakingSlow(true), 2000);
      try {
        const nextDeal = await createDemoDeal(profile, role);
        setDeal(nextDeal);
        setActiveProfile(profile);
        persistPreset(profile);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setErrorMsg(msg);
      } finally {
        window.clearTimeout(wakeTimer);
        setWakingSlow(false);
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    const startPreset = getInitialPreset();
    const wakeTimer = window.setTimeout(() => {
      if (!cancelled) setWakingSlow(true);
    }, 2000);

    createDemoDeal(startPreset, "IC_APPROVER")
      .then((nextDeal) => {
        if (!cancelled) {
          setDeal(nextDeal);
          setActiveProfile(startPreset);
          persistPreset(startPreset);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : String(err));
          setLoading(false);
        }
      })
      .finally(() => {
        window.clearTimeout(wakeTimer);
        if (!cancelled) setWakingSlow(false);
      });

    return () => {
      cancelled = true;
      window.clearTimeout(wakeTimer);
    };
  }, []);

  const handleSelectProfile = useCallback(
    async (profile: DemoProfile) => {
      setUploadFocused(false);
      setInspectSlotId(null);
      await loadDemoProfile(profile, activeRole);
      pushToast({
        tone:
          profile === "adversarial_hard_block"
            ? "warning"
            : profile === "synthetic_sme"
              ? "success"
              : "info",
        title:
          profile === "tonbo_mainboard"
            ? "Tonbo Mainboard Loaded"
            : profile === "synthetic_sme"
              ? "Precision Aero (Synthetic SME) Loaded"
              : "Adversarial HARD_BLOCK Fixture Loaded",
        description: `Active RBAC view: ${activeRole}`,
      });
    },
    [activeRole, loadDemoProfile, pushToast]
  );

  const handleOpenUpload = useCallback(() => {
    setActiveTab("ingestion");
    setUploadFocused(true);
    window.setTimeout(() => setUploadFocused(false), 2600);
  }, []);

  const handleChangeRole = async (nextRole: UserRole) => {
    setActiveRole(nextRole);
    if (!deal) return;
    setLoading(true);
    try {
      const updated = await fetchDealState(deal.deal_id, nextRole);
      setDeal(updated);
      pushToast({
        tone: updated.role_context.capital_base.masked ? "warning" : "info",
        title: `RBAC Switched: ${nextRole}`,
        description: updated.role_context.capital_base.masked
          ? "T4 capital base & internal bank inputs masked."
          : "Full IC Approver capital base & attestation unlocked.",
      });
    } catch (err) {
      pushToast({
        tone: "error",
        title: "Role switch failed",
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDealUpdatedFromCustomIngest = (nextDeal: DealState) => {
    setDeal(nextDeal);
    setActiveProfile("custom");
    setActiveTab("facts");
  };

  const handleJumpTab = useCallback((tab: TabKey, sectionId?: string) => {
    setActiveTab(tab);
    if (sectionId) {
      window.setTimeout(() => {
        const el = document.getElementById(sectionId);
        el?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 240);
    }
  }, []);

  const handleInspectSlot = useCallback((slotId: string) => {
    setInspectSlotId(slotId);
    setActiveTab("facts");
  }, []);

  const triggerDownloadFromPalette = useCallback(
    async (artifact: "excel" | "word", fallbackName: string) => {
      if (!deal) return;
      try {
        const res = await fetch(exportArtifactUrl(deal.deal_id, artifact));
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        const cd = res.headers.get("content-disposition");
        const match = cd?.match(/filename="?([^"]+)"?/i);
        const filename = match?.[1] || fallbackName;
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        const refreshed = await fetchDealState(deal.deal_id, activeRole);
        setDeal(refreshed);
        pushToast({
          tone: "success",
          title: `Downloaded ${filename}`,
          description: "Immutable EXPORT event appended to SHA-256 chain.",
          hash: refreshed.audit_summary.chain_head_hash,
        });
      } catch (err) {
        pushToast({
          tone: "error",
          title: "Download failed",
          description: err instanceof Error ? err.message : String(err),
        });
      }
    },
    [activeRole, deal, pushToast]
  );

  const handlePaletteAction = useCallback(
    async (action: PaletteAction) => {
      if (!deal) return;
      if (action === "open_upload") {
        handleOpenUpload();
        return;
      }
      if (action === "toggle_tour") {
        setTourOpen((o) => !o);
        return;
      }
      if (action === "download_excel") {
        await triggerDownloadFromPalette(
          "excel",
          `${deal.deal_id}_v${deal.calc_version}_working.xlsx`
        );
        return;
      }
      if (action === "download_word") {
        await triggerDownloadFromPalette(
          "word",
          `${deal.deal_id}_v${deal.calc_version}_ic_note.docx`
        );
        return;
      }
      if (action === "simulate_breach") {
        setActiveTab("analytics");
        if (!deal.role_context.permissions.can_simulate_bid) {
          pushToast({
            tone: "warning",
            title: "Read-only role",
            description: `${activeRole} cannot run live simulations.`,
          });
          return;
        }
        try {
          setLoading(true);
          const snap = deriveLiveExposure(deal);
          const targetBid =
            deal.deal_profile === "SME"
              ? Math.ceil(snap.maxSafeBidCr + 20).toFixed(2)
              : "700.00";
          const breached = await simulateBid(
            deal.deal_id,
            { proposed_bid_cr: targetBid },
            activeRole
          );
          setDeal(breached);
          pushToast({
            tone: "error",
            title: `₹${targetBid} Cr Stress Breach Active`,
            description: "Exposure cap flipped to FAIL -> HARD_BLOCK engaged.",
            hash: breached.audit_summary.chain_head_hash,
          });
          window.setTimeout(() => {
            document
              .getElementById("section-simulator")
              ?.scrollIntoView({ behavior: "smooth", block: "center" });
          }, 260);
        } catch (err) {
          pushToast({
            tone: "error",
            title: "Breach simulation failed",
            description: err instanceof Error ? err.message : String(err),
          });
        } finally {
          setLoading(false);
        }
        return;
      }
      if (action === "inject_conflict") {
        setActiveTab("conflicts");
        if (!deal.role_context.permissions.can_inject_conflict) {
          pushToast({
            tone: "warning",
            title: "Read-only role",
            description: `${activeRole} cannot inject adversarial conflicts.`,
          });
          return;
        }
        try {
          setLoading(true);
          const next = await injectConflict(
            deal.deal_id,
            {
              slot_id: "listing_exchange",
              competing_source: "Unverified Portal Snapshot (T5)",
              competing_value: "BSE Only (Disputed)",
              reason:
                "Live adversarial conflict injection: T5 portal disputes dual BSE/NSE listing.",
            },
            activeRole
          );
          setDeal(next);
          pushToast({
            tone: "error",
            title: "HARD_BLOCK Triggered",
            description: `Calc v${next.calc_version}: Section 10 Recommendation suppressed.`,
            hash: next.audit_summary.chain_head_hash,
          });
        } catch (err) {
          pushToast({
            tone: "error",
            title: "Conflict injection failed",
            description: err instanceof Error ? err.message : String(err),
          });
        } finally {
          setLoading(false);
        }
        return;
      }
      if (action === "test_linter") {
        setActiveTab("deliverables");
        window.setTimeout(() => {
          const btn = document.querySelector<HTMLButtonElement>(
            '[data-linter-chip="bare-int"]'
          );
          btn?.scrollIntoView({ behavior: "smooth", block: "center" });
          btn?.click();
        }, 280);
        return;
      }
      if (action === "verify_chain") {
        setActiveTab("deliverables");
        window.setTimeout(() => {
          const btn = document.querySelector<HTMLButtonElement>(
            '[data-verify-chain-btn="true"]'
          );
          btn?.scrollIntoView({ behavior: "smooth", block: "center" });
          btn?.click();
        }, 280);
      }
    },
    [activeRole, deal, handleOpenUpload, pushToast, triggerDownloadFromPalette]
  );

  const handleExecuteCheckpoint = async (cp: TourCheckpoint) => {
    setActiveTab(cp.tab);
    if (!deal) return;

    if (cp.step === 1) {
      if (deal.slots.fy26_pat_cr) {
        setInspectSlotId("fy26_pat_cr");
      } else if (deal.slots.q1_fy27_pat_cr) {
        setInspectSlotId("q1_fy27_pat_cr");
      }
      return;
    }

    if (cp.step === 3 && deal.deal_profile === "MAINBOARD") {
      try {
        setLoading(true);
        const breached = await simulateBid(
          deal.deal_id,
          { proposed_bid_cr: "700.00" },
          activeRole
        );
        setDeal(breached);
        pushToast({
          tone: "error",
          title: "Checkpoint 3: ₹700 Cr Breach Active",
          description: "LIM_MAINBOARD_15 flipped to FAIL -> HARD_BLOCK engaged.",
          hash: breached.audit_summary.chain_head_hash,
        });
      } catch (err) {
        pushToast({
          tone: "warning",
          title: "Simulation note",
          description: err instanceof Error ? err.message : String(err),
        });
      } finally {
        setLoading(false);
      }
    }
  };

  if (!deal && loading) {
    return (
      <>
        <BootReveal />
        <TerminalSkeleton wakingSlow={wakingSlow} />
      </>
    );
  }

  if (!deal && errorMsg) {
    return (
      <div className="obsidian-shell flex items-center justify-center p-6">
        <AmbientCanvas variant="blocked" theme={theme} />
        <div className="relative z-10 surface-card max-w-lg w-full rounded-2xl p-6 space-y-4 border-[var(--vd-rose-border)]">
          <div className="flex items-center gap-3 vd-rose">
            <AlertTriangle className="h-6 w-6 shrink-0" />
            <div>
              <h1 className="text-base font-bold vd-text">
                VeriDesk Backend Connection Unavailable
              </h1>
              <p className="text-xs vd-muted font-mono">{API_BASE}</p>
            </div>
          </div>
          <p className="text-xs vd-text-2 leading-relaxed">
            Could not reach the FastAPI deterministic engine ({errorMsg}). Ensure{" "}
            <code className="font-mono surface-sub px-1.5 py-0.5 rounded text-xs">
              uvicorn backend.app.main:app --port 8000
            </code>{" "}
            is running (or wait 30s if the cloud container is waking), then retry.
          </p>
          <button
            type="button"
            onClick={() => loadDemoProfile(getInitialPreset(), activeRole)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  if (!deal) return null;

  const auraVariant: AuraVariant = deal.hard_block
    ? "blocked"
    : deal.deal_profile === "SME"
      ? "sme"
      : "mainboard";

  return (
    <div
      className="obsidian-shell flex flex-col"
      data-aura={`aura-${auraVariant}`}
      data-theme={theme}
    >
      <BootReveal />
      <AmbientCanvas variant={auraVariant} theme={theme} />

      <div className="relative z-10 flex min-h-screen flex-col">
        <CommandHeader
          deal={deal}
          activeProfile={activeProfile}
          activeRole={activeRole}
          activeTab={activeTab}
          theme={theme}
          loading={loading}
          onSelectProfile={handleSelectProfile}
          onOpenUpload={handleOpenUpload}
          onChangeRole={handleChangeRole}
          onSelectTab={setActiveTab}
          onToggleTheme={handleToggleTheme}
          onOpenPalette={() => setPaletteOpen(true)}
          onOpenTour={() => {
            setTourOpen((o) => !o);
            if (!tourOpen) setTourStep(0);
          }}
          tourOpen={tourOpen}
        />

        <main
          className={cn(
            "mx-auto w-full max-w-[1380px] flex-1 px-4 sm:px-6 pt-3.5 transition-all",
            tourOpen ? "pb-20" : "pb-10"
          )}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={`${deal.deal_id}-${activeTab}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeTab === "ingestion" && (
                <IngestionTab
                  deal={deal}
                  role={activeRole}
                  uploadFocused={uploadFocused}
                  onDealUpdated={handleDealUpdatedFromCustomIngest}
                />
              )}

              {activeTab === "facts" && (
                <CitedFactsTab
                  deal={deal}
                  externalInspectSlotId={inspectSlotId}
                  onClearExternalInspect={() => setInspectSlotId(null)}
                />
              )}

              {activeTab === "analytics" && (
                <AnalyticsPolicyTab
                  deal={deal}
                  role={activeRole}
                  theme={theme}
                  onDealUpdated={setDeal}
                />
              )}

              {activeTab === "conflicts" && (
                <ConflictsOverrideTab
                  deal={deal}
                  role={activeRole}
                  onDealUpdated={setDeal}
                />
              )}

              {activeTab === "deliverables" && (
                <DeliverablesAuditTab
                  deal={deal}
                  role={activeRole}
                  onDealUpdated={setDeal}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        deal={deal}
        onClose={() => setPaletteOpen(false)}
        onSelectProfile={handleSelectProfile}
        onJumpTab={handleJumpTab}
        onInspectSlot={handleInspectSlot}
        onRunAction={handlePaletteAction}
      />

      <GuidedTourOverlay
        open={tourOpen}
        stepIndex={tourStep}
        onStepChange={setTourStep}
        onClose={() => setTourOpen(false)}
        onExecuteCheckpoint={handleExecuteCheckpoint}
      />
    </div>
  );
}
