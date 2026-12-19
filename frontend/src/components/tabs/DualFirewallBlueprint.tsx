"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { ShieldAlert, ShieldCheck } from "lucide-react";

interface DualFirewallBlueprintProps {
  publicCount: number;
  restrictedCount: number;
  tocOffset: number | null;
  profileLabel: string;
}

/**
 * Architectural hairline SVG schematic of VeriDesk's Dual-Firewall boundary.
 * Supports live simulation of a restricted packet blocked by EgressGuard.
 */
export function DualFirewallBlueprint({
  publicCount,
  restrictedCount,
  tocOffset,
  profileLabel,
}: DualFirewallBlueprintProps) {
  const [simState, setSimState] = useState<"idle" | "firing" | "blocked">("idle");
  const [runId, setRunId] = useState(0);

  const triggerEgressSimulation = () => {
    setRunId((n) => n + 1);
    setSimState("firing");
    window.setTimeout(() => setSimState("blocked"), 780);
  };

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

        <div className="flex items-center gap-3">
          {simState === "blocked" && (
            <span
              data-egress-blocked="true"
              className="inline-flex items-center gap-1.5 text-xs font-medium tone-vermilion whitespace-nowrap"
            >
              <ShieldAlert className="h-3.5 w-3.5 stroke-[1.5]" />
              Blocked · SecurityEgressViolation · 0B transmitted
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
      <div className="desk-sunk rounded-md border desk-border p-4 sm:p-6 overflow-x-auto">
        <svg
          viewBox="0 0 960 248"
          className="w-full min-w-[680px] h-auto block"
          role="img"
          aria-label="Dual-firewall architecture showing public AI extraction separated from local VPC DecimalDAG and SQLite WAL by EgressGuard"
        >
          {/* Zone backgrounds (subtle tonal shift only, zero neon glows) */}
          <rect
            x="16"
            y="36"
            width="428"
            height="164"
            rx="6"
            fill="var(--vd-surface)"
            stroke="var(--vd-hairline)"
            strokeWidth="1"
          />
          <rect
            x="516"
            y="36"
            width="428"
            height="164"
            rx="6"
            fill="var(--vd-surface)"
            stroke="var(--vd-hairline)"
            strokeWidth="1"
          />

          {/* Zone Labels (sentence case) */}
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

          <circle cx="534" cy="58" r="3.5" fill="var(--vd-vermilion)" />
          <text
            x="546"
            y="62"
            fill="var(--vd-ink)"
            fontSize="12"
            fontWeight="600"
            fontFamily="var(--font-sans-plex), sans-serif"
          >
            Local bank VPC ({restrictedCount} restricted)
          </text>

          {/* Public Zone Nodes */}
          <g>
            <rect
              x="30"
              y="88"
              width="134"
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
              width="134"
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
              width="100"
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
              x="530"
              y="88"
              width="132"
              height="68"
              rx="4"
              fill="var(--vd-canvas)"
              stroke="var(--vd-hairline-strong)"
              strokeWidth="1"
            />
            <text x="542" y="114" fill="var(--vd-ink)" fontSize="12" fontWeight="500">
              T4 sources
            </text>
            <text x="542" y="134" fill="var(--vd-ink-muted)" fontSize="12">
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

          {/* Connecting hairline paths */}
          <line x1="164" y1="122" x2="180" y2="122" stroke="var(--vd-ink-muted)" strokeWidth="1.2" />
          <line x1="314" y1="122" x2="330" y2="122" stroke="var(--vd-ink-muted)" strokeWidth="1.2" />
          <line x1="662" y1="122" x2="678" y2="122" stroke="var(--vd-ink-muted)" strokeWidth="1.2" />
          <line x1="804" y1="122" x2="820" y2="122" stroke="var(--vd-ink-muted)" strokeWidth="1.2" />

          {/* Center EgressGuard Barrier */}
          <line
            x1="480"
            y1="14"
            x2="480"
            y2="206"
            stroke="var(--vd-vermilion)"
            strokeWidth="1.75"
            strokeDasharray={simState === "blocked" ? "none" : "6 4"}
          />

          {/* One-way sanitized arrow across boundary into Local DecimalDAG */}
          <line
            x1="380"
            y1="222"
            x2="741"
            y2="222"
            stroke="var(--vd-sage)"
            strokeWidth="1.2"
            strokeDasharray="4 4"
          />
          <line x1="380" y1="156" x2="380" y2="222" stroke="var(--vd-sage)" strokeWidth="1.2" strokeDasharray="4 4" />
          <line x1="741" y1="222" x2="741" y2="156" stroke="var(--vd-sage)" strokeWidth="1.2" strokeDasharray="4 4" />
          <rect
            x="442"
            y="210"
            width="238"
            height="24"
            rx="12"
            fill="var(--vd-surface-sunk)"
            stroke="var(--vd-sage)"
            strokeOpacity="0.4"
            strokeWidth="1"
          />
          <text x="561" y="226" textAnchor="middle" fill="var(--vd-sage)" fontSize="12">
            Verified JSON tokens only (inbound)
          </text>

          <rect
            x="442"
            y="100"
            width="76"
            height="44"
            rx="4"
            fill="var(--vd-canvas)"
            stroke="var(--vd-vermilion)"
            strokeWidth="1.25"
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

          {/* Animated inbound safe pulse */}
          <motion.circle
            cy="122"
            r="3.5"
            fill="var(--vd-brass)"
            initial={{ cx: 164, opacity: 0 }}
            animate={{ cx: [164, 330], opacity: [0, 1, 0] }}
            transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
          />
          <motion.circle
            cy="122"
            r="3.5"
            fill="var(--vd-sage)"
            initial={{ cx: 662, opacity: 0 }}
            animate={{ cx: [662, 820], opacity: [0, 1, 0] }}
            transition={{ duration: 3.1, repeat: Infinity, ease: "easeInOut", delay: 0.6 }}
          />

          {/* Simulated restricted egress packet hitting guard & rebounding */}
          {simState !== "idle" && (
            <motion.g
              key={runId}
              initial={{ opacity: 1 }}
              animate={{ opacity: [1, 1, 0.9] }}
            >
              <motion.circle
                cy="122"
                r="6"
                fill="var(--vd-vermilion)"
                initial={{ cx: 530 }}
                animate={{ cx: simState === "firing" ? [530, 488] : [488, 522] }}
                transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
              />
              {simState === "blocked" && (
                <g>
                  <rect
                    x="356"
                    y="4"
                    width="248"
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
                    Egress blocked (0 bytes left VPC)
                  </text>
                </g>
              )}
            </motion.g>
          )}
        </svg>
      </div>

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
