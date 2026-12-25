"use client";

import React from "react";
import type { ExtendedAudioBus } from "@/audio/AudioBus";
import { getDiscoAudio } from "@/audio/discoAudio";

export interface DiscoToggleProps {
  on: boolean;
  mode: string;
  audio: ExtendedAudioBus;
  discoTrackUrl?: string | null;
  onChange: (next: boolean) => void;
}

/** Bridge-only two-way switch: Crew-at-Stations (Disco OFF) <-> Party Mode (Disco ON). */
export function DiscoToggle({ on, mode, audio, discoTrackUrl, onChange }: DiscoToggleProps) {
  const handleClick = () => {
    audio.unlock();
    const next = !on;
    const disco = getDiscoAudio();
    if (next) {
      // Start inside the user gesture so AudioContext / <audio> unlock on mobile.
      disco.start(audio, { mode, trackUrl: discoTrackUrl ?? null });
    } else {
      disco.stop();
    }
    audio.playUi("ui-click");
    onChange(next);
  };

  return (
    <button
      type="button"
      data-action="toggle-bridge-disco"
      data-disco-toggle={on ? "on" : "off"}
      aria-pressed={on}
      aria-label={on ? "Party Mode on. Switch back to Crew at Stations" : "Crew at Stations. Switch to Party Mode disco"}
      title={on ? "Party Mode · ON" : "Crew at Stations"}
      onClick={handleClick}
      className={
        "flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border px-2.5 text-[11px] font-extrabold tracking-wide transition " +
        (on
          ? "border-fuchsia-300 bg-fuchsia-500/25 text-fuchsia-50 shadow-[0_0_14px_rgba(232,121,249,0.55)]"
          : "border-slate-600 bg-slate-900/90 text-slate-200 hover:border-fuchsia-400/60")
      }
    >
      <span
        aria-hidden="true"
        className={
          "relative inline-flex h-5 w-9 items-center rounded-full border transition " +
          (on ? "border-fuchsia-200 bg-gradient-to-r from-fuchsia-500 to-sky-400" : "border-slate-500 bg-slate-700")
        }
      >
        <span
          className={
            "inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform " +
            (on ? "translate-x-[18px]" : "translate-x-[2px]")
          }
        />
      </span>
      <span aria-hidden="true" className="whitespace-nowrap">
        {on ? "🪩 Disco Mode · ON" : "🪩 Disco"}
      </span>
    </button>
  );
}
