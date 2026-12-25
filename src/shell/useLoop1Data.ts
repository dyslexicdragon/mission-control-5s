"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  MOCK_DEGRADED_DATA,
  MOCK_LOOP1_DATA,
  MODE_QUERY_PARAM,
  resolveDataMode,
  type DataMode,
  type Loop1Data,
} from "@/contracts/loop1";
import { useLiveBackgroundRefresh } from "@/shell/useLiveBackgroundRefresh";

export interface UseLoop1DataResult {
  mode: DataMode;
  data: Loop1Data;
  loading: boolean;
  toggleQueueItem: (id: string) => void;
  undoQueueItem: { id: string; title: string } | null;
  undoLastQueueChange: () => void;
}

export function useLoop1Data(): UseLoop1DataResult {
  const searchParams = useSearchParams();
  const modeParam = searchParams.get(MODE_QUERY_PARAM);
  // Loop 3 H2: default to live when no ?mode=mock|degraded is specified
  const mode: DataMode = resolveDataMode(modeParam);

  const [data, setData] = useState<Loop1Data>(() =>
    modeParam === "degraded" ? MOCK_DEGRADED_DATA : MOCK_LOOP1_DATA
  );
  const [loading, setLoading] = useState(false);
  const [undoQueueItem, setUndoQueueItem] = useState<{
    id: string;
    title: string;
    prevDone: boolean;
  } | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Queue check-offs are local to this session; background refreshes must not undo them.
  const localQueueDoneRef = useRef<Map<string, boolean>>(new Map());
  const lastDeckJsonRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    localQueueDoneRef.current.clear();
    lastDeckJsonRef.current = null;

    if (modeParam === "degraded") {
      setData(MOCK_DEGRADED_DATA);
      setLoading(false);
      return;
    }

    if (mode === "mock") {
      setData(MOCK_LOOP1_DATA);
      setLoading(false);
      return;
    }

    // Default / ?mode=live
    setLoading(true);
    fetch("/api/v5/deck-data")
      .then((res) => (res.ok ? res.json() : null))
      .then((json: Loop1Data | null) => {
        if (!active) return;
        if (json && json.contractVersion) {
          setData(json);
        } else {
          setData({ ...MOCK_DEGRADED_DATA, mode: "live" });
        }
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setData({ ...MOCK_DEGRADED_DATA, mode: "live" });
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [modeParam, mode]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  // Quiet live refresh: same endpoint, no loading flag, keeps last good data on failure.
  const refreshDeckData = useCallback(async (signal: AbortSignal) => {
    try {
      const res = await fetch("/api/v5/deck-data", { cache: "no-store", signal });
      const json = res.ok ? ((await res.json()) as Loop1Data | null) : null;
      if (signal.aborted || !json || !json.contractVersion) return;
      const serialized = JSON.stringify(json);
      if (serialized === lastDeckJsonRef.current) return;
      lastDeckJsonRef.current = serialized;
      const localDone = localQueueDoneRef.current;
      setData(
        localDone.size === 0
          ? json
          : {
              ...json,
              queue: json.queue.map((q) =>
                localDone.has(q.id) ? { ...q, done: localDone.get(q.id) as boolean } : q
              ),
            }
      );
    } catch {
      // Aborted or offline: keep current data, no flicker.
    }
  }, []);

  useLiveBackgroundRefresh(mode === "live", refreshDeckData);

  const toggleQueueItem = useCallback((id: string) => {
    setData((prev) => {
      const target = prev.queue.find((q) => q.id === id);
      if (!target) return prev;
      localQueueDoneRef.current.set(id, !target.done);

      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      setUndoQueueItem({ id: target.id, title: target.title, prevDone: target.done });
      undoTimerRef.current = setTimeout(() => {
        setUndoQueueItem(null);
      }, target.undoSeconds * 1000);

      return {
        ...prev,
        queue: prev.queue.map((q) => (q.id === id ? { ...q, done: !q.done } : q)),
      };
    });
  }, []);

  const undoLastQueueChange = useCallback(() => {
    if (!undoQueueItem) return;
    const { id, prevDone } = undoQueueItem;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoQueueItem(null);
    localQueueDoneRef.current.set(id, prevDone);
    setData((prev) => ({
      ...prev,
      queue: prev.queue.map((q) => (q.id === id ? { ...q, done: prevDone } : q)),
    }));
  }, [undoQueueItem]);

  return {
    mode,
    data,
    loading,
    toggleQueueItem,
    undoQueueItem: undoQueueItem ? { id: undoQueueItem.id, title: undoQueueItem.title } : null,
    undoLastQueueChange,
  };
}
