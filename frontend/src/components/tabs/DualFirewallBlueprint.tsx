"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { SpotlightSurface } from "@/components/motion/SpotlightSurface";

interface DualFirewallBlueprintProps {
  publicCount: number;
  restrictedCount: number;
  tocOffset: number | null;
  profileLabel: string;
  /** Increment to trigger egress interception externally (e.g. Director Demo Mode). */
  externalTriggerCount?: number;
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];
const PUBLIC_PIPELINE_PATH =
  "M 162 122 L 180 122 L 312 122 L 330 122 L 380 122 L 380 222 L 741 222 L 741 156";
const LOCAL_VPC_LOOP_PATH =
  "M 662 122 L 678 122 L 804 122 L 820 122";

/**
 * Architectural hairline SVG schematic of VeriDesk's Dual-Firewall boundary.
 * Features continuous SVG <animateMotion> packet physics, rotating Guard reticle,
 * and interactive Vermilion shockwave interception proof.
 */
export function DualFirewallBlueprint({
  publicCount,
  restrictedCount,
  tocOffset,
  profileLabel,
  externalTriggerCount = 0,
}: DualFirewallBlueprintProps) {
  const prefersReduced = useReducedMotion();
  const [simState, setSimState] = useState<"idle" | "firing" | "blocked">("idle");
  const [runId, setRunId] = useState(0);
  const [blockedProbes, setBlockedProbes] = useState(0);
  const impactTimerRef = useRef<number>(0);

  const triggerEgressSimulation = useCallback(() => {
    if (impactTimerRef.current) {
      window.clearTimeout(impactTimerRef.current);
    }
    setRunId((n) => n + 1);
    setSimState("firing");
    impactTimerRef.current = window.setTimeout(
      () => {
        setSimState("blocked");
        setBlockedProbes((c) => c + 1);
      },
      prefersReduced ? 40 : 620
    );
  }, [prefersReduced]);

  useEffect(() => {
    return () => {
      if (impactTimerRef.current) {
        window.clearTimeout(impactTimerRef.current);
      }
    };
  }, []);

  const lastExternalRef = useRef(externalTriggerCount);
  useEffect(() => {
    if (externalTriggerCount > lastExternalRef.current) {
      lastExternalRef.current = externalTriggerCount;
      const t = window.setTimeout(() => triggerEgressSimulation(), 0);
      return () => window.clearTimeout(t);
    }
  }, [externalTriggerCount, triggerEgressSimulation]);

  return (
    <div className="border-b desk-border pb-8 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-base font-medium ink">
            Dual-firewall privacy blueprint
          </h2>
          <p className="mt-1 text-xs ink-2 max-w-[62ch]">
            Public filings route through the extraction adapter and citation linter. Internal bank decks, 28-digit math, and the SQLite audit chain remain strictly local.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {blockedProbes > 0 && (
            <span
              data-blocked-probes={blockedProbes}
              className="font-mono text-xs tone-vermilion whitespace-nowrap"
            >
              Blocked probes: {blockedProbes}
            </span>
          )}
          <button
            type="button"
            data-simulate-egress-btn="true"
            onClick={triggerEgressSimulation}
            className="btn-ghost rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap"
          >
            Simulate restricted egress
          </button>
        </div>
      </div>

      {/* Architectural Vector Schematic */}
      <SpotlightSurface className="desk-sunk rounded-md border desk-border overflow-hidden">
        <div className="p-4 sm:p-6 overflow-x-auto">
          <svg
            viewBox="0 0 960 264"
            className="w-full min-w-[680px] h-auto block"
            role="img"
            aria-label="Dual-firewall architecture showing public AI extraction separated from local VPC DecimalDAG and SQLite WAL by EgressGuard"
          >
            <defs>
              <linearGradient id="vdPublicTrail" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="var(--vd-brass)" stopOpacity="0" />
                <stop offset="100%" stopColor="var(--vd-brass)" stopOpacity="0.95" />
              </linearGradient>
              <linearGradient id="vdLocalTrail" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="var(--vd-sage)" stopOpacity="0" />
                <stop offset="100%" stopColor="var(--vd-sage)" stopOpacity="0.95" />
              </linearGradient>
              <radialGradient id="vdShockGrad">
                <stop offset="0%" stopColor="#D94B57" stopOpacity="0.28" />
                <stop offset="70%" stopColor="#D94B57" stopOpacity="0.1" />
                <stop offset="100%" stopColor="#D94B57" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Zone backgrounds */}
            <rect
              x="16"
              y="36"
              width="422"
              height="164"
              rx="6"
              fill="var(--vd-surface)"
              stroke="var(--vd-hairline)"
              strokeWidth="1"
            />
            <rect
              x="522"
              y="36"
              width="422"
              height="164"
              rx="6"
              fill="var(--vd-surface)"
              stroke="var(--vd-hairline)"
              strokeWidth="1"
            />

            {/* Zone Labels */}
            <circle cx="34" cy="58" r="3.5" fill="var(--vd-sage)" />
            <text
              x="46"
              y="62"
              fill="var(--vd-ink)"
              fontSize="12"
              fontWeight="600"
              fontFamily="var(--font-sans-plex), sans-serif"
            >
              Public zone ({publicCount} filings)
            </text>

            <circle cx="540" cy="58" r="3.5" fill="var(--vd-vermilion)" />
            <text
              x="552"
              y="62"
              fill="var(--vd-ink)"
              fontSize="12"
              fontWeight="600"
              fontFamily="var(--font-sans-plex), sans-serif"
            >
              Local bank VPC ({restrictedCount} restricted)
            </text>

            {/* Motion Guide Paths & Connecting Bridges (strictly beneath node cards) */}
            <path
              id="vdPublicPipelinePath"
              d={PUBLIC_PIPELINE_PATH}
              fill="none"
              stroke="var(--vd-brass)"
              strokeOpacity="0.24"
              strokeWidth="1.2"
              strokeDasharray="4 4"
            />
            <path
              id="vdLocalVpcPath"
              d={LOCAL_VPC_LOOP_PATH}
              fill="none"
              stroke="var(--vd-sage)"
              strokeOpacity="0.26"
              strokeWidth="1.2"
            />
            <line x1="162" y1="122" x2="180" y2="122" stroke="var(--vd-ink-muted)" strokeWidth="1.2" />
            <line x1="312" y1="122" x2="330" y2="122" stroke="var(--vd-ink-muted)" strokeWidth="1.2" />
            <line x1="662" y1="122" x2="678" y2="122" stroke="var(--vd-ink-muted)" strokeWidth="1.2" />
            <line x1="804" y1="122" x2="820" y2="122" stroke="var(--vd-ink-muted)" strokeWidth="1.2" />

            {/* Continuous Real-Time SVG <animateMotion> Comet Streams (glide cleanly under cards & across bridges) */}
            {!prefersReduced && (
              <g pointerEvents="none">
                {[
                  { r: 4, opacity: 0.95, begin: "0s", fill: "#C99A5B" },
                  { r: 3, opacity: 0.55, begin: "-0.14s", fill: "#C99A5B" },
                  { r: 2, opacity: 0.25, begin: "-0.28s", fill: "#F2F0EA" },
                ].map((dot, idx) => (
                  <circle key={`pub-comet-${idx}`} r={dot.r} fill={dot.fill} opacity={dot.opacity}>
                    <animateMotion
                      dur="4.8s"
                      repeatCount="indefinite"
                      begin={dot.begin}
                      keyPoints="0;1"
                      keyTimes="0;1"
                    >
                      <mpath href="#vdPublicPipelinePath" />
                    </animateMotion>
                  </circle>
                ))}

                {[
                  { r: 3.4, opacity: 0.85, begin: "-2.4s", fill: "#F2F0EA" },
                  { r: 2.3, opacity: 0.42, begin: "-2.52s", fill: "#C99A5B" },
                ].map((dot, idx) => (
                  <circle key={`pub-comet-b-${idx}`} r={dot.r} fill={dot.fill} opacity={dot.opacity}>
                    <animateMotion dur="4.8s" repeatCount="indefinite" begin={dot.begin}>
                      <mpath href="#vdPublicPipelinePath" />
                    </animateMotion>
                  </circle>
                ))}

                {[
                  { r: 3.8, opacity: 0.95, begin: "0s", fill: "#3F9E72" },
                  { r: 2.6, opacity: 0.5, begin: "-0.12s", fill: "#3F9E72" },
                  { r: 1.8, opacity: 0.25, begin: "-0.24s", fill: "#F2F0EA" },
                ].map((dot, idx) => (
                  <circle key={`vpc-comet-${idx}`} r={dot.r} fill={dot.fill} opacity={dot.opacity}>
                    <animateMotion dur="2.9s" repeatCount="indefinite" begin={dot.begin}>
                      <mpath href="#vdLocalVpcPath" />
                    </animateMotion>
                  </circle>
                ))}
              </g>
            )}

            {/* Public Zone Nodes */}
            <g>
              <rect
                x="30"
                y="88"
                width="132"
                height="68"
                rx="4"
                fill="var(--vd-canvas)"
                stroke="var(--vd-hairline-strong)"
                strokeWidth="1"
              />
              <text x="42" y="114" fill="var(--vd-ink)" fontSize="12" fontWeight="500">
                Public filings
              </text>
              <text x="42" y="134" fill="var(--vd-ink-muted)" fontSize="12">
                RHP, anchor, rating
              </text>
            </g>

            <g>
              <rect
                x="180"
                y="88"
                width="132"
                height="68"
                rx="4"
                fill="var(--vd-canvas)"
                stroke="var(--vd-hairline-strong)"
                strokeWidth="1"
              />
              <text x="192" y="114" fill="var(--vd-ink)" fontSize="12" fontWeight="500">
                AI extraction
              </text>
              <text x="192" y="134" fill="var(--vd-ink-muted)" fontSize="12">
                Swappable adapter
              </text>
            </g>

            <g>
              <rect
                x="330"
                y="88"
                width="96"
                height="68"
                rx="4"
                fill="var(--vd-canvas)"
                stroke="var(--vd-brass)"
                strokeWidth="1"
              />
              <text x="342" y="114" fill="var(--vd-brass)" fontSize="12" fontWeight="500">
                Linter
              </text>
              <text x="342" y="134" fill="var(--vd-ink-muted)" fontSize="12">
                Token gate
              </text>
            </g>

            {/* Local VPC Nodes */}
            <g>
              <rect
                x="534"
                y="88"
                width="128"
                height="68"
                rx="4"
                fill="var(--vd-canvas)"
                stroke="var(--vd-hairline-strong)"
                strokeWidth="1"
              />
              <text x="546" y="114" fill="var(--vd-ink)" fontSize="12" fontWeight="500">
                T4 sources
              </text>
              <text x="546" y="134" fill="var(--vd-ink-muted)" fontSize="12">
                Policy &amp; CME deck
              </text>
            </g>

            <g>
              <rect
                x="678"
                y="88"
                width="126"
                height="68"
                rx="4"
                fill="var(--vd-canvas)"
                stroke="var(--vd-hairline-strong)"
                strokeWidth="1"
              />
              <text x="690" y="114" fill="var(--vd-ink)" fontSize="12" fontWeight="500">
                Decimal(28)
              </text>
              <text x="690" y="134" fill="var(--vd-ink-muted)" fontSize="12">
                DAG &amp; policy rules
              </text>
            </g>

            <g>
              <rect
                x="820"
                y="88"
                width="110"
                height="68"
                rx="4"
                fill="var(--vd-canvas)"
                stroke="var(--vd-sage)"
                strokeWidth="1"
              />
              <text x="832" y="114" fill="var(--vd-sage)" fontSize="12" fontWeight="500">
                SQLite WAL
              </text>
              <text x="832" y="134" fill="var(--vd-ink-muted)" fontSize="12">
                SHA-256 log
              </text>
            </g>

            {/* Center EgressGuard Barrier */}
            <motion.line
              x1="480"
              y1="14"
              x2="480"
              y2="206"
              stroke="var(--vd-vermilion)"
              strokeDasharray={simState === "blocked" ? "none" : "6 4"}
              initial={false}
              animate={{
                strokeWidth: simState === "blocked" ? [3.5, 2.1] : 1.75,
                strokeOpacity: simState === "blocked" ? [1, 0.9] : 0.72,
              }}
              transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
            />

            {/* Verified JSON inbound pill */}
            <rect
              x="442"
              y="210"
              width="238"
              height="24"
              rx="12"
              fill="var(--vd-surface-sunk)"
              stroke="var(--vd-sage)"
              strokeOpacity="0.45"
              strokeWidth="1"
            />
            <text x="561" y="226" textAnchor="middle" fill="var(--vd-sage)" fontSize="12">
              Verified JSON tokens only (inbound)
            </text>

            {/* Slow Rotating / Breathing Architectural Reticle around Guard */}
            <g transform="translate(480, 122)">
              {!prefersReduced && (
                <>
                  <motion.circle
                    r="44"
                    fill="none"
                    stroke={simState === "blocked" ? "var(--vd-vermilion)" : "var(--vd-brass)"}
                    strokeOpacity="0.28"
                    strokeWidth="0.9"
                    strokeDasharray="4 6"
                    animate={{ rotate: 360 }}
                    transition={{ duration: 24, repeat: Infinity, ease: "linear" }}
                  />
                  <motion.circle
                    r="36"
                    fill="none"
                    stroke="var(--vd-vermilion)"
                    strokeWidth="0.9"
                    animate={{ scale: [1, 1.14, 1], opacity: [0.38, 0.14, 0.38] }}
                    transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
                  />
                </>
              )}

              {/* Shockwave ring fired on exact interception impact */}
              <AnimatePresence>
                {simState === "blocked" && (
                  <motion.g key={`shock-${runId}`}>
                    <motion.circle
                      r="18"
                      fill="url(#vdShockGrad)"
                      stroke="#D94B57"
                      strokeWidth="2"
                      initial={{ r: 18, opacity: 0.9 }}
                      animate={{ r: 60, opacity: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.85, ease: EASE_OUT_EXPO }}
                    />
                    <motion.circle
                      r="18"
                      fill="none"
                      stroke="#D94B57"
                      strokeWidth="1"
                      initial={{ r: 18, opacity: 0.7 }}
                      animate={{ r: 44, opacity: 0 }}
                      transition={{ duration: 0.65, ease: EASE_OUT_EXPO, delay: 0.08 }}
                    />
                  </motion.g>
                )}
              </AnimatePresence>
            </g>

            {/* Center Guard Shield Box */}
            <motion.rect
              x="442"
              y="100"
              width="76"
              height="44"
              rx="4"
              fill="var(--vd-canvas)"
              stroke="var(--vd-vermilion)"
              initial={false}
              animate={{
                strokeWidth: simState === "blocked" ? [2.8, 1.5] : 1.25,
                scale: simState === "blocked" ? [1.06, 1] : 1,
              }}
              style={{ transformOrigin: "480px 122px" }}
              transition={{ duration: 0.36, ease: EASE_OUT_EXPO }}
            />
            <text
              x="480"
              y="120"
              textAnchor="middle"
              fill="var(--vd-vermilion)"
              fontSize="12"
              fontWeight="600"
            >
              Guard
            </text>
            <text
              x="480"
              y="136"
              textAnchor="middle"
              fill="var(--vd-ink-muted)"
              fontSize="11"
              fontFamily="var(--font-mono-plex), monospace"
            >
              0B out
            </text>

            {/* Simulated Restricted Egress Packet + Deflection Bounce */}
            <AnimatePresence>
              {simState !== "idle" && (
                <motion.g
                  key={`probe-${runId}`}
                  initial={{ opacity: 1 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                >
                  {/* Deflection arc trace */}
                  {simState === "blocked" && (
                    <motion.path
                      d="M 488 122 Q 512 92 534 116"
                      fill="none"
                      stroke="#D94B57"
                      strokeWidth="1.25"
                      strokeDasharray="3 3"
                      initial={{ pathLength: 0, opacity: 0.9 }}
                      animate={{ pathLength: 1, opacity: 0.55 }}
                      transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
                    />
                  )}

                  {/* Racing / rebounding packet */}
                  <motion.circle
                    r={simState === "firing" ? 6.5 : 5}
                    fill="#D94B57"
                    stroke="#F2F0EA"
                    strokeWidth="1"
                    initial={{ cx: 540, cy: 122 }}
                    animate={
                      simState === "firing"
                        ? { cx: [540, 488], cy: 122 }
                        : { cx: [488, 512, 534], cy: [122, 98, 116] }
                    }
                    transition={{
                      duration: simState === "firing" ? 0.6 : 0.48,
                      ease: EASE_OUT_EXPO,
                    }}
                  />

                  {/* Top barrier banner */}
                  {simState === "blocked" && (
                    <motion.g
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, ease: EASE_OUT_EXPO }}
                    >
                      <rect
                        x="348"
                        y="4"
                        width="264"
                        height="24"
                        rx="12"
                        fill="var(--vd-canvas)"
                        stroke="var(--vd-vermilion)"
                        strokeWidth="1"
                      />
                      <text
                        x="480"
                        y="20"
                        textAnchor="middle"
                        fill="var(--vd-vermilion)"
                        fontSize="12"
                        fontWeight="600"
                      >
                        Deflected · 0 bytes exited VPC
                      </text>
                    </motion.g>
                  )}
                </motion.g>
              )}
            </AnimatePresence>
          </svg>

          {/* Crisp Live Intercepted Status Pill right below the shield */}
          <div className="mt-2 min-h-[28px] flex items-center justify-center">
            <AnimatePresence mode="wait">
              {simState === "blocked" ? (
                <motion.span
                  key={`pill-${runId}`}
                  data-egress-blocked="true"
                  initial={{ opacity: 0, y: 4, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -3 }}
                  transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                  className="inline-flex items-center gap-2 rounded-full border border-[var(--vd-vermilion-border)] bg-[var(--vd-vermilion-soft)] px-3.5 py-1 font-mono text-xs font-medium tone-vermilion"
                >
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0 stroke-[1.5]" />
                  <span>INTERCEPTED · SecurityEgressViolation · 0B transmitted</span>
                </motion.span>
              ) : simState === "firing" ? (
                <motion.span
                  key="firing-pill"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="inline-flex items-center gap-2 font-mono text-xs tone-ochre"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--vd-ochre)] vd-pulse-dot" />
                  <span>Restricted T4 packet approaching boundary…</span>
                </motion.span>
              ) : (
                <span className="text-xs ink-muted">
                  Click &ldquo;Simulate restricted egress&rdquo; to fire a live T4 boundary test.
                </span>
              )}
            </AnimatePresence>
          </div>
        </div>
      </SpotlightSurface>

      {/* Quiet inline telemetry line */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-num">
        <span className="inline-flex items-center gap-2 tone-sage">
          <ShieldCheck className="h-3.5 w-3.5 stroke-[1.5]" />
          0 restricted bytes sent externally
        </span>
        <span className="font-mono ink-muted">
          {tocOffset !== null
            ? `TOC offset +${tocOffset} (pdf_page = folio + ${tocOffset})`
            : `Profile: ${profileLabel}`}
        </span>
      </div>
    </div>
  );
}
