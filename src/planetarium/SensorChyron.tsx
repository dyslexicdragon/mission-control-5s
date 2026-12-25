"use client";

import React, { useRef, useState } from "react";
import type { AudioBus, DeckId } from "@/contracts/loop1";
import type { ChyronSeverity, SensorChyronItem } from "@/contracts/loop3";

export interface SensorChyronProps {
  items: SensorChyronItem[];
  reducedMotion: boolean;
  audio: AudioBus;
  onSelectItem?: (item: SensorChyronItem) => void;
  onJumpDeck?: (deckId: DeckId) => void;
  compact?: boolean;
  /** "ticker" = slim full-width edge-to-edge broadcast strip pinned to the very bottom edge (Deck 6 only). */
  variant?: "card" | "ticker";
}

const SEVERITY_DOT: Record<ChyronSeverity, string> = {
  info: "bg-sky-400",
  watch: "bg-amber-400",
  warning: "bg-rose-400",
};

const SEVERITY_BORDER: Record<ChyronSeverity, string> = {
  info: "border-sky-500/35 text-sky-100",
  watch: "border-amber-400/50 text-amber-100",
  warning: "border-rose-400/60 text-rose-100",
};

const SEVERITY_TEXT: Record<ChyronSeverity, string> = {
  info: "text-sky-100",
  watch: "text-amber-100",
  warning: "text-rose-100",
};

