"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { ExtendedAudioBus } from "@/audio/AudioBus";
import {
  HOLODECK_PROTOTYPES,
  readPrototypeVotes,
  savePrototypeVote,
  type HolodeckPrototypeDef,
  type PrototypeId,
  type PrototypeVote,
} from "./prototypes";
import { HolodeckPresetBar } from "./HolodeckPresetBar";

export interface HolodeckShowcaseBayProps {
  audio: ExtendedAudioBus;
  activeId: PrototypeId | null;
  onSelectPrototype: (proto: HolodeckPrototypeDef | null) => void;
}

/* ---------- 6 Interactive Mini-Prototypes (Privacy-Wall Safe) ---------- */

function LegoficationMiniWidget() {
  const [gridSize, setGridSize] = useState<4 | 6 | 8>(6);
  const [palette, setPalette] = useState<"classic" | "mono" | "neon">("classic");

  const colors = useMemo(() => {
    if (palette === "mono") return ["#0f172a", "#334155", "#64748b", "#cbd5e1", "#f8fafc"];
    if (palette === "neon") return ["#facc15", "#22d3ee", "#a78bfa", "#34d399", "#fb7185"];
    return ["#dc2626", "#facc15", "#2563eb", "#f8fafc", "#1e293b"];
  }, [palette]);

  const cells = useMemo(() => {
    const out: string[] = [];
    for (let r = 0; r < gridSize; r++) {
      for (let c = 0; c < gridSize; c++) {
        const dist = Math.abs(r - (gridSize - 1) / 2) + Math.abs(c - (gridSize - 1) / 2);
        const idx = Math.floor(dist * 1.4 + (r % 2)) % colors.length;
        out.push(colors[idx]);
      }
    }
    return out;
  }, [gridSize, colors]);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {([4, 6, 8] as const).map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => setGridSize(sz)}
              className={
                "min-h-[44px] min-w-[44px] rounded-xl border px-2.5 text-xs font-bold transition " +
                (gridSize === sz
                  ? "border-amber-300 bg-amber-400/25 text-amber-100"
                  : "border-slate-700 bg-slate-900/90 text-slate-300 hover:border-amber-400/50")
              }
            >
              {sz}×{sz}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          {(
            [
              ["classic", "Classic ABS"],
              ["mono", "Mono"],
              ["neon", "Neon"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPalette(key)}
              className={
                "min-h-[44px] rounded-xl border px-2.5 text-[11px] font-bold transition " +
                (palette === key
                  ? "border-sky-300 bg-sky-500/25 text-sky-100"
                  : "border-slate-700 bg-slate-900/90 text-slate-300 hover:border-sky-400/50")
              }
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3 rounded-xl border border-amber-400/30 bg-slate-900/80 p-2.5">
        <div
          className="grid shrink-0 gap-1 rounded-lg border border-slate-700 bg-slate-950 p-1.5"
          style={{
            gridTemplateColumns: `repeat(${gridSize}, minmax(0, 1fr))`,
            width: 112,
            height: 112,
          }}
        >
          {cells.map((hex, i) => (
            <div
              key={i}
              className="relative rounded-[3px] border border-black/30 shadow-inner"
              style={{ backgroundColor: hex }}
            >
              <span className="absolute inset-1 rounded-full bg-white/25" />
            </div>
          ))}
        </div>
        <div className="min-w-0 space-y-1 text-xs">
          <p className="font-extrabold text-amber-200">
            {gridSize * gridSize} Studs · {palette.toUpperCase()}
          </p>
          <p className="text-[11px] text-slate-300">
            Est. build: {gridSize === 4 ? "18" : gridSize === 6 ? "42" : "76"} ABS bricks · ~0.8 s render
          </p>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-400/90">
            Ready for Photo Drop
          </p>
        </div>
      </div>
    </div>
  );
}

const DEMO_BINS = [
  { code: "BIN-001", rack: "Rack A · Shelf 2", bay: 1, items: "M3 Stainless Bolts, Washers, Brass Inserts", count: 148 },
  { code: "BIN-002", rack: "Rack A · Shelf 3", bay: 2, items: "ESP32 Boards, Dupont Jumpers, OLED Modules", count: 34 },
  { code: "BIN-003", rack: "Rack B · Shelf 1", bay: 3, items: "PLA Matte Filament Spools & Brass Nozzles", count: 19 },
  { code: "BIN-004", rack: "Rack B · Shelf 2", bay: 4, items: "Thermal Paste, Kapton Tape, Heat-Shrink Kit", count: 62 },
] as const;

function BinScannerMiniWidget() {
  const [selectedCode, setSelectedCode] = useState<string>("BIN-001");
  const active = DEMO_BINS.find((b) => b.code === selectedCode) ?? DEMO_BINS[0];

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap gap-1.5">
        {DEMO_BINS.map((b) => (
          <button
            key={b.code}
            type="button"
            onClick={() => setSelectedCode(b.code)}
            className={
              "min-h-[44px] rounded-xl border px-3 text-xs font-extrabold tracking-wide transition " +
              (b.code === active.code
                ? "border-sky-300 bg-sky-500/25 text-sky-100"
                : "border-slate-700 bg-slate-900/90 text-slate-300 hover:border-sky-400/50")
            }
          >
            {b.code}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-sky-400/30 bg-slate-900/80 p-2">
        {DEMO_BINS.map((b) => {
          const hit = b.code === active.code;
          return (
            <div
              key={b.code}
              className={
                "rounded-lg border px-2 py-2 text-center text-[10px] font-bold transition " +
                (hit
                  ? "border-sky-300 bg-sky-400/30 text-sky-50 shadow shadow-sky-500/30"
                  : "border-slate-800 bg-slate-950/70 text-slate-500")
              }
            >
              Bay {b.bay}
            </div>
          );
        })}
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-extrabold text-sky-200">{active.code} · {active.rack}</span>
          <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-200">
            {active.count} pcs
          </span>
        </div>
        <p className="mt-1 text-[11px] text-slate-300">{active.items}</p>
      </div>
    </div>
  );
}

const DISPATCH_CHIPS = [
  { id: "sweep", label: "Status Sweep", reply: "All 8 crew slots reporting nominal telemetry." },
  { id: "stage", label: "Stage Build", reply: "Isolated lane build queued with visual verification." },
  { id: "mute", label: "Quiet Hours", reply: "Non-urgent alerts held until next manual check-in." },
  { id: "checks", label: "Run Checks", reply: "Typecheck, lint, and screenshot gates queued." },
] as const;

function VoiceDispatchMiniWidget() {
  const [pulsing, setPulsing] = useState(false);
  const [lastCmd, setLastCmd] = useState<(typeof DISPATCH_CHIPS)[number]>(DISPATCH_CHIPS[0]);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-3 rounded-xl border border-amber-400/30 bg-slate-900/80 p-2.5">
        <button
          type="button"
          onClick={() => setPulsing((p) => !p)}
          className={
            "flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 text-xs font-extrabold transition " +
            (pulsing
              ? "border-amber-300 bg-amber-400/35 text-amber-50 shadow-lg shadow-amber-500/35"
              : "border-amber-400/60 bg-slate-950 text-amber-200 hover:bg-amber-400/20")
          }
        >
          {pulsing ? "LIVE" : "ORB"}
        </button>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-end gap-1 h-5">
            {[35, 70, 95, 55, 85, 45, 75, 40].map((h, idx) => (
              <span
                key={idx}
                className="w-1.5 rounded-full bg-amber-300 transition-all duration-300"
                style={{
                  height: pulsing ? `${Math.max(25, ((h + idx * 17) % 100))}%` : "28%",
                  opacity: pulsing ? 0.95 : 0.45,
                }}
              />
            ))}
          </div>
          <p className="text-xs font-bold text-amber-100">{lastCmd.label}</p>
          <p className="text-[11px] text-slate-300">{lastCmd.reply}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {DISPATCH_CHIPS.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => {
              setLastCmd(c);
              setPulsing(true);
            }}
            className={
              "min-h-[44px] rounded-xl border px-2.5 text-[11px] font-bold transition " +
              (lastCmd.id === c.id
                ? "border-amber-300 bg-amber-400/25 text-amber-100"
                : "border-slate-700 bg-slate-900/90 text-slate-300 hover:border-amber-400/50")
            }
          >
            {c.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const THERMAL_PRESETS = {
  idle: { label: "Idle", gpuPct: 12, tempC: 41, fanRpm: 920, watts: 38 },
  render: { label: "Render", gpuPct: 86, tempC: 71, fanRpm: 1980, watts: 265 },
  build: { label: "Build", gpuPct: 64, tempC: 63, fanRpm: 1620, watts: 185 },
} as const;

function ThermalGaugeMiniWidget() {
  const [preset, setPreset] = useState<keyof typeof THERMAL_PRESETS>("render");
  const cur = THERMAL_PRESETS[preset];

  return (
    <div className="space-y-2.5">
      <div className="flex gap-1.5">
        {(Object.keys(THERMAL_PRESETS) as (keyof typeof THERMAL_PRESETS)[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setPreset(k)}
            className={
              "min-h-[44px] flex-1 rounded-xl border px-2.5 text-xs font-bold transition " +
              (preset === k
                ? "border-cyan-300 bg-cyan-500/25 text-cyan-100"
                : "border-slate-700 bg-slate-900/90 text-slate-300 hover:border-cyan-400/50")
            }
          >
            {THERMAL_PRESETS[k].label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2 rounded-xl border border-cyan-400/30 bg-slate-900/80 p-2.5 text-center">
        <div>
          <p className="text-[10px] font-bold uppercase text-slate-400">GPU</p>
          <p className="text-base font-extrabold text-cyan-200">{cur.gpuPct}%</p>
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase text-slate-400">Die Temp</p>
          <p className="text-base font-extrabold text-amber-200">{cur.tempC}°C</p>
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase text-slate-400">Fan</p>
          <p className="text-base font-extrabold text-emerald-200">{cur.fanRpm}</p>
        </div>
      </div>

      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-amber-300 to-rose-400 transition-all duration-300"
          style={{ width: `${cur.gpuPct}%` }}
        />
      </div>
      <p className="text-[11px] text-slate-300">Workstation draw: {cur.watts} W · Cooling headroom nominal</p>
    </div>
  );
}

const PANTRY_STAPLES = ["Ribeye", "Eggs", "Butter", "Sparkling Water", "Sea Salt", "Bone Broth"] as const;

function PantryQuickAddMiniWidget() {
  const [basket, setBasket] = useState<string[]>(["Eggs", "Butter"]);

  const toggleItem = (item: string) => {
    setBasket((prev) => (prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]));
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap gap-1.5">
        {PANTRY_STAPLES.map((item) => {
          const added = basket.includes(item);
          return (
            <button
              key={item}
              type="button"
              onClick={() => toggleItem(item)}
              className={
                "min-h-[44px] rounded-xl border px-3 text-xs font-bold transition " +
                (added
                  ? "border-emerald-300 bg-emerald-500/25 text-emerald-100"
                  : "border-slate-700 bg-slate-900/90 text-slate-300 hover:border-emerald-400/50")
              }
            >
              {added ? "✓ " : "+ "}
              {item}
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-400/30 bg-slate-900/80 px-3 py-2 text-xs">
        <span className="font-bold text-emerald-200">
          Restock Basket: {basket.length} item{basket.length === 1 ? "" : "s"}
        </span>
        {basket.length > 0 && (
          <button
            type="button"
            onClick={() => setBasket([])}
            className="min-h-[44px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-[11px] font-bold text-slate-300 hover:border-emerald-400/50"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
}

function WasmHotSwapMiniWidget() {
  const [version, setVersion] = useState<"v1" | "v2">("v1");
  const [swaps, setSwaps] = useState(0);

  const doSwap = () => {
    setVersion((v) => (v === "v1" ? "v2" : "v1"));
    setSwaps((n) => n + 1);
  };

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-2 gap-2">
        {(["v1", "v2"] as const).map((slot) => {
          const active = version === slot;
          return (
            <div
              key={slot}
              className={
                "rounded-xl border p-2.5 text-xs transition " +
                (active
                  ? "border-violet-300 bg-violet-500/25 text-violet-50"
                  : "border-slate-800 bg-slate-950/75 text-slate-400")
              }
            >
              <p className="text-[10px] font-bold uppercase tracking-wider">
                Slot {slot.toUpperCase()}
              </p>
              <p className="mt-0.5 font-extrabold">
                {active ? "ACTIVE · 0.24 ms" : "STANDBY · WARM"}
              </p>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={doSwap}
          className="min-h-[44px] rounded-xl border border-violet-300/70 bg-violet-500/25 px-3.5 text-xs font-extrabold text-violet-100 hover:bg-violet-500/35"
        >
          Hot-Swap {version === "v1" ? "v1 → v2" : "v2 → v1"}
        </button>
        <span className="text-[11px] font-semibold text-slate-300">
          Swaps: {swaps} · 0 dropped frames
        </span>
      </div>
    </div>
  );
}

function renderPrototypeWidget(id: PrototypeId) {
  switch (id) {
    case "legofication-preview":
      return <LegoficationMiniWidget />;
    case "bin-qr-scanner":
      return <BinScannerMiniWidget />;
    case "voice-dispatch-orb":
      return <VoiceDispatchMiniWidget />;
    case "workstation-thermal":
      return <ThermalGaugeMiniWidget />;
    case "pantry-quick-add":
      return <PantryQuickAddMiniWidget />;
    case "wasm-hotswap":
      return <WasmHotSwapMiniWidget />;
  }
}

export function HolodeckShowcaseBay({
  audio,
  activeId,
  onSelectPrototype,
}: HolodeckShowcaseBayProps) {
  const [votes, setVotes] = useState<Partial<Record<PrototypeId, PrototypeVote>>>({});
  const [bayCollapsed, setBayCollapsed] = useState(false);

  useEffect(() => {
    setVotes(readPrototypeVotes());
  }, []);

  const activeProto = useMemo(
    () => (activeId ? HOLODECK_PROTOTYPES.find((p) => p.id === activeId) ?? null : null),
    [activeId]
  );

  // Esc closes projected prototype cleanly
  useEffect(() => {
    if (!activeProto) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        audio.playUi("ui-click");
        audio.playScene("holodeck-dematerialize", "3d-moment");
        onSelectPrototype(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeProto, audio, onSelectPrototype]);

  const handleSelect = (proto: HolodeckPrototypeDef) => {
    audio.unlock();
    audio.playUi("ui-click");
    if (activeId === proto.id) {
      audio.playScene("holodeck-dematerialize", "3d-moment");
      onSelectPrototype(null);
      return;
    }
    audio.playScene("holodeck-materialize", "3d-moment");
    onSelectPrototype(proto);
  };

  const handleCloseProjection = () => {
    audio.playUi("ui-click");
    audio.playScene("holodeck-dematerialize", "3d-moment");
    onSelectPrototype(null);
  };

  const handleStep = (delta: number) => {
    if (!activeProto) return;
    const idx = HOLODECK_PROTOTYPES.findIndex((p) => p.id === activeProto.id);
    const next = HOLODECK_PROTOTYPES[(idx + delta + HOLODECK_PROTOTYPES.length) % HOLODECK_PROTOTYPES.length];
    audio.playUi("ui-click");
    audio.playScene("holodeck-materialize", "3d-moment");
    onSelectPrototype(next);
  };

  const handleVote = (id: PrototypeId, vote: PrototypeVote) => {
    audio.unlock();
    audio.playUi(vote === "love" ? "ui-confirm" : "ui-click");
    const nextVote = votes[id] === vote ? null : vote;
    setVotes(savePrototypeVote(id, nextVote));
  };

  return (
    <div data-holodeck-showcase className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-end">
      {/* Holodeck Showcase Mode: 4 environment presets (Standby / Tactical / Beach / Nebula) */}
      <HolodeckPresetBar audio={audio} />
      {/* Projected Interactive Prototype Stage — framed cleanly below the COMPUTER ARCH crown */}
      {activeProto && (
        <div
          data-holodeck-stage={activeProto.id}
          className="pointer-events-auto mx-auto mb-2 w-[calc(100%-1rem)] max-w-md rounded-2xl border border-amber-300/65 bg-slate-950/92 shadow-2xl shadow-amber-950/40 backdrop-blur-md"
        >
          <div
            className="h-1 w-full rounded-t-2xl"
            style={{ background: `linear-gradient(90deg, ${activeProto.accentHex}, #fde047, ${activeProto.accentHex})` }}
          />
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3 py-1.5">
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-amber-300">
                {activeProto.tag} · {activeProto.proposedBy}
              </p>
              <h2 className="truncate text-sm font-extrabold text-slate-50">
                {activeProto.title}
              </h2>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                aria-label="Previous prototype"
                onClick={() => handleStep(-1)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-xs font-bold text-slate-200 hover:border-amber-300/60"
              >
                ◀
              </button>
              <button
                type="button"
                aria-label="Next prototype"
                onClick={() => handleStep(1)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-xs font-bold text-slate-200 hover:border-amber-300/60"
              >
                ▶
              </button>
              <button
                type="button"
                data-action="close-holodeck-stage"
                aria-label="Close projected prototype"
                onClick={handleCloseProjection}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-sm font-extrabold text-slate-100 hover:border-amber-300/60"
              >
                ×
              </button>
            </div>
          </div>

          <div className="mc-pane-scroll max-h-[24dvh] min-h-0 overflow-y-auto px-3 py-2.5">
            <p className="mb-2 text-[11px] text-slate-300">{activeProto.summary}</p>
            {renderPrototypeWidget(activeProto.id)}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-slate-800 px-3 py-1.5">
            <button
              type="button"
              data-action="vote-prototype-love"
              aria-pressed={votes[activeProto.id] === "love"}
              onClick={() => handleVote(activeProto.id, "love")}
              className={
                "flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold transition " +
                (votes[activeProto.id] === "love"
                  ? "border-emerald-300 bg-emerald-500/30 text-emerald-50 shadow shadow-emerald-500/25"
                  : "border-amber-400/50 bg-amber-500/15 text-amber-100 hover:bg-amber-500/25")
              }
            >
              <span>{votes[activeProto.id] === "love" ? "★ Loved!" : "★ Love it / Build this"}</span>
            </button>
            <button
              type="button"
              data-action="vote-prototype-skip"
              aria-pressed={votes[activeProto.id] === "skip"}
              onClick={() => handleVote(activeProto.id, "skip")}
              className={
                "flex min-h-[44px] min-w-[84px] items-center justify-center rounded-xl border px-3 text-xs font-bold transition " +
                (votes[activeProto.id] === "skip"
                  ? "border-slate-400 bg-slate-700/80 text-slate-50"
                  : "border-slate-700 bg-slate-900/90 text-slate-300 hover:border-slate-500")
              }
            >
              {votes[activeProto.id] === "skip" ? "Skipped" : "Skip"}
            </button>
          </div>
        </div>
      )}

      {/* Team Prototype Showcase Bay Dock (sits cleanly above the bottom deck module bar) */}
      <div className="pointer-events-auto mx-auto mb-3 w-[calc(100%-1rem)] max-w-4xl">
        {bayCollapsed ? (
          <div className="flex justify-center">
            <button
              type="button"
              data-action="expand-prototype-bay"
              onClick={() => {
                audio.playUi("ui-click");
                setBayCollapsed(false);
              }}
              className="flex min-h-[44px] items-center gap-2 rounded-full border border-amber-300/60 bg-slate-950/90 px-4 text-xs font-extrabold text-amber-100 shadow-lg backdrop-blur-md hover:bg-amber-500/20"
            >
              <span>Prototype Showcase Bay ({HOLODECK_PROTOTYPES.length})</span>
            </button>
          </div>
        ) : (
          <section
            aria-label="Team Prototype Showcase Bay"
            className="rounded-2xl border border-amber-400/40 bg-slate-950/86 p-2 shadow-xl backdrop-blur-md"
          >
            <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-amber-300">
                  Team Prototype Showcase Bay · Tap to Project in Arch
                </p>
              </div>
              <button
                type="button"
                data-action="collapse-prototype-bay"
                aria-label="Collapse Prototype Bay"
                onClick={() => {
                  audio.playUi("ui-click");
                  setBayCollapsed(true);
                }}
                className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-900/90 px-2.5 text-xs font-bold text-slate-200 hover:border-amber-300/60"
              >
                Hide
              </button>
            </div>

            <div className="mc-pane-scroll flex gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-3 lg:grid-cols-6 sm:overflow-visible">
              {HOLODECK_PROTOTYPES.map((proto) => {
                const isActive = proto.id === activeId;
                const vote = votes[proto.id];
                return (
                  <button
                    key={proto.id}
                    type="button"
                    data-prototype-card={proto.id}
                    aria-pressed={isActive}
                    onClick={() => handleSelect(proto)}
                    className={
                      "flex min-h-[56px] w-[148px] shrink-0 flex-col justify-between rounded-xl border p-2 text-left transition sm:w-auto " +
                      (isActive
                        ? "border-amber-300 bg-amber-400/20 text-amber-50 shadow-md shadow-amber-500/20"
                        : "border-slate-800 bg-slate-900/90 text-slate-100 hover:border-amber-400/50")
                    }
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-slate-950"
                        style={{ backgroundColor: proto.accentHex }}
                      >
                        {proto.tag}
                      </span>
                      {vote === "love" && (
                        <span className="text-[10px] font-extrabold text-emerald-300">★</span>
                      )}
                      {vote === "skip" && (
                        <span className="text-[10px] font-bold text-slate-400">skip</span>
                      )}
                    </div>
                    <p className="mt-1 truncate text-xs font-extrabold">{proto.shortTitle}</p>
                    <p className="truncate text-[10px] text-slate-400">{proto.proposedBy}</p>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
