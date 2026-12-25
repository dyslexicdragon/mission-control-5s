"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DataMode } from "@/contracts/loop1";
import {
  DECK6_GENERIC_OBSERVER,
  DECK6_SC_CONTRACT_VERSION,
  DEFAULT_CENTRAL_GLOBE,
  DEFAULT_TELESCOPE_SAFETY,
  MOCK_ABORT,
  MOCK_GLOBES,
  MOCK_TELESCOPE_STATUS,
  SOLAR_EXCLUSION_DEG,
  type AbortResponse,
  type CentralGlobeBodyId,
  type CentralGlobeResponse,
  type SlewCoordinates,
  type SlewRequest,
  type SlewResponse,
  type SlewSafetyVerdict,
  type SunImageChannel,
  type TelescopeDriverType,
  type TelescopeStatusResponse,
} from "@/contracts/deck6StellarCartography";
import {
  angularSeparationDeg,
  catalogStarById,
  computeLocalSiderealDeg,
  computeSolarEquatorial,
  equatorialToHorizontal,
  MOCK_SKY_EPOCH_ISO,
  precessJ2000ToJNow,
} from "./skyProjection";

export interface UseDeck6V2DataResult {
  mode: DataMode;
  selectedGlobe: CentralGlobeBodyId;
  selectGlobe: (body: CentralGlobeBodyId) => void;
  sunChannel: SunImageChannel;
  setSunChannel: (channel: SunImageChannel) => void;
  globeData: CentralGlobeResponse;
  telescopeStatus: TelescopeStatusResponse;
  slewPreview: SlewResponse | null;
  lastSlewMessage: string | null;
  previewStar: (starId: string) => Promise<void>;
  slewStar: (req: SlewRequest) => Promise<void>;
  abortSlew: () => Promise<void>;
  selectDriver: (driver: TelescopeDriverType) => Promise<void>;
  clearPreview: () => void;
}

