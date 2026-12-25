"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  DECKS,
  deckByMsdHit,
  type MsdDeckJumperProps,
} from "@/contracts/loop1";

let cachedMsdSvg: string | null = null;

const PULSE_STYLES: Record<"idle" | "working" | "waiting" | "alert", { dot: string; label: string }> = {
  idle: { dot: "bg-slate-400", label: "Idle" },
  working: { dot: "bg-emerald-400 animate-pulse", label: "Working" },
  waiting: { dot: "bg-amber-400 animate-pulse", label: "Waiting" },
  alert: { dot: "bg-rose-500 animate-ping", label: "Alert" },
};

export function MsdDeckJumper({
  current,
  pulse,
  open,
  onJump,
  onClose,
}: MsdDeckJumperProps) {
  const [svgMarkup, setSvgMarkup] = useState<string | null>(cachedMsdSvg);
  const svgHostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open || cachedMsdSvg) return;
    let active = true;
    fetch("/ship-art/msd/ship-msd-cutaway.svg")
      .then((res) => (res.ok ? res.text() : null))
      .then((text) => {
        if (!active || !text) return;
        const cleaned = text.replace(/^<\?xml[^>]*\?>\s*/i, "");
        cachedMsdSvg = cleaned;
        setSvgMarkup(cleaned);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open || !svgMarkup || !svgHostRef.current) return;
    const host = svgHostRef.current;
    const svgEl = host.querySelector("svg");
    if (svgEl) {
      svgEl.setAttribute("class", "w-full h-auto max-h-[40vh] mx-auto block");
      svgEl.removeAttribute("width");
      svgEl.removeAttribute("height");
    }

    const targets = Array.from(host.querySelectorAll<SVGElement>("[data-deck]"));
    const cleanups: Array<() => void> = [];

    for (const el of targets) {
      const hitId = el.getAttribute("data-deck") ?? "";
      const matched = deckByMsdHit(hitId);
      if (!matched) continue;

      el.setAttribute("role", "button");
      el.setAttribute("tabindex", "0");
      el.setAttribute("aria-label", "Jump to " + matched.label);
      el.setAttribute("data-action", "msd-svg-jump-" + matched.id);
      el.style.cursor = "pointer";
      el.style.outline = "none";

      if (matched.id === current) {
        el.style.filter = "drop-shadow(0 0 8px rgba(245, 158, 11, 0.95))";
      } else {
        el.style.filter = "";
      }

      const handleActivate = (e: Event) => {
        e.preventDefault();
        e.stopPropagation();
        onJump(matched.id, "msd");
      };

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.stopPropagation();
          onJump(matched.id, "msd");
        }
      };

      el.addEventListener("click", handleActivate);
      el.addEventListener("keydown", handleKeyDown);
      cleanups.push(() => {
        el.removeEventListener("click", handleActivate);
        el.removeEventListener("keydown", handleKeyDown);
      });
    }

    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, [open, svgMarkup, current, onJump]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Master Systems Display Deck Jumper"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 backdrop-blur-md sm:items-center sm:p-4"
    >
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-amber-400/35 bg-slate-950/95 shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-400">
              Master Systems Display
            </p>
            <h2 className="text-base font-bold text-slate-50">
              Jump to Any Deck (1–8)
            </h2>
          </div>
          <button
            type="button"
            data-action="close-msd"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900 px-3 text-sm font-semibold text-slate-100 hover:border-amber-400/60"
          >
            Close
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5">
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
              <span>Tap any deck band on the cutaway (or press Enter)</span>
              <span className="font-mono text-amber-300">8 DECKS</span>
            </div>
            {svgMarkup ? (
              <div
                ref={svgHostRef}
                data-testid="msd-svg-container"
                className="w-full overflow-hidden rounded-lg bg-slate-950/80 p-1"
                dangerouslySetInnerHTML={{ __html: svgMarkup }}
              />
            ) : (
              <div className="flex h-48 items-center justify-center rounded-lg bg-slate-950/60 text-xs text-slate-400">
                Loading ship cutaway…
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {DECKS.map((d) => {
              const active = d.id === current;
              const p = PULSE_STYLES[pulse[d.id] ?? "idle"];
              const btnClass =
                "flex min-h-[48px] items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition " +
                (active
                  ? "border-amber-400 bg-amber-500/15 text-amber-100"
                  : "border-slate-800 bg-slate-900/90 text-slate-200 hover:border-sky-400/50");
              return (
                <button
                  key={d.id}
                  type="button"
                  data-action={"msd-jump-" + d.id}
                  data-deck-target={d.id}
                  onClick={() => onJump(d.id, "msd")}
                  className={btnClass}
                >
                  <img
                    src={"/ship-art/deck-emblems/" + d.emblem + "-128.png"}
                    alt=""
                    className="h-7 w-7 shrink-0 rounded-md object-contain"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                        D{d.number}
                      </span>
                      <span className={"h-2 w-2 rounded-full " + p.dot} title={p.label} />
                    </div>
                    <p className="truncate text-xs font-semibold">{d.shortLabel}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
