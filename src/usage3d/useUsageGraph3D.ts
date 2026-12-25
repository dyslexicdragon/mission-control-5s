"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { MODE_QUERY_PARAM, resolveDataMode, type DataMode } from "@/contracts/loop1";
import {
  LOOP3_CONTRACT_VERSION,
  MOCK_USAGE_GRAPH_3D,
  USAGE_TIMEFRAMES,
  type UsageCluster3D,
  type UsageGraph3DResponse,
  type UsageParticle3D,
  type UsageTimeframe,
} from "@/contracts/loop3";

function buildMockParticles(clusters: UsageCluster3D[]): UsageParticle3D[] {
  const out: UsageParticle3D[] = [];
  for (const c of clusters) {
    for (let i = 0; i < c.particleCount; i++) {
      const a = (i / Math.max(1, c.particleCount)) * Math.PI * 2;
      const r = 0.24 + (i % 5) * 0.085;
      out.push({
        id: c.id + "-p" + String(i),
        botId: c.botId,
        clusterId: c.id,
        x: +(c.cx + Math.cos(a) * r).toFixed(3),
        y: +(c.cy + Math.sin(a) * r).toFixed(3),
        z: +(c.cz + ((i % 3) - 1) * 0.16).toFixed(3),
        weight: 1,
        colorHex: c.colorHex,
      });
    }
  }
  return out;
}

export function buildMockUsageForTimeframe(
  timeframe: UsageTimeframe,
  mode: DataMode = "mock"
): UsageGraph3DResponse {
  if (timeframe === "week" && mode === "mock") {
    return MOCK_USAGE_GRAPH_3D;
  }

  const presets: Record<
    UsageTimeframe,
    { usedPct: number; resetLabel: string; shares: [number, number, number, number] }
  > = {
    today: { usedPct: 14.2, resetLabel: "Daily window", shares: [42, 22, 18, 18] },
    week: { usedPct: 37.4, resetLabel: "Weekly reset", shares: [35, 18, 16, 31] },
    month: { usedPct: 68.5, resetLabel: "Monthly cycle", shares: [31, 24, 21, 24] },
  };

  const p = presets[timeframe];
  const clusters: UsageCluster3D[] = MOCK_USAGE_GRAPH_3D.clusters.map((c, idx) => ({
    ...c,
    sharePct: p.shares[idx],
    particleCount: p.shares[idx],
  }));

  return {
    ...MOCK_USAGE_GRAPH_3D,
    contractVersion: LOOP3_CONTRACT_VERSION,
    mode,
    timeframe,
    availableTimeframes: USAGE_TIMEFRAMES,
    summary: {
      ...MOCK_USAGE_GRAPH_3D.summary,
      usedPct: p.usedPct,
      resetLabel: p.resetLabel,
      pulledLabel: mode === "mock" ? "Mock snapshot (" + timeframe + ")" : "Snapshot (" + timeframe + ")",
      byBot: clusters.map((c) => ({
        botId: c.botId,
        share: c.sharePct,
        particles: c.particleCount,
      })),
    },
    clusters,
    particles: buildMockParticles(clusters),
  };
}

export interface UseUsageGraph3DResult {
  data: UsageGraph3DResponse;
  timeframe: UsageTimeframe;
  selectedClusterId: string | null;
  loading: boolean;
  setTimeframe: (t: UsageTimeframe) => void;
  setSelectedClusterId: (id: string | null) => void;
}

/** Honest empty/offline payload: never substitutes invented numbers when live data is missing. */
export function buildOfflineUsage(timeframe: UsageTimeframe): UsageGraph3DResponse {
  const checkedAt = new Date().toISOString();
  return {
    contractVersion: LOOP3_CONTRACT_VERSION,
    mode: "live",
    generatedAt: checkedAt,
    feeds: [
      { source: "usage-snapshot", status: "unavailable", message: "Usage graph is unavailable right now.", checkedAt },
    ],
    timeframe,
    availableTimeframes: USAGE_TIMEFRAMES,
    summary: {
      usedPct: 0,
      cutoffPct: null,
      resetLabel: "Usage offline",
      pulledLabel: "No usage data",
      byBot: [],
      byDay: [],
    },
    clusters: [],
    particles: [],
    cutoffPct: null,
  };
}

export function useUsageGraph3D(): UseUsageGraph3DResult {
  const searchParams = useSearchParams();
  const modeParam = searchParams.get(MODE_QUERY_PARAM);
  const mode: DataMode = resolveDataMode(modeParam);

  const [timeframe, setTimeframeState] = useState<UsageTimeframe>("week");
  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(
    MOCK_USAGE_GRAPH_3D.clusters[0]?.id ?? null
  );
  const [data, setData] = useState<UsageGraph3DResponse>(() =>
    mode === "mock" ? buildMockUsageForTimeframe("week", "mock") : buildOfflineUsage("week")
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    if (mode === "mock") {
      setData(buildMockUsageForTimeframe(timeframe, "mock"));
      setLoading(false);
      return () => {
        active = false;
      };
    }

    setLoading(true);
    fetch("/api/v5/engineering/usage-graph?timeframe=" + encodeURIComponent(timeframe))
      .then((res) => (res.ok ? (res.json() as Promise<UsageGraph3DResponse>) : null))
      .then((json) => {
        if (!active) return;
        if (json && Array.isArray(json.clusters) && Array.isArray(json.particles)) {
          setData(json);
        } else {
          setData(buildOfflineUsage(timeframe));
        }
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setData(buildOfflineUsage(timeframe));
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [mode, timeframe]);

  const setTimeframe = useCallback((next: UsageTimeframe) => {
    setTimeframeState(next);
  }, []);

  return {
    data,
    timeframe,
    selectedClusterId,
    loading,
    setTimeframe,
    setSelectedClusterId,
  };
}
