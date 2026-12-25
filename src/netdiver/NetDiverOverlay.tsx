"use client";

import React, { useEffect, useRef, useState } from "react";
import type { NetDiverCompanionStatus, NetDiverOverlayProps } from "@/contracts/loop2";
import type { NetDiverSprite } from "@/netdiver/netdiverSprites";
import {
  emitTaskWorkerBot,
  extractExternalTaskEvents,
  mapExternalEventToWorkerKind,
} from "@/netdiver/taskWorkerBus";

export interface ExtendedNetDiverOverlayProps extends NetDiverOverlayProps {
  activeCrewCount?: number;
  companion?: NetDiverCompanionStatus;
  /** Optional live sprites from the personal companion API; empty/absent = generic orbs. */
  sprites?: NetDiverSprite[];
  /** Called when a live sprite is tapped; the shell opens that bot's Crew Chat when the id is a crew member. */
  onSelectSprite?: (spriteId: string) => void;
}

const DRONE_GLYPHS = [
  { id: "d1", top: "18%", left: "10%", hue: "#38bdf8", delay: "0s" },
  { id: "d2", top: "28%", left: "78%", hue: "#28f5a0", delay: "1.4s" },
  { id: "d3", top: "52%", left: "14%", hue: "#ffb020", delay: "2.6s" },
  { id: "d4", top: "44%", left: "84%", hue: "#c084fc", delay: "0.8s" },
] as const;

type Edge = "top" | "right" | "bottom" | "left";
const EDGES: readonly Edge[] = ["top", "right", "bottom", "left"];

/** Keep the perimeter readable: at most this many live sprites are drawn. */
const MAX_SPRITES = 8;
/** Long labels are dropped rather than allowed to clutter or overflow. */
const MAX_LABEL_CHARS = 14;

interface PlacedSprite {
  sprite: NetDiverSprite;
  edge: Edge;
  /** Static slot along the edge, 0..1 (used for non-patrol actions and reduced motion). */
  slot: number;
  delay: string;
}

/** Spread sprites round-robin across the four perimeter lanes, evenly spaced per lane. */
export function placeSprites(sprites: NetDiverSprite[]): PlacedSprite[] {
  const shown = sprites.slice(0, MAX_SPRITES);
  const perEdge = new Map<Edge, number>();
  const edges = shown.map((_, i) => {
    const edge = EDGES[i % EDGES.length];
    perEdge.set(edge, (perEdge.get(edge) ?? 0) + 1);
    return edge;
  });
  const used = new Map<Edge, number>();
  return shown.map((sprite, i) => {
    const edge = edges[i];
    const k = used.get(edge) ?? 0;
    used.set(edge, k + 1);
    const count = perEdge.get(edge) ?? 1;
    // Horizontal lanes anchor to alternating side corners; side lanes spread vertically.
    const horizontal = edge === "top" || edge === "bottom";
    const slot = horizontal
      ? count === 1
        ? edge === "top"
          ? 0
          : 1
        : k / (count - 1)
      : (k + 1) / (count + 1);
    return {
      sprite,
      edge,
      slot,
      delay: (-i * 1.7).toFixed(1) + "s",
    };
  });
}

function SpriteFigure({
  placed,
  reducedMotion,
  onSelectSprite,
}: {
  placed: PlacedSprite;
  reducedMotion: boolean;
  onSelectSprite?: (spriteId: string) => void;
}) {
  const { sprite, edge, slot, delay } = placed;
  // Track the URL that failed so a changed spriteUrl gets a fresh try.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const broken = failedUrl === sprite.spriteUrl;
  const showLabel =
    sprite.label.length > 0 && sprite.label.length <= MAX_LABEL_CHARS;
  const [emoteKey, setEmoteKey] = useState(0);
  const emoteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (emoteTimer.current) clearTimeout(emoteTimer.current);
    };
  }, []);
  const handleClick = () => {
    // bump key so the emote + shockwave restart on every click
    setEmoteKey((k) => k + 1);
    if (emoteTimer.current) clearTimeout(emoteTimer.current);
    emoteTimer.current = setTimeout(() => setEmoteKey(0), 1800);
    onSelectSprite?.(sprite.id);
  };
  const tip = (sprite.label || "Crew bot") + " · " + sprite.action;

  const style = {
    "--nd-slot": slot.toFixed(3),
    animationDelay: delay,
  } as React.CSSProperties;
  const idx = Math.abs(Math.round(parseFloat(delay) / -1.7)) || 0;
  const idleStyle = {
    animationDelay: (-(idx * 0.73)).toFixed(2) + "s",
    "--nd-idle-dur": (3.6 + (idx % 4) * 0.55).toFixed(2) + "s",
  } as React.CSSProperties;

  return (
    // Outer wrapper owns lane position + patrol transform only.
    <div
      data-sprite-edge={edge}
      style={style}
      className={
        "mc-nd-sprite mc-nd-edge-" +
        edge +
        (reducedMotion ? " mc-nd-static" : " mc-nd-anim-" + sprite.action)
      }
    >
      <button
        type="button"
        data-action="netdiver-sprite-click"
        data-netdiver-sprite={sprite.id}
        data-sprite-emote={emoteKey > 0 ? "active" : undefined}
        data-sprite-tip={emoteKey > 0 ? "visible" : undefined}
        aria-label={tip}
        title={tip}
        onClick={handleClick}
        data-sprite-action={sprite.action}
        data-sprite-broken={broken ? "true" : undefined}
        className="mc-nd-sprite-btn"
      >
        {/* Idle layer: gentle staggered bob + breathing, independent of hover/emote */}
        <span className="mc-nd-sprite-idle" style={idleStyle}>
          <span key={emoteKey} className="mc-nd-sprite-hover">
            <span
              className={
                "mc-nd-sprite-body" +
                (reducedMotion ? "" : " mc-nd-body-" + sprite.action)
              }
              style={{ animationDelay: delay }}
            >
              {broken ? (
                <span aria-hidden="true" className="mc-nd-sprite-fallback" />
              ) : (
                <img
                  src={sprite.spriteUrl}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  decoding="async"
                  onError={() => setFailedUrl(sprite.spriteUrl)}
                  className="mc-nd-sprite-img"
                />
              )}
              {showLabel ? (
                <span className="mc-nd-sprite-label">{sprite.label}</span>
              ) : null}
            </span>
          </span>
        </span>
        {emoteKey > 0 ? (
          <span key={"burst" + emoteKey} aria-hidden="true" className="mc-nd-sprite-burst" data-sprite-burst="true" />
        ) : null}
        <span role="status" className="mc-nd-sprite-tip" data-sprite-tip-el="true">
          {tip}
        </span>
      </button>
    </div>
  );
}

