"use client";

import { getWarpCorePulseState } from "@/engine/warpCore3d";

export type AmbientDeckKey =
  | "bridge"
  | "ready-room"
  | "engineering"
  | "crew-computer"
  | "tactical"
  | "env-comms"
  | "specialty-bays"
  | "holodeck";

export interface AmbientAudioState {
  activeDeck: AmbientDeckKey | null;
  unlocked: boolean;
  muted: boolean;
  ducked: boolean;
  volume: number;
  engineeringPulseHz: number;
  gainTarget: number;
}

interface DeckChannel {
  deck: AmbientDeckKey;
  gain: GainNode;
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
  pulseLfo?: OscillatorNode;
  audioEl?: HTMLAudioElement;
}

const CROSSFADE_SEC = 0.6;
const BASE_AMBIENT_LEVEL = 0.14;

export function normalizeAmbientDeck(deckId: string | null | undefined): AmbientDeckKey | null {
  if (!deckId) return null;
  switch (deckId) {
    case "bridge":
    case "ready-room":
    case "engineering":
    case "crew-computer":
    case "tactical":
    case "env-comms":
    case "specialty-bays":
    case "holodeck":
      return deckId;
    case "crew-core":
      return "crew-computer";
    default:
      return "bridge";
  }
}

export class DeckAmbientEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private activeDeck: AmbientDeckKey | null = null;
  private activeChannel: DeckChannel | null = null;
  private muted = false;
  private volume = 0.7;
  private ducked = false;
  private unlocked = false;
  private gestureAttached = false;
  private pulseSyncTimer: number | null = null;
  private personalUrls = new Map<AmbientDeckKey, string>();

  setPersonalTrackUrl(deckId: string, url: string | null): void {
    const key = normalizeAmbientDeck(deckId);
    if (!key) return;
    if (url) this.personalUrls.set(key, url);
    else this.personalUrls.delete(key);
  }

  getState(): AmbientAudioState {
    return {
      activeDeck: this.activeDeck,
      unlocked: this.unlocked,
      muted: this.muted,
      ducked: this.ducked,
      volume: this.volume,
      engineeringPulseHz: getWarpCorePulseState().pulseHz,
      gainTarget: this.computeMasterGain(),
    };
  }

  private computeMasterGain(): number {
    if (this.muted || this.volume <= 0 || !this.activeDeck) return 0;
    const vol = Math.max(0, Math.min(1.5, this.volume));
    const duckFactor = this.ducked ? 0.08 : 1.0;
    return BASE_AMBIENT_LEVEL * vol * duckFactor;
  }

  private attachGestureListeners(): void {
    if (this.gestureAttached || typeof window === "undefined") return;
    this.gestureAttached = true;
    const onGesture = () => {
      this.unlock();
    };
    window.addEventListener("pointerdown", onGesture, { once: true, passive: true });
    window.addEventListener("keydown", onGesture, { once: true, passive: true });
    window.addEventListener("touchstart", onGesture, { once: true, passive: true });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.setValueAtTime(0, this.ctx.currentTime);
        this.master.connect(this.ctx.destination);
      } catch {
        return null;
      }
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuf && this.noiseBuf.sampleRate === ctx.sampleRate) {
      return this.noiseBuf;
    }
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Smooth brown/pinkish noise for warm starship air bed
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = Math.max(-1, Math.min(1, last * 3.2));
    }
    this.noiseBuf = buf;
    return buf;
  }

  unlock(): void {
    this.unlocked = true;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.activeDeck && !this.activeChannel) {
      this.startDeckChannel(ctx, this.activeDeck);
    }
    this.applyMasterGain(CROSSFADE_SEC * 0.6);
  }

  syncAudioSettings(muted: boolean, volume: number): void {
    this.muted = muted;
    this.volume = volume;
    this.applyMasterGain(0.18);
  }

  setDucked(ducked: boolean): void {
    if (this.ducked === ducked) return;
    this.ducked = ducked;
    this.applyMasterGain(0.25);
  }

  setDeck(deckId: string | null): void {
    const next = normalizeAmbientDeck(deckId);
    this.attachGestureListeners();
    if (next === this.activeDeck && (this.activeChannel || !this.unlocked)) {
      return;
    }
    this.activeDeck = next;

    if (!this.unlocked) {
      // Wait for first user gesture to avoid NotAllowedError
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    this.fadeOutChannel(this.activeChannel, ctx);
    this.activeChannel = null;

    if (next) {
      this.startDeckChannel(ctx, next);
    }
    this.applyMasterGain(0.25);
  }

  private applyMasterGain(rampSec: number): void {
    const target = this.computeMasterGain();
    if (this.master && this.ctx) {
      const now = this.ctx.currentTime;
      const tau = Math.max(0.03, rampSec / 3);
      try {
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setTargetAtTime(target, now, tau);
      } catch {
        // ignore audio scheduling edge cases
      }
    }
    if (this.activeChannel?.audioEl) {
      this.activeChannel.audioEl.muted = this.muted || this.volume <= 0;
      this.activeChannel.audioEl.volume = Math.min(1, target * 2.2);
    }
  }

  private fadeOutChannel(channel: DeckChannel | null, ctx: AudioContext): void {
    if (!channel) return;
    const now = ctx.currentTime;
    try {
      channel.gain.gain.cancelScheduledValues(now);
      channel.gain.gain.setValueAtTime(Math.max(0.0001, channel.gain.gain.value), now);
      channel.gain.gain.linearRampToValueAtTime(0.0001, now + CROSSFADE_SEC);
    } catch {
      // ignore
    }

    const stopAt = now + CROSSFADE_SEC + 0.08;
    for (const src of channel.sources) {
      try {
        src.stop(stopAt);
      } catch {
        // already stopped
      }
    }

    if (channel.audioEl) {
      const el = channel.audioEl;
      window.setTimeout(() => {
        try {
          el.pause();
          el.src = "";
        } catch {
          // ignore
        }
      }, Math.round((CROSSFADE_SEC + 0.08) * 1000));
    }

    window.setTimeout(() => {
      for (const node of channel.nodes) {
        try {
          node.disconnect();
        } catch {
          // ignore
        }
      }
      try {
        channel.gain.disconnect();
      } catch {
        // ignore
      }
    }, Math.round((CROSSFADE_SEC + 0.14) * 1000));
  }

  private startDeckChannel(ctx: AudioContext, deck: AmbientDeckKey): void {
    if (!this.master) return;
    const now = ctx.currentTime;
    const channelGain = ctx.createGain();
    channelGain.gain.setValueAtTime(0.0001, now);
    channelGain.gain.linearRampToValueAtTime(1.0, now + CROSSFADE_SEC);
    channelGain.connect(this.master);

    const sources: AudioScheduledSourceNode[] = [];
    const nodes: AudioNode[] = [];
    let pulseLfo: OscillatorNode | undefined;

    const addOsc = (
      type: OscillatorType,
      freq: number,
      gainLevel: number,
      dest: AudioNode
    ): { osc: OscillatorNode; gain: GainNode } => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(gainLevel, now);
      osc.connect(g);
      g.connect(dest);
      osc.start(now);
      sources.push(osc);
      nodes.push(osc, g);
      return { osc, gain: g };
    };

    const addFilteredAir = (
      filterType: BiquadFilterType,
      freq: number,
      q: number,
      gainLevel: number,
      dest: AudioNode
    ): void => {
      const src = ctx.createBufferSource();
      src.buffer = this.ensureNoiseBuffer(ctx);
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(freq, now);
      filter.Q.setValueAtTime(q, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(gainLevel, now);
      src.connect(filter);
      filter.connect(g);
      g.connect(dest);
      src.start(now);
      sources.push(src);
      nodes.push(src, filter, g);
    };

    if (deck === "engineering") {
      // Deep Star Trek warp-core rhythmic throb/pulse + warm low engine hum
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(165, now);
      lp.Q.setValueAtTime(1.1, now);
      lp.connect(channelGain);
      nodes.push(lp);

      addOsc("sine", 55, 0.55, lp);
      addOsc("triangle", 82.4, 0.22, lp);
      addFilteredAir("lowpass", 135, 0.7, 0.35, channelGain);

      // Rhythmic warp-core harmonic throb synced to live 3D Warp Core pulseHz
      const pulseBus = ctx.createGain();
      pulseBus.gain.setValueAtTime(0.32, now);
      const pulseFilter = ctx.createBiquadFilter();
      pulseFilter.type = "bandpass";
      pulseFilter.frequency.setValueAtTime(128, now);
      pulseFilter.Q.setValueAtTime(2.2, now);
      pulseBus.connect(pulseFilter);
      pulseFilter.connect(channelGain);
      nodes.push(pulseBus, pulseFilter);

      addOsc("sine", 110, 0.6, pulseBus);
      addOsc("triangle", 165, 0.26, pulseBus);

      const lfo = ctx.createOscillator();
      const lfoDepth = ctx.createGain();
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(getWarpCorePulseState().pulseHz, now);
      lfoDepth.gain.setValueAtTime(0.24, now);
      lfo.connect(lfoDepth);
      lfoDepth.connect(pulseBus.gain);
      lfo.start(now);
      sources.push(lfo);
      nodes.push(lfo, lfoDepth);
      pulseLfo = lfo;
      this.ensurePulseSyncTimer();
    } else if (deck === "bridge") {
      // Classic soft starship bridge hum + distant telemetry shimmer
      addFilteredAir("lowpass", 185, 0.8, 0.45, channelGain);
      addOsc("sine", 65.4, 0.32, channelGain);
      addOsc("sine", 130.8, 0.1, channelGain);

      const shimmerGain = ctx.createGain();
      shimmerGain.gain.setValueAtTime(0.035, now);
      shimmerGain.connect(channelGain);
      nodes.push(shimmerGain);
      addOsc("sine", 523.25, 0.5, shimmerGain);
      const shimmerLfo = ctx.createOscillator();
      const shimmerDepth = ctx.createGain();
      shimmerLfo.frequency.setValueAtTime(0.14, now);
      shimmerDepth.gain.setValueAtTime(0.025, now);
      shimmerLfo.connect(shimmerDepth);
      shimmerDepth.connect(shimmerGain.gain);
      shimmerLfo.start(now);
      sources.push(shimmerLfo);
      nodes.push(shimmerLfo, shimmerDepth);
    } else if (deck === "env-comms") {
      // Spacious, quiet observatory cosmic drone
      const padFilter = ctx.createBiquadFilter();
      padFilter.type = "lowpass";
      padFilter.frequency.setValueAtTime(420, now);
      padFilter.connect(channelGain);
      nodes.push(padFilter);

      addOsc("sine", 110, 0.28, padFilter);
      addOsc("sine", 164.81, 0.2, padFilter);
      addOsc("sine", 220, 0.12, padFilter);
      addOsc("sine", 329.63, 0.06, padFilter);
      addFilteredAir("bandpass", 260, 1.2, 0.18, channelGain);

      const drift = ctx.createOscillator();
      const driftDepth = ctx.createGain();
      drift.frequency.setValueAtTime(0.08, now);
      driftDepth.gain.setValueAtTime(90, now);
      drift.connect(driftDepth);
      driftDepth.connect(padFilter.frequency);
      drift.start(now);
      sources.push(drift);
      nodes.push(drift, driftDepth);
    } else if (deck === "crew-computer") {
      // Subtle rhythmic computer-core hum + faint crystalline data floor
      const coreBus = ctx.createGain();
      coreBus.gain.setValueAtTime(0.32, now);
      coreBus.connect(channelGain);
      nodes.push(coreBus);

      addOsc("sine", 73.42, 0.52, coreBus);
      addOsc("triangle", 146.83, 0.16, coreBus);

      const coreLfo = ctx.createOscillator();
      const coreDepth = ctx.createGain();
      coreLfo.frequency.setValueAtTime(1.15, now);
      coreDepth.gain.setValueAtTime(0.12, now);
      coreLfo.connect(coreDepth);
      coreDepth.connect(coreBus.gain);
      coreLfo.start(now);
      sources.push(coreLfo);
      nodes.push(coreLfo, coreDepth);

      const dataFilter = ctx.createBiquadFilter();
      dataFilter.type = "bandpass";
      dataFilter.frequency.setValueAtTime(920, now);
      dataFilter.Q.setValueAtTime(3.0, now);
      dataFilter.connect(channelGain);
      nodes.push(dataFilter);
      addOsc("sine", 880, 0.025, dataFilter);
      addFilteredAir("lowpass", 170, 0.7, 0.28, channelGain);
    } else if (deck === "holodeck") {
      // Clean holographic emitter hum — smooth airy resonant shimmer
      const holoFilter = ctx.createBiquadFilter();
      holoFilter.type = "bandpass";
      holoFilter.frequency.setValueAtTime(340, now);
      holoFilter.Q.setValueAtTime(1.4, now);
      holoFilter.connect(channelGain);
      nodes.push(holoFilter);

      addOsc("sine", 130.81, 0.28, holoFilter);
      addOsc("sine", 196.0, 0.2, holoFilter);
      addOsc("triangle", 392.0, 0.08, holoFilter);
      addFilteredAir("bandpass", 440, 1.5, 0.2, channelGain);

      const breathe = ctx.createOscillator();
      const breatheDepth = ctx.createGain();
      breathe.frequency.setValueAtTime(0.18, now);
      breatheDepth.gain.setValueAtTime(75, now);
      breathe.connect(breatheDepth);
      breatheDepth.connect(holoFilter.frequency);
      breathe.start(now);
      sources.push(breathe);
      nodes.push(breathe, breatheDepth);
    } else {
      // Ready Room, Tactical, Specialty Bays — gentle starship deck ambient bed
      const baseFreq = deck === "tactical" ? 61.74 : deck === "specialty-bays" ? 73.42 : 69.3;
      addFilteredAir("lowpass", 175, 0.75, 0.36, channelGain);
      addOsc("sine", baseFreq, 0.3, channelGain);
      addOsc("sine", baseFreq * 2, 0.09, channelGain);
    }

    // Optional personal-pack audio layer if explicitly registered (never fails when absent)
    let audioEl: HTMLAudioElement | undefined;
    const personalUrl = this.personalUrls.get(deck);
    if (personalUrl && typeof Audio !== "undefined") {
      try {
        const el = new Audio(personalUrl);
        el.loop = true;
        el.muted = this.muted || this.volume <= 0;
        el.volume = Math.min(1, this.computeMasterGain() * 2.2);
        el.play().catch(() => {});
        audioEl = el;
      } catch {
        // graceful fallback to procedural synth only
      }
    }

    this.activeChannel = {
      deck,
      gain: channelGain,
      sources,
      nodes,
      pulseLfo,
      audioEl,
    };
  }

  private ensurePulseSyncTimer(): void {
    if (this.pulseSyncTimer !== null || typeof window === "undefined") return;
    this.pulseSyncTimer = window.setInterval(() => {
      if (!this.ctx || !this.activeChannel) return;
      if (this.activeChannel.deck === "engineering" && this.activeChannel.pulseLfo) {
        const hz = getWarpCorePulseState().pulseHz;
        try {
          this.activeChannel.pulseLfo.frequency.setTargetAtTime(hz, this.ctx.currentTime, 0.15);
        } catch {
          // ignore
        }
      }
    }, 250);
  }
}
