"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DataMode } from "@/contracts/loop1";
import type { PlanetariumDomeLoop3Config } from "@/contracts/loop3";
import type { ExtendedAudioBus } from "@/audio/AudioBus";
import { describeSpectral, type StarSkyMeta } from "./skyProjection";
import { planetariumBus, PLANETARIUM_FOV_DEFAULT } from "./planetariumBus";
import { useDeck6V2Data } from "./useDeck6V2Data";
import { CentralGlobe } from "./CentralGlobe";
import { GlobeSelector } from "./GlobeSelector";
import { GlobeInfoPanel } from "./GlobeInfoPanel";
import { StarClickSlewPanel } from "./StarClickSlewPanel";

export interface PlanetariumInstrumentProps {
  planetarium: PlanetariumDomeLoop3Config;
  meta: Map<string, StarSkyMeta>;
  fullSky?: PlanetariumDomeLoop3Config;
  fullMeta?: Map<string, StarSkyMeta>;
  mode?: DataMode;
  audio?: ExtendedAudioBus;
  reducedMotion: boolean;
}

interface TooltipState {
  starId: string;
  x: number;
  y: number;
}

const BTN =
  "pointer-events-auto flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-sky-400/50 bg-slate-950/88 text-base font-extrabold text-sky-100 shadow-lg backdrop-blur-md transition hover:bg-sky-500/25 active:bg-sky-500/35";

function fmtMag(m: number): string {
  return m.toFixed(2);
}

function fmtDist(ly: number | null): string {
  if (ly == null) return "—";
  return (ly >= 100 ? Math.round(ly).toLocaleString("en-US") : ly.toFixed(1).replace(/\.0$/, "")) + " ly";
}

