"use client";

import React, { useState } from "react";
import type { NetDiverToggleProps } from "@/contracts/loop2";

export function NetDiverToggle({ state, audio, onToggle }: NetDiverToggleProps) {
  const [busy, setBusy] = useState(false);

  const handleClick = async () => {
    if (busy) return;
    audio.playUi("ui-click");
    setBusy(true);
    try {
      await onToggle(!state.enabled);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      data-action="toggle-netdiver"
      data-netdiver={state.enabled ? "on" : "off"}
      aria-pressed={state.enabled}
      aria-label={state.enabled ? "Turn NetDiver overlay off" : "Turn NetDiver overlay on"}
      onClick={handleClick}
      disabled={busy}
      className={
        "flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-xl border px-2 text-[11px] font-extrabold tracking-wide transition " +
        (state.enabled
          ? "border-emerald-400 bg-emerald-500/25 text-emerald-100 shadow-sm shadow-emerald-500/30"
          : "border-slate-700 bg-slate-900/90 text-slate-200 hover:border-sky-400/60")
      }
    >
      <span
        aria-hidden="true"
        className={
          "h-2 w-2 rounded-full " +
          (state.enabled ? "bg-emerald-300 shadow-[0_0_8px_#34d399]" : "bg-slate-500")
        }
      />
      <span>Dive</span>
    </button>
  );
}
