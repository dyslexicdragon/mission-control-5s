"use client";

import React from "react";
import { getAudioBus } from "@/audio/AudioBus";

export interface WarpDriveToggleProps {
  engaged: boolean;
  onChange: (next: boolean) => void;
}

/** Bridge-only "Engage Warp Drive" button: toggles impulse starfield <-> warp-speed radial streaks. */
export function WarpDriveToggle({ engaged, onChange }: WarpDriveToggleProps) {
  return (
    <button
      type="button"
      data-action="toggle-bridge-warp"
      data-warp={engaged ? "engaged" : "impulse"}
      aria-pressed={engaged}
      aria-label={engaged ? "Warp engaged. Drop out of warp" : "Engage Warp Drive"}
      title={engaged ? "Drop Out of Warp" : "Engage Warp Drive"}
      onClick={() => {
        const bus = getAudioBus();
        if (engaged) bus.playWarpDropout();
        else bus.playWarpEngage();
        onChange(!engaged);
      }}
      className={
        "flex min-h-[44px] min-w-[44px] shrink-0 items-center gap-2 rounded-full border px-3 text-[11px] font-extrabold tracking-wide transition " +
        (engaged
          ? "border-sky-200 bg-sky-400/30 text-sky-50 shadow-[0_0_16px_rgba(56,189,248,0.7)]"
          : "border-sky-400/60 bg-slate-900/90 text-sky-100 hover:border-sky-300")
      }
    >
      <span aria-hidden="true" className="whitespace-nowrap">
        {engaged ? "✦ Warp Engaged · Drop Out" : "✦ Engage Warp Drive"}
      </span>
    </button>
  );
}