export function NetDiverOverlay({
  enabled,
  reducedMotion,
  activeCrewCount = 12,
  companion,
  sprites,
  onSelectSprite,
}: ExtendedNetDiverOverlayProps) {
  const prevActionsRef = useRef<Map<string, string>>(new Map());

  // Out-of-app sprite action transitions -> trigger matching flying worker bot
  useEffect(() => {
    if (!enabled || !Array.isArray(sprites) || sprites.length === 0) return;
    const prev = prevActionsRef.current;
    for (const s of sprites) {
      const prior = prev.get(s.id);
      if (prior !== undefined && prior !== s.action && s.action !== "idle" && s.action !== "patrolling") {
        const kind = mapExternalEventToWorkerKind(s.action);
        if (kind) {
          emitTaskWorkerBot({
            kind,
            source: "out-of-app",
            label: (s.label || "Crew") + " · " + s.action,
          });
        }
      }
      prev.set(s.id, s.action);
    }
  }, [enabled, sprites]);

  // Listen for live out-of-app NetDiver activity events dispatched on window
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    const onNetDiverEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<unknown>).detail;
      const items = extractExternalTaskEvents(detail);
      for (const item of items) {
        emitTaskWorkerBot({
          kind: item.kind,
          label: item.label,
          source: "out-of-app",
        });
      }
    };
    window.addEventListener("mc:netdiver-event", onNetDiverEvent);
    return () => window.removeEventListener("mc:netdiver-event", onNetDiverEvent);
  }, [enabled]);

  if (!enabled) return null;

  const liveSprites = Array.isArray(sprites) && sprites.length > 0 ? sprites : null;
  const placed = liveSprites ? placeSprites(liveSprites) : [];

  const companionState = companion?.state ?? "not-installed";
  const companionLabel =
    companionState === "online"
      ? "Desktop companion online"
      : companionState === "offline"
      ? "Desktop companion offline"
      : "Desktop companion not-installed";

  const companionDot =
    companionState === "online"
      ? "bg-emerald-400"
      : companionState === "offline"
      ? "bg-amber-400"
      : "bg-slate-400";

  return (
    <div
      data-netdiver-overlay="on"
      data-netdiver-mode={liveSprites ? "sprites" : "orbs"}
      data-companion-state={companionState}
      aria-live="polite"
      className="mc-nd-overlay pointer-events-none fixed inset-0 z-[28] overflow-hidden"
    >
      {/* Subtle holographic perimeter scan frame */}
      <div className="absolute inset-2 rounded-2xl border border-emerald-400/25 shadow-[inset_0_0_32px_rgba(16,185,129,0.12)]" />

      {liveSprites ? (
        /* Live animated bot sprites patrolling the viewport perimeter */
        <div data-netdiver-sprites={placed.length} className="pointer-events-none absolute inset-0">
          {placed.map((p) => (
            <SpriteFigure
              key={p.sprite.id}
              placed={p}
              reducedMotion={reducedMotion}
              onSelectSprite={onSelectSprite}
            />
          ))}
        </div>
      ) : (
        /* Generic shell-safe floating ambient bot glyphs */
        DRONE_GLYPHS.map((g) => (
          <div
            key={g.id}
            style={{
              top: g.top,
              left: g.left,
              borderColor: g.hue,
              boxShadow: "0 0 14px " + g.hue + "55",
              animationDelay: g.delay,
            }}
            className={
              "absolute flex h-7 w-7 items-center justify-center rounded-full border bg-slate-950/70 backdrop-blur-sm " +
              (reducedMotion ? "" : "mc-netdiver-float")
            }
          >
            <span
              style={{ backgroundColor: g.hue }}
              className="h-2.5 w-2.5 rounded-full"
            />
          </div>
        ))
      )}

      {/* Compact non-blocking ambient status + companion pill */}
      <div className="absolute inset-x-0 top-[68px] flex justify-center px-3">
        <div className="flex max-w-[calc(100vw-20px)] items-center gap-1.5 rounded-full border border-emerald-400/40 bg-slate-950/88 px-2.5 py-1 text-[10px] font-semibold text-emerald-200 shadow-lg backdrop-blur-md">
          <span
            className={
              "h-2 w-2 shrink-0 rounded-full " +
              companionDot +
              (reducedMotion ? "" : " animate-pulse")
            }
          />
          <span className="truncate">
            NetDiver ON · {activeCrewCount} crew · {companionLabel}
          </span>
        </div>
      </div>
    </div>
  );
}
