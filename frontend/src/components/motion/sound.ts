"use client";

/**
 * Pure Web Audio API tactile micro-synthesizer (zero external audio assets).
 * Always defaults OFF / muted until toggled on via the top-bar SFX switch.
 */

let audioCtx: AudioContext | null = null;
let sfxEnabled = false;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtor) return null;
    try {
      audioCtx = new AudioCtor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function setSfxEnabled(enabled: boolean) {
  sfxEnabled = enabled;
  if (enabled) {
    // Prime context on user gesture
    getCtx();
  }
}

export function isSfxEnabled(): boolean {
  return sfxEnabled;
}

/** Soft 18ms glass tap for tab switches & chip toggles. */
export function playGlassTap() {
  if (!sfxEnabled) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(640, now);
  osc.frequency.exponentialRampToValueAtTime(280, now + 0.018);
  gain.gain.setValueAtTime(0.035, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.028);
}

/** Subtle resonant chord on conflict unlock or SHA-256 chain verify. */
export function playVerifyChord() {
  if (!sfxEnabled) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const freqs = [523.25, 659.25, 987.77]; // C5, E5, B5 airy maj7
  freqs.forEach((f, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(f, now + idx * 0.035);
    gain.gain.setValueAtTime(0.0001, now + idx * 0.035);
    gain.gain.linearRampToValueAtTime(0.024, now + idx * 0.035 + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.035 + 0.42);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.035);
    osc.stop(now + idx * 0.035 + 0.46);
  });
}

/** Low damped thud on HARD_BLOCK / restricted egress interception. */
export function playBlockThud() {
  if (!sfxEnabled) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(145, now);
  osc.frequency.exponentialRampToValueAtTime(48, now + 0.16);
  gain.gain.setValueAtTime(0.09, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.22);
}

/** Delicate high crystalline tick on laser scan / linter token catch. */
export function playScanTick() {
  if (!sfxEnabled) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(1180, now);
  osc.frequency.exponentialRampToValueAtTime(760, now + 0.032);
  gain.gain.setValueAtTime(0.018, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.042);
}
