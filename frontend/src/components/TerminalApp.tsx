"use client";

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { TerminalSkeleton } from "@/components/common/SkeletonCard";
import { useToast } from "@/components/common/ToastProvider";
import { AmbientCanvas, AuraVariant } from "@/components/layout/AmbientCanvas";
import { CommandHeader } from "@/components/layout/CommandHeader";
import {
  CommandPalette,
  PaletteAction,
} from "@/components/layout/CommandPalette";
import {
  GuidedTourOverlay,
  JUDGE_CHECKPOINTS,
  TourCheckpoint,
} from "@/components/layout/GuidedTourOverlay";
import { IntroSequence } from "@/components/motion/IntroSequence";
import { LivingStageCanvas } from "@/components/motion/LivingStageCanvas";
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

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];
const DEMO_ACT_DURATION_MS = 8000;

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
  return "tonbo_mainboard";
}

function deriveActiveProfile(deal: DealState | null): DemoProfile | "custom" {
  if (!deal) return "tonbo_mainboard";
  const id = deal.deal_id.toUpperCase();
  if (id.startsWith("ADVERSARIAL_HARD_BLOCK")) return "adversarial_hard_block";
  if (id.startsWith("SYNTHETIC_SME")) return "synthetic_sme";
  if (id.startsWith("CUSTOM")) return "custom";
  if (id.startsWith("TONBO_MAINBOARD")) return "tonbo_mainboard";
  if (deal.deal_profile === "SME") return "synthetic_sme";
  return "tonbo_mainboard";
}

