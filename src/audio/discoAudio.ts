// Privacy-wall-clean Bridge disco audio with transport controls. Generic strings only; no external URLs in shell code.
import type { ExtendedAudioBus } from "./AudioBus";

export const DISCO_GROOVE_BPM = 118;
const TRACK_ENDPOINT = "/api/v5/bridge/disco-track";

export type DiscoAudioSource = "off" | "groove" | "track";

export interface DiscoStartOptions {
  mode: "live" | "mock" | string;
  /** Optional personal track URL supplied by a live-mode prop. */
  trackUrl?: string | null;
}

export interface DiscoTrackInfo {
  id: string;
  title: string;
  kind: "personal" | "groove";
  bpm: number;
  durationSec: number;
  url?: string;
}

export interface DiscoTransportState {
  playing: boolean;
  source: DiscoAudioSource;
  tracks: readonly DiscoTrackInfo[];
  currentIndex: number;
  currentTrack: DiscoTrackInfo;
  currentTimeSec: number;
  durationSec: number;
}

interface GrooveSpec {
  id: string;
  title: string;
  bpm: number;
  durationSec: number;
  roots: readonly [number, number, number, number];
  chords: readonly [readonly number[], readonly number[], readonly number[], readonly number[]];
  bassPattern: Record<number, number>;
  stabSteps: readonly number[];
  wave: OscillatorType;
}

const BUILTIN_GROOVES: readonly GrooveSpec[] = [
  {
    id: "starship-funk",
    title: "Starship Funk",
    bpm: 118,
    durationSec: 200,
    roots: [33, 29, 36, 31], // A1, F1, C2, G1
    chords: [
      [57, 60, 64, 67],
      [53, 57, 60, 64],
      [48, 52, 55, 59],
      [55, 59, 62, 65],
    ],
    bassPattern: { 0: 0, 3: 12, 6: 0, 7: 10, 8: 12, 11: 0, 14: 7 },
    stabSteps: [6, 10, 14],
    wave: "sawtooth",
  },
  {
    id: "warp-boogie",
    title: "Warp Boogie",
    bpm: 124,
    durationSec: 192,
    roots: [38, 34, 36, 33], // D2, Bb1, C2, A1
    chords: [
      [62, 65, 69, 72],
      [58, 62, 65, 69],
      [60, 64, 67, 70],
      [57, 60, 64, 67],
    ],
    bassPattern: { 0: 0, 2: 12, 4: 0, 6: 10, 8: 12, 10: 7, 12: 0, 14: 12 },
    stabSteps: [2, 6, 12, 14],
    wave: "square",
  },
  {
    id: "ten-forward-groove",
    title: "Ten Forward Groove",
    bpm: 112,
    durationSec: 210,
    roots: [40, 36, 38, 35], // E2, C2, D2, B1
    chords: [
      [64, 67, 71, 74],
      [60, 64, 67, 71],
      [62, 66, 69, 72],
      [59, 62, 66, 69],
    ],
    bassPattern: { 0: 0, 3: 7, 6: 12, 8: 0, 11: 10, 14: 7 },
    stabSteps: [4, 10, 14],
    wave: "triangle",
  },
  {
    id: "nebula-pulse",
    title: "Nebula Pulse",
    bpm: 128,
    durationSec: 184,
    roots: [36, 32, 34, 31], // C2, Ab1, Bb1, G1
    chords: [
      [60, 63, 67, 70],
      [56, 60, 63, 67],
      [58, 62, 65, 68],
      [55, 58, 62, 65],
    ],
    bassPattern: { 0: 0, 2: 12, 4: 7, 6: 12, 8: 0, 10: 10, 12: 7, 14: 12 },
    stabSteps: [0, 6, 10, 14],
    wave: "sawtooth",
  },
];

function builtinTrackList(): DiscoTrackInfo[] {
  return BUILTIN_GROOVES.map((g) => ({
    id: g.id,
    title: g.title,
    kind: "groove",
    bpm: g.bpm,
    durationSec: g.durationSec,
  }));
}

