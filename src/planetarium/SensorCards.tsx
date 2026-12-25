"use client";

import React, { useId, useMemo, useState } from "react";
import type { HomeSensorReading, SensorFreshness } from "@/contracts/loop3";
import { AirQualitySpread } from "./AirQualitySpread";

export interface SensorCardsProps {
  sensors: HomeSensorReading[];
  staleAfterSeconds: number;
  highlightedSensorId?: string | null;
}

type Band = "good" | "moderate" | "poor";
type Standby = "OFFLINE" | "STALE" | "WAITING" | null;

const FRESHNESS_BADGE: Record<SensorFreshness, { label: string; className: string }> = {
  live: { label: "Online", className: "border-emerald-400/50 bg-emerald-500/15 text-emerald-200" },
  mock: { label: "Online (Mock)", className: "border-sky-400/50 bg-sky-500/15 text-sky-200" },
  stale: { label: "Stale", className: "border-amber-400/60 bg-amber-500/20 text-amber-200" },
  offline: { label: "Offline", className: "border-rose-400/60 bg-rose-500/20 text-rose-200" },
};

const BAND_COLOR: Record<Band, { main: string; soft: string; label: string }> = {
  good: { main: "#34f5c5", soft: "rgba(52,245,197,0.28)", label: "Good" },
  moderate: { main: "#fbbf24", soft: "rgba(251,191,36,0.28)", label: "Moderate" },
  poor: { main: "#fb7185", soft: "rgba(251,113,133,0.30)", label: "Poor" },
};

const STANDBY_COLOR = { main: "#67e8f9", soft: "rgba(103,232,249,0.18)" };

interface MetricDef {
  key: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  pick: (s: HomeSensorReading) => number | null;
  band: (v: number) => Band;
  format: (v: number) => string;
  comfort?: [number, number];
  note?: string;
}

/** US EPA PM2.5 (24h) breakpoints -> AQI. */
function pm25ToAqi(c: number): number {
  const bp: [number, number, number, number][] = [
    [0, 12.0, 0, 50],
    [12.1, 35.4, 51, 100],
    [35.5, 55.4, 101, 150],
    [55.5, 150.4, 151, 200],
    [150.5, 250.4, 201, 300],
    [250.5, 350.4, 301, 400],
    [350.5, 500.4, 401, 500],
  ];
  const v = Math.max(0, Math.floor(c * 10) / 10);
  for (const [cl, ch, il, ih] of bp) {
    if (v <= ch) return Math.round(((ih - il) / (ch - cl)) * (v - cl) + il);
  }
  return 500;
}

function comfortBand(lo: number, hi: number, modLo: number, modHi: number) {
  return (v: number): Band => {
    if (v >= lo && v <= hi) return "good";
    if (v >= modLo && v <= modHi) return "moderate";
    return "poor";
  };
}

const METRICS: MetricDef[] = [
  {
    key: "co2",
    label: "CO₂",
    unit: "ppm",
    min: 400,
    max: 2000,
    pick: (s) => s.co2_ppm,
    band: (v) => (v < 800 ? "good" : v <= 1200 ? "moderate" : "poor"),
    format: (v) => String(Math.round(v)),
  },
  {
    key: "pm25",
    label: "PM2.5",
    unit: "µg/m³",
    min: 0,
    max: 100,
    pick: (s) => s.pm25,
    band: (v) => (v <= 12 ? "good" : v <= 35.4 ? "moderate" : "poor"),
    format: (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1)),
  },
  {
    key: "voc",
    label: "VOC Index",
    unit: "index",
    min: 0,
    max: 500,
    pick: (s) => s.voc_index,
    band: (v) => (v <= 150 ? "good" : v <= 300 ? "moderate" : "poor"),
    format: (v) => String(Math.round(v)),
  },
  {
    key: "temp",
    label: "Temp",
    unit: "°F",
    min: 40,
    max: 100,
    pick: (s) => s.temp_f,
    band: comfortBand(65, 76, 60, 82),
    format: (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1)),
    comfort: [65, 76],
  },
  {
    key: "humidity",
    label: "Humidity",
    unit: "%",
    min: 0,
    max: 100,
    pick: (s) => s.humidity_pct,
    band: comfortBand(30, 55, 25, 65),
    format: (v) => String(Math.round(v)),
    comfort: [30, 55],
  },
  {
    key: "aqi",
    label: "AQI",
    unit: "PM2.5 AQI",
    min: 0,
    max: 500,
    pick: (s) => {
      const rawAqi = (s as unknown as Record<string, unknown>).aqi;
      if (typeof rawAqi === "number" && Number.isFinite(rawAqi)) return rawAqi;
      return s.pm25 === null || !Number.isFinite(s.pm25) ? null : pm25ToAqi(s.pm25);
    },
    band: (v) => (v <= 50 ? "good" : v <= 100 ? "moderate" : "poor"),
    format: (v) => String(Math.round(v)),
    note: "Derived from PM2.5",
  },
];

