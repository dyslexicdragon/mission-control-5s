"use client";

import { useEffect, useState } from "react";
import type { ExtendedAudioBus } from "@/audio/AudioBus";
import { fabLabBus } from "@/engine/fabLabBus";
import { getFabLabZone, type FabLabBinItem } from "@/engine/fabLabData";

interface FabLabInspectorProps {
  audio: ExtendedAudioBus;
  reducedMotion: boolean;
}

const BIN_COLOR_DOT: Record<FabLabBinItem["color"], string> = {
  blue: "bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.8)]",
  red: "bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.8)]",
  amber: "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]",
  slate: "bg-slate-400 shadow-[0_0_8px_rgba(148,163,184,0.7)]",
};

export function FabLabInspector({ audio }: FabLabInspectorProps) {
  const [hover, setHover] = useState<{ zoneId: string; x: number; y: number } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(() => fabLabBus.getSelectedZoneId());
  const [expandedBin, setExpandedBin] = useState<string | null>(null);

  useEffect(() => {
    return fabLabBus.subscribe((ev) => {
      if (ev.type === "hover") {
        setHover(ev.zoneId ? { zoneId: ev.zoneId, x: ev.x, y: ev.y } : null);
      } else if (ev.type === "select") {
        setSelectedId(ev.zoneId);
        setExpandedBin(null);
      }
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && selectedId) {
        audio.playUi("ui-click");
        fabLabBus.clearFromHud();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [audio, selectedId]);

  const hoveredZone = hover ? getFabLabZone(hover.zoneId) : null;
  const selectedZone = getFabLabZone(selectedId);

  return (
    <>
      {/* Crisp floating architectural tooltip on 3D hover (desktop mouse only) */}
      {hoveredZone && hoveredZone.id !== selectedId && hover && (
        <div
          data-fablab-hover={hoveredZone.id}
          className="pointer-events-none fixed z-30 hidden -translate-x-1/2 -translate-y-full rounded-xl border border-cyan-400/45 bg-slate-950/90 px-3 py-1.5 shadow-lg backdrop-blur-md sm:block"
          style={{
            left: Math.max(110, Math.min(typeof window !== "undefined" ? window.innerWidth - 110 : 600, hover.x)),
            top: Math.max(64, hover.y - 14),
          }}
        >
          <div className="flex items-center gap-2">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: hoveredZone.accentHex }}
            />
            <span className="text-xs font-bold text-slate-50">{hoveredZone.name}</span>
          </div>
          <p className="mt-0.5 font-mono text-[10px] text-cyan-300/90">
            {hoveredZone.dimensions} · Click to inspect
          </p>
        </div>
      )}

      {/* Room / Shelving Bay Drill-Down Inspector */}
      {selectedZone && (
        <aside
          role="dialog"
          aria-label={selectedZone.name + " inspector"}
          data-fablab-inspector={selectedZone.id}
          className="fixed inset-x-3 bottom-16 z-30 flex max-h-[60dvh] flex-col overflow-hidden rounded-2xl border border-cyan-400/40 bg-slate-950/92 shadow-2xl backdrop-blur-xl sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-16 sm:max-h-[calc(100dvh-10rem)] sm:w-[356px]"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-2 border-b border-slate-800/90 px-4 py-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: selectedZone.accentHex }}
                />
                <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-cyan-300">
                  {selectedZone.kind === "shelving-bay" ? "Shelving Bay" : "Basement Room"}
                </span>
              </div>
              <h2 className="mt-0.5 truncate text-sm font-extrabold text-slate-50">
                {selectedZone.name}
              </h2>
              <p className="font-mono text-[11px] text-amber-300/90">{selectedZone.dimensions}</p>
            </div>
            <button
              type="button"
              data-action="fablab-inspector-close"
              onClick={() => {
                audio.playUi("ui-click");
                fabLabBus.clearFromHud();
              }}
              className="shrink-0 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-cyan-400/50 hover:text-white"
            >
              Close
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
            <p className="text-xs leading-relaxed text-slate-300">{selectedZone.summary}</p>

            {/* Key Specs */}
            <div className="grid grid-cols-1 gap-1.5">
              {selectedZone.specs.map((sp) => (
                <div
                  key={sp.label}
                  className="flex items-baseline justify-between gap-3 rounded-lg border border-slate-800/80 bg-slate-900/65 px-2.5 py-1.5"
                >
                  <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {sp.label}
                  </span>
                  <span className="text-right text-xs font-medium text-slate-100">{sp.value}</span>
                </div>
              ))}
            </div>

            {/* Shelving Units */}
            {selectedZone.shelves && selectedZone.shelves.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-amber-300/90">
                  Shelving & Benches
                </p>
                {selectedZone.shelves.map((sh) => (
                  <div
                    key={sh.name}
                    className="flex items-center justify-between rounded-lg border border-amber-400/25 bg-amber-950/20 px-2.5 py-1.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-amber-100">{sh.name}</p>
                      <p className="font-mono text-[10px] text-slate-400">{sh.dims}</p>
                    </div>
                    <span className="ml-2 shrink-0 rounded-md bg-slate-900/90 px-2 py-0.5 font-mono text-[10px] text-amber-300">
                      ×{sh.count}
                    </span>
                  </div>
                ))}
                {selectedZone.id === "leftbay" && (
                  <button
                    type="button"
                    data-action="fablab-jump-rack-1"
                    onClick={() => {
                      audio.playUi("ui-click");
                      fabLabBus.selectFromHud("rack-1");
                    }}
                    className="w-full rounded-lg border border-cyan-400/35 bg-cyan-950/35 px-3 py-1.5 text-left text-xs font-semibold text-cyan-200 transition hover:bg-cyan-900/45"
                  >
                    Open Rack 1 Bin Drill-Down (BIN-001–008) →
                  </button>
                )}
              </div>
            )}

            {/* Bin Drill-Down */}
            {selectedZone.bins && selectedZone.bins.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-cyan-300/90">
                  Bin Drill-Down ({selectedZone.bins.length})
                </p>
                <div className="space-y-1.5">
                  {selectedZone.bins.map((bin) => {
                    const isOpen = expandedBin === bin.code;
                    return (
                      <div
                        key={bin.code}
                        className="overflow-hidden rounded-xl border border-slate-800/90 bg-slate-900/75"
                      >
                        <button
                          type="button"
                          data-bin-toggle={bin.code}
                          onClick={() => {
                            audio.playUi("ui-click");
                            setExpandedBin(isOpen ? null : bin.code);
                          }}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition hover:bg-slate-800/60"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span className={"h-2 w-2 shrink-0 rounded-full " + BIN_COLOR_DOT[bin.color]} />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-slate-100">
                                {bin.code} · {bin.title}
                              </p>
                              <p className="font-mono text-[10px] text-slate-400">
                                {bin.positionCode} · {bin.shelf}
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 font-mono text-[11px] text-cyan-300">
                            {isOpen ? "−" : "+"}
                          </span>
                        </button>
                        {isOpen && (
                          <div className="border-t border-slate-800/80 bg-slate-950/60 px-3 py-2 text-xs">
                            <ul className="space-y-1 text-slate-300">
                              {bin.items.map((item) => (
                                <li key={item} className="flex items-start gap-1.5">
                                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-cyan-400/80" />
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ul>
                            {bin.safetyNote && (
                              <p className="mt-2 rounded-lg border border-amber-400/40 bg-amber-950/35 px-2 py-1 text-[11px] font-medium text-amber-200">
                                Safety: {bin.safetyNote}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </aside>
      )}
    </>
  );
}