function grooveById(id: string): GrooveSpec {
  return BUILTIN_GROOVES.find((g) => g.id === id) ?? BUILTIN_GROOVES[0];
}

class DiscoAudioPlayer {
  private bus: ExtendedAudioBus | null = null;
  private unsubscribe: (() => void) | null = null;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private timer: number | null = null;
  private uiTick: number | null = null;
  private step = 0;
  private nextTime = 0;
  private liveNodes = new Set<AudioScheduledSourceNode>();
  private el: HTMLAudioElement | null = null;
  private playing = false;
  private source: DiscoAudioSource = "off";
  private session = 0;

  private tracks: DiscoTrackInfo[] = builtinTrackList();
  private currentIndex = 0;
  private grooveElapsedSec = 0;
  private grooveStartedWallMs = 0;
  private listeners = new Set<() => void>();
  private lastMode: string = "mock";

  private notify(): void {
    this.listeners.forEach((fn) => fn());
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): DiscoTransportState {
    const currentTrack = this.tracks[this.currentIndex] ?? this.tracks[0];
    let currentTimeSec = 0;
    let durationSec = currentTrack.durationSec;

    if (this.source === "track" && this.el) {
      currentTimeSec = Number.isFinite(this.el.currentTime) ? this.el.currentTime : 0;
      if (Number.isFinite(this.el.duration) && this.el.duration > 0) {
        durationSec = this.el.duration;
      }
    } else if (this.playing && this.source === "groove") {
      const wallDelta = Math.max(0, (Date.now() - this.grooveStartedWallMs) / 1000);
      currentTimeSec = (this.grooveElapsedSec + wallDelta) % Math.max(1, durationSec);
    } else {
      currentTimeSec = this.grooveElapsedSec % Math.max(1, durationSec);
    }

    return {
      playing: this.playing,
      source: this.source,
      tracks: this.tracks,
      currentIndex: this.currentIndex,
      currentTrack,
      currentTimeSec,
      durationSec,
    };
  }

  private ensureCtx(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  private applyMute(): void {
    if (!this.bus) return;
    const silent = this.bus.isMuted() || this.bus.getVolume() <= 0;
    const vol = Math.max(0, Math.min(1, this.bus.getVolume()));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(silent ? 0 : 0.55 * vol, this.ctx.currentTime, 0.03);
    }
    if (this.el) {
      this.el.muted = silent;
      this.el.volume = Math.min(1, 0.8 * vol);
    }
  }

  private upsertPersonalTracks(items: { url: string; title?: string }[]): void {
    const personal: DiscoTrackInfo[] = items.map((it, idx) => ({
      id: "personal-" + String(idx + 1),
      title: it.title && it.title.trim() ? it.title.trim() : items.length > 1 ? "Personal Track " + String(idx + 1) : "Personal Disco Mix",
      kind: "personal",
      bpm: DISCO_GROOVE_BPM,
      durationSec: 200,
      url: it.url,
    }));
    this.tracks = [...personal, ...builtinTrackList()];
  }

  private startUiTick(): void {
    if (this.uiTick !== null || typeof window === "undefined") return;
    this.uiTick = window.setInterval(() => {
      if (this.playing) this.notify();
    }, 250);
  }

  private stopGrooveTimerOnly(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    const nodes = Array.from(this.liveNodes);
    this.liveNodes.clear();
    const stopAt = this.ctx ? this.ctx.currentTime + 0.06 : 0;
    for (const n of nodes) {
      try {
        n.stop(stopAt);
      } catch {
        // already stopped
      }
    }
  }