const GAUGE_CSS = `
.aqg-card { perspective: 700px; }
.aqg-tilt {
  transform: rotateX(14deg);
  transform-style: preserve-3d;
  transition: transform 380ms cubic-bezier(.2,.8,.2,1);
}
.aqg-card:hover .aqg-tilt { transform: rotateX(4deg) rotateY(7deg) translateZ(6px); }
.aqg-scan {
  background: repeating-linear-gradient(to bottom, rgba(125,211,252,0.10) 0 1px, transparent 1px 4px);
  animation: aqg-scan 5s linear infinite;
}
.aqg-arc { transition: stroke-dashoffset 900ms cubic-bezier(.2,.8,.2,1); }
.aqg-needle { transition: transform 900ms cubic-bezier(.2,.8,.2,1); transform-origin: 60px 60px; }
.aqg-standby { animation: aqg-pulse 2.2s ease-in-out infinite; transform-origin: 60px 60px; }
.aqg-shimmer { animation: aqg-spin 6s linear infinite; transform-origin: 60px 60px; }
@keyframes aqg-pulse { 0%,100% { opacity: .35; } 50% { opacity: 1; } }
@keyframes aqg-spin { to { transform: rotate(360deg); } }
@keyframes aqg-scan { to { background-position: 0 40px; } }
@media (prefers-reduced-motion: reduce) {
  .aqg-card:hover .aqg-tilt { transform: rotateX(14deg); }
  .aqg-tilt, .aqg-arc, .aqg-needle { transition: none; }
  .aqg-scan, .aqg-standby, .aqg-shimmer { animation: none; }
}
.aqg-rm .aqg-card:hover .aqg-tilt { transform: rotateX(14deg); }
.aqg-rm .aqg-scan, .aqg-rm .aqg-standby, .aqg-rm .aqg-shimmer { animation: none; }
`;

function polar(cx: number, cy: number, r: number, deg: number): [number, number] {
  const a = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
}

function arcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const [sx, sy] = polar(cx, cy, r, startDeg);
  const [ex, ey] = polar(cx, cy, r, endDeg);
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return "M " + sx.toFixed(2) + " " + sy.toFixed(2) + " A " + r + " " + r + " 0 " + large + " 1 " + ex.toFixed(2) + " " + ey.toFixed(2);
}

const START = -135;
const SWEEP = 270;

function formatAge(ageSeconds: number | null): string {
  if (ageSeconds === null) return "No recent signal";
  if (ageSeconds < 90) return String(ageSeconds) + "s ago";
  const mins = Math.round(ageSeconds / 60);
  if (mins < 120) return String(mins) + " min ago";
  return String(Math.round(mins / 60)) + "h ago";
}

interface GaugeProps {
  metric: MetricDef;
  value: number | null;
  standby: Standby;
  staleValues: boolean;
}

