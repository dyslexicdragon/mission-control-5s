"use client";

import { useEffect, useRef } from "react";

/** Background live-data refresh cadence (~12 s). */
export const LIVE_REFRESH_INTERVAL_MS = 12000;

/**
 * Visibility-aware background refresh for live deck data.
 * - Runs only while `enabled` (callers pass live mode; mock/degraded never poll).
 * - Ticks every ~12 s while the tab is visible; skips ticks while `document.hidden`.
 * - When the tab becomes visible again, fires one quiet catch-up refresh if >= 12 s
 *   have passed since the last refresh (initial load counts as a refresh).
 * - Aborts any in-flight refresh on unmount / disable; never overlaps refreshes.
 * The refresh callback must update state in place (no loading flags) and swallow errors.
 */
export function useLiveBackgroundRefresh(
  enabled: boolean,
  refresh: (signal: AbortSignal) => Promise<void>,
  intervalMs: number = LIVE_REFRESH_INTERVAL_MS
): void {
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined" || typeof document === "undefined") return;

    let disposed = false;
    let inFlight: AbortController | null = null;
    let lastRefreshAt = Date.now();

    const run = () => {
      if (disposed || document.hidden || inFlight) return;
      const controller = new AbortController();
      inFlight = controller;
      lastRefreshAt = Date.now();
      Promise.resolve()
        .then(() => refreshRef.current(controller.signal))
        .catch(() => {
          // Quiet background refresh: keep showing the last good data.
        })
        .finally(() => {
          if (inFlight === controller) inFlight = null;
        });
    };

    const timer = window.setInterval(() => {
      if (document.hidden) return;
      run();
    }, intervalMs);

    const onVisibility = () => {
      if (document.hidden) return;
      if (Date.now() - lastRefreshAt >= intervalMs) run();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      disposed = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      if (inFlight) {
        inFlight.abort();
        inFlight = null;
      }
    };
  }, [enabled, intervalMs]);
}