function buildLocalSlewResponse(
  req: SlewRequest,
  mode: DataMode,
  driverType: TelescopeDriverType,
  safetyCfg = DEFAULT_TELESCOPE_SAFETY
): SlewResponse {
  const observedAt = req.observedAt ?? (mode === "mock" ? MOCK_SKY_EPOCH_ISO : new Date().toISOString());
  const date = new Date(observedAt);

  // Hard solar lock if Sun itself is ever requested
  if (req.starId.toLowerCase() === "sun") {
    const verdict: SlewSafetyVerdict = {
      allowed: false,
      reason: "solar-exclusion",
      message: "Solar safety lock: never slew a telescope within 15° of the Sun. Cannot be overridden.",
      altitudeDeg: 0,
      minAltitudeDeg: safetyCfg.minAltitudeDeg,
      sunSeparationDeg: 0,
      solarExclusionDeg: Math.max(SOLAR_EXCLUSION_DEG, safetyCfg.solarExclusionDeg),
      horizonOverrideApplied: false,
    };
    return {
      contractVersion: DECK6_SC_CONTRACT_VERSION,
      mode,
      accepted: false,
      slewState: "rejected",
      dryRun: true,
      driverType,
      target: null,
      safety: verdict,
      message: verdict.message,
    };
  }

  const cat = catalogStarById(req.starId);
  if (!cat) {
    const verdict: SlewSafetyVerdict = {
      allowed: false,
      reason: "unknown-star",
      message: "This star has no catalog position.",
      altitudeDeg: 0,
      minAltitudeDeg: safetyCfg.minAltitudeDeg,
      sunSeparationDeg: 90,
      solarExclusionDeg: Math.max(SOLAR_EXCLUSION_DEG, safetyCfg.solarExclusionDeg),
      horizonOverrideApplied: false,
    };
    return {
      contractVersion: DECK6_SC_CONTRACT_VERSION,
      mode,
      accepted: false,
      slewState: "rejected",
      dryRun: true,
      driverType,
      target: null,
      safety: verdict,
      message: "This star has no catalog position.",
    };
  }

  const jnow = precessJ2000ToJNow(cat.raHours, cat.decDeg, date);
  const lstHours = +(computeLocalSiderealDeg(date, DECK6_GENERIC_OBSERVER.longitudeDeg) / 15).toFixed(4);
  const horiz = equatorialToHorizontal(
    jnow.raHours,
    jnow.decDeg,
    date,
    DECK6_GENERIC_OBSERVER.latitudeDeg,
    DECK6_GENERIC_OBSERVER.longitudeDeg
  );
  const sun = computeSolarEquatorial(date);
  const sunSep = angularSeparationDeg(jnow.raHours, jnow.decDeg, sun.raHours, sun.decDeg);

  const target: SlewCoordinates = {
    starId: cat.id,
    name: cat.name,
    observedAt,
    j2000: { raHours: cat.raHours, decDeg: cat.decDeg, equinox: "J2000", epochYear: 2000 },
    jnow: { raHours: jnow.raHours, decDeg: jnow.decDeg, equinox: "JNow", epochYear: jnow.epochYear },
    horizontal: {
      altitudeDeg: +horiz.altitudeDeg.toFixed(2),
      azimuthDeg: +horiz.azimuthDeg.toFixed(2),
      lstHours,
      isAboveHorizon: horiz.altitudeDeg > 0,
    },
    observer: DECK6_GENERIC_OBSERVER,
    sunSeparationDeg: sunSep,
  };

  const solarExcl = Math.max(SOLAR_EXCLUSION_DEG, safetyCfg.solarExclusionDeg);
  if (sunSep < solarExcl) {
    const verdict: SlewSafetyVerdict = {
      allowed: false,
      reason: "solar-exclusion",
      message: `Hard Solar Lock: ${cat.name} is ${sunSep.toFixed(1)}° from the Sun (must be ≥ ${solarExcl}°). Cannot be overridden.`,
      altitudeDeg: target.horizontal.altitudeDeg,
      minAltitudeDeg: safetyCfg.minAltitudeDeg,
      sunSeparationDeg: sunSep,
      solarExclusionDeg: solarExcl,
      horizonOverrideApplied: false,
    };
    return {
      contractVersion: DECK6_SC_CONTRACT_VERSION,
      mode,
      accepted: false,
      slewState: "rejected",
      dryRun: true,
      driverType,
      target,
      safety: verdict,
      message: verdict.message,
    };
  }

  const belowFloor = target.horizontal.altitudeDeg < safetyCfg.minAltitudeDeg;
  if (belowFloor && !req.overrideHorizonFloor) {
    const verdict: SlewSafetyVerdict = {
      allowed: false,
      reason: "below-horizon-floor",
      message: `${cat.name} is below the ${safetyCfg.minAltitudeDeg}° horizon floor (${target.horizontal.altitudeDeg.toFixed(1)}°).`,
      altitudeDeg: target.horizontal.altitudeDeg,
      minAltitudeDeg: safetyCfg.minAltitudeDeg,
      sunSeparationDeg: sunSep,
      solarExclusionDeg: solarExcl,
      horizonOverrideApplied: false,
    };
    return {
      contractVersion: DECK6_SC_CONTRACT_VERSION,
      mode,
      accepted: false,
      slewState: "rejected",
      dryRun: true,
      driverType,
      target,
      safety: verdict,
      message: verdict.message,
    };
  }

  const verdict: SlewSafetyVerdict = {
    allowed: true,
    reason: null,
    message: req.previewOnly
      ? `Ready for simulated dry-run slew to ${cat.name}.`
      : `Simulated slew to ${cat.name} (dry run, no telescope attached).`,
    altitudeDeg: target.horizontal.altitudeDeg,
    minAltitudeDeg: safetyCfg.minAltitudeDeg,
    sunSeparationDeg: sunSep,
    solarExclusionDeg: solarExcl,
    horizonOverrideApplied: belowFloor && Boolean(req.overrideHorizonFloor),
  };

  return {
    contractVersion: DECK6_SC_CONTRACT_VERSION,
    mode,
    accepted: !req.previewOnly,
    slewState: req.previewOnly ? "idle" : "slewing",
    dryRun: true,
    driverType,
    target,
    safety: verdict,
    message: req.previewOnly ? verdict.message : `Simulated slew started toward ${cat.name}.`,
  };
}

