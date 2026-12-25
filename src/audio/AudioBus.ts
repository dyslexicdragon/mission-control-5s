"use client";

import type { AudioBus as AudioBusContract, SceneSound, UiSound } from "@/contracts/loop1";
import { DeckAmbientEngine, type AmbientAudioState } from "./deckAmbientAudio";

const MUTE_KEY = "mc5s_audio_muted";
const VOLUME_KEY = "mc5s_audio_volume";

export interface ExtendedAudioBus extends AudioBusContract {
  isMuted: () => boolean;
  getVolume: () => number;
  subscribe: (listener: () => void) => () => void;
  playHolodeckShimmer: () => void;
  playWarpEngage: () => void;
  playWarpDropout: () => void;
  setAmbientDeck: (deckId: string | null) => void;
  setAmbientDucking: (ducked: boolean) => void;
  getAmbientState: () => AmbientAudioState;
}

class StarshipAudioBus implements ExtendedAudioBus {
  private ctx: AudioContext | null = null;
  private muted = false;
  private volume = 0.7;
  private listeners = new Set<() => void>();
  private hydrated = false;
  private ambient = new DeckAmbientEngine();

  private hydrate(): void {
    if (this.hydrated || typeof window === "undefined") return;
    this.hydrated = true;
    try {
      const savedMute = window.localStorage.getItem(MUTE_KEY);
      if (savedMute === "true") this.muted = true;
      const savedVol = window.localStorage.getItem(VOLUME_KEY);
      if (savedVol !== null) {
        const parsed = Number(savedVol);
        if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 2) {
          this.volume = parsed;
        }
      }
    } catch {
      // ignore storage errors in private contexts
    }
    this.ambient.syncAudioSettings(this.muted, this.volume);
  }

  private ensureContext(): AudioContext | null {
    this.hydrate();
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private notify(): void {
    this.listeners.forEach((fn) => fn());
  }

  unlock(): void {
    this.ensureContext();
    this.ambient.syncAudioSettings(this.muted, this.volume);
    this.ambient.unlock();
  }

  setAmbientDeck(deckId: string | null): void {
    this.hydrate();
    this.ambient.setDeck(deckId);
  }

  setAmbientDucking(ducked: boolean): void {
    this.hydrate();
    this.ambient.setDucked(ducked);
  }

  getAmbientState(): AmbientAudioState {
    this.hydrate();
    return this.ambient.getState();
  }

  isMuted(): boolean {
    this.hydrate();
    return this.muted;
  }

  getVolume(): number {
    this.hydrate();
    return this.volume;
  }

  setMuted(muted: boolean): void {
    this.hydrate();
    this.muted = muted;
    this.ambient.syncAudioSettings(this.muted, this.volume);
    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(MUTE_KEY, String(muted));
      }
    } catch {
      // ignore
    }
    this.notify();
  }

  setVolume(level: number): void {
    this.hydrate();
    this.volume = Math.max(0, Math.min(2, level));
    this.ambient.syncAudioSettings(this.muted, this.volume);
    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(VOLUME_KEY, String(this.volume));
      }
    } catch {
      // ignore
    }
    this.notify();
  }

  /**
   * Subtle procedural Holodeck materialization shimmer (Deck 8 Showcase environment swaps).
   * Honors the SFX mute state and only sounds after a user gesture has unlocked audio.
   */
  playHolodeckShimmer(): void {
    this.hydrate();
    if (this.muted || this.volume <= 0) return;
    // Called from the preset tap (a user gesture); unlock() may still be resuming the context.
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state !== "running") {
      ctx
        .resume()
        .then(() => {
          if (ctx.state === "running" && !this.isMuted()) this.emitHolodeckShimmer(ctx);
        })
        .catch(() => {});
      return;
    }
    this.emitHolodeckShimmer(ctx);
  }

  private emitHolodeckShimmer(ctx: AudioContext): void {
    const now = ctx.currentTime;
    const level = Math.min(this.volume, 1.5);

    // Airy rising shimmer: three soft sine partials sweeping upward
    const partials: Array<[number, number, number, number]> = [
      [520, 1560, 0.05, 0.0],
      [780, 2340, 0.035, 0.05],
      [1170, 3120, 0.022, 0.1],
    ];
    for (const [f0, f1, peak, delay] of partials) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      const t0 = now + delay;
      osc.frequency.setValueAtTime(f0, t0);
      osc.frequency.exponentialRampToValueAtTime(f1, t0 + 0.75);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(peak * level, t0 + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.95);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 1.0);
    }

    // Gentle filtered noise sparkle underneath
    const len = Math.floor(ctx.sampleRate * 0.9);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.setValueAtTime(2.2, now);
    bp.frequency.setValueAtTime(2400, now);
    bp.frequency.exponentialRampToValueAtTime(6800, now + 0.8);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now);
    ng.gain.linearRampToValueAtTime(0.03 * level, now + 0.15);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.92);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    gainPeak: number,
    delaySec = 0
  ): void {
    if (this.isMuted() || this.volume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + durationSec);
    }

    const scaledPeak = Math.min(0.45, gainPeak * Math.min(this.volume, 1.5));
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(scaledPeak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  /**
   * Cinematic Bridge warp-drive pair (Engage Warp Drive / Drop Out).
   * Honors the SFX mute state and volume; regular UI buttons keep the crisp ui-click.
   */
  playWarpEngage(): void {
    this.playWarpSound("engage");
  }

  playWarpDropout(): void {
    this.playWarpSound("dropout");
  }

  private playWarpSound(kind: "engage" | "dropout"): void {
    this.hydrate();
    if (this.muted || this.volume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state !== "running") {
      ctx
        .resume()
        .then(() => {
          if (ctx.state === "running" && !this.isMuted() && this.volume > 0) this.emitWarpSound(ctx, kind);
        })
        .catch(() => {});
      return;
    }
    this.emitWarpSound(ctx, kind);
  }

  private warpNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  private emitWarpSound(ctx: AudioContext, kind: "engage" | "dropout"): void {
    const now = ctx.currentTime;
    const level = Math.min(this.volume, 1.5);
    // Shared output bus with gentle limiting headroom so layered voices never clip.
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.9 * level, now);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.setValueAtTime(-6, now);
    limiter.knee.setValueAtTime(6, now);
    limiter.ratio.setValueAtTime(12, now);
    limiter.attack.setValueAtTime(0.003, now);
    limiter.release.setValueAtTime(0.12, now);
    master.connect(limiter);
    limiter.connect(ctx.destination);

    const env = (gain: GainNode, t0: number, peak: number, attack: number, end: number) => {
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
    };

    if (kind === "engage") {
      const dur = 0.85;
      // 1. Sub-bass swell
      const sub = ctx.createOscillator();
      const subG = ctx.createGain();
      sub.type = "sine";
      sub.frequency.setValueAtTime(38, now);
      sub.frequency.exponentialRampToValueAtTime(72, now + 0.55);
      env(subG, now, 0.32, 0.28, now + dur);
      sub.connect(subG);
      subG.connect(master);
      sub.start(now);
      sub.stop(now + dur + 0.05);

      // 2. Resonant bandpass air-rush sweep
      const rush = ctx.createBufferSource();
      rush.buffer = this.warpNoiseBuffer(ctx, dur + 0.05);
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.Q.setValueAtTime(3.2, now);
      bp.frequency.setValueAtTime(320, now);
      bp.frequency.exponentialRampToValueAtTime(4200, now + 0.6);
      const rushG = ctx.createGain();
      env(rushG, now, 0.26, 0.22, now + dur);
      rush.connect(bp);
      bp.connect(rushG);
      rushG.connect(master);
      rush.start(now);
      rush.stop(now + dur + 0.05);

      // 3. Rising warp-coil harmonic shimmer
      const shimmer: Array<[number, number, number, OscillatorType]> = [
        [220, 880, 0.07, "triangle"],
        [331, 1322, 0.05, "sine"],
        [442, 1768, 0.035, "sine"],
      ];
      for (const [f0, f1, peak, type] of shimmer) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(f0, now + 0.05);
        osc.frequency.exponentialRampToValueAtTime(f1, now + 0.7);
        env(g, now + 0.05, peak, 0.3, now + dur);
        osc.connect(g);
        g.connect(master);
        osc.start(now + 0.05);
        osc.stop(now + dur + 0.05);
      }
      return;
    }

    // Drop-out deceleration (~0.7 s)
    const dur = 0.7;
    // 1. Downward turbine pitch sweep
    const turbine = ctx.createOscillator();
    const turbineG = ctx.createGain();
    turbine.type = "sawtooth";
    turbine.frequency.setValueAtTime(520, now);
    turbine.frequency.exponentialRampToValueAtTime(70, now + 0.55);
    const tlp = ctx.createBiquadFilter();
    tlp.type = "lowpass";
    tlp.frequency.setValueAtTime(1800, now);
    tlp.frequency.exponentialRampToValueAtTime(260, now + 0.6);
    env(turbineG, now, 0.09, 0.03, now + 0.6);
    turbine.connect(tlp);
    tlp.connect(turbineG);
    turbineG.connect(master);
    turbine.start(now);
    turbine.stop(now + 0.65);

    // 2. Downward whoosh
    const whoosh = ctx.createBufferSource();
    whoosh.buffer = this.warpNoiseBuffer(ctx, dur + 0.05);
    const wbp = ctx.createBiquadFilter();
    wbp.type = "bandpass";
    wbp.Q.setValueAtTime(1.8, now);
    wbp.frequency.setValueAtTime(3600, now);
    wbp.frequency.exponentialRampToValueAtTime(240, now + 0.55);
    const whooshG = ctx.createGain();
    env(whooshG, now, 0.24, 0.025, now + 0.6);
    whoosh.connect(wbp);
    wbp.connect(whooshG);
    whooshG.connect(master);
    whoosh.start(now);
    whoosh.stop(now + 0.65);

    // 3. Soft resonant settle thump
    const thump = ctx.createOscillator();
    const thumpG = ctx.createGain();
    thump.type = "sine";
    const tT = now + 0.42;
    thump.frequency.setValueAtTime(110, tT);
    thump.frequency.exponentialRampToValueAtTime(42, tT + 0.24);
    env(thumpG, tT, 0.3, 0.015, now + dur);
    thump.connect(thumpG);
    thumpG.connect(master);
    thump.start(tT);
    thump.stop(now + dur + 0.05);
  }

  /** Crisp UI click/confirm/error for plain buttons — never a big scene effect. */
  playUi(sound: UiSound): void {
    if (this.isMuted()) return;
    switch (sound) {
      case "ui-click":
        this.tone(1120, 860, 0.045, "triangle", 0.09);
        break;
      case "ui-confirm":
        this.tone(740, 880, 0.055, "sine", 0.1);
        this.tone(1040, 1180, 0.07, "sine", 0.09, 0.055);
        break;
      case "ui-error":
        this.tone(280, 190, 0.11, "sawtooth", 0.09);
        break;
    }
  }

  /** Big 3D-moment effects only; ignores calls whose context is not "3d-moment". */
  playScene(sound: SceneSound, context: "3d-moment"): void {
    if (context !== "3d-moment" || this.isMuted()) return;
    switch (sound) {
      case "deck-transition":
        this.tone(220, 440, 0.24, "sine", 0.12);
        this.tone(440, 660, 0.2, "triangle", 0.08, 0.08);
        break;
      case "msd-jump":
        this.tone(330, 520, 0.16, "triangle", 0.11);
        this.tone(660, 880, 0.18, "sine", 0.09, 0.1);
        break;
      case "panel-open-3d":
        this.tone(420, 780, 0.12, "sine", 0.1);
        break;
      case "panel-close-3d":
        this.tone(640, 320, 0.1, "sine", 0.08);
        break;
      case "holodeck-materialize":
        this.tone(320, 1280, 0.34, "sine", 0.1);
        this.tone(640, 1560, 0.3, "triangle", 0.07, 0.06);
        break;
      case "holodeck-dematerialize":
        this.tone(1180, 260, 0.28, "sine", 0.09);
        break;
      case "alert-klaxon":
        this.tone(540, 420, 0.22, "sawtooth", 0.11);
        this.tone(540, 420, 0.22, "sawtooth", 0.11, 0.26);
        break;
    }
  }
}

let singleton: ExtendedAudioBus | null = null;

export function getAudioBus(): ExtendedAudioBus {
  if (!singleton) {
    singleton = new StarshipAudioBus();
    if (typeof window !== "undefined") {
      (window as unknown as { __mc5sAudioBus?: ExtendedAudioBus }).__mc5sAudioBus = singleton;
    }
  }
  return singleton;
}
