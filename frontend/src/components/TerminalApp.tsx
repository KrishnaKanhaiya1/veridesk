"use client";

import React, { useCallback, useEffect, useState } from "react";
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
import { DealState, DemoProfile, TabKey, UserRole } from "@/types/veridesk";

export function TerminalApp() {
  const { pushToast } = useToast();

  const [deal, setDeal] = useState<DealState | null>(null);
  const [activeProfile, setActiveProfile] = useState<DemoProfile | "custom">(
    "tonbo_mainboard"
  );
  const [activeRole, setActiveRole] = useState<UserRole>("IC_APPROVER");
  const [activeTab, setActiveTab] = useState<TabKey>("analytics");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [uploadFocused, setUploadFocused] = useState(false);
  const [inspectSlotId, setInspectSlotId] = useState<string | null>(null);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState(0);

  const loadDemoProfile = useCallback(
    async (profile: DemoProfile, role: UserRole) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const nextDeal = await createDemoDeal(profile, role);
        setDeal(nextDeal);
        setActiveProfile(profile);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setErrorMsg(msg);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    createDemoDeal("tonbo_mainboard", "IC_APPROVER")
      .then((nextDeal) => {
        if (!cancelled) {
          setDeal(nextDeal);
          setActiveProfile("tonbo_mainboard");
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : String(err));
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSelectProfile = async (profile: DemoProfile) => {
    setUploadFocused(false);
    await loadDemoProfile(profile, activeRole);
    pushToast({
      tone: "info",
      title: `Switched to ${profile.replace(/_/g, " ")}`,
      description: `Loaded fresh session under role ${activeRole}.`,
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
        title: `RBAC View Switched: ${nextRole}`,
        description: updated.role_context.capital_base.masked
          ? "T4 capital base & raw internal fields masked for this role."
          : "Full IC_APPROVER capital base & attestation unlocked.",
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
      // Checkpoint 1: Open Facts tab and inspect fy26_pat_cr crop drawer
      if (deal.slots.fy26_pat_cr) {
        setInspectSlotId("fy26_pat_cr");
      }
      return;
    }

    if (cp.step === 3 && deal.deal_profile === "MAINBOARD") {
      // Checkpoint 3: Demonstrate live ₹700 Cr policy cap breach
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
          title: "Checkpoint 3: ₹700 Cr Cap Breach Triggered",
          description: "LIM_MAINBOARD_15 flipped to FAIL -> HARD_BLOCK active.",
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
    return <TerminalSkeleton />;
  }

  if (!deal && errorMsg) {
    return (
      <div className="min-h-screen bg-[#F4F6FA] flex items-center justify-center p-6">
        <div className="surface-card max-w-lg w-full rounded-2xl p-6 space-y-4 border-rose-200">
          <div className="flex items-center gap-3 text-[#BE123C]">
            <AlertTriangle className="h-6 w-6 shrink-0" />
            <div>
              <h1 className="text-base font-bold text-slate-900">
                VeriDesk Backend Connection Unavailable
              </h1>
              <p className="text-xs text-slate-500 font-mono">{API_BASE}</p>
            </div>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Could not reach the FastAPI engine ({errorMsg}). Ensure{" "}
            <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">
              uvicorn backend.app.main:app --port 8000
            </code>{" "}
            is running, then retry.
          </p>
          <button
            type="button"
            onClick={() => loadDemoProfile("tonbo_mainboard", activeRole)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0F1429] px-4 py-2 text-xs font-semibold text-white hover:bg-[#312E81]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  if (!deal) return null;

  return (
    <div className="min-h-screen bg-[#F4F6FA] flex flex-col">
      <CommandHeader
        deal={deal}
        activeProfile={activeProfile}
        activeRole={activeRole}
        activeTab={activeTab}
        loading={loading}
        onSelectProfile={handleSelectProfile}
        onOpenUpload={handleOpenUpload}
        onChangeRole={handleChangeRole}
        onSelectTab={setActiveTab}
        onOpenTour={() => {
          setTourOpen((o) => !o);
          if (!tourOpen) {
            setTourStep(0);
          }
        }}
        tourOpen={tourOpen}
      />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 sm:px-6 py-5 space-y-5">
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
