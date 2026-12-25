"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLiveBackgroundRefresh } from "@/shell/useLiveBackgroundRefresh";
import { useSearchParams } from "next/navigation";
import { MODE_QUERY_PARAM, resolveDataMode, type DataMode } from "@/contracts/loop1";

export const FLEET_TELEMETRY_SCHEMA_VERSION = "deck3-fleet-telemetry-v1" as const;

export interface BaselineDailyTask {
  date: string;
  created: number;
  completed: number;
  source: "verified-baseline";
}

export interface LiveDailyTask {
  date: string;
  logged: number;
  source: "town-square-live";
}

export type CombinedDailyTask = BaselineDailyTask | LiveDailyTask;

export interface UsageShareDay {
  date: string;
  sharePct: number;
  note?: string;
}

export interface LoggedBreakdownItem {
  id: string;
  label: string;
  window: string;
  tokenEq: number;
}

export type PerUseWin =
  | { id: string; label: string; tokenEqPerUnit: number; unit: string; includedInTotal: false }
  | { id: string; label: string; beforePerWeek: number; afterPerWeek: number; unit: string; includedInTotal: false };

export interface LiveTownSquareBlock {
  available: boolean;
  totalLoggedTasks: number;
  meterAnchorsExcluded?: number;
  byDate: Array<{ date: string; count: number }>;
  latestLoggedAtMt: string | null;
  postBaselineDays?: number;
  note?: string;
}

export interface FleetTelemetryResponse {
  schemaVersion: typeof FLEET_TELEMETRY_SCHEMA_VERSION;
  mode: "live" | "mock";
  generatedAt: string;
  displayTimezone: "UTC";
  tasks: {
    window: { start: string; end: string; timezone: "UTC" };
    summary: { created: number; completed: number; forReview: number; queued: number; canceled: number };
    baselineDaily?: BaselineDailyTask[];
    daily: CombinedDailyTask[];
  };
  planUsage: {
    scope: string;
    windowLabel: string;
    dayBasis: string;
    daily: UsageShareDay[];
    weekly: {
      weeklyLimitUsedPct: number;
      weeklyResetsAtLabel: string;
      creditsRemainingUsd: number;
    };
    topBots30d: Array<{ bot: string; sharePct: number }>;
    throughputEfficiency: {
      earlier: { label: string; start: string; end: string; tasksDone: number; usageSharePct: number; tasksPerPct: number };
      recent: { label: string; start: string; end: string; tasksDone: number; usageSharePct: number; tasksPerPct: number };
      multiplier: number;
      multiplierLabel: string;
      extraTasksVsEarlierPace: number;
    };
  };
  localSetupEarned: {
    label: string;
    estimateMethod: string;
    isBilledTokens: false;
    excludesPaidModelRuns: true;
    totalLoggedTokenEq: number;
    totalCharsKeptOutOfModelReads: number;
    loggedBreakdown: LoggedBreakdownItem[];
    perUseMeasuredWins: PerUseWin[];
  };
  liveTownSquare: LiveTownSquareBlock;
}

const VERIFIED_BASELINE_DAILY: BaselineDailyTask[] = [
  { date: "2026-12-15", created: 1, completed: 1, source: "verified-baseline" },
  { date: "2026-12-16", created: 2, completed: 2, source: "verified-baseline" },
  { date: "2026-12-17", created: 4, completed: 3, source: "verified-baseline" },
  { date: "2026-12-18", created: 5, completed: 5, source: "verified-baseline" },
  { date: "2026-12-19", created: 9, completed: 9, source: "verified-baseline" },
  { date: "2026-12-20", created: 6, completed: 5, source: "verified-baseline" },
  { date: "2026-12-21", created: 22, completed: 22, source: "verified-baseline" },
  { date: "2026-12-22", created: 40, completed: 37, source: "verified-baseline" },
  { date: "2026-12-23", created: 24, completed: 21, source: "verified-baseline" },
  { date: "2026-12-24", created: 68, completed: 70, source: "verified-baseline" },
];

const VERIFIED_USAGE_DAILY: UsageShareDay[] = [
  { date: "2026-12-15", sharePct: 3 },
  { date: "2026-12-16", sharePct: 6 },
  { date: "2026-12-17", sharePct: 12 },
  { date: "2026-12-18", sharePct: 6 },
  { date: "2026-12-19", sharePct: 8 },
  { date: "2026-12-20", sharePct: 8 },
  { date: "2026-12-21", sharePct: 13 },
  { date: "2026-12-22", sharePct: 16 },
  { date: "2026-12-23", sharePct: 3 },
  { date: "2026-12-24", sharePct: 9 },
  { date: "2026-12-25", sharePct: 3, note: "Dec 24 eve MT" },
];

