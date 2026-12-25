"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  PANE_TIMING,
  PANE_TRANSITIONS,
  type PaneEvent,
  type PaneState,
} from "@/contracts/loop2";

export interface UsePaneStateOptions {
  reducedMotion: boolean;
  openMs?: number;
  closeMs?: number;
}

export interface UsePaneStateResult {
  state: PaneState;
  isOpenOrOpening: boolean;
  open: () => void;
  close: () => void;
  toggle: () => void;
  onAnimationEnd: () => void;
}

export function usePaneState({
  reducedMotion,
  openMs = PANE_TIMING.openMs,
  closeMs = PANE_TIMING.closeMs,
}: UsePaneStateOptions): UsePaneStateResult {
  const [state, setState] = useState<PaneState>("closed");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const dispatch = useCallback(
    (event: PaneEvent) => {
      clearTimer();
      setState((prev) => {
        const next = PANE_TRANSITIONS[prev][event];
        if (!next) return prev;
        if (reducedMotion) {
          if (next === "opening") return "open";
          if (next === "closing") return "closed";
        }
        return next;
      });
    },
    [clearTimer, reducedMotion]
  );

  // Fallback timer ensures opening -> open and closing -> closed always settle
  useEffect(() => {
    clearTimer();
    if (state === "opening") {
      if (reducedMotion) {
        setState("open");
      } else {
        timerRef.current = setTimeout(() => {
          setState((cur) => (cur === "opening" ? "open" : cur));
        }, openMs);
      }
    } else if (state === "closing") {
      if (reducedMotion) {
        setState("closed");
      } else {
        timerRef.current = setTimeout(() => {
          setState((cur) => (cur === "closing" ? "closed" : cur));
        }, closeMs);
      }
    }
    return clearTimer;
  }, [state, reducedMotion, openMs, closeMs, clearTimer]);

  const open = useCallback(() => dispatch("open"), [dispatch]);
  const close = useCallback(() => dispatch("close"), [dispatch]);
  const toggle = useCallback(() => dispatch("toggle"), [dispatch]);
  const onAnimationEnd = useCallback(() => dispatch("animation-end"), [dispatch]);

  return {
    state,
    isOpenOrOpening: state === "open" || state === "opening",
    open,
    close,
    toggle,
    onAnimationEnd,
  };
}
