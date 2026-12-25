"use client";

import React from "react";
import {
  SUN_IMAGE_CHANNELS,
  type GlobeInfoPanelProps,
  type SunImageChannel,
} from "@/contracts/deck6StellarCartography";

export interface GlobeInfoPanelUIProps extends GlobeInfoPanelProps {
  sunChannel: SunImageChannel;
  onSelectSunChannel: (channel: SunImageChannel) => void;
}

const CHANNEL_LABELS: Record<SunImageChannel, string> = {
  aia171: "AIA 171",
  aia304: "AIA 304",
  hmiif: "HMI",
};

function fmtPhaseName(name: string): string {
  return name.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function GlobeInfoPanel({
  data,
  open,
  onClose,
  sunChannel,
  onSelectSunChannel,
}: GlobeInfoPanelUIProps) {
  if (!open) return null;

  return (
    <section
      data-globe-info-panel="open"
      data-globe-body={data.body}
      aria-label={data.title + " Info Panel"}
      className="pointer-events-auto fixed left-2 right-2 top-[184px] z-30 mx-auto max-h-[calc(100dvh-380px)] max-w-md overflow-y-auto rounded-2xl border border-amber-400/45 bg-slate-950/95 p-3.5 text-slate-100 shadow-2xl backdrop-blur-md"
    >
      <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-2">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-300">
            Central Globe Telemetry · {data.mode === "mock" ? "Sample" : "Live"}
          </p>
          <h2 className="truncate text-base font-extrabold text-slate-50">{data.title}</h2>
        </div>
        <button
          type="button"
          data-action="globe-close-info"
          aria-label="Close globe info"
          onClick={onClose}
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-600 bg-slate-900/90 text-sm font-extrabold text-slate-100 hover:bg-slate-800"
        >
          ✕
        </button>
      </div>

      {/* Sun SDO Channel Switcher */}
      {data.body === "sun" && (
        <div className="mt-2.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
            SDO Channel
          </p>
          <div className="mt-1 grid grid-cols-3 gap-1.5">
            {SUN_IMAGE_CHANNELS.map((ch) => {
              const active = sunChannel === ch;
              return (
                <button
                  key={ch}
                  type="button"
                  data-action={"sun-channel-" + ch}
                  aria-pressed={active}
                  onClick={() => onSelectSunChannel(ch)}
                  className={
                    "min-h-[44px] rounded-xl border px-2 text-xs font-extrabold transition " +
                    (active
                      ? "border-amber-300 bg-amber-500/30 text-amber-50"
                      : "border-slate-700 bg-slate-900/80 text-slate-300 hover:border-amber-400/50")
                  }
                >
                  {CHANNEL_LABELS[ch]}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Body-specific live telemetry */}
      {data.body === "earth" && (data.subsolar || data.earthLive) && (
        <div className="mt-2.5 rounded-xl border border-sky-400/30 bg-sky-950/30 p-2.5 text-xs">
          <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
            Earth Live Status
          </p>
          <dl className="mt-1 grid grid-cols-2 gap-2">
            {data.subsolar && (
              <div>
                <dt className="text-[10px] text-slate-400">Subsolar Point</dt>
                <dd className="font-semibold tabular-nums text-sky-100">
                  {data.subsolar.latitudeDeg.toFixed(1)}°, {data.subsolar.longitudeDeg.toFixed(1)}°
                </dd>
              </div>
            )}
            <div>
              <dt className="text-[10px] text-slate-400">NASA EPIC Frame</dt>
              <dd className="font-semibold text-sky-100">
                {data.earthLive?.epicCapturedAt
                  ? data.earthLive.epicCapturedAt.slice(0, 10)
                  : "Sample · Day/Night Terminator"}
              </dd>
            </div>
            {data.earthLive?.iss && (
              <div className="col-span-2">
                <dt className="text-[10px] text-slate-400">ISS Position</dt>
                <dd className="font-semibold tabular-nums text-sky-100">
                  {data.earthLive.iss.latitudeDeg.toFixed(1)}°, {data.earthLive.iss.longitudeDeg.toFixed(1)}° ·{" "}
                  {Math.round(data.earthLive.iss.altitudeKm)} km
                </dd>
              </div>
            )}
          </dl>
        </div>
      )}

      {data.body === "sun" && data.spaceWeather && (
        <div className="mt-2.5 rounded-xl border border-amber-400/35 bg-amber-950/25 p-2.5 text-xs">
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
            NOAA Space Weather
          </p>
          <dl className="mt-1 grid grid-cols-3 gap-2">
            <div>
              <dt className="text-[10px] text-slate-400">Kp Index</dt>
              <dd className="font-extrabold tabular-nums text-amber-100">
                {data.spaceWeather.kp ? data.spaceWeather.kp.value.toFixed(1) : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] text-slate-400">F10.7 Flux</dt>
              <dd className="font-extrabold tabular-nums text-amber-100">
                {data.spaceWeather.f107Flux ? data.spaceWeather.f107Flux.value : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] text-slate-400">Flare Class</dt>
              <dd className="font-extrabold text-amber-100">
                {data.spaceWeather.latestFlare?.maxClass ||
                  data.spaceWeather.latestFlare?.currentClass ||
                  "—"}
              </dd>
            </div>
          </dl>
        </div>
      )}

      {data.body === "moon" && data.lunarPhase && (
        <div className="mt-2.5 rounded-xl border border-slate-500/40 bg-slate-900/75 p-2.5 text-xs">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
            Lunar Phase
          </p>
          <dl className="mt-1 grid grid-cols-3 gap-2">
            <div>
              <dt className="text-[10px] text-slate-400">Phase</dt>
              <dd className="font-extrabold text-slate-100">{fmtPhaseName(data.lunarPhase.phaseName)}</dd>
            </div>
            <div>
              <dt className="text-[10px] text-slate-400">Illumination</dt>
              <dd className="font-extrabold tabular-nums text-slate-100">
                {Math.round(data.lunarPhase.illuminatedFraction * 100)}%
              </dd>
            </div>
            <div>
              <dt className="text-[10px] text-slate-400">Age</dt>
              <dd className="font-extrabold tabular-nums text-slate-100">
                {data.lunarPhase.ageDays.toFixed(1)} d
              </dd>
            </div>
          </dl>
        </div>
      )}

      {/* Key Facts */}
      <dl className="mt-2.5 grid grid-cols-3 gap-2 rounded-xl border border-slate-800 bg-slate-900/60 p-2.5 text-xs">
        {data.facts.map((f) => (
          <div key={f.label}>
            <dt className="text-[10px] uppercase tracking-wider text-slate-400">{f.label}</dt>
            <dd className="font-semibold text-slate-100">{f.value}</dd>
          </div>
        ))}
      </dl>

      {/* Verified External Links */}
      <div className="mt-3">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Verified NASA / Live Resources
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {data.links.map((link) => (
            <a
              key={link.id}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              data-globe-link={link.id}
              className="flex min-h-[44px] items-center gap-1 rounded-xl border border-sky-400/40 bg-sky-500/10 px-3 text-xs font-bold text-sky-100 transition hover:bg-sky-500/25"
            >
              <span>{link.label}</span>
              <span aria-hidden="true" className="text-[10px] opacity-75">↗</span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
