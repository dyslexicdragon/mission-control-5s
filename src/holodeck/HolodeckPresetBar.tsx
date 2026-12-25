"use client";

import React, { useEffect, useState } from "react";
import type { ExtendedAudioBus } from "@/audio/AudioBus";
import { HOLODECK_ART_PROGRAMS, type HolodeckArtProgramId } from "@/engine/holodeckArt3d";
import { HOLODECK_SHOWCASE_PRESETS, holodeckBus, type HolodeckShowcasePreset } from "./holodeckBus";

export interface HolodeckPresetBarProps {
  audio: ExtendedAudioBus;
}

/**
 * Compact Holodeck Showcase environment & Computer Art program selector.
 * Camera orbit/zoom stay on native drag + scroll/pinch gestures; no extra camera buttons.
 */
export function HolodeckPresetBar({ audio }: HolodeckPresetBarProps) {
  const [preset, setPreset] = useState<HolodeckShowcasePreset>("standby");
  const [pending, setPending] = useState<HolodeckShowcasePreset | null>(null);
  const [artProgram, setArtProgram] = useState<HolodeckArtProgramId>("attractor");

  useEffect(() => {
    const unsub = holodeckBus.subscribe((snap) => {
      setPreset(snap.preset);
      setPending(snap.transitioningTo);
      setArtProgram(snap.artProgram);
    });
    return () => {
      unsub();
      holodeckBus.reset();
    };
  }, []);

  const choose = (id: HolodeckShowcasePreset) => {
    audio.unlock();
    if (id === preset && !pending) {
      audio.playUi("ui-click");
      return;
    }
    holodeckBus.request(id);
    audio.playHolodeckShimmer();
  };

  const chooseArt = (id: HolodeckArtProgramId) => {
    audio.unlock();
    holodeckBus.requestArt(id);
    audio.playHolodeckShimmer();
  };

  const shown = pending ?? preset;

  return (
    <div
      data-holodeck-preset-bar
      className="pointer-events-none fixed inset-x-0 top-[6.6rem] z-30 flex flex-col items-center gap-1.5 px-2 sm:top-[6.9rem]"
    >
      <div
        role="group"
        aria-label="Holodeck Showcase environments"
        className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1 rounded-2xl border border-amber-300/45 bg-slate-950/78 p-1 shadow-lg shadow-black/40 backdrop-blur-md"
      >
        {HOLODECK_SHOWCASE_PRESETS.map((p) => {
          const active = shown === p.id;
          return (
            <button
              key={p.id}
              type="button"
              data-holodeck-preset={p.id}
              aria-pressed={preset === p.id}
              aria-label={p.label}
              title={p.description}
              onClick={() => choose(p.id)}
              className={
                "flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border px-2.5 text-[11px] font-extrabold tracking-wide transition sm:px-3.5 sm:text-xs " +
                (active
                  ? "border-amber-200 bg-amber-400/30 text-amber-50 shadow shadow-amber-400/30"
                  : "border-transparent bg-slate-900/70 text-slate-200 hover:border-amber-300/50")
              }
            >
              <span className="sm:hidden">{p.shortLabel}</span>
              <span className="hidden sm:inline">
                {p.id === "standby" ? "Grid Standby" : p.id === "beach" ? "Beach Viewport" : p.shortLabel}
              </span>
            </button>
          );
        })}
      </div>

      <div
        role="group"
        aria-label="Holodeck Computer Art programs"
        className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1 rounded-2xl border border-sky-400/40 bg-slate-950/76 p-1 shadow-lg shadow-black/40 backdrop-blur-md"
      >
        <span className="px-2 text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
          Art
        </span>
        {HOLODECK_ART_PROGRAMS.map((art) => {
          const active = artProgram === art.id;
          return (
            <button
              key={art.id}
              type="button"
              data-holodeck-art={art.id}
              aria-pressed={active}
              onClick={() => chooseArt(art.id)}
              className={
                "flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border px-2.5 text-[11px] font-bold transition " +
                (active
                  ? "border-sky-300 bg-sky-500/30 text-sky-50"
                  : "border-transparent bg-slate-900/70 text-slate-300 hover:border-sky-400/50")
              }
            >
              {art.shortLabel}
            </button>
          );
        })}
      </div>
    </div>
  );
}
