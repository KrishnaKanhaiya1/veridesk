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
import { CommandHeader } from "@/components/layout/CommandHeader";
import {
  GuidedTourOverlay,
  TourCheckpoint,
} from "@/components/layout/GuidedTourOverlay";
import { PipelineStepper } from "@/components/layout/PipelineStepper";
import { AnalyticsPolicyTab } from "@/components/tabs/AnalyticsPolicyTab";
import { CitedFactsTab } from "@/components/tabs/CitedFactsTab";
import { ConflictsOverrideTab } from "@/components/tabs/ConflictsOverrideTab";
import { DeliverablesAuditTab } from "@/components/tabs/DeliverablesAuditTab";
import { IngestionTab } from "@/components/tabs/IngestionTab";
import {
  API_BASE,
  createDemoDeal,
  fetchDealState,
  simulateBid,
} from "@/lib/api";
import { cn } from "@/lib/utils";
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

  // Sync HTML theme class without setState in effect
  useEffect(() => {
    document.documentElement.classList.toggle("theme-light", theme === "light");
  }, [theme]);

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

  const handleSelectProfile = async (profile: DemoProfile) => {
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
  };

  const handleOpenUpload = () => {
    setActiveTab("ingestion");
    setUploadFocused(true);
    window.setTimeout(() => setUploadFocused(false), 2600);
  };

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

  const handleExecuteCheckpoint = async (cp: TourCheckpoint) => {
    setActiveTab(cp.tab);
    if (!deal) return;

    if (cp.step === 1) {
      if (deal.slots.fy26_pat_cr) {
        setInspectSlotId("fy26_pat_cr");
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
    return <TerminalSkeleton wakingSlow={wakingSlow} />;
  }

  if (!deal && errorMsg) {
    return (
      <div className="obsidian-shell flex items-center justify-center p-6">
        <div className="aura-backdrop aura-blocked" />
        <div className="relative z-10 surface-card max-w-lg w-full rounded-2xl p-6 space-y-4 border-rose-500/35">
          <div className="flex items-center gap-3 text-rose-400">
            <AlertTriangle className="h-6 w-6 shrink-0" />
            <div>
              <h1 className="text-base font-bold vd-text">
                VeriDesk Backend Connection Unavailable
              </h1>
              <p className="text-[11px] vd-muted font-mono">{API_BASE}</p>
            </div>
          </div>
          <p className="text-xs vd-text-2 leading-relaxed">
            Could not reach the FastAPI deterministic engine ({errorMsg}). Ensure{" "}
            <code className="font-mono surface-sub px-1.5 py-0.5 rounded text-[11px]">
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

  const auraClass = deal.hard_block
    ? "aura-blocked"
    : deal.deal_profile === "SME"
      ? "aura-sme"
      : "aura-mainboard";

  return (
    <div
      className="obsidian-shell flex flex-col"
      data-aura={auraClass}
      data-theme={theme}
    >
      <div className={cn("aura-backdrop", auraClass)} aria-hidden="true" />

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
          onOpenTour={() => {
            setTourOpen((o) => !o);
            if (!tourOpen) setTourStep(0);
          }}
          tourOpen={tourOpen}
        />

        <main
          className={cn(
            "mx-auto w-full max-w-[1440px] flex-1 px-4 sm:px-6 py-4 space-y-4 transition-all",
            tourOpen ? "pb-24" : "pb-10"
          )}
        >
          <PipelineStepper
            deal={deal}
            activeTab={activeTab}
            onJumpTab={setActiveTab}
          />

          <AnimatePresence mode="wait">
            <motion.div
              key={`${deal.deal_id}-${activeTab}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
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