function persistPreset(profile: DemoProfile) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (profile === "tonbo_mainboard") {
    url.searchParams.delete("preset");
  } else {
    url.searchParams.set("preset", profile);
  }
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
  const prefersReduced = useReducedMotion();
  const { pushToast } = useToast();

  const [deal, setDeal] = useState<DealState | null>(null);
  const activeProfile = deriveActiveProfile(deal);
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
  const [introReplayCount, setIntroReplayCount] = useState(0);

  // Director Demo Mode & live breach preview states
  const [demoPlaying, setDemoPlaying] = useState(false);
  const [demoProgress, setDemoProgress] = useState(0);
  const [egressTriggerCount, setEgressTriggerCount] = useState(0);
  const [demoBidPreview, setDemoBidPreview] = useState<number | null>(null);
  const [livePreviewBreach, setLivePreviewBreach] = useState(false);
  const demoTimersRef = useRef<number[]>([]);

  const clearDemoSubTimers = useCallback(() => {
    for (const id of demoTimersRef.current) {
      window.clearTimeout(id);
    }
    demoTimersRef.current = [];
  }, []);

  const stopDemo = useCallback(() => {
    clearDemoSubTimers();
    setDemoPlaying(false);
    setDemoProgress(0);
    setDemoBidPreview(null);
  }, [clearDemoSubTimers]);

  useEffect(() => {
    document.documentElement.classList.toggle("theme-light", theme === "light");
  }, [theme]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (e.key === "Escape" && demoPlaying) {
        stopDemo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [demoPlaying, stopDemo]);

  // Pause Auto-play immediately if the user clicks anywhere outside the dock
  useEffect(() => {
    if (!demoPlaying) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!e.isTrusted) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-tour-dock="true"]')) return;
      stopDemo();
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    return () => window.removeEventListener("pointerdown", onPointerDown, true);
  }, [demoPlaying, stopDemo]);

  const handleToggleTheme = () => {
    const next = theme === "obsidian" ? "light" : "obsidian";
    window.localStorage.setItem("veridesk_theme", next);
    document.documentElement.classList.toggle("theme-light", next === "light");
    window.dispatchEvent(new Event(THEME_EVENT));
  };

  const loadDemoProfile = useCallback(
    async (profile: DemoProfile, role: UserRole) => {
      stopDemo();
      setLoading(true);
      setErrorMsg(null);
      setWakingSlow(false);
      const wakeTimer = window.setTimeout(() => setWakingSlow(true), 2000);
      try {
        const nextDeal = await createDemoDeal(profile, role);
        setDeal(nextDeal);
        setLivePreviewBreach(false);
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
    [stopDemo]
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
            ? "Tonbo loaded"
            : profile === "synthetic_sme"
              ? "Precision Aero (SME) loaded"
              : "Adversarial fixture loaded",
        description: `Viewing as ${activeRole.replace(/_/g, " ").toLowerCase()}`,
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
        title: `Role switched to ${nextRole.replace(/_/g, " ").toLowerCase()}`,
        description: updated.role_context.capital_base.masked
          ? "Internal capital base is masked."
          : "Full capital base and sign-off enabled.",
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
    setActiveTab("facts");
  };

  const handleJumpTab = useCallback((tab: TabKey, sectionId?: string) => {
    setActiveTab(tab);
    if (sectionId) {
      window.setTimeout(() => {
        const el = document.getElementById(sectionId);
        el?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 280);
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
          description: "Export event recorded in audit chain.",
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
            description: "Switch to IC or Analyst to run simulations.",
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
            title: `Simulation committed (₹${targetBid} Cr)`,
            description: "Exposure ceiling exceeded; recommendation blocked.",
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
            title: "Simulation failed",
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
            description: "Switch to IC or Analyst to inject conflicts.",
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
                "Adversarial conflict test: T5 portal disputes dual BSE/NSE listing.",
            },
            activeRole
          );
          setDeal(next);
          pushToast({
            tone: "error",
            title: "Conflict injected",
            description: "Section 10 recommendation blocked until resolved.",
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
        }, 320);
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
        }, 320);
      }
    },
    [activeRole, deal, handleOpenUpload, pushToast, triggerDownloadFromPalette]
  );

  // Executes choreography for each Act (used by both manual click and Auto-play Director Mode)
  const handleExecuteCheckpoint = useCallback(
    (cp: TourCheckpoint) => {
      clearDemoSubTimers();
      setDemoBidPreview(null);
      setActiveTab(cp.tab);
      if (!deal) return;

      if (cp.step === 1) {
        const t = window.setTimeout(() => {
          setEgressTriggerCount((n) => n + 1);
        }, 900);
        demoTimersRef.current.push(t);
        return;
      }

      if (cp.step === 2) {
        if (deal.slots.fy26_pat_cr) {
          setInspectSlotId("fy26_pat_cr");
        }
        if (deal.slots.q1_fy27_pat_cr) {
          const t = window.setTimeout(() => {
            setInspectSlotId("q1_fy27_pat_cr");
          }, 3400);
          demoTimersRef.current.push(t);
        }
        return;
      }

      if (cp.step === 3) {
        const isSme = deal.deal_profile === "SME";
        const baseSnap = deriveLiveExposure(deal);
        const breachBid = isSme ? Math.ceil(baseSnap.maxSafeBidCr + 20) : 700;
        const safeBid = isSme ? 15 : 595;

        const tScroll = window.setTimeout(() => {
          document
            .getElementById("section-simulator")
            ?.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 350);
        const tBreach = window.setTimeout(() => {
          setDemoBidPreview(breachBid);
        }, 1250);
        const tReturn = window.setTimeout(() => {
          setDemoBidPreview(safeBid);
        }, 4800);
        const tClear = window.setTimeout(() => {
          setDemoBidPreview(null);
        }, 7200);
        demoTimersRef.current.push(tScroll, tBreach, tReturn, tClear);
        return;
      }

      if (cp.step === 5) {
        const tLint = window.setTimeout(() => {
          const lintBtn = document.querySelector<HTMLButtonElement>(
            '[data-linter-chip="bare-int"]'
          );
          lintBtn?.scrollIntoView({ behavior: "smooth", block: "center" });
          lintBtn?.click();
        }, 950);
        const tVerify = window.setTimeout(() => {
          const verifyBtn = document.querySelector<HTMLButtonElement>(
            '[data-verify-chain-btn="true"]'
          );
          verifyBtn?.click();
        }, 3600);
        demoTimersRef.current.push(tLint, tVerify);
      }
    },
    [clearDemoSubTimers, deal]
  );

  // Advance Acts automatically while Director Demo Mode is active
  useEffect(() => {
    if (!demoPlaying) return;

    const cp = JUDGE_CHECKPOINTS[tourStep] || JUDGE_CHECKPOINTS[0];
    const execTimer = window.setTimeout(() => {
      handleExecuteCheckpoint(cp);
    }, 0);

    const startTs = performance.now();
    const interval = window.setInterval(() => {
      const elapsed = performance.now() - startTs;
      setDemoProgress(Math.min(1, elapsed / DEMO_ACT_DURATION_MS));
    }, 100);

    const advanceTimer = window.setTimeout(() => {
      if (tourStep < JUDGE_CHECKPOINTS.length - 1) {
        setDemoProgress(0);
        setTourStep((prev) => prev + 1);
      } else {
        stopDemo();
      }
    }, DEMO_ACT_DURATION_MS);

    return () => {
      window.clearTimeout(execTimer);
      window.clearInterval(interval);
      window.clearTimeout(advanceTimer);
      clearDemoSubTimers();
    };
  }, [demoPlaying, tourStep, handleExecuteCheckpoint, stopDemo, clearDemoSubTimers]);

  const handleToggleDemo = useCallback(() => {
    if (demoPlaying) {
      stopDemo();
      return;
    }
    setTourOpen(true);
    setDemoProgress(0);
    setTourStep(0);
    setDemoPlaying(true);
  }, [demoPlaying, stopDemo]);

  const auraVariant: AuraVariant = !deal
    ? errorMsg
      ? "blocked"
      : "mainboard"
    : deal.hard_block || (activeTab === "analytics" && livePreviewBreach)
      ? "blocked"
      : deal.deal_profile === "SME"
        ? "sme"
        : "mainboard";

  return (
    <div
      className="min-h-screen bg-transparent text-[var(--vd-ink)] flex flex-col"
      data-aura={`aura-${auraVariant}`}
      data-theme={theme}
    >
      {/* Persistent Intro Curtain & 60fps Living Canvas (never unmount across loading -> ready) */}
      <IntroSequence replayCount={introReplayCount} />
      <AmbientCanvas variant={auraVariant} theme={theme} />
      <LivingStageCanvas variant={auraVariant} theme={theme} />

      {!deal && loading ? (
        <TerminalSkeleton wakingSlow={wakingSlow} />
      ) : !deal && errorMsg ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="relative z-10 max-w-lg w-full border-t-2 border-t-[var(--vd-vermilion)] desk-surface p-6 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 tone-vermilion shrink-0 mt-0.5 stroke-[1.5]" />
              <div>
                <h1 className="text-base font-semibold ink">
                  Backend connection unavailable
                </h1>
                <p className="text-xs ink-muted font-mono mt-0.5">{API_BASE}</p>
              </div>
            </div>
            <p className="text-xs ink-2 leading-relaxed">
              Could not reach the FastAPI engine ({errorMsg}). Start the API server on port 8000 (or wait 30s if the hosted container is waking), then retry.
            </p>
            <button
              type="button"
              onClick={() => loadDemoProfile(getInitialPreset(), activeRole)}
              className="btn-primary inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-medium"
            >
              <RefreshCw className="h-3.5 w-3.5 stroke-[1.5]" />
              Retry connection
            </button>
          </div>
        </div>
      ) : deal ? (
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
            onSelectTab={(tab) => {
              if (demoPlaying) stopDemo();
              setActiveTab(tab);
            }}
            onToggleTheme={handleToggleTheme}
            onOpenPalette={() => setPaletteOpen(true)}
            onOpenTour={() => {
              if (tourOpen) {
                stopDemo();
                setTourOpen(false);
              } else {
                setTourStep(0);
                setTourOpen(true);
              }
            }}
            onReplayIntro={() => setIntroReplayCount((n) => n + 1)}
            tourOpen={tourOpen}
          />

          <main
            className={cn(
              "mx-auto w-full max-w-[1360px] flex-1 px-4 sm:px-6 pt-6",
              tourOpen ? "pb-20" : "pb-12"
            )}
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={`${deal.deal_id}-${activeTab}`}
                initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
                transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
              >
                {activeTab === "ingestion" && (
                  <IngestionTab
                    deal={deal}
                    role={activeRole}
                    uploadFocused={uploadFocused}
                    egressTriggerCount={egressTriggerCount}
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
                    demoBidPreview={demoBidPreview}
                    onLiveBreachChange={setLivePreviewBreach}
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
            demoPlaying={demoPlaying}
            demoProgress={demoProgress}
            onToggleDemo={handleToggleDemo}
            onStepChange={(idx) => {
              setDemoProgress(0);
              setTourStep(idx);
            }}
            onClose={() => {
              stopDemo();
              setTourOpen(false);
            }}
            onExecuteCheckpoint={handleExecuteCheckpoint}
          />
        </div>
      ) : null}
    </div>
  );
}
