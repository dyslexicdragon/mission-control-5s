"use client";

import React from "react";
import { BEACON_STYLES, type StatusBeaconProps } from "@/contracts/loop2";

export function StatusBeacon({
  botId,
  state,
  reducedMotion,
  showLabel,
}: StatusBeaconProps) {
  const style = BEACON_STYLES[state];
  const shouldPulse = !reducedMotion && style.pulseHz > 0;
  const durationSec = style.pulseHz > 0 ? (1 / style.pulseHz).toFixed(2) + "s" : undefined;

  return (
    <span
      data-beacon={state}
      data-beacon-bot={botId}
      className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-950/85 px-2 py-0.5 text-[10px] font-bold tracking-wide text-slate-100"
    >
      <span
        aria-hidden="true"
        style={{
          backgroundColor: style.hex,
          boxShadow: "0 0 8px " + style.hex,
          animationDuration: durationSec,
        }}
        className={"h-2 w-2 shrink-0 rounded-full " + (shouldPulse ? "mc-beacon-pulse" : "")}
      />
      {showLabel && <span>{style.label}</span>}
    </span>
  );
}
