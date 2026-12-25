"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { BaselineDailyTask, FleetTelemetryResponse } from "./useFleetTelemetry";
import { fleetHoloBus, type FleetHoloKey } from "./fleetHoloBus";

interface FleetTelemetryConsoleProps {
  telemetry: FleetTelemetryResponse;
}

interface DaySeriesPoint {
  date: string;
  label: string;
  created: number;
  completed: number;
  usagePct: number;
}

function formatMillions(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(Math.round(n));
}

function shortSourceLabel(label: string): string {
  const lower = label.toLowerCase();
  if (lower.includes("market") || lower.includes("social")) return "Market / Social";
  if (lower.includes("wed")) return "Wed Scan";
  if (lower.includes("pico")) return "Pico";
  return label.length > 14 ? `${label.slice(0, 13)}…` : label;
}

function shortWinChip(
  win: FleetTelemetryResponse["localSetupEarned"]["perUseMeasuredWins"][number]
): string {
  if ("beforePerWeek" in win) {
    return `Wakes ${win.beforePerWeek}→${win.afterPerWeek}/wk`;
  }
  const lower = win.label.toLowerCase();
  const tag = lower.includes("capsule")
    ? "Capsules"
    : lower.includes("vault")
      ? "Vault"
      : lower.includes("profile")
        ? "Profile"
        : win.label.split(" ")[0];
  return `${tag} +${formatMillions(win.tokenEqPerUnit)}`;
}

function HoloCornerBrackets({ color }: { color: "amber" | "cyan" | "emerald" }) {
  const cls =
    color === "amber"
      ? "border-amber-400/80"
      : color === "emerald"
        ? "border-emerald-400/80"
        : "border-cyan-400/80";
  return (
    <>
      <span aria-hidden="true" className={`pointer-events-none absolute -left-px -top-px h-2.5 w-2.5 rounded-tl-md border-l-2 border-t-2 ${cls}`} />
      <span aria-hidden="true" className={`pointer-events-none absolute -right-px -top-px h-2.5 w-2.5 rounded-tr-md border-r-2 border-t-2 ${cls}`} />
      <span aria-hidden="true" className={`pointer-events-none absolute -bottom-px -left-px h-2.5 w-2.5 rounded-bl-md border-b-2 border-l-2 ${cls}`} />
      <span aria-hidden="true" className={`pointer-events-none absolute -bottom-px -right-px h-2.5 w-2.5 rounded-br-md border-b-2 border-r-2 ${cls}`} />
    </>
  );
}