export function useDeck6V2Data(mode: DataMode): UseDeck6V2DataResult {
  const [selectedGlobe, setSelectedGlobe] = useState<CentralGlobeBodyId>(DEFAULT_CENTRAL_GLOBE);
  const [sunChannel, setSunChannel] = useState<SunImageChannel>("aia171");
  const [globeData, setGlobeData] = useState<CentralGlobeResponse>(() => MOCK_GLOBES[DEFAULT_CENTRAL_GLOBE]);
  const [telescopeStatus, setTelescopeStatus] = useState<TelescopeStatusResponse>(() => MOCK_TELESCOPE_STATUS);
  const [slewPreview, setSlewPreview] = useState<SlewResponse | null>(null);
  const [lastSlewMessage, setLastSlewMessage] = useState<string | null>(null);
  const slewTimerRef = useRef<number | null>(null);

  // Sync globe data on body or mode change (zero network calls in ?mode=mock)
  useEffect(() => {
    let active = true;
    if (mode === "mock") {
      setGlobeData(MOCK_GLOBES[selectedGlobe]);
      return () => {
        active = false;
      };
    }

    setGlobeData(MOCK_GLOBES[selectedGlobe]);
    fetch(`/api/v5/deck6/globe/${selectedGlobe}`)
      .then((r) => (r.ok ? (r.json() as Promise<CentralGlobeResponse>) : null))
      .then((res) => {
        if (active && res && res.body === selectedGlobe) {
          setGlobeData(res);
        }
      })
      .catch(() => {
        // Offline fallback keeps bundled mock data cleanly
      });

    return () => {
      active = false;
    };
  }, [selectedGlobe, mode]);

  // Sync telescope status on mount / mode change
  useEffect(() => {
    let active = true;
    if (mode === "mock") {
      setTelescopeStatus(MOCK_TELESCOPE_STATUS);
      return () => {
        active = false;
      };
    }

    fetch("/api/v5/deck6/telescope/status")
      .then((r) => (r.ok ? (r.json() as Promise<TelescopeStatusResponse>) : null))
      .then((res) => {
        if (active && res && res.contractVersion === DECK6_SC_CONTRACT_VERSION) {
          setTelescopeStatus(res);
        }
      })
      .catch(() => {
        /* keep simulator fallback */
      });

    return () => {
      active = false;
    };
  }, [mode]);

  useEffect(() => {
    return () => {
      if (slewTimerRef.current !== null) window.clearTimeout(slewTimerRef.current);
    };
  }, []);

  const selectGlobe = useCallback((body: CentralGlobeBodyId) => {
    setSelectedGlobe(body);
  }, []);

  const previewStar = useCallback(
    async (starId: string) => {
      setLastSlewMessage(null);
      if (mode === "live") {
        try {
          const r = await fetch("/api/v5/deck6/telescope/slew", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ starId, previewOnly: true } satisfies SlewRequest),
          });
          if (r.ok) {
            const data = (await r.json()) as SlewResponse;
            setSlewPreview(data);
            return;
          }
        } catch {
          /* fall through to local pure conversion */
        }
      }
      setSlewPreview(
        buildLocalSlewResponse(
          { starId, previewOnly: true },
          mode,
          telescopeStatus.driverType,
          telescopeStatus.safety
        )
      );
    },
    [mode, telescopeStatus.driverType, telescopeStatus.safety]
  );

  const slewStar = useCallback(
    async (req: SlewRequest) => {
      if (slewTimerRef.current !== null) {
        window.clearTimeout(slewTimerRef.current);
        slewTimerRef.current = null;
      }
      if (mode === "live") {
        try {
          const r = await fetch("/api/v5/deck6/telescope/slew", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(req),
          });
          if (r.ok) {
            const data = (await r.json()) as SlewResponse;
            setSlewPreview(data);
            setLastSlewMessage(data.message);
            setTelescopeStatus((prev) => ({
              ...prev,
              slewState: data.slewState,
              activeTarget: data.accepted ? data.target : prev.activeTarget,
              lastReject: data.accepted ? null : data.safety,
              mount: { ...prev.mount, slewing: data.slewState === "slewing" },
            }));
            return;
          }
        } catch {
          /* fall through to safe simulator */
        }
      }

      const local = buildLocalSlewResponse(req, mode, telescopeStatus.driverType, telescopeStatus.safety);
      setSlewPreview(local);
      setLastSlewMessage(local.message);
      setTelescopeStatus((prev) => ({
        ...prev,
        slewState: local.slewState,
        activeTarget: local.accepted ? local.target : prev.activeTarget,
        lastReject: local.accepted ? null : local.safety,
        mount: {
          ...prev.mount,
          slewing: local.accepted,
          tracking: false,
          position:
            local.accepted && local.target
              ? {
                  raHoursJNow: local.target.jnow.raHours,
                  decDegJNow: local.target.jnow.decDeg,
                  altitudeDeg: local.target.horizontal.altitudeDeg,
                  azimuthDeg: local.target.horizontal.azimuthDeg,
                }
              : prev.mount.position,
        },
      }));

      if (local.accepted) {
        slewTimerRef.current = window.setTimeout(() => {
          setTelescopeStatus((prev) =>
            prev.slewState === "slewing"
              ? {
                  ...prev,
                  slewState: "tracking",
                  mount: { ...prev.mount, slewing: false, tracking: true },
                }
              : prev
          );
          setLastSlewMessage("Simulated slew complete · Tracking target (dry run).");
        }, 2200);
      }
    },
    [mode, telescopeStatus.driverType, telescopeStatus.safety]
  );

  const abortSlew = useCallback(async () => {
    if (slewTimerRef.current !== null) {
      window.clearTimeout(slewTimerRef.current);
      slewTimerRef.current = null;
    }
    if (mode === "live") {
      try {
        const r = await fetch("/api/v5/deck6/telescope/abort", { method: "POST" });
        if (r.ok) {
          const data = (await r.json()) as AbortResponse;
          setLastSlewMessage(data.message);
          setTelescopeStatus((prev) => ({
            ...prev,
            slewState: "aborted",
            mount: { ...prev.mount, slewing: false, tracking: false },
          }));
          return;
        }
      } catch {
        /* local abort */
      }
    }
    setLastSlewMessage(MOCK_ABORT.message);
    setTelescopeStatus((prev) => ({
      ...prev,
      slewState: "aborted",
      mount: { ...prev.mount, slewing: false, tracking: false },
    }));
  }, [mode]);

  const selectDriver = useCallback(
    async (driver: TelescopeDriverType) => {
      if (mode === "live") {
        try {
          const r = await fetch("/api/v5/deck6/telescope/config", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ driverType: driver }),
          });
          if (r.ok) {
            setTelescopeStatus((prev) => ({ ...prev, driverType: driver }));
            setLastSlewMessage(`Mount driver switched to ${driver}.`);
            return;
          }
        } catch {
          /* fall back cleanly to simulator note */
        }
      }
      setTelescopeStatus((prev) => ({
        ...prev,
        driverType: driver,
        mount: {
          ...prev.mount,
          driverType: driver,
          connection: driver === "simulator" ? "simulated" : "unreachable",
          dryRun: true,
        },
      }));
      setLastSlewMessage(
        driver === "simulator"
          ? "Safe Simulator active (Simulated · Dry Run)."
          : `${driver} selected — mount not attached; falling back to Safe Simulator (Dry Run).`
      );
    },
    [mode]
  );

  const clearPreview = useCallback(() => {
    setSlewPreview(null);
    setLastSlewMessage(null);
  }, []);

  return {
    mode,
    selectedGlobe,
    selectGlobe,
    sunChannel,
    setSunChannel,
    globeData,
    telescopeStatus,
    slewPreview,
    lastSlewMessage,
    previewStar,
    slewStar,
    abortSlew,
    selectDriver,
    clearPreview,
  };
}
