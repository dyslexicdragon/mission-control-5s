"use client";

import React from "react";
import {
  CENTRAL_GLOBE_BODIES,
  type CentralGlobeBodyId,
  type CentralGlobeSelectorProps,
} from "@/contracts/deck6StellarCartography";
import type { ExtendedAudioBus } from "@/audio/AudioBus";

export interface GlobeSelectorUIProps extends CentralGlobeSelectorProps {
  audio?: ExtendedAudioBus;
  infoOpen: boolean;
  onToggleInfo: () => void;
}

const LABELS: Record<CentralGlobeBodyId, { label: string; dot: string }> = {
  earth: { label: "Earth", dot: "#38bdf8" },
  sun: { label: "Sun", dot: "#fbbf24" },
  mars: { label: "Mars", dot: "#fb923c" },
  moon: { label: "Moon", dot: "#cbd5e1" },
};

export function GlobeSelector({
  selected,
  onSelect,
  minTouchPx,
  disabled,
  audio,
  infoOpen,
  onToggleInfo,
}: GlobeSelectorUIProps) {
  const minSize = Math.max(44, minTouchPx);

  const handlePick = (body: CentralGlobeBodyId) => {
    if (disabled) return;
    audio?.unlock();
    audio?.playUi("ui-click");
    if (body !== selected) {
      audio?.playScene("holodeck-materialize", "3d-moment");
      onSelect(body);
    }
  };

  return (
    <div
      data-globe-selector="true"
      data-globe-selected={selected}
      role="group"
      aria-label="Central Globe Selector"
      className="pointer-events-auto flex items-center gap-1 rounded-2xl border border-sky-400/40 bg-slate-950/88 p-1 shadow-xl backdrop-blur-md"
    >
      {CENTRAL_GLOBE_BODIES.map((body) => {
        const active = selected === body;
        const meta = LABELS[body];
        return (
          <button
            key={body}
            type="button"
            disabled={disabled}
            data-action={"globe-select-" + body}
            aria-pressed={active}
            style={{ minHeight: minSize, minWidth: minSize }}
            onClick={() => handlePick(body)}
            className={
              "flex items-center justify-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-extrabold transition " +
              (active
                ? "border-sky-300 bg-sky-500/30 text-sky-50 shadow-inner"
                : "border-transparent bg-slate-900/70 text-slate-300 hover:border-slate-700 hover:text-slate-100")
            }
          >
            <span
              aria-hidden="true"
              className="inline-block h-2 w-2 shrink-0 rounded-full"
              style={{ background: meta.dot }}
            />
            <span>{meta.label}</span>
          </button>
        );
      })}
      <button
        type="button"
        data-action="globe-open-info"
        aria-pressed={infoOpen}
        aria-label="Globe Info"
        style={{ minHeight: minSize, minWidth: minSize }}
        onClick={() => {
          audio?.unlock();
          audio?.playUi("ui-click");
          onToggleInfo();
        }}
        className={
          "flex items-center justify-center rounded-xl border px-2.5 text-[11px] font-extrabold transition " +
          (infoOpen
            ? "border-amber-300 bg-amber-500/25 text-amber-100"
            : "border-amber-400/45 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20")
        }
      >
        Info
      </button>
    </div>
  );
}