export function FleetTelemetryConsole({ telemetry }: FleetTelemetryConsoleProps) {
  const [openMap, setOpenMap] = useState<Record<FleetHoloKey, boolean>>({
    "tasks-output": false,
    "plan-usage": false,
    "bonus-fuel": false,
  });

  useEffect(() => {
    return fleetHoloBus.subscribe((key) => {
      setOpenMap((prev) => ({ ...prev, [key]: !prev[key] }));
    });
  }, []);

  const closeHolo = (key: FleetHoloKey) => {
    setOpenMap((prev) => ({ ...prev, [key]: false }));
  };

  const { tasks, planUsage, localSetupEarned } = telemetry;

  const series = useMemo<DaySeriesPoint[]>(() => {
    const baseline: BaselineDailyTask[] =
      tasks.baselineDaily && tasks.baselineDaily.length > 0
        ? tasks.baselineDaily
        : tasks.daily.filter((d): d is BaselineDailyTask => d.source === "verified-baseline");

    const usageByDate = new Map<string, number>();
    for (const u of planUsage.daily) {
      if (u.date === "2026-12-25") {
        usageByDate.set("2026-12-24", (usageByDate.get("2026-12-24") ?? 0) + u.sharePct);
      } else {
        usageByDate.set(u.date, (usageByDate.get(u.date) ?? 0) + u.sharePct);
      }
    }

    return baseline.map((row) => ({
      date: row.date,
      label: row.date.slice(8),
      created: row.created,
      completed: row.completed,
      usagePct: usageByDate.get(row.date) ?? 0,
    }));
  }, [tasks, planUsage.daily]);

  const anyOpen = openMap["tasks-output"] || openMap["plan-usage"] || openMap["bonus-fuel"];
  if (!anyOpen) return null;

  const weeklyUsedPct = planUsage.weekly.weeklyLimitUsedPct;
  const weeklyLeftPct = Math.max(0, 100 - weeklyUsedPct);
  const effMult = planUsage.throughputEfficiency.multiplier;

  // Shared SVG chart geometry (compact, crisp, zero clutter)
  const chartW = 280;
  const chartH = 128;
  const padL = 26;
  const padR = 26;
  const padT = 14;
  const padB = 22;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const maxTasks = Math.max(70, ...series.map((s) => Math.max(s.created, s.completed)));
  const maxUsage = Math.max(18, ...series.map((s) => s.usagePct));
  const stepX = plotW / Math.max(1, series.length);

  const usageLinePath = series
    .map((pt, i) => {
      const cx = padL + i * stepX + stepX / 2;
      const cy = padT + plotH - (pt.usagePct / maxUsage) * plotH;
      return `${i === 0 ? "M" : "L"}${cx.toFixed(1)},${cy.toFixed(1)}`;
    })
    .join(" ");

  const doneLinePath = series
    .map((pt, i) => {
      const cx = padL + i * stepX + stepX / 2;
      const cy = padT + plotH - (pt.completed / maxTasks) * plotH;
      return `${i === 0 ? "M" : "L"}${cx.toFixed(1)},${cy.toFixed(1)}`;
    })
    .join(" ");

  const maxBonusBar = Math.max(1, ...localSetupEarned.loggedBreakdown.map((b) => b.tokenEq));

  const renderPlanUsageCard = () => (
    <article
      data-holo-panel="plan-usage"
      data-telemetry-bucket="plan-usage"
      className="pointer-events-auto relative overflow-hidden rounded-xl border border-amber-400/55 bg-slate-950/80 p-3 shadow-[0_0_28px_rgba(245,158,11,0.22)] backdrop-blur-md"
      style={{
        backgroundImage:
          "repeating-linear-gradient(0deg, rgba(251,191,36,0.03) 0px, rgba(251,191,36,0.03) 1px, transparent 1px, transparent 4px)",
      }}
    >
      <HoloCornerBrackets color="amber" />
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_8px_#fbbf24]" aria-hidden="true" />
            <h3 className="truncate text-[11px] font-black uppercase tracking-[0.14em] text-amber-200">
              Plan Usage
            </h3>
            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-200">
              Given
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-2 font-mono">
            <span className="text-lg font-black leading-none text-amber-300">
              {weeklyUsedPct.toFixed(1)}%
            </span>
            <span className="text-[10px] font-bold text-slate-300">
              {weeklyLeftPct.toFixed(1)}% left
            </span>
            <span className="text-[11px] font-black text-cyan-300">
              {effMult.toFixed(1)}×
            </span>
          </div>
        </div>
        <button
          type="button"
          data-holo-close="plan-usage"
          aria-label="Close Plan Usage chart"
          onClick={() => closeHolo("plan-usage")}
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border border-amber-400/40 bg-slate-900/80 text-base font-bold text-amber-200 transition hover:bg-amber-500/25"
        >
          ×
        </button>
      </div>

      {/* Simple LINE GRAPH: Daily Usage Share % vs Daily Completed Tasks */}
      <svg
        viewBox={`0 0 ${chartW} ${chartH}`}
        className="h-[124px] w-full overflow-visible"
        role="img"
        aria-label="Plan Usage daily share percent versus completed tasks line graph"
      >
        {[0, 0.5, 1].map((frac) => {
          const y = padT + plotH * (1 - frac);
          return (
            <g key={frac}>
              <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="rgba(148,163,184,0.18)" strokeDasharray="2 3" />
              <text x={padL - 4} y={y + 3} textAnchor="end" fontSize="8" fill="#fbbf24" fontFamily="monospace">
                {Math.round(maxUsage * frac)}%
              </text>
              <text x={chartW - padR + 4} y={y + 3} textAnchor="start" fontSize="8" fill="#38bdf8" fontFamily="monospace">
                {Math.round(maxTasks * frac)}
              </text>
            </g>
          );
        })}

        <path d={doneLinePath} fill="none" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d={usageLinePath} fill="none" stroke="#fbbf24" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />

        {series.map((pt, i) => {
          const cx = padL + i * stepX + stepX / 2;
          const uy = padT + plotH - (pt.usagePct / maxUsage) * plotH;
          const dy = padT + plotH - (pt.completed / maxTasks) * plotH;
          const isPeak = pt.date === "2026-12-22" || pt.date === "2026-12-24";
          return (
            <g key={pt.date}>
              <circle cx={cx} cy={dy} r={isPeak ? 3 : 2} fill="#38bdf8" />
              <circle cx={cx} cy={uy} r={isPeak ? 3.5 : 2.2} fill="#fbbf24" stroke="#0f172a" strokeWidth="1" />
              {pt.date === "2026-12-22" && (
                <text x={cx} y={uy - 6} textAnchor="middle" fontSize="8" fontWeight="800" fill="#fde68a" fontFamily="monospace">
                  16%
                </text>
              )}
              {pt.date === "2026-12-24" && (
                <text x={cx - 4} y={dy - 6} textAnchor="middle" fontSize="8" fontWeight="800" fill="#67e8f9" fontFamily="monospace">
                  70
                </text>
              )}
              <text x={cx} y={chartH - 5} textAnchor="middle" fontSize="8" fill="#94a3b8" fontFamily="monospace">
                {pt.label}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="mt-1 flex items-center justify-between border-t border-slate-800/80 pt-1.5 font-mono text-[9.5px] font-bold">
        <span className="flex items-center gap-1.5 text-amber-300">
          <span className="inline-block h-0.5 w-3 bg-amber-400" />
          Usage %
        </span>
        <span className="flex items-center gap-1.5 text-cyan-300">
          <span className="inline-block h-0.5 w-3 bg-cyan-400" />
          Tasks Done
        </span>
        <span className="text-slate-400">Dec 15–24</span>
      </div>
    </article>
  );

  const renderTasksOutputCard = () => (
    <article
      data-holo-panel="tasks-output"
      className="pointer-events-auto relative overflow-hidden rounded-xl border border-cyan-400/55 bg-slate-950/80 p-3 shadow-[0_0_28px_rgba(34,211,238,0.22)] backdrop-blur-md"
      style={{
        backgroundImage:
          "repeating-linear-gradient(0deg, rgba(34,211,238,0.03) 0px, rgba(34,211,238,0.03) 1px, transparent 1px, transparent 4px)",
      }}
    >
      <HoloCornerBrackets color="cyan" />
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" aria-hidden="true" />
            <h3 className="truncate text-[11px] font-black uppercase tracking-[0.14em] text-cyan-200">
              Tasks Output
            </h3>
            <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-cyan-200">
              Dec 15–24
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-2 font-mono">
            <span className="text-lg font-black leading-none text-cyan-300">
              {tasks.summary.completed} / {tasks.summary.created}
            </span>
            <span className="text-[10px] font-bold text-slate-300">Peak 68 / 70</span>
          </div>
        </div>
        <button
          type="button"
          data-holo-close="tasks-output"
          aria-label="Close Tasks Output chart"
          onClick={() => closeHolo("tasks-output")}
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border border-cyan-400/40 bg-slate-900/80 text-base font-bold text-cyan-200 transition hover:bg-cyan-500/25"
        >
          ×
        </button>
      </div>

      {/* Simple Paired BAR GRAPH: Daily Created vs Completed */}
      <svg
        viewBox={`0 0 ${chartW} ${chartH}`}
        className="h-[124px] w-full overflow-visible"
        role="img"
        aria-label="Daily created versus completed tasks bar graph"
      >
        {[0, 0.5, 1].map((frac) => {
          const y = padT + plotH * (1 - frac);
          return (
            <g key={frac}>
              <line x1={padL} y1={y} x2={chartW - 8} y2={y} stroke="rgba(148,163,184,0.18)" strokeDasharray="2 3" />
              <text x={padL - 4} y={y + 3} textAnchor="end" fontSize="8" fill="#94a3b8" fontFamily="monospace">
                {Math.round(maxTasks * frac)}
              </text>
            </g>
          );
        })}

        {series.map((pt, i) => {
          const barSlot = (chartW - padL - 8) / Math.max(1, series.length);
          const x0 = padL + i * barSlot;
          const bw = Math.max(4, barSlot * 0.34);
          const hNew = (pt.created / maxTasks) * plotH;
          const hDone = (pt.completed / maxTasks) * plotH;
          return (
            <g key={pt.date}>
              <rect x={x0 + barSlot * 0.14} y={padT + plotH - hNew} width={bw} height={Math.max(1, hNew)} rx="1.5" fill="#f59e0b" opacity="0.88" />
              <rect x={x0 + barSlot * 0.14 + bw + 1.5} y={padT + plotH - hDone} width={bw} height={Math.max(1, hDone)} rx="1.5" fill="#22d3ee" />
              <text x={x0 + barSlot / 2} y={chartH - 5} textAnchor="middle" fontSize="8" fill="#94a3b8" fontFamily="monospace">
                {pt.label}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="mt-1 flex items-center justify-between border-t border-slate-800/80 pt-1.5 font-mono text-[9.5px] font-bold">
        <span className="flex items-center gap-1.5 text-amber-300">
          <span className="inline-block h-2 w-2 rounded-sm bg-amber-400" />
          Created ({tasks.summary.created})
        </span>
        <span className="flex items-center gap-1.5 text-cyan-300">
          <span className="inline-block h-2 w-2 rounded-sm bg-cyan-400" />
          Completed ({tasks.summary.completed})
        </span>
      </div>
    </article>
  );

  const renderBonusFuelCard = () => (
    <article
      data-holo-panel="bonus-fuel"
      data-telemetry-bucket="bonus-fuel"
      className="pointer-events-auto relative overflow-hidden rounded-xl border border-emerald-400/55 bg-slate-950/80 p-3 shadow-[0_0_28px_rgba(16,185,129,0.22)] backdrop-blur-md"
      style={{
        backgroundImage:
          "repeating-linear-gradient(0deg, rgba(52,211,153,0.03) 0px, rgba(52,211,153,0.03) 1px, transparent 1px, transparent 4px)",
      }}
    >
      <HoloCornerBrackets color="emerald" />
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" aria-hidden="true" />
            <h3 className="whitespace-nowrap text-[11px] font-black uppercase tracking-[0.14em] text-emerald-200">
              Bonus Fuel
            </h3>
          </div>
          <div className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-300/85">
            Local Token-Eq Earned
          </div>
          <div className="mt-1 flex items-baseline gap-2 font-mono">
            <span className="text-lg font-black leading-none text-emerald-300">
              +{formatMillions(localSetupEarned.totalLoggedTokenEq)}
            </span>
            <span className="text-[10px] font-bold text-slate-400">chars÷4</span>
          </div>
        </div>
        <button
          type="button"
          data-holo-close="bonus-fuel"
          aria-label="Close Bonus Fuel chart"
          onClick={() => closeHolo("bonus-fuel")}
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border border-emerald-400/40 bg-slate-900/80 text-base font-bold text-emerald-200 transition hover:bg-emerald-500/25"
        >
          ×
        </button>
      </div>

      {/* Simple BAR GRAPH: Bonus Fuel by local source (NO % conversion) */}
      <svg
        viewBox="0 0 280 112"
        className="h-[112px] w-full overflow-visible"
        role="img"
        aria-label="Bonus Fuel token-equivalents earned by local source bar graph"
      >
        {localSetupEarned.loggedBreakdown.map((item, idx) => {
          const y = 8 + idx * 34;
          const barMaxW = 148;
          const barW = Math.max(8, (item.tokenEq / maxBonusBar) * barMaxW);
          const fill = idx === 0 ? "#10b981" : idx === 1 ? "#2dd4bf" : "#38bdf8";
          return (
            <g key={item.id}>
              <text x="0" y={y + 13} fontSize="9.5" fontWeight="700" fill="#cbd5e1" fontFamily="system-ui, sans-serif">
                {shortSourceLabel(item.label)}
              </text>
              <rect x="78" y={y + 2} width={barMaxW} height="16" rx="4" fill="rgba(15,23,42,0.85)" stroke="rgba(52,211,153,0.22)" />
              <rect x="78" y={y + 2} width={barW} height="16" rx="4" fill={fill} />
              <text x="278" y={y + 13} textAnchor="end" fontSize="9.5" fontWeight="800" fill="#6ee7b7" fontFamily="monospace">
                +{formatMillions(item.tokenEq)}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Compact numeric per-use chips (zero prose) */}
      <div className="mt-1 flex flex-wrap gap-1 border-t border-slate-800/80 pt-1.5 font-mono text-[9px] font-bold text-emerald-200/90">
        {localSetupEarned.perUseMeasuredWins.map((win) => (
          <span
            key={win.id}
            className="rounded border border-emerald-400/25 bg-emerald-950/50 px-1.5 py-0.5"
          >
            {shortWinChip(win)}
          </span>
        ))}
      </div>
    </article>
  );

  return (
    <section
      aria-label="Engine Room Holographic Telemetry Charts"
      data-fleet-telemetry="true"
      className="pointer-events-none fixed inset-x-2 bottom-3 top-32 z-30 flex flex-col gap-2 overflow-y-auto md:inset-x-0 md:bottom-auto md:top-16 md:overflow-visible"
    >
      {/* Desktop outer-lane layout: Left lane (310px) + Right lane (310px) leaving 636px unobstructed center */}
      <div className="flex w-full flex-col gap-2 md:flex-row md:items-start md:justify-between md:px-3">
        <div className="flex w-full flex-col gap-2 md:w-[310px]">
          {openMap["plan-usage"] && renderPlanUsageCard()}
          {openMap["tasks-output"] && renderTasksOutputCard()}
        </div>
        <div className="flex w-full flex-col gap-2 md:w-[310px]">
          {openMap["bonus-fuel"] && renderBonusFuelCard()}
        </div>
      </div>
    </section>
  );
}