function HoloGauge({ metric, value, standby, staleValues }: GaugeProps) {
  const uid = useId().replace(/:/g, "");
  const hasValue = value !== null && Number.isFinite(value) && standby !== "OFFLINE" && standby !== "WAITING";
  const band: Band | null = hasValue ? metric.band(value as number) : null;
  const color = band ? BAND_COLOR[band] : STANDBY_COLOR;
  const frac = hasValue ? Math.min(1, Math.max(0, ((value as number) - metric.min) / (metric.max - metric.min))) : 0;
  const needleDeg = START + SWEEP * frac;

  const ticks = [];
  for (let i = 0; i <= 30; i++) {
    const deg = START + (SWEEP * i) / 30;
    const major = i % 5 === 0;
    const [x1, y1] = polar(60, 60, major ? 49 : 51, deg);
    const [x2, y2] = polar(60, 60, 54, deg);
    ticks.push(
      <line
        key={i}
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke={major ? "rgba(186,230,253,0.85)" : "rgba(125,211,252,0.4)"}
        strokeWidth={major ? 1.4 : 0.8}
      />
    );
  }

  const comfortArc = metric.comfort
    ? arcPath(
        60,
        60,
        44,
        START + (SWEEP * (metric.comfort[0] - metric.min)) / (metric.max - metric.min),
        START + (SWEEP * (metric.comfort[1] - metric.min)) / (metric.max - metric.min)
      )
    : null;

  const stateLabel = hasValue ? (staleValues ? "Stale" : band ? BAND_COLOR[band].label : "") : standby ?? "WAITING";

  return (
    <div
      className="aqg-card relative min-w-0"
      data-air-gauge={metric.key}
      data-gauge-state={hasValue ? (staleValues ? "stale" : band) : (standby ?? "WAITING").toLowerCase()}
    >
      <div
        className="aqg-tilt relative overflow-hidden rounded-2xl border px-1.5 pb-1 pt-1 sm:pb-2 sm:pt-1.5"
        style={{
          borderColor: hasValue ? color.main + "66" : "rgba(103,232,249,0.30)",
          background:
            "radial-gradient(ellipse at 50% 38%, " + color.soft + " 0%, rgba(8,20,38,0.92) 55%, rgba(2,6,18,0.98) 100%)",
          boxShadow:
            "0 14px 26px -14px rgba(0,0,0,0.9), 0 0 18px -6px " + color.soft + ", inset 0 1px 0 rgba(255,255,255,0.08)",
          opacity: staleValues && hasValue ? 0.85 : 1,
        }}
      >
        <div aria-hidden="true" className="aqg-scan pointer-events-none absolute inset-0 opacity-70" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-3 bottom-0 h-2 rounded-[50%]"
          style={{ background: color.soft, filter: "blur(4px)" }}
        />
        <p className="relative truncate text-center text-[10px] font-extrabold uppercase tracking-[0.16em] text-sky-100/90">
          {metric.label}
        </p>
        <svg viewBox="0 0 120 104" className="relative mx-auto block w-full max-w-[86px] sm:max-w-[170px]" role="img" aria-label={metric.label + " gauge"}>
          <defs>
            <radialGradient id={"bloom" + uid} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={color.main} stopOpacity={hasValue ? 0.35 : 0.14} />
              <stop offset="100%" stopColor={color.main} stopOpacity="0" />
            </radialGradient>
            <linearGradient id={"face" + uid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgba(30,58,95,0.9)" />
              <stop offset="100%" stopColor="rgba(2,8,22,0.95)" />
            </linearGradient>
            <filter id={"glow" + uid} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="2.2" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* 3D base plate: offset ellipse gives the dial thickness */}
          <ellipse cx="60" cy="64" rx="56" ry="40" fill="rgba(2,6,18,0.9)" stroke="rgba(56,189,248,0.18)" />
          <ellipse cx="60" cy="60" rx="56" ry="40" fill={"url(#face" + uid + ")"} stroke="rgba(125,211,252,0.35)" />
          <circle cx="60" cy="60" r="50" fill={"url(#bloom" + uid + ")"} />

          {/* Outer tick dial */}
          <g>{ticks}</g>
          <ellipse cx="60" cy="60" rx="47" ry="47" fill="none" stroke="rgba(125,211,252,0.18)" strokeWidth="0.8" />

          {/* Track */}
          <path d={arcPath(60, 60, 41, START, START + SWEEP)} fill="none" stroke="rgba(148,163,184,0.22)" strokeWidth="5.5" strokeLinecap="round" />
          {comfortArc && <path d={comfortArc} fill="none" stroke="rgba(52,245,197,0.35)" strokeWidth="5.5" />}

          {hasValue ? (
            <>
              <path
                className="aqg-arc"
                d={arcPath(60, 60, 41, START, START + SWEEP)}
                pathLength={100}
                fill="none"
                stroke={color.main}
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeDasharray="100"
                strokeDashoffset={100 - frac * 100}
                filter={"url(#glow" + uid + ")"}
              />
              {/* Inner concentric ring */}
              <circle cx="60" cy="60" r="33" fill="none" stroke={color.main} strokeOpacity="0.28" strokeWidth="0.9" strokeDasharray="2 3" />
              <g className="aqg-needle" style={{ transform: "rotate(" + needleDeg + "deg)" }}>
                <line x1="60" y1="60" x2="60" y2="24" stroke="#f8fafc" strokeWidth="1.6" strokeLinecap="round" filter={"url(#glow" + uid + ")"} />
                <circle cx="60" cy="24" r="2" fill={color.main} />
              </g>
            </>
          ) : (
            <>
              <circle className="aqg-standby" cx="60" cy="60" r="41" fill="none" stroke={STANDBY_COLOR.main} strokeWidth="2" strokeDasharray="6 7" />
              <circle className="aqg-shimmer" cx="60" cy="60" r="33" fill="none" stroke="rgba(148,163,184,0.55)" strokeWidth="1.4" strokeDasharray="30 120" strokeLinecap="round" />
            </>
          )}
          <circle cx="60" cy="60" r="27" fill="rgba(2,8,22,0.78)" stroke={color.main} strokeOpacity="0.45" strokeWidth="0.9" />

          {hasValue ? (
            <text x="60" y="64" textAnchor="middle" fontSize={String(value).length > 4 ? 17 : 21} fontWeight="800" fill="#f8fafc" style={{ fontVariantNumeric: "tabular-nums" }}>
              {metric.format(value as number)}
            </text>
          ) : (
            <text x="60" y="64" textAnchor="middle" fontSize="18" fontWeight="800" fill="rgba(186,230,253,0.7)">
              —
            </text>
          )}
          <text x="60" y="98" textAnchor="middle" fontSize="8" fontWeight="700" fill="rgba(186,230,253,0.8)">
            {metric.unit}
          </text>
        </svg>
        <div className="relative mt-0.5 flex justify-center">
          <span
            data-gauge-pill={stateLabel.toLowerCase()}
            className="rounded-full border px-2 py-[1px] text-[9px] font-extrabold uppercase tracking-wider"
            style={{
              color: hasValue ? color.main : "#a5f3fc",
              borderColor: hasValue ? color.main + "88" : "rgba(103,232,249,0.45)",
              background: "rgba(2,8,22,0.7)",
            }}
          >
            {stateLabel}
          </span>
        </div>
      </div>
    </div>
  );
}

