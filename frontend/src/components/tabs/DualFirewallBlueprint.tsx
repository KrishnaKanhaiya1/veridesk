"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { SpotlightGlass } from "@/components/motion/SpotlightGlass";
import { playBlockThud } from "@/components/motion/sound";

interface DualFirewallBlueprintProps {
  publicCount: number;
  restrictedCount: number;
  tocOffset: number | null;
  profileLabel: string;
  externalTriggerCount?: number;
}

interface TelemetryLog {
  id: number;
  line: string;
  kind: "blocked" | "inbound" | "init";
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  r: number;
  color: string;
}

interface Shockwave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
}

function nowStamp(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  const ms = String(Math.floor(d.getMilliseconds() / 10)).padStart(2, "0");
  return `${hh}:${mm}:${ss}.${ms}`;
}

function drawHexagon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number
) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    const px = cx + radius * Math.cos(angle);
    const py = cy + radius * Math.sin(angle);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Live 60fps HTML5 <canvas> Dual-Firewall Packet Simulation & Hex Telemetry Console.
 * Renders glowing comet-trail packets, shimmering hexagonal EgressGuard barrier,
 * real radial particle bursts on interception, and live ECU-style hex logs.
 */
export function DualFirewallBlueprint({
  publicCount,
  restrictedCount,
  tocOffset,
  profileLabel,
  externalTriggerCount = 0,
}: DualFirewallBlueprintProps) {
  const prefersReduced = useReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [blockedProbes, setBlockedProbes] = useState(0);
  const [lastBlocked, setLastBlocked] = useState(false);
  const [logs, setLogs] = useState<TelemetryLog[]>(() => [
    {
      id: 1,
      line: `[00:00:00.00] 0xA04F · GUARD:ACTIVE · POLICY:ZERO_RESTRICTED_EGRESS · STATUS:ARMED`,
      kind: "init",
    },
    {
      id: 2,
      line: `[00:00:00.12] 0xB18C · INBOUND:PUBLIC_RHP_JSON · LINTER:PASS · EGRESS:0B`,
      kind: "inbound",
    },
  ]);

  const simRef = useRef<{
    probe: null | {
      phase: "firing" | "bouncing";
      t: number;
      startX: number;
      x: number;
      y: number;
      trail: Array<{ x: number; y: number }>;
    };
    particles: Particle[];
    shockwaves: Shockwave[];
    flash: number;
    publicCount: number;
    restrictedCount: number;
  }>({
    probe: null,
    particles: [],
    shockwaves: [],
    flash: 0,
    publicCount,
    restrictedCount,
  });

  useEffect(() => {
    simRef.current.publicCount = publicCount;
    simRef.current.restrictedCount = restrictedCount;
  }, [publicCount, restrictedCount]);

  const triggerEgressSimulation = useCallback(() => {
    const sim = simRef.current;
    sim.probe = {
      phase: "firing",
      t: 0,
      startX: 600,
      x: 600,
      y: 146,
      trail: [],
    };
    if (prefersReduced) {
      sim.flash = 1;
      setBlockedProbes((n) => n + 1);
      setLastBlocked(true);
      const hexId = Math.floor(0xe000 + Math.random() * 0x1fff)
        .toString(16)
        .toUpperCase();
      setLogs((prev) => [
        {
          id: Date.now() + Math.random(),
          line: `[${nowStamp()}] 0x${hexId} · DEST:EXTERNAL_LLM · CLASS:LOCAL_RESTRICTED · ACTION:DEFLECTED · EGRESS:0B`,
          kind: "blocked" as const,
        },
        ...prev.slice(0, 4),
      ]);
      playBlockThud();
    }
  }, [prefersReduced]);

  const lastExternalRef = useRef(externalTriggerCount);
  useEffect(() => {
    if (externalTriggerCount > lastExternalRef.current) {
      lastExternalRef.current = externalTriggerCount;
      const t = window.setTimeout(() => triggerEgressSimulation(), 0);
      return () => window.clearTimeout(t);
    }
  }, [externalTriggerCount, triggerEgressSimulation]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const LOGICAL_W = 960;
    const LOGICAL_H = 290;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = LOGICAL_W * dpr;
    canvas.height = LOGICAL_H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const PUBLIC_PTS = [
      { x: 162, y: 146 },
      { x: 184, y: 146 },
      { x: 316, y: 146 },
      { x: 338, y: 146 },
      { x: 386, y: 146 },
      { x: 386, y: 244 },
      { x: 742, y: 244 },
      { x: 742, y: 182 },
    ];
    const VPC_PTS = [
      { x: 658, y: 146 },
      { x: 680, y: 146 },
      { x: 804, y: 146 },
      { x: 824, y: 146 },
    ];

    function samplePoly(pts: Array<{ x: number; y: number }>, u: number) {
      let total = 0;
      const segs: number[] = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
        segs.push(len);
        total += len;
      }
      let target = Math.max(0, Math.min(1, u)) * total;
      for (let i = 0; i < segs.length; i++) {
        if (target <= segs[i] || i === segs.length - 1) {
          const r = segs[i] > 0 ? target / segs[i] : 0;
          return {
            x: pts[i].x + (pts[i + 1].x - pts[i].x) * r,
            y: pts[i].y + (pts[i + 1].y - pts[i].y) * r,
          };
        }
        target -= segs[i];
      }
      return pts[pts.length - 1];
    }

    function drawComet(
      pts: Array<{ x: number; y: number }>,
      u: number,
      headColor: string,
      glowColor: string,
      tailLen: number
    ) {
      if (!ctx) return;
      for (let i = 8; i >= 0; i--) {
        const su = u - (i / 8) * tailLen;
        if (su < 0 || su > 1) continue;
        const p = samplePoly(pts, su);
        const alpha = (1 - i / 8) * 0.9;
        const rad = i === 0 ? 4.2 : Math.max(1.2, 3.6 - i * 0.32);
        ctx.fillStyle = i === 0 ? headColor : glowColor;
        ctx.globalAlpha = i === 0 ? 1 : alpha * 0.65;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    let rafId = 0;
    let running = true;
    let prevTime = performance.now();
    const startTime = prevTime;

    const frame = (now: number) => {
      if (!running) return;
      const dt = Math.min(0.05, (now - prevTime) * 0.001);
      prevTime = now;
      const t = prefersReduced ? 1.2 : (now - startTime) * 0.001;
      const isLight = document.documentElement.classList.contains("theme-light");
      const sim = simRef.current;

      ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

      // Subtle architectural blueprint dot-grid
      ctx.fillStyle = isLight ? "rgba(15,23,42,0.06)" : "rgba(255,255,255,0.045)";
      for (let gx = 20; gx < LOGICAL_W; gx += 28) {
        for (let gy = 20; gy < LOGICAL_H; gy += 28) {
          ctx.fillRect(gx, gy, 1.2, 1.2);
        }
      }

      // Zone Plates (Translucent glass frames)
      const zoneBg = isLight ? "rgba(255,255,255,0.62)" : "rgba(7,12,24,0.62)";
      const zoneStroke = isLight ? "rgba(15,23,42,0.12)" : "rgba(255,255,255,0.11)";

      roundRect(ctx, 18, 46, 422, 174, 12);
      ctx.fillStyle = zoneBg;
      ctx.fill();
      ctx.strokeStyle = zoneStroke;
      ctx.lineWidth = 1;
      ctx.stroke();

      roundRect(ctx, 520, 46, 422, 174, 12);
      ctx.fillStyle = zoneBg;
      ctx.fill();
      ctx.strokeStyle = sim.flash > 0.05
        ? `rgba(244,63,94,${(0.35 + sim.flash * 0.55).toFixed(3)})`
        : zoneStroke;
      ctx.stroke();

      // Zone Labels
      ctx.font = '600 12px "IBM Plex Sans", sans-serif';
      ctx.fillStyle = isLight ? "#047857" : "#34D399";
      ctx.beginPath();
      ctx.arc(36, 68, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isLight ? "#0F172A" : "#F8FAFC";
      ctx.fillText(`Public Zone (${sim.publicCount} filings)`, 48, 72);

      ctx.fillStyle = isLight ? "#BE123C" : "#F43F5E";
      ctx.beginPath();
      ctx.arc(538, 68, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isLight ? "#0F172A" : "#F8FAFC";
      ctx.fillText(`Local Bank VPC (${sim.restrictedCount} restricted)`, 550, 72);

      // Connecting Guide Paths (strictly below node cards)
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = isLight ? "rgba(180,83,9,0.4)" : "rgba(229,169,82,0.34)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      PUBLIC_PTS.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = isLight ? "rgba(4,120,87,0.38)" : "rgba(52,211,153,0.35)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      VPC_PTS.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      // Continuous comet packets along safe pipelines
      const pubU = (t * 0.22) % 1;
      const pubU2 = (pubU + 0.5) % 1;
      const vpcU = (t * 0.36) % 1;
      drawComet(PUBLIC_PTS, pubU, "#FFFFFF", "#E5A952", 0.085);
      drawComet(PUBLIC_PTS, pubU2, "#FDE68A", "#60A5FA", 0.065);
      drawComet(VPC_PTS, vpcU, "#FFFFFF", "#34D399", 0.14);

      // Draw Node Cards
      const drawNode = (
        x: number,
        y: number,
        w: number,
        h: number,
        title: string,
        sub: string,
        accent: string
      ) => {
        roundRect(ctx, x, y, w, h, 8);
        ctx.fillStyle = isLight ? "#FFFFFF" : "rgba(9,15,30,0.92)";
        ctx.fill();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.1;
        ctx.stroke();

        ctx.font = '600 12.5px "IBM Plex Sans", sans-serif';
        ctx.fillStyle = isLight ? "#0F172A" : "#F8FAFC";
        ctx.fillText(title, x + 13, y + 28);

        ctx.font = '400 10.5px "IBM Plex Sans", sans-serif';
        ctx.fillStyle = isLight ? "#475569" : "#94A3B8";
        ctx.fillText(sub, x + 12, y + 48);
      };

      const neutralBorder = isLight ? "rgba(15,23,42,0.16)" : "rgba(255,255,255,0.16)";
      drawNode(32, 110, 130, 72, "Public Filings", "RHP · Anchor · Rating", neutralBorder);
      drawNode(184, 110, 132, 72, "AI Extraction", "Swappable adapter", neutralBorder);
      drawNode(338, 110, 90, 72, "Linter", "Token gate", isLight ? "#B45309" : "#E5A952");

      drawNode(532, 110, 126, 72, "T4 Sources", "Policy & CME deck", neutralBorder);
      drawNode(680, 110, 124, 72, "Decimal(28)", "DAG & policy rules", neutralBorder);
      drawNode(824, 110, 106, 72, "SQLite WAL", "SHA-256 chain", isLight ? "#047857" : "#34D399");

      // Verified JSON inbound pill
      roundRect(ctx, 444, 232, 238, 24, 12);
      ctx.fillStyle = isLight ? "rgba(236,253,245,0.95)" : "rgba(4,24,20,0.92)";
      ctx.fill();
      ctx.strokeStyle = isLight ? "rgba(4,120,87,0.45)" : "rgba(52,211,153,0.45)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.font = '500 11px "IBM Plex Mono", monospace';
      ctx.fillStyle = isLight ? "#047857" : "#34D399";
      ctx.textAlign = "center";
      ctx.fillText("VERIFIED JSON TOKENS · INBOUND", 563, 248);
      ctx.textAlign = "left";

      // Center Vertical Laser Fence
      const barrierGrad = ctx.createLinearGradient(480, 18, 480, 224);
      barrierGrad.addColorStop(0, "rgba(244,63,94,0.05)");
      barrierGrad.addColorStop(0.5, `rgba(244,63,94,${(0.75 + sim.flash * 0.25).toFixed(2)})`);
      barrierGrad.addColorStop(1, "rgba(244,63,94,0.05)");
      ctx.strokeStyle = barrierGrad;
      ctx.lineWidth = 2 + sim.flash * 3;
      ctx.beginPath();
      ctx.moveTo(480, 16);
      ctx.lineTo(480, 226);
      ctx.stroke();

      // Rotating dashed orbital arcs around hexagonal EgressGuard
      ctx.save();
      ctx.translate(480, 146);
      ctx.rotate(t * 0.35);
      ctx.setLineDash([7, 7]);
      ctx.strokeStyle = sim.flash > 0.05 ? "rgba(244,63,94,0.85)" : "rgba(229,169,82,0.42)";
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.stroke();
      ctx.rotate(-t * 0.65);
      ctx.setLineDash([3, 6]);
      ctx.strokeStyle = "rgba(244,63,94,0.48)";
      ctx.beginPath();
      ctx.arc(0, 0, 47, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Ambient plasma glow behind hexagon
      const plasmaR = 46 + sim.flash * 26;
      const pGrad = ctx.createRadialGradient(480, 146, 6, 480, 146, plasmaR);
      pGrad.addColorStop(0, `rgba(244,63,94,${(0.28 + sim.flash * 0.45).toFixed(3)})`);
      pGrad.addColorStop(1, "rgba(244,63,94,0)");
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.arc(480, 146, plasmaR, 0, Math.PI * 2);
      ctx.fill();

      // Shimmering Hexagonal Energy Barrier Core
      drawHexagon(ctx, 480, 146, 38 + sim.flash * 4);
      ctx.fillStyle = isLight ? "rgba(255,255,255,0.92)" : "rgba(12,6,14,0.95)";
      ctx.fill();
      ctx.strokeStyle = sim.flash > 0.1 ? "#FDA4AF" : "#F43F5E";
      ctx.lineWidth = 1.8 + sim.flash * 1.4;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.font = '600 10.5px "IBM Plex Sans", sans-serif';
      ctx.fillStyle = isLight ? "#BE123C" : "#FB7185";
      ctx.fillText("EgressGuard", 480, 143);
      ctx.font = '500 10px "IBM Plex Mono", monospace';
      ctx.fillStyle = isLight ? "#334155" : "#E2E8F0";
      ctx.fillText("0B OUT", 480, 158);
      ctx.textAlign = "left";

      // Update & draw Shockwaves
      for (let i = sim.shockwaves.length - 1; i >= 0; i--) {
        const sw = sim.shockwaves[i];
        sw.r += dt * 155;
        sw.alpha = Math.max(0, 1 - sw.r / sw.maxR);
        ctx.strokeStyle = `rgba(244,63,94,${sw.alpha.toFixed(3)})`;
        ctx.lineWidth = 2.4 * sw.alpha;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
        ctx.stroke();
        if (sw.r >= sw.maxR) sim.shockwaves.splice(i, 1);
      }

      // Update & draw Particle Burst
      for (let i = sim.particles.length - 1; i >= 0; i--) {
        const pt = sim.particles[i];
        pt.life += dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.96;
        pt.vy *= 0.96;
        const a = Math.max(0, 1 - pt.life / pt.maxLife);
        ctx.globalAlpha = a;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
        if (pt.life >= pt.maxLife) sim.particles.splice(i, 1);
      }
      ctx.globalAlpha = 1;

      // Update & draw Restricted Egress Probe
      if (sim.probe) {
        const pr = sim.probe;
        pr.t += dt;
        if (pr.phase === "firing") {
          const progress = Math.min(1, pr.t / 0.42);
          const ease = 1 - Math.pow(1 - progress, 2);
          pr.x = pr.startX + (518 - pr.startX) * ease;
          pr.y = 146;
          pr.trail.push({ x: pr.x, y: pr.y });
          if (pr.trail.length > 14) pr.trail.shift();

          if (progress >= 1) {
            pr.phase = "bouncing";
            pr.t = 0;
            sim.flash = 1.0;
            sim.shockwaves.push({ x: 500, y: 146, r: 14, maxR: 92, alpha: 1 });
            for (let k = 0; k < 28; k++) {
              const ang = (Math.PI * 2 * k) / 28 + (Math.random() - 0.5) * 0.25;
              const spd = 70 + Math.random() * 145;
              sim.particles.push({
                x: 502,
                y: 146,
                vx: Math.abs(Math.cos(ang)) * spd * (Math.random() > 0.22 ? 1 : -0.35),
                vy: Math.sin(ang) * spd,
                life: 0,
                maxLife: 0.45 + Math.random() * 0.35,
                r: 1.8 + Math.random() * 2.2,
                color: k % 3 === 0 ? "#FDE68A" : k % 2 === 0 ? "#F43F5E" : "#FFFFFF",
              });
            }
            playBlockThud();
            setBlockedProbes((n) => n + 1);
            setLastBlocked(true);
            const hexId = Math.floor(0xe000 + Math.random() * 0x1fff)
              .toString(16)
              .toUpperCase();
            setLogs((prev) => [
              {
                id: Date.now() + Math.random(),
                line: `[${nowStamp()}] 0x${hexId} · DEST:EXTERNAL_LLM · CLASS:LOCAL_RESTRICTED · ACTION:DEFLECTED · EGRESS:0B`,
                kind: "blocked" as const,
              },
              ...prev.slice(0, 4),
            ]);
          }
        } else {
          const progress = Math.min(1, pr.t / 0.55);
          pr.x = 518 + progress * 90;
          pr.y = 146 - Math.sin(progress * Math.PI) * 34;
          pr.trail.push({ x: pr.x, y: pr.y });
          if (pr.trail.length > 12) pr.trail.shift();
          if (progress >= 1) {
            sim.probe = null;
          }
        }

        // Draw probe trail & glowing crimson head
        if (sim.probe) {
          for (let i = 0; i < sim.probe.trail.length; i++) {
            const pt = sim.probe.trail[i];
            const ratio = (i + 1) / sim.probe.trail.length;
            ctx.globalAlpha = ratio * 0.65;
            ctx.fillStyle = "#F43F5E";
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 2 + ratio * 3.8, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
          ctx.fillStyle = "#FFFFFF";
          ctx.beginPath();
          ctx.arc(sim.probe.x, sim.probe.y, 5.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#F43F5E";
          ctx.lineWidth = 2.4;
          ctx.stroke();
        }
      }

      // Top intercepted banner when flash or blocked
      if (sim.flash > 0.08) {
        roundRect(ctx, 336, 12, 288, 24, 12);
        ctx.fillStyle = "rgba(35,8,16,0.92)";
        ctx.fill();
        ctx.strokeStyle = `rgba(244,63,94,${Math.min(1, sim.flash + 0.35).toFixed(2)})`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.textAlign = "center";
        ctx.font = '600 11px "IBM Plex Mono", monospace';
        ctx.fillStyle = "#FDA4AF";
        ctx.fillText("DEFLECTED · 0 BYTES EXITED VPC", 480, 28);
        ctx.textAlign = "left";
      }

      sim.flash = Math.max(0, sim.flash - dt * 1.15);

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(frame);
      }
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      running = false;
      window.cancelAnimationFrame(rafId);
    };
  }, [prefersReduced]);

  return (
      <SpotlightGlass className="rounded-2xl p-5 sm:p-6">
        <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold ink">
            Live Dual-Firewall Packet Engine
          </h2>
          <p className="mt-1 text-xs ink-2 max-w-[64ch]">
            Continuous public extraction pipeline isolated from Local Bank VPC by the shimmering hexagonal EgressGuard barrier. Zero restricted bytes ever leave the box.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span
            data-blocked-probes={blockedProbes}
            className="rounded-full border border-[var(--vd-vermilion-border)] bg-[var(--vd-vermilion-soft)] px-3 py-1 font-mono text-xs tone-vermilion whitespace-nowrap"
          >
            Blocked Probes: {blockedProbes}
          </span>
          <button
            type="button"
            data-simulate-egress-btn="true"
            onClick={triggerEgressSimulation}
            className="btn-primary rounded-full px-4 py-1.5 text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5"
          >
            <ShieldAlert className="h-3.5 w-3.5 stroke-[2]" />
            <span>Simulate Restricted Egress</span>
          </button>
        </div>
      </div>

      {/* Live 60fps HTML5 Canvas Stage */}
      <div className="rounded-xl border desk-border bg-[#040814]/65 overflow-x-auto p-2 sm:p-3">
        <canvas
          ref={canvasRef}
          data-firewall-canvas="true"
          className="w-full min-w-[680px] h-auto block"
          style={{ aspectRatio: "960 / 290" }}
        />
      </div>

      {/* Scrolling ECU-Style Hex Telemetry Console */}
      <div className="rounded-xl border desk-border bg-[#030610]/72 px-4 py-3 font-mono text-[11px] space-y-1.5 overflow-hidden">
        <div className="flex items-center justify-between text-[11px] border-b desk-border pb-1.5 mb-2">
          <span className="inline-flex items-center gap-2 tone-sage">
            <ShieldCheck className="h-3.5 w-3.5 stroke-[1.8]" />
            <span>EgressGuard Telemetry Console · 0B Restricted Egress</span>
          </span>
          <span className="ink-muted">
            {tocOffset !== null
              ? `TOC Offset +${tocOffset} (pdf = folio + ${tocOffset})`
              : `Profile: ${profileLabel}`}
          </span>
        </div>

        <div className="space-y-1 max-h-[88px] overflow-y-auto no-scrollbar">
          {logs.map((entry) => (
            <div
              key={entry.id}
              data-egress-blocked={entry.kind === "blocked" ? "true" : undefined}
              className={
                entry.kind === "blocked"
                  ? "tone-vermilion truncate font-medium"
                  : entry.kind === "inbound"
                    ? "tone-sage truncate"
                    : "ink-muted truncate"
              }
            >
              {entry.line}
            </div>
          ))}
        </div>

        {lastBlocked && (
          <p className="sr-only" data-egress-status="intercepted">
            INTERCEPTED · SecurityEgressViolation · 0B transmitted
          </p>
        )}
      </div>
        </div>
    </SpotlightGlass>
  );
}
