"use client";

import React, { useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import type { HomeSensorReading } from "@/contracts/loop3";

/**
 * Deck 6 Air Quality "Full 3D Spread": every live gauge from the personal UP-AirQuality
 * sensor and the Outdoor Environmental Feed, grouped by source.
 * Reads additive telemetry fields (sourceGroup, metrics[]) and falls back to top-level
 * numeric fields on older payloads. In mock mode, missing metrics are filled with
 * clearly tagged example values so the 12 + 7 spread can be reviewed.
 */

type Group = "Personal Home Sensor" | "Outdoor Environmental Feed";

export interface SpreadMetric {
  key: string;
  label: string;
  value: number | null;
  unit: string;
  min: number;
  max: number;
  comfort?: [number, number];
  status?: string;
}

interface SpreadSection {
  id: string;
  group: Group;
  title: string;
  freshness: string;
  mock: boolean;
  metrics: SpreadMetric[];
}

type Ext = HomeSensorReading & Record<string, unknown>;

interface Spec {
  label: string;
  unit: string;
  min: number;
  max: number;
  comfort?: [number, number];
}

const INDOOR_ORDER = [
  "aqi",
  "co2_ppm",
  "pm1_0",
  "pm25",
  "pm4_0",
  "pm10",
  "voc_index",
  "tvoc_ppb",
  "nox_index",
  "vape_index",
  "temp_f",
  "humidity_pct",
] as const;
const OUTDOOR_ORDER = ["aqi", "pm25", "pm10", "ozone_ugm3", "no2_ugm3", "temp_f", "humidity_pct"] as const;

const SPECS: Record<string, { indoor?: Spec; outdoor?: Spec }> = {
  aqi: {
    indoor: { label: "AQI", unit: "AQI", min: 0, max: 200, comfort: [0, 50] },
    outdoor: { label: "AQI", unit: "US AQI", min: 0, max: 200, comfort: [0, 50] },
  },
  co2_ppm: { indoor: { label: "CO₂", unit: "ppm", min: 400, max: 2000, comfort: [400, 1000] } },
  pm1_0: { indoor: { label: "PM1.0", unit: "µg/m³", min: 0, max: 50, comfort: [0, 10] } },
  pm25: {
    indoor: { label: "PM2.5", unit: "µg/m³", min: 0, max: 75, comfort: [0, 12] },
    outdoor: { label: "PM2.5", unit: "µg/m³", min: 0, max: 75, comfort: [0, 12] },
  },
  pm4_0: { indoor: { label: "PM4.0", unit: "µg/m³", min: 0, max: 100, comfort: [0, 25] } },
  pm10: {
    indoor: { label: "PM10", unit: "µg/m³", min: 0, max: 150, comfort: [0, 54] },
    outdoor: { label: "PM10", unit: "µg/m³", min: 0, max: 150, comfort: [0, 54] },
  },
  voc_index: { indoor: { label: "VOC Index", unit: "idx", min: 0, max: 500, comfort: [0, 150] } },
  tvoc_ppb: { indoor: { label: "TVOC", unit: "ppb", min: 0, max: 1000, comfort: [0, 250] } },
  nox_index: { indoor: { label: "NOx Index", unit: "idx", min: 0, max: 500, comfort: [0, 20] } },
  vape_index: { indoor: { label: "Vape Index", unit: "idx", min: 0, max: 100, comfort: [0, 10] } },
  temp_f: {
    indoor: { label: "Temperature", unit: "°F", min: 50, max: 95, comfort: [65, 76] },
    outdoor: { label: "Temperature", unit: "°F", min: 0, max: 110, comfort: [65, 76] },
  },
  humidity_pct: {
    indoor: { label: "Humidity", unit: "%", min: 0, max: 100, comfort: [30, 60] },
    outdoor: { label: "Humidity", unit: "%", min: 0, max: 100, comfort: [30, 60] },
  },
  ozone_ugm3: { outdoor: { label: "Ozone (O₃)", unit: "µg/m³", min: 0, max: 240, comfort: [0, 100] } },
  no2_ugm3: { outdoor: { label: "NO₂", unit: "µg/m³", min: 0, max: 200, comfort: [0, 40] } },
};

/** Realistic example values used ONLY in mock mode when the payload has no metrics[]. */
const MOCK_INDOOR: Record<string, number> = {
  aqi: 14,
  co2_ppm: 620,
  pm1_0: 2.1,
  pm25: 3,
  pm4_0: 3.4,
  pm10: 4.2,
  voc_index: 40,
  tvoc_ppb: 118,
  nox_index: 1,
  vape_index: 0,
  temp_f: 68,
  humidity_pct: 31,
};
const MOCK_OUTDOOR: Record<string, number> = {
  aqi: 38,
  pm25: 9.1,
  pm10: 17,
  ozone_ugm3: 62,
  no2_ugm3: 14.5,
  temp_f: 34,
  humidity_pct: 58,
};

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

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

export function sensorGroup(s: HomeSensorReading): Group {
  const ext = s as Ext;
  if (ext.sourceGroup === "Outdoor Environmental Feed") return "Outdoor Environmental Feed";
  if (ext.sourceGroup === "Personal Home Sensor") return "Personal Home Sensor";
  const hay = (String(s.source) + " " + String(s.model) + " " + String(s.room) + " " + String(s.sensorId)).toLowerCase();
  return /outdoor|open-meteo|outdoor feed/.test(hay) ? "Outdoor Environmental Feed" : "Personal Home Sensor";
}

function specFor(key: string, group: Group): Spec {
  const g = group === "Outdoor Environmental Feed" ? "outdoor" : "indoor";
  const s = SPECS[key];
  return (
    s?.[g] ??
    s?.indoor ??
    s?.outdoor ?? { label: key.replace(/_/g, " "), unit: "", min: 0, max: 100 }
  );
}

function parseMetrics(raw: unknown): SpreadMetric[] {
  if (!Array.isArray(raw)) return [];
  const out: SpreadMetric[] = [];
  for (const m of raw) {
    if (!m || typeof m !== "object") continue;
    const o = m as Record<string, unknown>;
    if (typeof o.key !== "string") continue;
    const value = num(o.value);
    const min = num(o.min) ?? 0;
    const max = num(o.max) ?? 100;
    const comfort =
      Array.isArray(o.comfort) && num(o.comfort[0]) !== null && num(o.comfort[1]) !== null
        ? ([o.comfort[0], o.comfort[1]] as [number, number])
        : undefined;
    out.push({
      key: o.key,
      label: typeof o.label === "string" ? o.label : o.key,
      value,
      unit: typeof o.unit === "string" ? o.unit : "",
      min,
      max: max > min ? max : min + 1,
      comfort,
      status: typeof o.status === "string" ? o.status : undefined,
    });
  }
  return out;
}

function fallbackMetrics(s: HomeSensorReading, group: Group, mock: boolean): SpreadMetric[] {
  const ext = s as Ext;
  const order: readonly string[] = group === "Outdoor Environmental Feed" ? OUTDOOR_ORDER : INDOOR_ORDER;
  const offline = s.freshness === "offline";
  const out: SpreadMetric[] = [];
  for (const key of order) {
    let v = num(ext[key]);
    if (v === null && key === "aqi" && group === "Personal Home Sensor" && num(s.pm25) !== null) {
      v = pm25ToAqi(s.pm25 as number);
    }
    if (v === null && mock && !offline) {
      const ex = group === "Outdoor Environmental Feed" ? MOCK_OUTDOOR[key] : MOCK_INDOOR[key];
      if (ex !== undefined) {
        // Vary mock rooms slightly from their own reported base readings so rooms differ
        v = ex;
        if (group === "Personal Home Sensor") {
          if (key === "co2_ppm" && num(s.co2_ppm) !== null) v = s.co2_ppm as number;
          if (key === "pm25" && num(s.pm25) !== null) v = s.pm25 as number;
          if (key === "voc_index" && num(s.voc_index) !== null) v = s.voc_index as number;
          if (key === "temp_f" && num(s.temp_f) !== null) v = s.temp_f as number;
          if (key === "humidity_pct" && num(s.humidity_pct) !== null) v = s.humidity_pct as number;
          if (key === "aqi" && num(s.pm25) !== null) v = pm25ToAqi(s.pm25 as number);
        }
      }
    }
    const spec = specFor(key, group);
    if (v === null && !mock && !offline) continue; // live: only show metrics actually reported
    if (v === null && mock && offline) {
      out.push({ key, ...spec, value: null });
      continue;
    }
    if (v === null && !mock) continue;
    out.push({ key, ...spec, value: v });
  }
  if (mock && offline && out.length === 0) {
    for (const key of order) out.push({ key, ...specFor(key, group), value: null });
  }
  return out;
}

export function buildSpreadSections(sensors: HomeSensorReading[]): { sections: SpreadSection[]; mock: boolean } {
  const mock = sensors.some((s) => s.source === "mock" || s.freshness === "mock");
  const sections: SpreadSection[] = [];
  let hasOutdoor = false;
  for (const s of sensors) {
    const group = sensorGroup(s);
    if (group === "Outdoor Environmental Feed") hasOutdoor = true;
    const fromArray = parseMetrics((s as Ext).metrics);
    const metrics = fromArray.length > 0 ? fromArray : fallbackMetrics(s, group, mock);
    sections.push({
      id: s.sensorId,
      group,
      title: group === "Outdoor Environmental Feed" ? "Outdoor Environmental Feed" : "Personal Home Sensor — " + s.room,
      freshness: s.freshness,
      mock: mock || s.freshness === "mock",
      metrics,
    });
  }
  if (!hasOutdoor && mock) {
    sections.push({
      id: "mock-outdoor-env",
      group: "Outdoor Environmental Feed",
      title: "Outdoor Environmental Feed",
      freshness: "mock",
      mock: true,
      metrics: OUTDOOR_ORDER.map((key) => ({ key, ...specFor(key, "Outdoor Environmental Feed"), value: MOCK_OUTDOOR[key] })),
    });
  }
  sections.sort((a, b) => (a.group === b.group ? 0 : a.group === "Personal Home Sensor" ? -1 : 1));
  return { sections, mock };
}

type Band = "good" | "moderate" | "poor";
const BAND: Record<Band, { main: string; soft: string; label: string }> = {
  good: { main: "#34f5c5", soft: "rgba(52,245,197,0.28)", label: "Good" },
  moderate: { main: "#fbbf24", soft: "rgba(251,191,36,0.28)", label: "Moderate" },
  poor: { main: "#fb7185", soft: "rgba(251,113,133,0.30)", label: "Poor" },
};

function bandFor(m: SpreadMetric): Band {
  const st = (m.status ?? "").toLowerCase();
  if (/poor|bad|unhealthy|hazard|very/.test(st)) return "poor";
  if (/moderate|fair|watch/.test(st)) return "moderate";
  if (/good|ok|normal|excellent/.test(st)) return "good";
  const v = m.value as number;
  if (m.comfort) {
    const [lo, hi] = m.comfort;
    if (v >= lo && v <= hi) return "good";
    const span = Math.max(1e-6, hi - lo);
    if (v >= lo - span * 0.5 && v <= hi + span * 0.5) return "moderate";
    return "poor";
  }
  const frac = (v - m.min) / (m.max - m.min);
  return frac <= 0.5 ? "good" : frac <= 0.75 ? "moderate" : "poor";
}

function fmt(v: number): string {
  if (Number.isInteger(v)) return String(v);
  return Math.abs(v) >= 100 ? String(Math.round(v)) : v.toFixed(1);
}

function polar(cx: number, cy: number, r: number, deg: number): [number, number] {
  const a = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
}
function arc(cx: number, cy: number, r: number, s: number, e: number): string {
  const [sx, sy] = polar(cx, cy, r, s);
  const [ex, ey] = polar(cx, cy, r, e);
  return "M " + sx.toFixed(2) + " " + sy.toFixed(2) + " A " + r + " " + r + " 0 " + (e - s > 180 ? 1 : 0) + " 1 " + ex.toFixed(2) + " " + ey.toFixed(2);
}

const SPREAD_CSS = `
.aqs-overlay { animation: aqs-in 320ms cubic-bezier(.2,.8,.2,1) both; }
.aqs-gauge { perspective: 640px; animation: aqs-rise 520ms cubic-bezier(.2,.8,.2,1) both; }
.aqs-tilt { transform: rotateX(16deg) rotateY(-4deg); transform-style: preserve-3d; transition: transform 360ms ease; }
.aqs-gauge:hover .aqs-tilt { transform: rotateX(6deg) rotateY(6deg) translateZ(8px); }
.aqs-arc { transition: stroke-dashoffset 1000ms cubic-bezier(.2,.8,.2,1); }
@keyframes aqs-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes aqs-rise { from { opacity: 0; transform: translateY(18px) scale(.94); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .aqs-overlay, .aqs-gauge { animation: none; } .aqs-tilt, .aqs-arc { transition: none; } }
`;

function SpreadGauge({ m, index, stale }: { m: SpreadMetric; index: number; stale: boolean }) {
  const uid = React.useId().replace(/:/g, "");
  const has = m.value !== null && Number.isFinite(m.value);
  const band = has ? bandFor(m) : null;
  const color = band ? BAND[band] : { main: "#67e8f9", soft: "rgba(103,232,249,0.18)", label: "Standby" };
  const frac = has ? Math.min(1, Math.max(0, ((m.value as number) - m.min) / (m.max - m.min))) : 0;
  const START = -135;
  const SWEEP = 270;
  const comfort =
    m.comfort && m.max > m.min
      ? arc(
          60,
          60,
          44,
          START + (SWEEP * Math.max(0, m.comfort[0] - m.min)) / (m.max - m.min),
          START + (SWEEP * Math.min(m.max - m.min, m.comfort[1] - m.min)) / (m.max - m.min)
        )
      : null;
  const ticks = [];
  for (let i = 0; i <= 24; i++) {
    const deg = START + (SWEEP * i) / 24;
    const major = i % 4 === 0;
    const [x1, y1] = polar(60, 60, major ? 49 : 51, deg);
    const [x2, y2] = polar(60, 60, 54, deg);
    ticks.push(
      <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={major ? "rgba(186,230,253,0.85)" : "rgba(125,211,252,0.4)"} strokeWidth={major ? 1.4 : 0.8} />
    );
  }
  const stateLabel = has ? (stale ? "Stale" : m.status ? m.status : color.label) : "Standby";
  return (
    <div
      className="aqs-gauge relative min-w-0"
      data-spread-gauge={m.key}
      data-gauge-state={has ? (stale ? "stale" : band) : "standby"}
      style={{ animationDelay: Math.min(index * 35, 600) + "ms" }}
    >
      <div
        className="aqs-tilt relative px-1 pb-1 pt-1"
        data-spread-gauge-frameless="true"
        style={{
          opacity: stale && has ? 0.85 : 1,
        }}
      >
        <p
          className="relative truncate text-center text-[10px] font-extrabold uppercase tracking-[0.14em] text-sky-50"
          style={{ textShadow: "0 0 8px rgba(56,189,248,0.85), 0 1px 3px rgba(0,0,0,0.95)" }}
        >
          {m.label}
        </p>
        <svg viewBox="0 0 120 104" className="relative mx-auto block w-full max-w-[150px]" role="img" aria-label={m.label + " gauge"}>
          <defs>
            <radialGradient id={"sb" + uid} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={color.main} stopOpacity={has ? 0.35 : 0.14} />
              <stop offset="100%" stopColor={color.main} stopOpacity="0" />
            </radialGradient>
            <radialGradient id={"sf" + uid} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={color.main} stopOpacity="0.10" />
              <stop offset="70%" stopColor="rgba(8,30,60,0.10)" />
              <stop offset="100%" stopColor={color.main} stopOpacity="0.22" />
            </radialGradient>
            <filter id={"sg" + uid} x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="2.2" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {/* Holographic depth: faint offset rim ellipse, no solid backing */}
          <ellipse cx="60" cy="64" rx="56" ry="40" fill="none" stroke={color.main} strokeOpacity="0.22" strokeWidth="0.8" />
          <ellipse cx="60" cy="60" rx="56" ry="40" fill={"url(#sf" + uid + ")"} stroke="rgba(186,230,253,0.55)" strokeWidth="0.9" />
          <circle cx="60" cy="60" r="50" fill={"url(#sb" + uid + ")"} />
          <g>{ticks}</g>
          <path d={arc(60, 60, 41, START, START + SWEEP)} fill="none" stroke="rgba(186,230,253,0.30)" strokeWidth="5.5" strokeLinecap="round" />
          {comfort && <path d={comfort} fill="none" stroke="rgba(52,245,197,0.35)" strokeWidth="5.5" />}
          {has ? (
            <>
              <path
                className="aqs-arc"
                filter={"url(#sg" + uid + ")"}
                d={arc(60, 60, 41, START, START + SWEEP)}
                pathLength={100}
                fill="none"
                stroke={color.main}
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeDasharray="100"
                strokeDashoffset={100 - frac * 100}
              />
              <circle cx="60" cy="60" r="33" fill="none" stroke={color.main} strokeOpacity="0.28" strokeWidth="0.9" strokeDasharray="2 3" />
              <g style={{ transform: "rotate(" + (START + SWEEP * frac) + "deg)", transformOrigin: "60px 60px" }}>
                <line x1="60" y1="60" x2="60" y2="24" stroke="#f8fafc" strokeWidth="1.6" strokeLinecap="round" />
                <circle cx="60" cy="24" r="2" fill={color.main} />
              </g>
            </>
          ) : (
            <circle cx="60" cy="60" r="41" fill="none" stroke="#67e8f9" strokeOpacity="0.6" strokeWidth="2" strokeDasharray="6 7" />
          )}
          <circle cx="60" cy="60" r="27" fill="rgba(2,8,22,0.22)" stroke={color.main} strokeOpacity="0.6" strokeWidth="0.9" />
          <text
            x="60"
            y="64"
            textAnchor="middle"
            fontSize={has && fmt(m.value as number).length > 4 ? 16 : 20}
            fontWeight="800"
            fill={has ? "#f8fafc" : "rgba(186,230,253,0.8)"}
            style={{ paintOrder: "stroke", stroke: "rgba(0,0,0,0.55)", strokeWidth: 2.5 }}
          >
            {has ? fmt(m.value as number) : "—"}
          </text>
          <text x="60" y="98" textAnchor="middle" fontSize="8" fontWeight="700" fill="rgba(224,242,254,0.95)" style={{ paintOrder: "stroke", stroke: "rgba(0,0,0,0.6)", strokeWidth: 2 }}>
            {m.unit}
          </text>
        </svg>
        <div className="relative mt-0.5 flex justify-center">
          <span
            className="max-w-full truncate px-1 text-[9px] font-extrabold uppercase tracking-wider"
            style={{ color: color.main, textShadow: "0 0 7px " + color.main + ", 0 1px 2px rgba(0,0,0,0.95)" }}
          >
            {stateLabel}
          </span>
        </div>
      </div>
    </div>
  );
}

export function AirQualitySpread({ sensors, onClose }: { sensors: HomeSensorReading[]; onClose: () => void }) {
  const { sections, mock } = useMemo(() => buildSpreadSections(sensors), [sensors]);
  const total = sections.reduce((n, s) => n + s.metrics.length, 0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      e.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Air Quality Full 3D Spread"
      data-air-quality-spread="open"
      data-spread-gauge-count={total}
      data-spread-frameless="true"
      className="aqs-overlay fixed inset-0 z-[80] flex flex-col overflow-hidden backdrop-blur-[2px] bg-[radial-gradient(ellipse_at_50%_45%,rgba(2,8,20,0.10)_0%,rgba(2,6,18,0.30)_65%,rgba(2,6,18,0.46)_100%)]"
    >
      <style>{SPREAD_CSS}</style>
      <header className="pointer-events-none flex shrink-0 items-center justify-between gap-2 px-3 py-2 sm:px-6">
        <div className="min-w-0" style={{ textShadow: "0 0 10px rgba(56,189,248,0.8), 0 1px 3px rgba(0,0,0,0.95)" }}>
          <p className="truncate text-[10px] font-bold uppercase tracking-[0.18em] text-sky-300">Deck 6 · Air Quality</p>
          <h2 className="truncate text-base font-extrabold text-sky-50 sm:text-lg">Full 3D Spread<span className="hidden sm:inline"> · {total} gauges</span></h2>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {mock && (
            <span data-spread-mock-tag="true" className="px-1 py-1 text-[10px] font-bold uppercase tracking-wider text-sky-200" style={{ textShadow: "0 0 8px rgba(56,189,248,0.85), 0 1px 2px rgba(0,0,0,0.95)" }}>
              Mock example
            </span>
          )}
          <button
            type="button"
            data-action="env-air-quality-spread-close"
            onClick={onClose}
            aria-label="Close Full 3D Spread (Esc)"
            className="pointer-events-auto min-h-[44px] min-w-[44px] bg-transparent px-3 text-xs font-extrabold uppercase tracking-[0.14em] text-amber-100 transition hover:text-white"
            style={{ textShadow: "0 0 10px rgba(251,191,36,0.9), 0 1px 3px rgba(0,0,0,0.95)" }}
          >
            Close <span className="hidden text-[10px] font-semibold opacity-75 sm:inline">Esc</span>
          </button>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-8 pt-3 sm:px-6" data-spread-scroll="true">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
          {sections.map((sec) => (
            <section key={sec.id} data-spread-section={sec.group} data-spread-section-id={sec.id} className="min-w-0">
              <div className="mb-2 flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{
                    background: sec.group === "Outdoor Environmental Feed" ? "#7dd3fc" : "#34f5c5",
                    boxShadow: "0 0 8px " + (sec.group === "Outdoor Environmental Feed" ? "#7dd3fc" : "#34f5c5"),
                  }}
                />
                <h3
                  className="min-w-0 truncate text-sm font-extrabold uppercase tracking-[0.12em] text-sky-50"
                  style={{ textShadow: "0 0 10px " + (sec.group === "Outdoor Environmental Feed" ? "rgba(125,211,252,0.9)" : "rgba(52,245,197,0.85)") + ", 0 1px 3px rgba(0,0,0,0.95)" }}
                >
                  {sec.title}
                </h3>
                <span
                  aria-hidden="true"
                  className="h-px min-w-4 flex-1"
                  style={{ background: "linear-gradient(90deg, " + (sec.group === "Outdoor Environmental Feed" ? "rgba(125,211,252,0.7)" : "rgba(52,245,197,0.7)") + ", transparent)" }}
                />
                <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-slate-200" style={{ textShadow: "0 1px 3px rgba(0,0,0,0.95)" }}>
                  {sec.metrics.length} gauges{sec.mock ? " · mock" : ""}
                </span>
              </div>
              {sec.metrics.length === 0 ? (
                <p className="px-1 py-2 text-xs text-cyan-100" style={{ textShadow: "0 0 8px rgba(56,189,248,0.7), 0 1px 2px rgba(0,0,0,0.9)" }}>
                  No live readings right now — gauges appear automatically when this sensor reports.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
                  {sec.metrics.map((m, i) => (
                    <SpreadGauge key={m.key} m={m} index={i} stale={sec.freshness === "stale"} />
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
}