export function SensorCards({ sensors, staleAfterSeconds, highlightedSensorId = null }: SensorCardsProps) {
  const initial = useMemo(() => {
    const hi = highlightedSensorId ? sensors.find((s) => s.sensorId === highlightedSensorId) : null;
    return (hi ?? sensors[0])?.sensorId ?? null;
  }, [highlightedSensorId, sensors]);
  const [selectedId, setSelectedId] = useState<string | null>(initial);
  const [spreadOpen, setSpreadOpen] = useState(false);

  if (sensors.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/60 p-4 text-center">
        <p className="text-sm font-semibold text-slate-200">No UP-AirQuality sensors reporting</p>
        <p className="mt-1 text-xs text-slate-400">Room gauges appear here automatically when UNVR telemetry arrives.</p>
      </div>
    );
  }

  const sensor = sensors.find((s) => s.sensorId === selectedId) ?? sensors[0];
  const freshness = FRESHNESS_BADGE[sensor.freshness];
  const allNull = [sensor.co2_ppm, sensor.pm25, sensor.voc_index, sensor.temp_f, sensor.humidity_pct].every(
    (v) => v === null || !Number.isFinite(v)
  );
  const roomStandby: Standby =
    sensor.freshness === "offline" ? "OFFLINE" : allNull ? (sensor.freshness === "stale" ? "STALE" : "WAITING") : null;

  return (
    <div data-sensor-cards="env-air" data-air-gauges="holographic" className="space-y-2 sm:space-y-2.5">
      <style>{GAUGE_CSS}</style>
      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
        <span className="truncate">UNVR · UP-AirQuality Rooms</span>
        <span className="shrink-0">Stale after {Math.round(staleAfterSeconds / 60)} min</span>
      </div>

      <button
        type="button"
        data-action="env-air-quality-spread"
        onClick={() => setSpreadOpen(true)}
        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-sky-300/70 bg-sky-500/20 px-3 text-xs font-extrabold uppercase tracking-wider text-sky-50 shadow shadow-sky-500/20 transition hover:bg-sky-500/30"
      >
        <span aria-hidden="true">◈</span> Full 3D Spread
      </button>
      {spreadOpen && <AirQualitySpread sensors={sensors} onClose={() => setSpreadOpen(false)} />}

      {/* Room switcher: all 6 gauges stay visible for the selected room */}
      <div role="tablist" aria-label="Air quality rooms" data-air-room-switcher="true" className="flex flex-wrap gap-1.5">
        {sensors.map((s) => {
          const active = s.sensorId === sensor.sensorId;
          const dot =
            s.freshness === "offline" ? "#fb7185" : s.freshness === "stale" ? "#fbbf24" : "#34f5c5";
          return (
            <button
              key={s.sensorId}
              type="button"
              role="tab"
              aria-selected={active}
              data-action="air-select-room"
              data-room-id={s.sensorId}
              data-room-freshness={s.freshness}
              onClick={() => setSelectedId(s.sensorId)}
              className={
                "flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold transition sm:px-3 " +
                (active
                  ? "border-sky-300 bg-sky-500/25 text-sky-50 shadow shadow-sky-500/25"
                  : "border-slate-700 bg-slate-900/80 text-slate-300 hover:border-sky-400/50")
              }
            >
              <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full" style={{ background: dot, boxShadow: "0 0 6px " + dot }} />
              <span>{s.room}</span>
            </button>
          );
        })}
      </div>

      <div
        data-sensor-id={sensor.sensorId}
        data-sensor-freshness={sensor.freshness}
        className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-2.5 py-1.5"
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-slate-100">{sensor.room}</p>
          <p className="truncate text-[10px] text-slate-400">
            {sensor.model} · Updated {formatAge(sensor.ageSeconds)}
          </p>
        </div>
        <span
          data-freshness-badge={sensor.freshness}
          data-room-status-pill="true"
          className={"shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider " + freshness.className}
        >
          {freshness.label}
        </span>
      </div>

      {roomStandby && (
        <p
          data-air-standby-note={roomStandby.toLowerCase()}
          className="rounded-lg border border-cyan-400/25 bg-cyan-950/25 px-2.5 py-1.5 text-[11px] text-cyan-100"
        >
          {roomStandby === "OFFLINE"
            ? "Sensor offline — gauges on standby until the next UNVR heartbeat."
            : "No readings yet — gauges waiting for telemetry."}
        </p>
      )}

      <div data-air-gauge-grid="true" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {METRICS.map((m) => {
          const raw = m.pick(sensor);
          const v = raw !== null && Number.isFinite(raw) ? raw : null;
          const rawAqi = (sensor as unknown as Record<string, unknown>).aqi;
          const metricDef =
            m.key === "aqi" && typeof rawAqi === "number" && Number.isFinite(rawAqi)
              ? { ...m, unit: "Live AQI", note: "Live AQI" }
              : m;
          const standby: Standby =
            roomStandby ?? (v === null ? (sensor.freshness === "stale" ? "STALE" : "WAITING") : sensor.freshness === "stale" ? "STALE" : null);
          return <HoloGauge key={m.key} metric={metricDef} value={v} standby={standby} staleValues={sensor.freshness === "stale"} />;
        })}
      </div>

      <p className="hidden text-[10px] leading-snug text-slate-500 sm:block">
        Bands: CO₂ good &lt;800 · PM2.5 good ≤12 · VOC good ≤150 · Temp comfort 65–76°F · Humidity comfort 30–55%. AQI is derived from PM2.5.
      </p>
    </div>
  );
}
