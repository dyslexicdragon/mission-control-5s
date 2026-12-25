"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export type BridgeTileId = "needs-you" | "crew-strip" | "module-dock";

export interface BridgeTileState {
  closed: Record<BridgeTileId, boolean>;
  pos: Partial<Record<BridgeTileId, { x: number; y: number }>>;
}

export const BRIDGE_TILE_LABELS: Record<BridgeTileId, string> = {
  "needs-you": "Needs You",
  "crew-strip": "Crew",
  "module-dock": "Modules",
};

const STORE_KEY = "mc-bridge-tiles";
const EMPTY: BridgeTileState = {
  closed: { "needs-you": false, "crew-strip": false, "module-dock": false },
  pos: {},
};

function readStore(): BridgeTileState {
  try {
    const raw = window.sessionStorage.getItem(STORE_KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<BridgeTileState>;
    return {
      closed: { ...EMPTY.closed, ...(parsed.closed ?? {}) },
      pos: { ...(parsed.pos ?? {}) },
    };
  } catch {
    return EMPTY;
  }
}

function writeStore(state: BridgeTileState) {
  try {
    window.sessionStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch {
    /* storage unavailable */
  }
}

/** Per-tile closed state + dragged position for the Bridge HUD tiles (session only). */
export function useBridgeTiles() {
  const [state, setState] = useState<BridgeTileState>(EMPTY);
  useEffect(() => {
    setState(readStore());
  }, []);
  const update = useCallback((fn: (s: BridgeTileState) => BridgeTileState) => {
    setState((prev) => {
      const next = fn(prev);
      writeStore(next);
      return next;
    });
  }, []);
  const setClosed = useCallback(
    (id: BridgeTileId, closed: boolean) =>
      update((s) => ({ ...s, closed: { ...s.closed, [id]: closed } })),
    [update]
  );
  const setPos = useCallback(
    (id: BridgeTileId, pos: { x: number; y: number } | null) =>
      update((s) => {
        const nextPos = { ...s.pos };
        if (pos) nextPos[id] = pos;
        else delete nextPos[id];
        return { ...s, pos: nextPos };
      }),
    [update]
  );
  const restoreAll = useCallback(() => update(() => EMPTY), [update]);
  return { state, setClosed, setPos, restoreAll };
}

export interface BridgeHudTileProps {
  id: BridgeTileId;
  label: string;
  pos: { x: number; y: number } | null;
  onPosChange: (pos: { x: number; y: number } | null) => void;
  onClose: () => void;
  className?: string;
  children: React.ReactNode;
}

function clampPos(el: HTMLElement, x: number, y: number) {
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const maxX = Math.max(4, window.innerWidth - w - 4);
  const maxY = Math.max(4, window.innerHeight - h - 4);
  return { x: Math.min(Math.max(4, x), maxX), y: Math.min(Math.max(4, y), maxY) };
}

/** Wraps one Bridge HUD tile with a drag grip, a >=44px close button and a reset-position button. */
export function BridgeHudTile({
  id,
  label,
  pos,
  onPosChange,
  onClose,
  className,
  children,
}: BridgeHudTileProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ dx: number; dy: number; pointerId: number } | null>(null);
  const [live, setLive] = useState<{ x: number; y: number } | null>(null);
  const shown = live ?? pos;

  // Keep a dragged tile inside the viewport after resizes / content changes.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !pos) return;
    const c = clampPos(el, pos.x, pos.y);
    if (c.x !== pos.x || c.y !== pos.y) onPosChange(c);
  }, [pos, onPosChange]);
  useEffect(() => {
    if (!pos) return;
    const onResize = () => {
      const el = ref.current;
      if (el) {
        const c = clampPos(el, pos.x, pos.y);
        if (c.x !== pos.x || c.y !== pos.y) onPosChange(c);
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [pos, onPosChange]);

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    const el = ref.current;
    if (!el || e.button !== 0) return;
    const r = el.getBoundingClientRect();
    dragRef.current = { dx: e.clientX - r.left, dy: e.clientY - r.top, pointerId: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  };
  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    const el = ref.current;
    if (!d || !el || d.pointerId !== e.pointerId) return;
    setLive(clampPos(el, e.clientX - d.dx, e.clientY - d.dy));
  };
  const endDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (live) onPosChange(live);
    setLive(null);
  };

  const style: React.CSSProperties | undefined = shown
    ? { position: "fixed", left: shown.x, top: shown.y, right: "auto", bottom: "auto", margin: 0, transform: "none", width: "min(360px, calc(100vw - 8px))", maxWidth: "min(360px, calc(100vw - 8px))" }
    : undefined;

  return (
    <div
      ref={ref}
      data-bridge-tile={id}
      data-tile-moved={shown ? "true" : "false"}
      style={style}
      className={"mc-bridge-tile pointer-events-auto " + (className ?? "")}
    >
      <div className="mc-bridge-tile-bar">
        <button
          type="button"
          data-drag-handle={id}
          aria-label={"Drag to move " + label}
          title={"Drag to move " + label}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className="mc-bridge-tile-grip"
        >
          <span aria-hidden="true">⋮⋮</span>
          <span className="mc-bridge-tile-grip-label">{label}</span>
        </button>
        {shown && (
          <button
            type="button"
            data-action={"reset-tile-" + id}
            aria-label={"Reset " + label + " position"}
            title="Reset position"
            onClick={() => onPosChange(null)}
            className="mc-bridge-tile-btn"
          >
            <span aria-hidden="true">⟲</span>
          </button>
        )}
        <button
          type="button"
          data-action={"close-tile-" + id}
          aria-label={"Close " + label}
          title={"Close " + label}
          onClick={onClose}
          className="mc-bridge-tile-btn"
        >
          <span aria-hidden="true">×</span>
        </button>
        <span className="flex-1" />
      </div>
      <div className="mc-bridge-tile-body">{children}</div>
    </div>
  );
}

export function BridgeTileRestoreChips({
  closed,
  onRestore,
}: {
  closed: Record<BridgeTileId, boolean>;
  onRestore: (id: BridgeTileId) => void;
}) {
  const ids = (Object.keys(BRIDGE_TILE_LABELS) as BridgeTileId[]).filter((id) => closed[id]);
  if (ids.length === 0) return null;
  return (
    <div data-bridge-restore-chips="true" className="mc-bridge-restore-chips">
      {ids.map((id) => (
        <button
          key={id}
          type="button"
          data-action={"restore-tile-" + id}
          aria-label={"Show " + BRIDGE_TILE_LABELS[id]}
          onClick={() => onRestore(id)}
          className="mc-bridge-restore-chip"
        >
          + {BRIDGE_TILE_LABELS[id]}
        </button>
      ))}
    </div>
  );
}