export function PlanetariumInstrument({
  planetarium,
  meta,
  fullSky: fullSkyProp,
  fullMeta: fullMetaProp,
  mode = "mock",
  audio,
  reducedMotion,
}: PlanetariumInstrumentProps) {
  const fullSky = fullSkyProp ?? planetarium;
  const fullMeta = fullMetaProp ?? meta;
  const [fov, setFov] = useState(PLANETARIUM_FOV_DEFAULT);
  const [labels, setLabels] = useState(true);
  const [sphereMode, setSphereMode] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const [focused, setFocused] = useState(false);
  const [globeInfoOpen, setGlobeInfoOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const deck6 = useDeck6V2Data(mode);
  const { clearPreview } = deck6;

  useEffect(() => {
    setFov(planetariumBus.getFov());
    setLabels(planetariumBus.getLabels());
    setSphereMode(planetariumBus.getSphereMode());
    return planetariumBus.subscribe((e) => {
      if (e.type === "select") {
        setSelectedId(e.starId);
        setGlobeInfoOpen(false);
        setFocused(false);
        setTooltip(null);
        planetariumBus.highlight(e.starId);
      } else if (e.type === "hover") {
        setTooltip(e.starId ? { starId: e.starId, x: e.x, y: e.y } : null);
      } else if (e.type === "fov") {
        setFov(e.fovDeg);
      } else if (e.type === "labels") {
        setLabels(e.visible);
      } else if (e.type === "sphereMode") {
        setSphereMode(e.active);
        if (e.active) {
          setGlobeInfoOpen(false);
        }
      } else if (e.type === "globeTap") {
        setSelectedId(null);
        planetariumBus.highlight(null);
        setGlobeInfoOpen((prev) => !prev);
      }
    });
  }, []);

  // Esc exits Full 3D Celestial Sphere mode (or closes open info/inspector); R resets zoom cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.key === "r" || e.key === "R") &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)
      ) {
        planetariumBus.resetZoom();
        return;
      }
      if (e.key !== "Escape") return;
      if (sphereMode) {
        planetariumBus.setSphereMode(false);
        setSelectedId(null);
        planetariumBus.highlight(null);
      } else if (globeInfoOpen) {
        setGlobeInfoOpen(false);
      } else if (selectedId) {
        setSelectedId(null);
        planetariumBus.highlight(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [sphereMode, globeInfoOpen, selectedId]);

  // Reset selection when sky data changes (mode switch)
  useEffect(() => {
    setSelectedId(null);
    setTooltip(null);
    clearPreview();
  }, [planetarium, clearPreview]);

  const activeSky = sphereMode ? fullSky : planetarium;
  const activeMeta = sphereMode ? fullMeta : meta;

  const starName = useCallback(
    (id: string | null) => {
      if (!id) return "";
      const m = activeMeta.get(id) ?? fullMeta.get(id);
      if (m?.name) return m.name;
      const s = activeSky.stars.find((x) => x.id === id);
      return s?.name || "Unnamed star";
    },
    [activeMeta, fullMeta, activeSky]
  );

  const selected = selectedId ? activeMeta.get(selectedId) ?? fullMeta.get(selectedId) ?? null : null;
  const selectedStarNode = useMemo(
    () => (selectedId ? activeSky.stars.find((s) => s.id === selectedId) ?? fullSky.stars.find((s) => s.id === selectedId) ?? null : null),
    [selectedId, activeSky, fullSky]
  );
  const hovered = tooltip ? activeMeta.get(tooltip.starId) ?? fullMeta.get(tooltip.starId) ?? null : null;

  const zoom = PLANETARIUM_FOV_DEFAULT / fov;

  const closeInspector = () => {
    setSelectedId(null);
    planetariumBus.highlight(null);
    deck6.clearPreview();
  };

  const focusSelected = () => {
    if (!selectedId) return;
    planetariumBus.focusStar(selectedId);
    setFocused(true);
  };

  const toggleSphereMode = (next: boolean) => {
    audio?.unlock();
    audio?.playUi("ui-click");
    audio?.playScene(next ? "holodeck-materialize" : "holodeck-dematerialize", "3d-moment");
    planetariumBus.setSphereMode(next);
  };

  return (
    <div
      ref={rootRef}
      data-planetarium-instrument="deck6"
      data-planetarium-zoom={zoom.toFixed(2)}
      data-planetarium-fov={fov.toFixed(1)}
      data-planetarium-labels={labels ? "on" : "off"}
      data-celestial-sphere-mode={sphereMode ? "on" : "off"}
      className="pointer-events-none fixed inset-0 z-20"
    >
      {/* Sync 3D Central Globe inside SharedRoomEngine */}
      <CentralGlobe
        data={deck6.globeData}
        sunChannel={deck6.sunChannel}
        mode={mode}
        transitionMs={600}
        reducedMotion={reducedMotion}
      />

      {/* Full 3D Celestial Sphere Mode Banner + Back to Room (Esc) */}
      {sphereMode && (
        <div
          data-celestial-sphere-banner="true"
          className="pointer-events-auto fixed left-2 right-2 top-[122px] z-30 mx-auto flex max-w-lg items-center justify-between gap-2 rounded-2xl border border-sky-300/60 bg-slate-950/90 px-3 py-1.5 shadow-xl backdrop-blur-md"
        >
          <div className="min-w-0">
            <p className="truncate text-[10px] font-bold uppercase tracking-[0.15em] text-sky-300">
              3D Celestial Sphere · Mid-Latitude Sky
            </p>
            <p className="truncate text-[11px] text-slate-300">
              {fullSky.stars.length} catalog stars · Above &amp; below horizon · Drag 360°
            </p>
          </div>
          <button
            type="button"
            data-action="celestial-sphere-exit"
            onClick={() => toggleSphereMode(false)}
            className="min-h-[44px] shrink-0 rounded-xl border border-amber-300/80 bg-amber-500/20 px-3 text-xs font-extrabold text-amber-100 transition hover:bg-amber-500/35"
          >
            Back to Room
          </button>
        </div>
      )}

      {/* Right Rail: Labels toggle only (wheel/pinch zoom, drag orbit, direct star-field click, R to reset) */}
      <div className={"pointer-events-none absolute right-2 flex flex-col items-end gap-1.5 " + (sphereMode ? "top-[192px]" : "top-[188px]")}>
        <button
          type="button"
          data-action="planetarium-toggle-labels"
          aria-pressed={labels}
          aria-label="Toggle constellation labels"
          className={BTN + " text-[10px] " + (labels ? "border-amber-300/70 text-amber-100" : "opacity-80")}
          onClick={() => planetariumBus.setLabels(!labels)}
        >
          Labels
        </button>
      </div>

      {/* 4-Way Central Globe Selector (Room View only, cleanly hidden in Celestial Sphere mode) */}
      {!sphereMode && !selectedId && (
        <div className="pointer-events-none absolute inset-x-2 bottom-[246px] flex justify-center">
          <div className="max-w-full overflow-x-auto [scrollbar-width:none]">
            <GlobeSelector
              selected={deck6.selectedGlobe}
              onSelect={deck6.selectGlobe}
              minTouchPx={44}
              audio={audio}
              infoOpen={globeInfoOpen}
              onToggleInfo={() => setGlobeInfoOpen((v) => !v)}
            />
          </div>
        </div>
      )}

      {/* Central Globe WindowPane-styled Info Panel */}
      {!sphereMode && (
        <GlobeInfoPanel
          data={deck6.globeData}
          open={globeInfoOpen}
          onClose={() => setGlobeInfoOpen(false)}
          sunChannel={deck6.sunChannel}
          onSelectSunChannel={(ch) => {
            audio?.unlock();
            audio?.playUi("ui-click");
            deck6.setSunChannel(ch);
          }}
        />
      )}

      {/* Desktop hover tooltip */}
      {tooltip && hovered && !selectedId && (
        <div
          data-planetarium-tooltip="true"
          role="tooltip"
          className="pointer-events-none absolute z-30 max-w-[220px] rounded-lg border border-sky-300/60 bg-slate-950/95 px-2.5 py-1.5 text-[11px] leading-snug text-slate-100 shadow-xl"
          style={{
            left: Math.max(8, Math.min(tooltip.x + 14, (typeof window !== "undefined" ? window.innerWidth : 390) - 200)),
            top: Math.max(8, tooltip.y - 54),
          }}
        >
          <p className="font-extrabold text-sky-100">{hovered.name || "Unnamed star"}</p>
          <p className="text-slate-300">
            {hovered.constellation || "—"} · mag {fmtMag(hovered.magnitude)}
          </p>
        </div>
      )}

      {/* Star Inspector + Telescope GoTo Slew Panel (both Room View & Celestial Sphere Mode) */}
      {selectedId && (
        <section
          data-star-inspector="open"
          data-star-id={selectedId}
          aria-label="Planetarium Star Inspector"
          className={
            "pointer-events-auto absolute inset-x-2 mx-auto max-h-[calc(100dvh-190px)] max-w-md overflow-y-auto rounded-2xl border border-sky-300/50 bg-slate-950/95 p-3 shadow-2xl backdrop-blur-md " +
            (sphereMode ? "bottom-[16px] " : "bottom-[192px] ") +
            (reducedMotion ? "" : "transition-opacity")
          }
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-sky-300">Star Inspector</p>
              <h2 data-inspector-field="name" className="truncate text-lg font-extrabold text-slate-50">
                {starName(selectedId)}
              </h2>
            </div>
            <p className="shrink-0 rounded-lg border border-slate-700 bg-slate-900/90 px-2 py-1 text-[11px] font-bold text-sky-100">
              {selected?.constellation || "—"}
            </p>
          </div>
          <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[12px]">
            <div>
              <dt className="text-[10px] uppercase tracking-wider text-slate-400">Constellation</dt>
              <dd data-inspector-field="constellation" className="font-semibold text-slate-100">
                {selected?.constellation || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-wider text-slate-400">Apparent Magnitude</dt>
              <dd data-inspector-field="magnitude" className="font-semibold tabular-nums text-slate-100">
                {selected ? fmtMag(selected.magnitude) : "—"}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-[10px] uppercase tracking-wider text-slate-400">Spectral Type / Class</dt>
              <dd data-inspector-field="spectral" className="font-semibold text-slate-100">
                {selected?.spectralType
                  ? selected.spectralType + " · " + describeSpectral(selected.spectralType)
                  : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-wider text-slate-400">Distance</dt>
              <dd data-inspector-field="distance" className="font-semibold tabular-nums text-slate-100">
                {fmtDist(selected?.distanceLy ?? null)}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-wider text-slate-400">Altitude / Azimuth</dt>
              <dd data-inspector-field="altaz" className="font-semibold tabular-nums text-slate-100">
                {selected ? selected.altitudeDeg.toFixed(1) + "° / " + selected.azimuthDeg.toFixed(1) + "°" : "—"}
              </dd>
            </div>
          </dl>

          {/* Telescope GoTo Slew Panel with Safety Interlocks + Always-Visible STOP/ABORT */}
          <StarClickSlewPanel
            star={selectedStarNode}
            status={deck6.telescopeStatus}
            preview={deck6.slewPreview}
            onPreview={deck6.previewStar}
            onSlew={deck6.slewStar}
            onAbort={deck6.abortSlew}
            minTouchPx={44}
            lastMessage={deck6.lastSlewMessage}
            onSelectDriver={deck6.selectDriver}
          />

          <div className="mt-2.5 flex gap-2">
            <button
              type="button"
              data-action="planetarium-focus-star"
              data-focused={focused ? "true" : "false"}
              onClick={focusSelected}
              className="min-h-[44px] flex-1 rounded-xl border border-sky-300 bg-sky-500/25 px-3 text-xs font-extrabold text-sky-50"
            >
              {focused ? "Focused ✓" : "Focus"}
            </button>
            <button
              type="button"
              data-action="planetarium-close-inspector"
              onClick={closeInspector}
              className="min-h-[44px] flex-1 rounded-xl border border-slate-600 bg-slate-900/90 px-3 text-xs font-extrabold text-slate-100"
            >
              Close
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
