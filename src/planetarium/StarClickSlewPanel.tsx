"use client";

import React, { useEffect, useState } from "react";
import {
  TELESCOPE_DRIVER_TYPES,
  type StarClickSlewPanelProps,
  type TelescopeDriverType,
} from "@/contracts/deck6StellarCartography";

export interface StarClickSlewPanelUIProps extends StarClickSlewPanelProps {
  lastMessage?: string | null;
  onSelectDriver?: (driver: TelescopeDriverType) => void;
}

const DRIVER_LABELS: Record<TelescopeDriverType, string> = {
  simulator: "Safe Simulator",
  ascom_alpaca: "ASCOM Alpaca",
  indi: "INDI",
  lx200_nexstar: "LX200 / NexStar",
  stellarium_rc: "Stellarium RC",
};

function fmtRa(hours: number): string {
  const h = Math.floor(hours);
  const mFloat = (hours - h) * 60;
  const m = Math.floor(mFloat);
  const s = Math.round((mFloat - m) * 60);
  return `${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
}

function fmtDec(deg: number): string {
  const sign = deg >= 0 ? "+" : "−";
  const abs = Math.abs(deg);
  const d = Math.floor(abs);
  const m = Math.round((abs - d) * 60);
  return `${sign}${String(d).padStart(2, "0")}° ${String(m).padStart(2, "0")}′`;
}

export function StarClickSlewPanel({
  star,
  status,
  preview,
  onPreview,
  onSlew,
  onAbort,
  minTouchPx,
  lastMessage,
  onSelectDriver,
}: StarClickSlewPanelUIProps) {
  const [overrideHorizon, setOverrideHorizon] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const minSize = Math.max(44, minTouchPx);

  useEffect(() => {
    setOverrideHorizon(false);
    if (star?.id) {
      onPreview(star.id);
    }
  }, [star?.id, onPreview]);

  if (!star) return null;

  const target = preview?.target ?? null;
  const safety = preview?.safety ?? null;
  const isSolarBlocked = safety?.reason === "solar-exclusion";
  const isUnknownStar = safety?.reason === "unknown-star";
  const isBelowFloor = safety?.reason === "below-horizon-floor";
  const canSlew =
    !isSolarBlocked && !isUnknownStar && (!isBelowFloor || overrideHorizon);

  const driverType = status?.driverType ?? "simulator";
  const isDryRun = status?.mount.dryRun ?? true;
  const slewState = status?.slewState ?? "idle";

  return (
    <div
      data-slew-panel="open"
      data-slew-state={slewState}
      data-slew-driver={driverType}
      className="mt-2.5 rounded-xl border border-sky-400/35 bg-slate-900/85 p-2.5 text-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
            Telescope GoTo
          </p>
          <p className="truncate text-[11px] font-semibold text-slate-200">
            {isDryRun ? "Simulated · Dry Run" : DRIVER_LABELS[driverType] + " · Live"}
            {" · "}
            <span className="uppercase text-sky-300">{slewState}</span>
          </p>
        </div>
        <button
          type="button"
          data-action="slew-toggle-mount-drawer"
          aria-expanded={drawerOpen}
          style={{ minHeight: minSize }}
          onClick={() => setDrawerOpen((v) => !v)}
          className="shrink-0 rounded-xl border border-slate-600 bg-slate-950/90 px-2.5 text-[11px] font-bold text-slate-200 hover:border-sky-400/60"
        >
          {drawerOpen ? "Mount ▴" : "Mount ▾"}
        </button>
      </div>

      {/* J2000 & JNow Coordinates */}
      {target && (
        <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
          <div>
            <dt className="text-[10px] uppercase tracking-wider text-slate-400">J2000 RA / Dec</dt>
            <dd data-slew-field="j2000" className="font-semibold tabular-nums text-slate-100">
              {fmtRa(target.j2000.raHours)} · {fmtDec(target.j2000.decDeg)}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] uppercase tracking-wider text-slate-400">JNow RA / Dec</dt>
            <dd data-slew-field="jnow" className="font-semibold tabular-nums text-slate-100">
              {fmtRa(target.jnow.raHours)} · {fmtDec(target.jnow.decDeg)}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] uppercase tracking-wider text-slate-400">Sun Separation</dt>
            <dd className="font-semibold tabular-nums text-slate-100">
              {target.sunSeparationDeg.toFixed(1)}°
            </dd>
          </div>
          <div>
            <dt className="text-[10px] uppercase tracking-wider text-slate-400">Horizon Status</dt>
            <dd
              className={
                "font-semibold " +
                (target.horizontal.isAboveHorizon ? "text-emerald-300" : "text-amber-300")
              }
            >
              {target.horizontal.isAboveHorizon ? "Above Horizon" : "Below Horizon"} (
              {target.horizontal.altitudeDeg.toFixed(1)}°)
            </dd>
          </div>
        </dl>
      )}

      {/* Safety Interlock Banners */}
      {isSolarBlocked && (
        <div
          role="alert"
          data-slew-block="solar-exclusion"
          className="mt-2 rounded-lg border border-red-500/80 bg-red-950/75 px-2.5 py-2 text-[11px] font-bold text-red-100"
        >
          HARD BLOCKED — Solar Safety Lock (&lt; 15° from Sun). Cannot be overridden.
        </div>
      )}

      {isUnknownStar && (
        <div
          role="status"
          data-slew-block="unknown-star"
          className="mt-2 rounded-lg border border-slate-600 bg-slate-950/90 px-2.5 py-2 text-[11px] font-semibold text-slate-300"
        >
          This star has no catalog position.
        </div>
      )}

      {isBelowFloor && !isSolarBlocked && (
        <div
          role="status"
          data-slew-warning="below-horizon-floor"
          className="mt-2 rounded-lg border border-amber-400/70 bg-amber-950/60 px-2.5 py-2 text-[11px] text-amber-100"
        >
          <p className="font-bold">Below horizon floor (&lt; {safety?.minAltitudeDeg ?? 5}°)</p>
          <label className="mt-1.5 flex min-h-[36px] cursor-pointer items-center gap-2 font-semibold">
            <input
              type="checkbox"
              data-action="slew-override-horizon"
              checked={overrideHorizon}
              onChange={(e) => setOverrideHorizon(e.target.checked)}
              className="h-4 w-4 accent-amber-400"
            />
            <span>Slew anyway? (explicit horizon override)</span>
          </label>
        </div>
      )}

      {/* Collapsible Mount Connection Drawer */}
      {drawerOpen && (
        <div
          data-slew-mount-drawer="open"
          className="mt-2 rounded-lg border border-slate-700 bg-slate-950/90 p-2"
        >
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Mount Driver (Safe Simulator Default)
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {TELESCOPE_DRIVER_TYPES.map((drv) => {
              const active = driverType === drv;
              return (
                <button
                  key={drv}
                  type="button"
                  data-action={"slew-driver-" + drv}
                  aria-pressed={active}
                  style={{ minHeight: minSize }}
                  onClick={() => onSelectDriver?.(drv)}
                  className={
                    "rounded-lg border px-2.5 text-[11px] font-bold transition " +
                    (active
                      ? "border-sky-300 bg-sky-500/25 text-sky-50"
                      : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500")
                  }
                >
                  {DRIVER_LABELS[drv]}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {lastMessage && (
        <p data-slew-message="true" className="mt-2 text-[11px] font-semibold text-sky-200">
          {lastMessage}
        </p>
      )}

      {/* Primary Action Row: Slew Telescope + Always-Visible Red STOP / ABORT */}
      <div className="mt-2.5 flex gap-2">
        <button
          type="button"
          data-action="slew-telescope-go"
          disabled={!canSlew}
          style={{ minHeight: minSize }}
          onClick={() =>
            onSlew({
              starId: star.id,
              overrideHorizonFloor: isBelowFloor && overrideHorizon ? true : undefined,
            })
          }
          className={
            "flex-1 rounded-xl border px-3 text-xs font-extrabold transition " +
            (canSlew
              ? "border-emerald-300 bg-emerald-500/25 text-emerald-50 hover:bg-emerald-500/35"
              : "cursor-not-allowed border-slate-700 bg-slate-900/60 text-slate-500")
          }
        >
          Slew Telescope
        </button>
        <button
          type="button"
          data-action="slew-telescope-abort"
          style={{ minHeight: minSize, minWidth: minSize }}
          onClick={onAbort}
          className="shrink-0 rounded-xl border border-red-400 bg-red-600/85 px-3.5 text-xs font-black tracking-wide text-white shadow-lg transition hover:bg-red-500 active:bg-red-700"
        >
          STOP / ABORT
        </button>
      </div>
    </div>
  );
}
