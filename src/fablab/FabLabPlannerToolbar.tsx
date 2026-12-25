"use client";

import { useEffect, useState } from "react";
import type { ExtendedAudioBus } from "@/audio/AudioBus";
import { fabLabPlannerBus, type FabLabPlannerSnapshot } from "@/engine/fabLabBus";
import { FURNITURE_PRESETS } from "@/engine/fabLabPlanner";

interface FabLabPlannerToolbarProps {
  audio: ExtendedAudioBus;
}

const CUSTOM_COLORS = ["#38bdf8", "#f59e0b", "#34d399", "#ef4444", "#a78bfa", "#f472b6"];

/**
 * Deck 7 Fab Lab — Double-Click Object Action Menu + Gear/Racks/Bins Spawn Dock.
 * Camera orbit / pan / zoom stay on native gestures (drag, right/Shift/2-finger pan,
 * scroll/pinch zoom) — zero redundant camera buttons.
 */
export function FabLabPlannerToolbar({ audio }: FabLabPlannerToolbarProps) {
  const [snap, setSnap] = useState<FabLabPlannerSnapshot | null>(() => fabLabPlannerBus.getSnapshot());
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [customLabel, setCustomLabel] = useState("Laser Cutter");
  const [customW, setCustomW] = useState("48");
  const [customD, setCustomD] = useState("28");
  const [customH, setCustomH] = useState("36");
  const [customColor, setCustomColor] = useState("#38bdf8");

  useEffect(() => fabLabPlannerBus.subscribe(setSnap), []);

  const sel = snap?.selection ?? null;
  const menuOpen = Boolean(snap?.menuOpen && sel);
  const moveMode = Boolean(snap?.moveMode && sel);
  const canRotate = sel?.kind === "rack" || sel?.kind === "furniture";

  const run = (fn: () => void) => {
    audio.playUi("ui-click");
    fn();
  };

  const handleSpawnCustom = () => {
    const w = Number(customW) || 36;
    const d = Number(customD) || 24;
    const h = Number(customH) || 34;
    run(() =>
      fabLabPlannerBus.command({
        type: "addCustomFurniture",
        label: customLabel.trim() || "Custom Gear",
        widthIn: w,
        depthIn: d,
        heightIn: h,
        colorHex: customColor,
      })
    );
    setCatalogOpen(false);
  };

  const btn =
    "pointer-events-auto flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border px-3 text-xs font-bold tracking-wide transition disabled:cursor-not-allowed disabled:opacity-40";

  const selectedTitle = (() => {
    if (!sel) return "";
    if (sel.kind === "rack") {
      const r = snap?.state.racks.find((x) => x.id === sel.id);
      return r ? `Rack ${r.id} · ${r.rot}°` : sel.id;
    }
    if (sel.kind === "furniture") {
      const f = snap?.state.furniture?.find((x) => x.id === sel.id);
      return f ? `${f.label} (${f.widthIn}×${f.depthIn}") · ${f.rotDeg}°` : sel.id;
    }
    const b = snap?.state.bins.find((x) => x.code === sel.id);
    return b ? `${b.code} · ${b.slot ?? "floor"}` : sel.id;
  })();

  const readout = moveMode
    ? `MOVING ${selectedTitle} · Drag on floor`
    : sel
    ? selectedTitle
    : "Drag to orbit · Double-click any item to edit";

  // Position the desktop floating object menu cleanly above/beside the selected item
  // without blocking it or clipping off-screen.
  const desktopMenuStyle = (() => {
    if (moveMode) return undefined;
    if (typeof window === "undefined" || window.innerWidth < 640 || !snap?.anchorScreen) return undefined;
    const menuW = 368;
    const pad = 16;
    const left = Math.max(pad, Math.min(window.innerWidth - menuW - pad, snap.anchorScreen.x - menuW / 2));
    const top = Math.max(72, Math.min(window.innerHeight - 210, snap.anchorScreen.y - 156));
    return { left, top };
  })();

  return (
    <>
      {/* Lightweight Double-Click Object Action Menu (Move · Rotate · Duplicate · Delete · ×) */}
      {menuOpen && sel && (
        <div
          data-fablab-object-menu="true"
          data-move-mode={moveMode ? "on" : "off"}
          role="dialog"
          aria-label="3D Item Actions"
          style={desktopMenuStyle}
          className={
            "pointer-events-auto fixed z-40 rounded-2xl border p-2.5 shadow-2xl backdrop-blur-md transition-colors " +
            (moveMode
              ? "border-amber-300/90 bg-slate-950/95 shadow-[0_0_28px_rgba(251,191,36,0.32)]"
              : "border-cyan-400/65 bg-slate-950/92 shadow-[0_0_24px_rgba(34,211,238,0.22)]") +
            (desktopMenuStyle
              ? " w-[368px]"
              : " inset-x-2 bottom-[92px] mx-auto max-w-[374px] sm:inset-x-auto sm:bottom-24 sm:left-4 sm:w-[368px]")
          }
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span
                  className={
                    "h-2 w-2 shrink-0 rounded-full " +
                    (moveMode ? "animate-pulse bg-amber-400 shadow-[0_0_8px_#fbbf24]" : "bg-cyan-400 shadow-[0_0_8px_#22d3ee]")
                  }
                />
                <p className="truncate text-xs font-extrabold tracking-wide text-slate-50">{selectedTitle}</p>
              </div>
              {moveMode && (
                <p className="mt-0.5 text-[11px] font-semibold text-amber-300">
                  {sel.kind === "bin" ? "Drag or tap a green shelf slot" : "Drag across the floor to place"}
                </p>
              )}
            </div>
            <button
              type="button"
              data-action="fablab-menu-close"
              aria-label="Done and close"
              onClick={() => run(() => fabLabPlannerBus.command({ type: "closeMenu" }))}
              className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-600/80 bg-slate-900/90 px-2.5 text-sm font-extrabold text-slate-100 hover:border-cyan-300 hover:text-white"
            >
              ×
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-action="fablab-menu-move"
              onClick={() =>
                run(() =>
                  fabLabPlannerBus.command({ type: moveMode ? "exitMoveMode" : "enterMoveMode" })
                )
              }
              className={
                btn +
                " flex-1 " +
                (moveMode
                  ? "border-amber-300 bg-amber-400/25 text-amber-100 shadow-[0_0_14px_rgba(251,191,36,0.35)]"
                  : "border-cyan-400/70 bg-cyan-500/20 text-cyan-50 hover:bg-cyan-500/30")
              }
            >
              {moveMode ? "Done Moving" : "Move"}
            </button>

            {canRotate && (
              <button
                type="button"
                data-action="fablab-menu-rotate"
                onClick={() => run(() => fabLabPlannerBus.command({ type: "rotate" }))}
                className={btn + " border-slate-500/80 bg-slate-900/90 text-slate-100 hover:border-amber-300/70"}
              >
                Rotate
              </button>
            )}

            <button
              type="button"
              data-action="fablab-menu-duplicate"
              onClick={() => run(() => fabLabPlannerBus.command({ type: "duplicate" }))}
              className={btn + " border-emerald-400/70 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30"}
            >
              Duplicate
            </button>

            <button
              type="button"
              data-action="fablab-menu-delete"
              onClick={() => run(() => fabLabPlannerBus.command({ type: "delete" }))}
              className={btn + " border-rose-400/60 bg-rose-500/15 text-rose-100 hover:bg-rose-500/25"}
            >
              Delete
            </button>
          </div>
        </div>
      )}

      {/* Bottom Spawn & Layout Dock */}
      <div
        data-fablab-planner-toolbar="true"
        className="pointer-events-none fixed inset-x-2 bottom-3 z-30 flex flex-col items-center gap-1.5 sm:inset-x-auto sm:bottom-4 sm:left-4 sm:items-start"
      >
        {catalogOpen && (
          <div
            data-fablab-catalog="true"
            className="pointer-events-auto w-full max-w-[360px] rounded-2xl border border-amber-400/45 bg-slate-950/94 p-3 shadow-2xl backdrop-blur-md"
          >
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                Spawn New Gear / Furniture
              </p>
              <button
                type="button"
                onClick={() => setCatalogOpen(false)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-xs font-bold text-slate-200"
              >
                ×
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {FURNITURE_PRESETS.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  data-spawn-preset={p.key}
                  onClick={() => {
                    run(() => fabLabPlannerBus.command({ type: "addFurniturePreset", preset: p.key }));
                    setCatalogOpen(false);
                  }}
                  className="flex min-h-[44px] flex-col items-start justify-center rounded-xl border border-slate-700/90 bg-slate-900/90 px-2.5 py-1.5 text-left transition hover:border-amber-300/70"
                >
                  <span className="text-xs font-bold text-slate-100">{p.shortLabel}</span>
                  <span className="font-mono text-[10px] text-slate-400">
                    {p.widthIn}×{p.depthIn}×{p.heightIn}&quot;
                  </span>
                </button>
              ))}
            </div>

            <div className="mt-2.5 border-t border-slate-800 pt-2.5">
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
                Custom Dimensions (inches)
              </p>
              <input
                type="text"
                aria-label="Custom item name"
                data-custom-furniture-name="true"
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                placeholder="Item name (e.g. Laser Cutter)"
                className="mb-1.5 min-h-[44px] w-full rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs text-slate-100 placeholder:text-slate-500"
              />
              <div className="grid grid-cols-3 gap-1.5">
                <label className="flex flex-col text-[10px] text-slate-400">
                  W (in)
                  <input
                    type="number"
                    min={6}
                    max={180}
                    data-custom-furniture-w="true"
                    value={customW}
                    onChange={(e) => setCustomW(e.target.value)}
                    className="mt-0.5 min-h-[44px] rounded-xl border border-slate-700 bg-slate-900 px-2 text-xs text-slate-100"
                  />
                </label>
                <label className="flex flex-col text-[10px] text-slate-400">
                  D (in)
                  <input
                    type="number"
                    min={6}
                    max={180}
                    data-custom-furniture-d="true"
                    value={customD}
                    onChange={(e) => setCustomD(e.target.value)}
                    className="mt-0.5 min-h-[44px] rounded-xl border border-slate-700 bg-slate-900 px-2 text-xs text-slate-100"
                  />
                </label>
                <label className="flex flex-col text-[10px] text-slate-400">
                  H (in)
                  <input
                    type="number"
                    min={4}
                    max={90}
                    data-custom-furniture-h="true"
                    value={customH}
                    onChange={(e) => setCustomH(e.target.value)}
                    className="mt-0.5 min-h-[44px] rounded-xl border border-slate-700 bg-slate-900 px-2 text-xs text-slate-100"
                  />
                </label>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {CUSTOM_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={"Color " + hex}
                      onClick={() => setCustomColor(hex)}
                      className={
                        "h-7 w-7 rounded-full border-2 transition " +
                        (customColor === hex ? "scale-110 border-white" : "border-slate-700")
                      }
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  data-action="fablab-spawn-custom"
                  onClick={handleSpawnCustom}
                  className={btn + " border-sky-400/70 bg-sky-500/20 text-sky-100 hover:bg-sky-500/30"}
                >
                  + Spawn
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="pointer-events-none max-w-full rounded-lg border border-slate-700/60 bg-slate-950/75 px-2.5 py-1 text-[11px] font-semibold text-slate-200 backdrop-blur-md">
          <span className="truncate">{readout}</span>
        </div>

        <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-slate-700/80 bg-slate-950/88 p-1.5 shadow-xl backdrop-blur-md">
          <button
            type="button"
            data-action="fablab-toggle-catalog"
            onClick={() => run(() => setCatalogOpen((o) => !o))}
            className={
              btn +
              (catalogOpen
                ? " border-sky-300 bg-sky-500/30 text-sky-50"
                : " border-emerald-400/70 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30")
            }
          >
            + Gear / Custom
          </button>
          <button
            type="button"
            data-action="fablab-add-rack"
            onClick={() => run(() => fabLabPlannerBus.command({ type: "addRack" }))}
            className={btn + " border-amber-300/60 bg-amber-400/15 text-amber-100 hover:bg-amber-400/25"}
          >
            + Rack
          </button>
          <button
            type="button"
            data-action="fablab-add-bin"
            onClick={() => run(() => fabLabPlannerBus.command({ type: "addBin" }))}
            className={btn + " border-cyan-300/60 bg-cyan-400/15 text-cyan-100 hover:bg-cyan-400/25"}
          >
            + Bin
          </button>
          <button
            type="button"
            data-action="fablab-undo"
            data-undo-count={snap?.undoCount ?? 0}
            disabled={!snap?.undoCount}
            aria-label={"Undo last Fab Lab edit (" + (snap?.undoCount ?? 0) + " available)"}
            title="Undo (Ctrl+Z)"
            onClick={() => run(() => fabLabPlannerBus.command({ type: "undo" }))}
            className={
              btn +
              " min-w-[44px] " +
              (snap?.undoCount
                ? "border-violet-300/70 bg-violet-500/20 text-violet-50 hover:bg-violet-500/30"
                : "cursor-not-allowed border-slate-700 bg-slate-900/60 text-slate-500 opacity-60")
            }
          >
            ↶ Undo{snap?.undoCount ? " (" + snap.undoCount + ")" : ""}
          </button>
          <button
            type="button"
            data-action="fablab-reset-layout"
            onClick={() => run(() => fabLabPlannerBus.command({ type: "reset" }))}
            className={btn + " border-transparent bg-transparent text-[11px] font-semibold text-slate-400 hover:text-slate-100"}
          >
            Reset
          </button>
        </div>
      </div>
    </>
  );
}
