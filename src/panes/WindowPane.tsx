"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { DeckId } from "@/contracts/loop1";
import type { WindowPaneAnimation, WindowPaneProps } from "@/contracts/loop2";

export type WindowPanePlacement = "modal" | "pillar-left" | "pillar-right";

export const WINDOW_ANIM_STYLES = [
  { id: "01-holo-unfold", label: "01 · Holo Unfold" },
  { id: "02-crt-beam-snap", label: "02 · CRT Beam Snap" },
  { id: "03-orbital-iris-zoom", label: "03 · Orbital Iris Zoom" },
  { id: "04-tactical-airlock-split", label: "04 · Tactical Airlock Split" },
  { id: "05-matrix-wireframe-materialize", label: "05 · Matrix Wireframe" },
  { id: "06-magnetic-flip-dock", label: "06 · Magnetic Flip Dock" },
  { id: "07-origami-tessellation", label: "07 · Origami Tessellation" },
  { id: "08-quantum-wormhole", label: "08 · Quantum Wormhole" },
  { id: "09-ferrofluid-coalesce", label: "09 · Ferrofluid Coalesce" },
  { id: "10-sumie-ink-sweep", label: "10 · Sumi-e Ink Sweep" },
  { id: "11-swarm-assembly", label: "11 · Swarm Assembly" },
  { id: "12-vhs-glitch-phase", label: "12 · VHS Glitch Phase" },
] as const;

export type WindowAnimStyle = (typeof WINDOW_ANIM_STYLES)[number]["id"];

const STYLE_STORAGE_KEY = "mc5s-window-anim-style";

const DECK_DEFAULT_STYLE: Record<DeckId, WindowAnimStyle> = {
  bridge: "01-holo-unfold",
  "ready-room": "10-sumie-ink-sweep",
  engineering: "02-crt-beam-snap",
  "crew-computer": "06-magnetic-flip-dock",
  tactical: "04-tactical-airlock-split",
  "env-comms": "03-orbital-iris-zoom",
  "specialty-bays": "05-matrix-wireframe-materialize",
  holodeck: "08-quantum-wormhole",
};

function styleFromAsset(asset: WindowPaneAnimation | null): WindowAnimStyle | null {
  if (!asset) return null;
  const m = /^win-(\d+)-/.exec(asset);
  if (!m) return null;
  const idx = Number(m[1]) - 1;
  return WINDOW_ANIM_STYLES[idx]?.id ?? null;
}

function hashStyle(seed: string): WindowAnimStyle {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return WINDOW_ANIM_STYLES[h % WINDOW_ANIM_STYLES.length].id;
}

export function resolveWindowAnimStyle(
  styleId: WindowAnimStyle | undefined,
  savedStyle: WindowAnimStyle | null,
  animationAsset: WindowPaneAnimation | null,
  deckId: DeckId,
  paneId: string
): WindowAnimStyle {
  if (styleId) return styleId;
  if (savedStyle) return savedStyle;
  const fromAsset = styleFromAsset(animationAsset);
  if (fromAsset) return fromAsset;
  return DECK_DEFAULT_STYLE[deckId] ?? hashStyle(deckId + ":" + paneId);
}

export interface RenderedWindowPaneProps extends Omit<WindowPaneProps, "children"> {
  children?: React.ReactNode;
  subtitle?: string;
  onAnimationEnd?: () => void;
  /** Optional docked placement for flanking 3D pillar panes (default: "modal"). */
  placement?: WindowPanePlacement;
  /** Whether this pane listens for Escape to close (default: true). */
  handleEscape?: boolean;
  /** Explicit window open/close animation style (01-12); defaults cleanly per asset/deck. */
  styleId?: WindowAnimStyle;
}