  /** Must be called synchronously inside the Disco button click (user gesture). */
  start(bus: ExtendedAudioBus, opts: DiscoStartOptions): void {
    this.stop();
    this.bus = bus;
    this.lastMode = opts.mode;
    this.playing = true;
    const mySession = ++this.session;
    this.unsubscribe = bus.subscribe(() => this.applyMute());
    this.startUiTick();

    if (opts.mode === "live") {
      // Unlock an <audio> element inside the gesture so later play() is allowed.
      const el = new Audio();
      el.loop = true;
      el.preload = "auto";
      this.el = el;
      this.applyMute();

      if (opts.trackUrl) {
        this.upsertPersonalTracks([{ url: opts.trackUrl }]);
        this.currentIndex = 0;
        this.playTrack(el, opts.trackUrl, mySession);
        this.notify();
      } else {
        fetch(TRACK_ENDPOINT, { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then((json: unknown) => {
            if (mySession !== this.session || !this.playing) return;
            const parsed: { url: string; title?: string }[] = [];
            if (json && typeof json === "object") {
              const obj = json as { trackUrl?: unknown; title?: unknown; tracks?: unknown };
              if (Array.isArray(obj.tracks)) {
                for (const t of obj.tracks) {
                  if (t && typeof t === "object" && typeof (t as { url?: unknown }).url === "string") {
                    const row = t as { url: string; title?: unknown };
                    parsed.push({
                      url: row.url,
                      title: typeof row.title === "string" ? row.title : undefined,
                    });
                  }
                }
              }
              if (parsed.length === 0 && typeof obj.trackUrl === "string") {
                parsed.push({
                  url: obj.trackUrl,
                  title: typeof obj.title === "string" ? obj.title : undefined,
                });
              }
            }
            if (parsed.length > 0) {
              this.upsertPersonalTracks(parsed);
              this.currentIndex = 0;
              this.playTrack(el, parsed[0].url, mySession);
            } else {
              this.tracks = builtinTrackList();
              this.currentIndex = 0;
              this.startGroove(0);
            }
            this.notify();
          })
          .catch(() => {
            if (mySession === this.session && this.playing) {
              this.tracks = builtinTrackList();
              this.currentIndex = 0;
              this.startGroove(0);
              this.notify();
            }
          });
      }
      return;
    }

    this.tracks = builtinTrackList();
    this.currentIndex = Math.min(this.currentIndex, this.tracks.length - 1);
    this.startGroove(0);
    this.notify();
  }

  /** Switch to a specific track by index or id. */
  selectTrack(indexOrId: number | string, busOverride?: ExtendedAudioBus): void {
    const idx =
      typeof indexOrId === "number"
        ? ((indexOrId % this.tracks.length) + this.tracks.length) % this.tracks.length
        : this.tracks.findIndex((t) => t.id === indexOrId);
    if (idx < 0 || idx >= this.tracks.length) return;

    this.currentIndex = idx;
    this.grooveElapsedSec = 0;
    this.grooveStartedWallMs = Date.now();

    if (!this.playing && busOverride) {
      this.bus = busOverride;
      this.playing = true;
      this.unsubscribe = busOverride.subscribe(() => this.applyMute());
      this.startUiTick();
    }

    if (this.playing) {
      const track = this.tracks[this.currentIndex];
      const mySession = ++this.session;
      if (track.kind === "personal" && track.url) {
        this.stopGrooveTimerOnly();
        if (!this.el) {
          this.el = new Audio();
          this.el.loop = true;
          this.el.preload = "auto";
        }
        this.playTrack(this.el, track.url, mySession);
      } else {
        if (this.el) {
          try {
            this.el.pause();
          } catch {
            // ignore
          }
        }
        this.stopGrooveTimerOnly();
        this.startGroove(0);
      }
    }
    this.notify();
  }

  nextTrack(busOverride?: ExtendedAudioBus): void {
    this.selectTrack((this.currentIndex + 1) % this.tracks.length, busOverride);
  }

  prevTrack(busOverride?: ExtendedAudioBus): void {
    this.selectTrack((this.currentIndex - 1 + this.tracks.length) % this.tracks.length, busOverride);
  }

  /** Seek to an absolute timestamp in seconds on the current track. */
  seekTo(seconds: number): void {
    const state = this.getState();
    const clamped = Math.max(0, Math.min(Math.max(0, state.durationSec - 0.5), seconds));

    if (this.source === "track" && this.el) {
      try {
        this.el.currentTime = clamped;
      } catch {
        // ignore if metadata not yet loaded
      }
    } else {
      const spec = grooveById(state.currentTrack.id);
      const stepSec = 60 / spec.bpm / 4;
      this.grooveElapsedSec = clamped;
      this.grooveStartedWallMs = Date.now();
      this.step = Math.floor(clamped / stepSec);
    }
    this.notify();
  }

  /** Relative seek (e.g., -10 for Rewind, +10 for Fast Forward). */
  seekBy(deltaSeconds: number): void {
    const st = this.getState();
    this.seekTo(st.currentTimeSec + deltaSeconds);
  }

  private playTrack(el: HTMLAudioElement, url: string, mySession: number): void {
    try {
      el.src = url;
      el.currentTime = 0;
      this.applyMute();
      el.onloadedmetadata = () => {
        if (mySession === this.session && Number.isFinite(el.duration) && el.duration > 0) {
          const t = this.tracks[this.currentIndex];
          if (t && t.kind === "personal") {
            t.durationSec = Math.round(el.duration);
          }
          this.notify();
        }
      };
      el.play()
        .then(() => {
          if (mySession !== this.session || !this.playing) {
            el.pause();
            return;
          }
          this.source = "track";
          this.notify();
        })
        .catch(() => {
          if (mySession === this.session && this.playing) {
            const firstGrooveIdx = this.tracks.findIndex((t) => t.kind === "groove");
            if (firstGrooveIdx >= 0) this.currentIndex = firstGrooveIdx;
            this.startGroove(0);
            this.notify();
          }
        });
      el.onerror = () => {
        if (mySession === this.session && this.playing && this.source !== "groove") {
          const firstGrooveIdx = this.tracks.findIndex((t) => t.kind === "groove");
          if (firstGrooveIdx >= 0) this.currentIndex = firstGrooveIdx;
          this.startGroove(0);
          this.notify();
        }
      };
    } catch {
      if (mySession === this.session && this.playing) {
        this.startGroove(0);
        this.notify();
      }
    }
  }

  private startGroove(startAtSec: number): void {
    if (!this.playing) return;
    if (this.el) {
      try {
        this.el.pause();
      } catch {
        // ignore
      }
    }
    this.stopGrooveTimerOnly();
    const ctx = this.ensureCtx();
    const spec = grooveById(this.tracks[this.currentIndex]?.id ?? BUILTIN_GROOVES[0].id);
    const stepSec = 60 / spec.bpm / 4;

    this.source = "groove";
    this.grooveElapsedSec = startAtSec;
    this.grooveStartedWallMs = Date.now();
    this.step = Math.floor(startAtSec / stepSec);

    if (!ctx) return;
    if (!this.master) {
      this.master = ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(ctx.destination);
    }
    if (!this.noiseBuf) {
      const len = Math.floor(ctx.sampleRate * 0.3);
      this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    this.nextTime = ctx.currentTime + 0.06;
    this.applyMute();
    this.timer = window.setInterval(() => this.schedule(), 25);
    this.schedule();
  }

  private trackNode<T extends AudioScheduledSourceNode>(node: T): T {
    this.liveNodes.add(node);
    node.onended = () => this.liveNodes.delete(node);
    return node;
  }

  private schedule(): void {
    if (!this.playing || !this.ctx || !this.master) return;
    const spec = grooveById(this.tracks[this.currentIndex]?.id ?? BUILTIN_GROOVES[0].id);
    const stepSec = 60 / spec.bpm / 4;
    const ahead = 0.14;
    while (this.nextTime < this.ctx.currentTime + ahead) {
      this.triggerStep(this.step, this.nextTime, spec, stepSec);
      this.nextTime += stepSec;
      this.step = (this.step + 1) % 64;
    }
  }

  private kick(t: number): void {
    if (!this.ctx || !this.master) return;
    const osc = this.trackNode(this.ctx.createOscillator());
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.13);
    g.gain.setValueAtTime(0.85, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  private clap(t: number): void {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const src = this.trackNode(this.ctx.createBufferSource());
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1350, t);
    bp.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    src.connect(bp).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + 0.16);
  }

  private hat(t: number, open: boolean): void {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const src = this.trackNode(this.ctx.createBufferSource());
    src.buffer = this.noiseBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(7500, t);
    const g = this.ctx.createGain();
    const dur = open ? 0.18 : 0.045;
    g.gain.setValueAtTime(open ? 0.22 : 0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(hp).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  private bass(t: number, midi: number, dur: number, wave: OscillatorType): void {
    if (!this.ctx || !this.master) return;
    const osc = this.trackNode(this.ctx.createOscillator());
    const lp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(440 * Math.pow(2, (midi - 69) / 12), t);
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(640, t);
    lp.frequency.exponentialRampToValueAtTime(180, t + dur);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(lp).connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private stab(t: number, notes: readonly number[]): void {
    if (!this.ctx || !this.master) return;
    const g = this.ctx.createGain();
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(2200, t);
    lp.frequency.exponentialRampToValueAtTime(650, t + 0.18);
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    lp.connect(g).connect(this.master);
    for (const midi of notes) {
      const osc = this.trackNode(this.ctx.createOscillator());
      osc.type = "triangle";
      osc.frequency.setValueAtTime(440 * Math.pow(2, (midi - 69) / 12), t);
      osc.connect(lp);
      osc.start(t);
      osc.stop(t + 0.22);
    }
  }

  private triggerStep(step: number, t: number, spec: GrooveSpec, stepSec: number): void {
    const s = step % 16;
    const bar = Math.floor(step / 16) % 4;

    if (s % 4 === 0) this.kick(t);
    if (s === 4 || s === 12) this.clap(t);
    if (s % 4 === 2) this.hat(t, true);
    else if (s % 2 === 1) this.hat(t, false);

    const root = spec.roots[bar];
    if (s in spec.bassPattern && s !== 0) {
      this.bass(t, root + spec.bassPattern[s], stepSec * 1.6, spec.wave);
    }
    if (s === 0 && bar % 2 === 1) {
      this.bass(t, root, stepSec * 1.4, spec.wave);
    }

    if (spec.stabSteps.includes(s)) {
      this.stab(t, spec.chords[bar]);
    }
  }

  /** Stops everything: timers, oscillators, and any <audio> track. */
  stop(): void {
    this.session++;
    this.playing = false;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    if (this.uiTick !== null) {
      window.clearInterval(this.uiTick);
      this.uiTick = null;
    }
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
    if (this.master && this.ctx) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
    const nodes = Array.from(this.liveNodes);
    this.liveNodes.clear();
    const stopAt = this.ctx ? this.ctx.currentTime + 0.25 : 0;
    for (const n of nodes) {
      try {
        n.stop(stopAt);
      } catch {
        // already stopped
      }
    }
    if (this.el) {
      try {
        this.el.pause();
        this.el.removeAttribute("src");
        this.el.load();
      } catch {
        // ignore
      }
      this.el.onerror = null;
      this.el = null;
    }
    this.source = "off";
    this.grooveElapsedSec = 0;
    this.notify();
  }

  isPlaying(): boolean {
    return this.playing;
  }

  getSource(): DiscoAudioSource {
    return this.source;
  }

  getMode(): string {
    return this.lastMode;
  }
}

let singleton: DiscoAudioPlayer | null = null;

export function getDiscoAudio(): DiscoAudioPlayer {
  if (!singleton) singleton = new DiscoAudioPlayer();
  return singleton;
}
