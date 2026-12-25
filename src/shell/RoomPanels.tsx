"use client";

import React from "react";
import type { ModuleId, RoomPanel } from "@/contracts/loop1";

interface RoomPanelsProps {
  panels: readonly RoomPanel[];
  activeModule: ModuleId | null;
  onActivate: (moduleId: ModuleId) => void;
}

export function RoomPanels({ panels, activeModule, onActivate }: RoomPanelsProps) {
  return (
    <nav
      aria-label="Deck Module Panels"
      className="pointer-events-auto mx-auto flex w-full max-w-lg flex-wrap items-center justify-center gap-1.5 px-2 pb-2"
    >
      {panels.map((panel) => {
        const isOpen = activeModule === panel.moduleId;
        const isStopAll = panel.moduleId === "tac-stop-all";
        const cls =
          "min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold tracking-wide shadow-lg backdrop-blur-md transition " +
          (isOpen
            ? "border-amber-300 bg-amber-500/30 text-amber-50"
            : isStopAll
            ? "border-rose-500/70 bg-rose-950/85 text-rose-100 hover:bg-rose-900/90"
            : "border-slate-700/90 bg-slate-950/80 text-slate-100 hover:border-amber-400/60");
        return (
          <button
            key={panel.moduleId}
            type="button"
            data-action={"open-panel-" + panel.moduleId}
            aria-expanded={isOpen}
            onClick={() => onActivate(panel.moduleId)}
            className={cls}
          >
            {panel.label}
          </button>
        );
      })}
    </nav>
  );
}