export function buildVerifiedFleetTelemetryFallback(
  mode: DataMode = "live"
): FleetTelemetryResponse {
  return {
    schemaVersion: FLEET_TELEMETRY_SCHEMA_VERSION,
    mode,
    generatedAt: "2026-12-24T20:45:00-07:00",
    displayTimezone: "UTC",
    tasks: {
      window: { start: "2026-12-15", end: "2026-12-24", timezone: "UTC" },
      summary: { created: 181, completed: 175, forReview: 3, queued: 1, canceled: 1 },
      baselineDaily: VERIFIED_BASELINE_DAILY,
      daily: VERIFIED_BASELINE_DAILY,
    },
    planUsage: {
      scope: "model-side plan usage only",
      windowLabel: "Grok Bot 30-day usage share by day (UTC, Nov 25-Dec 25, 2026)",
      dayBasis: "UTC",
      daily: VERIFIED_USAGE_DAILY,
      weekly: {
        weeklyLimitUsedPct: 16.8,
        weeklyResetsAtLabel: "Mon Jan 05 09:00 UTC",
        creditsRemainingUsd: 50.00,
      },
      topBots30d: [
        { bot: "Command Lead", sharePct: 40 },
        { bot: "Systems Ops Bot", sharePct: 11 },
        { bot: "Research Scout Bot", sharePct: 7 },
        { bot: "Build Lead Bot", sharePct: 7 },
      ],
      throughputEfficiency: {
        earlier: {
          label: "Dec 15-22",
          start: "2026-12-15",
          end: "2026-12-22",
          tasksDone: 84,
          usageSharePct: 72,
          tasksPerPct: 1.17,
        },
        recent: {
          label: "Dec 23-24 (incl. Dec 25 UTC)",
          start: "2026-12-23",
          end: "2026-12-24",
          tasksDone: 91,
          usageSharePct: 15,
          tasksPerPct: 6.07,
        },
        multiplier: 5.2,
        multiplierLabel: "~5.2x",
        extraTasksVsEarlierPace: 74,
      },
    },
    localSetupEarned: {
      label: "Verified Free Compute Earned: estimated token equivalents (chars / 4), not billed tokens",
      estimateMethod: "chars / 4 (estimated token equivalents, not billed tokens)",
      isBilledTokens: false,
      excludesPaidModelRuns: true,
      totalLoggedTokenEq: 16919685,
      totalCharsKeptOutOfModelReads: 67678739,
      loggedBreakdown: [
        { id: "market-watch-trim", label: "Market / Social", window: "Dec 17-21", tokenEq: 13303355 },
        { id: "weekly-scan-routine", label: "Weekly Scan", window: "Dec 23", tokenEq: 1897189 },
        { id: "hardware-parts-watch", label: "Parts Watch", window: "Dec 23", tokenEq: 1719141 },
      ],
      perUseMeasuredWins: [
        { id: "context-capsules", label: "Capsules", tokenEqPerUnit: 315189, unit: "read", includedInTotal: false },
        { id: "top10-vault-split", label: "Vault split", tokenEqPerUnit: 82754, unit: "read", includedInTotal: false },
        { id: "bot-profile-5s-trim", label: "Profile trim", tokenEqPerUnit: 16519, unit: "load", includedInTotal: false },
        { id: "routine-wakes-cut", label: "Wakes", beforePerWeek: 234, afterPerWeek: 17, unit: "wakes/week", includedInTotal: false },
      ],
    },
    liveTownSquare: {
      available: false,
      totalLoggedTasks: 0,
      byDate: [],
      latestLoggedAtMt: null,
    },
  };
}

function isFleetTelemetryResponse(raw: unknown): raw is FleetTelemetryResponse {
  if (!raw || typeof raw !== "object") return false;
  const r = raw as Record<string, unknown>;
  if (r.schemaVersion !== FLEET_TELEMETRY_SCHEMA_VERSION) return false;
  if (!r.tasks || typeof r.tasks !== "object") return false;
  if (!r.planUsage || typeof r.planUsage !== "object") return false;
  if (!r.localSetupEarned || typeof r.localSetupEarned !== "object") return false;
  const tasks = r.tasks as Record<string, unknown>;
  const planUsage = r.planUsage as Record<string, unknown>;
  return (
    Boolean(tasks.summary) &&
    Array.isArray(tasks.daily) &&
    Boolean(planUsage.weekly) &&
    Array.isArray(planUsage.daily)
  );
}

export function useFleetTelemetry(enabled: boolean): FleetTelemetryResponse {
  const searchParams = useSearchParams();
  const modeParam = searchParams.get(MODE_QUERY_PARAM);
  const mode: DataMode = resolveDataMode(modeParam);

  const [telemetry, setTelemetry] = useState<FleetTelemetryResponse>(() =>
    buildVerifiedFleetTelemetryFallback(mode)
  );

  useEffect(() => {
    if (!enabled) return;
    if (mode === "mock") {
      setTelemetry(buildVerifiedFleetTelemetryFallback("mock"));
      return;
    }

    let active = true;
    const controller = new AbortController();

    fetch("/api/engineering/fleet-telemetry", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json) return;
        if (isFleetTelemetryResponse(json)) {
          setTelemetry(json);
        }
      })
      .catch(() => {
        // Silent graceful fallback to instant verified snapshot
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [enabled, mode]);

  const lastTelemetryJsonRef = useRef<string | null>(null);
  const refreshTelemetry = useCallback(async (signal: AbortSignal) => {
    try {
      const res = await fetch("/api/engineering/fleet-telemetry", { cache: "no-store", signal });
      const json = res.ok ? await res.json() : null;
      if (signal.aborted || !json || !isFleetTelemetryResponse(json)) return;
      const serialized = JSON.stringify(json);
      if (serialized === lastTelemetryJsonRef.current) return;
      lastTelemetryJsonRef.current = serialized;
      setTelemetry(json);
    } catch {
      // Aborted or offline: keep the current snapshot.
    }
  }, []);
  useLiveBackgroundRefresh(enabled && mode !== "mock", refreshTelemetry);

  return telemetry;
}