export function SensorChyron({
  items,
  reducedMotion,
  audio,
  onSelectItem,
  onJumpDeck,
  compact = false,
  variant = "card",
}: SensorChyronProps) {
  const [paused, setPaused] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const ticker = variant === "ticker";
  // Ticker pause model: tap/click sets a sticky pause; mouse hover pauses only while hovering.
  // Touch taps can synthesize mouseenter, so hover is ignored for touch/pen pointers.
  const [tapPaused, setTapPaused] = useState(false);
  const [hoverPaused, setHoverPaused] = useState(false);
  const lastPointerType = useRef<string>("mouse");
  const tickerPaused = tapPaused || hoverPaused;

  const handleItemTap = (item: SensorChyronItem) => {
    audio.playUi("ui-click");
    setPaused(true);
    setTapPaused(true);
    setSelectedId(item.id);
    if (onSelectItem) {
      onSelectItem(item);
    } else if (item.targetDeck && onJumpDeck) {
      onJumpDeck(item.targetDeck);
    }
  };

  if (ticker) {
    // Deck 6 bottom broadcast ticker: edge-to-edge, pinned to the very bottom edge,
    // with the mobile home-indicator safe area padded INSIDE the strip so the strip itself reaches bottom: 0.
    const strip =
      "pointer-events-auto fixed inset-x-0 bottom-0 z-30 flex w-full items-stretch border-t border-sky-400/45 bg-slate-950/94 shadow-[0_-6px_18px_rgba(0,0,0,0.45)] backdrop-blur-md pb-[env(safe-area-inset-bottom,0px)]";
    const row = "flex h-11 min-w-0 flex-1 items-center";

    if (items.length === 0) {
      return (
        <div data-sensor-chyron="empty" data-chyron-variant="ticker" aria-label="Environmental status chyron" className={strip}>
          <span className="flex h-11 shrink-0 items-center bg-sky-500/20 px-3 text-[10px] font-extrabold uppercase tracking-[0.18em] text-sky-100">
            Sensors
          </span>
          <span className={row + " truncate px-3 text-xs text-slate-400"}>
            Environmental chyron standing by for sensor and space-weather notices.
          </span>
        </div>
      );
    }

    // Reduced motion: static single-line row (no marquee), swipe/scroll sideways to read more.
    const staticRow = reducedMotion;

    return (
      <div
        data-sensor-chyron={staticRow ? "static" : tickerPaused ? "paused" : "scrolling"}
        data-chyron-variant="ticker"
        aria-label="Environmental status chyron"
        onPointerDownCapture={(e) => {
          lastPointerType.current = e.pointerType;
        }}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") setHoverPaused(true);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") setHoverPaused(false);
        }}
        className={strip}
      >
        <button
          type="button"
          data-action="toggle-chyron-pause"
          aria-pressed={tickerPaused}
          aria-label={tickerPaused ? "Resume sensor ticker" : "Pause sensor ticker"}
          onClick={() => {
            audio.playUi("ui-click");
            if (tapPaused) {
              // Explicit resume: also release a hover pause until the mouse leaves and re-enters.
              setTapPaused(false);
              setHoverPaused(false);
            } else {
              setTapPaused(true);
            }
          }}
          className={
            "flex h-11 shrink-0 items-center gap-1.5 border-r border-sky-400/35 px-3 text-[10px] font-extrabold uppercase tracking-[0.18em] " +
            (tickerPaused ? "bg-amber-500/25 text-amber-100" : "bg-sky-500/20 text-sky-100")
          }
        >
          <span
            aria-hidden="true"
            className={"h-2 w-2 rounded-full " + (tickerPaused ? "bg-amber-300" : "bg-rose-500 " + (reducedMotion ? "" : "mc-beacon-pulse"))}
          />
          {tickerPaused ? "Paused" : "Live"}
        </button>

        <div
          className={
            row + " overflow-hidden " + (staticRow ? " overflow-x-auto [scrollbar-width:none]" : "")
          }
        >
          <div
            className={
              "flex w-max items-center " +
              (staticRow ? "" : "mc-chyron-track " + (tickerPaused ? "mc-chyron-paused" : ""))
            }
          >
            {(staticRow ? items : [...items, ...items]).map((item, index) => (
              <button
                key={item.id + "-" + String(index)}
                type="button"
                data-action={"chyron-item-" + item.id}
                aria-hidden={!staticRow && index >= items.length ? true : undefined}
                tabIndex={!staticRow && index >= items.length ? -1 : undefined}
                onClick={() => handleItemTap(item)}
                className={
                  "flex h-11 shrink-0 items-center gap-2 px-3 text-[12px] font-semibold whitespace-nowrap transition hover:bg-slate-800/60 " +
                  SEVERITY_TEXT[item.severity] +
                  (selectedId === item.id ? " bg-amber-500/15 underline decoration-amber-300 underline-offset-4" : "")
                }
              >
                <span className={"h-2 w-2 shrink-0 rounded-full " + SEVERITY_DOT[item.severity]} />
                <span>{item.text}</span>
                <span aria-hidden="true" className="pl-3 text-sky-400/60">
                  ◆
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div
        data-sensor-chyron="empty"
        className="rounded-xl border border-slate-800 bg-slate-950/85 px-3 py-2 text-xs text-slate-400"
      >
        Environmental chyron standing by for sensor and space-weather notices.
      </div>
    );
  }

  // Reduced motion renders a clean static list (no marquee animation)
  if (reducedMotion) {
    return (
      <div
        data-sensor-chyron="static"
        aria-label="Environmental status chyron"
        className="mx-auto w-full max-w-lg rounded-2xl border border-sky-400/30 bg-slate-950/88 p-2 backdrop-blur-md"
      >
        <div className="flex flex-wrap gap-1.5">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              data-action={"chyron-item-" + item.id}
              onClick={() => handleItemTap(item)}
              className={
                "flex min-h-[44px] items-center gap-1.5 rounded-xl border bg-slate-900/85 px-2.5 py-1.5 text-left text-[11px] font-semibold " +
                SEVERITY_BORDER[item.severity]
              }
            >
              <span className={"h-2 w-2 shrink-0 rounded-full " + SEVERITY_DOT[item.severity]} />
              <span>{item.text}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  const marqueeItems = [...items, ...items];

  return (
    <div
      data-sensor-chyron={paused ? "paused" : "scrolling"}
      aria-label="Environmental status chyron"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={
        "pointer-events-auto mx-auto flex w-full max-w-lg items-center gap-1.5 overflow-hidden rounded-2xl border border-sky-400/35 bg-slate-950/88 px-2 py-1 shadow-lg backdrop-blur-md " +
        (compact ? "" : "p-2")
      }
    >
      <button
        type="button"
        data-action="toggle-chyron-pause"
        aria-pressed={paused}
        onClick={() => {
          audio.playUi("ui-click");
          setPaused((prev) => !prev);
        }}
        className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-sky-500/40 bg-sky-500/15 px-2 text-[10px] font-extrabold uppercase tracking-wider text-sky-100"
      >
        {paused ? "Play" : "Live"}
      </button>

      <div className="relative min-w-0 flex-1 overflow-hidden">
        <div
          className={
            "mc-chyron-track flex w-max items-center gap-2 " +
            (paused ? "mc-chyron-paused" : "")
          }
        >
          {marqueeItems.map((item, index) => (
            <button
              key={item.id + "-" + String(index)}
              type="button"
              data-action={"chyron-item-" + item.id}
              onClick={() => handleItemTap(item)}
              className={
                "flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border bg-slate-900/85 px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition " +
                SEVERITY_BORDER[item.severity] +
                (selectedId === item.id ? " ring-1 ring-amber-400" : "")
              }
            >
              <span className={"h-2 w-2 shrink-0 rounded-full " + SEVERITY_DOT[item.severity]} />
              <span>{item.text}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