export function WindowPane({
  paneId,
  moduleId,
  deckId,
  title,
  subtitle,
  state,
  reducedMotion,
  animationAsset,
  openMs,
  closeMs,
  onClose,
  audio,
  onAnimationEnd,
  placement = "modal",
  handleEscape = true,
  styleId,
  children,
}: RenderedWindowPaneProps) {
  const [savedStyle, setSavedStyle] = useState<WindowAnimStyle | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const stored = window.localStorage.getItem(STYLE_STORAGE_KEY);
      if (stored && WINDOW_ANIM_STYLES.some((s) => s.id === stored)) {
        setSavedStyle(stored as WindowAnimStyle);
      }
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  const resolvedStyle = useMemo(
    () => resolveWindowAnimStyle(styleId, savedStyle, animationAsset, deckId, paneId),
    [styleId, savedStyle, animationAsset, deckId, paneId]
  );

  // Escape closes active window pane
  useEffect(() => {
    if (!handleEscape) return;
    if (state !== "open" && state !== "opening") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        audio.playUi("ui-click");
        audio.playScene("panel-close-3d", "3d-moment");
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleEscape, state, audio, onClose]);

  const handleCloseClick = () => {
    audio.playUi("ui-click");
    audio.playScene("panel-close-3d", "3d-moment");
    onClose();
  };

  const handleStyleChange = (next: WindowAnimStyle) => {
    setSavedStyle(next);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(STYLE_STORAGE_KEY, next);
      } catch {
        // Ignore storage restrictions
      }
    }
    audio.playUi("ui-click");
  };

  if (state === "closed") {
    if (placement !== "modal") {
      // Flanking pillar panes unmount completely when closed (zero visual chrome)
      return null;
    }
    return (
      <div
        data-pane={paneId}
        data-pane-state="closed"
        data-window-anim-style={resolvedStyle}
        data-module-id={moduleId}
        data-deck-id={deckId}
        aria-hidden="true"
        className="hidden"
      />
    );
  }

  const styleNum = resolvedStyle.slice(0, 2);
  const animClass = reducedMotion
    ? ""
    : state === "opening"
    ? "mc-pane-opening mc-win-" + styleNum + "-open"
    : state === "closing"
    ? "mc-pane-closing mc-win-" + styleNum + "-close"
    : "";

  const durationMs = reducedMotion ? 0 : state === "opening" ? openMs : closeMs;

  const isPillar = placement !== "modal";
  const pillarClass =
    placement === "pillar-left"
      ? "mc-pillar-pane mc-pillar-pane-left"
      : placement === "pillar-right"
      ? "mc-pillar-pane mc-pillar-pane-right"
      : "";

  const panelBody = (
    <div
      onAnimationEnd={() => onAnimationEnd?.()}
      data-window-anim-body={resolvedStyle}
      style={
        durationMs > 0
          ? ({ "--mc-pane-ms": durationMs + "ms" } as React.CSSProperties)
          : undefined
      }
      className={
        (isPillar
          ? "relative flex h-full max-h-full w-full flex-col overflow-hidden rounded-2xl border border-violet-400/55 bg-slate-950/92 shadow-2xl shadow-violet-950/40 backdrop-blur-md "
          : "relative flex max-h-[82dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-amber-400/55 bg-slate-950/95 shadow-2xl shadow-amber-950/40 ") +
        animClass
      }
    >
      {/* Holographic LCARS top accent rail */}
      <div
        className={
          isPillar
            ? "h-1 w-full bg-gradient-to-r from-violet-400 via-sky-400 to-violet-300"
            : "h-1 w-full bg-gradient-to-r from-amber-400 via-sky-400 to-amber-300"
        }
      />

      <div className="flex items-center justify-between gap-1.5 border-b border-slate-800 px-2.5 py-2 sm:px-3.5 sm:py-2.5">
        <div className="min-w-0">
          <p
            className={
              "truncate text-[9px] font-bold uppercase tracking-[0.16em] sm:text-[10px] " +
              (isPillar ? "text-violet-300" : "text-amber-400")
            }
          >
            {subtitle ?? "Bridge Window Pane"}
          </p>
          <h2 className="truncate text-xs font-extrabold text-slate-50 sm:text-base">{title}</h2>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {!isPillar && (
            <label className="hidden sm:flex items-center">
              <span className="sr-only">Window animation style</span>
              <select
                aria-label="Window animation style"
                data-action="window-style-select"
                value={resolvedStyle}
                onChange={(e) => handleStyleChange(e.target.value as WindowAnimStyle)}
                className="h-9 max-w-[134px] rounded-lg border border-slate-700 bg-slate-900/90 px-1.5 text-[10px] font-bold text-sky-200 focus:border-sky-400 focus:outline-none"
              >
                {WINDOW_ANIM_STYLES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {animationAsset && (
            <img
              src={"/api/v5/crew-assets/" + encodeURIComponent(animationAsset)}
              alt=""
              className="h-7 w-7 rounded-md border border-slate-700 object-cover"
            />
          )}
          <button
            type="button"
            data-action={"close-pane-" + paneId}
            aria-label={"Close " + title}
            onClick={handleCloseClick}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900 px-2 text-xs font-bold text-slate-100 hover:border-amber-400/60 sm:px-3"
          >
            {isPillar ? "×" : "Close"}
          </button>
        </div>
      </div>

      <div
        data-pane-scroll={paneId}
        className="mc-pane-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 py-2.5 sm:px-3.5 sm:py-3"
      >
        {children}
      </div>
    </div>
  );

  if (isPillar) {
    return (
      <div
        data-pane={paneId}
        data-pane-state={state}
        data-window-anim-style={resolvedStyle}
        data-pane-placement={placement}
        data-module-id={moduleId}
        data-deck-id={deckId}
        role="region"
        aria-label={title}
        className={pillarClass}
      >
        {panelBody}
      </div>
    );
  }

  return (
    <div
      data-pane={paneId}
      data-pane-state={state}
      data-window-anim-style={resolvedStyle}
      data-module-id={moduleId}
      data-deck-id={deckId}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/65 p-2.5 backdrop-blur-sm sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleCloseClick();
      }}
    >
      {panelBody}
    </div>
  );
}
