"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { MODE_QUERY_PARAM, resolveDataMode, type DataMode } from "@/contracts/loop1";
import {
  LOOP3_CONTRACT_VERSION,
  MOCK_ENV_SENSORS,
  type EnvSensorsResponse,
  type PlanetariumDomeLoop3Config,
} from "@/contracts/loop3";
import {
  buildLiveFullSky,
  buildLiveSky,
  buildMockEveningSky,
  buildMockFullSky,
  type StarSkyMeta,
} from "./skyProjection";

export interface UseLoop3EnvDataResult {
  mode: DataMode;
  planetarium: PlanetariumDomeLoop3Config;
  starMeta: Map<string, StarSkyMeta>;
  fullPlanetarium: PlanetariumDomeLoop3Config;
  fullStarMeta: Map<string, StarSkyMeta>;
  constellationLabels: Map<string, string>;
  sensorsData: EnvSensorsResponse;
  loading: boolean;
}

function buildOfflineFallbackSensors(): EnvSensorsResponse {
  const now = new Date().toISOString();
  return {
    contractVersion: LOOP3_CONTRACT_VERSION,
    mode: "live",
    zone: "personal",
    generatedAt: now,
    feeds: [
      {
        source: "/api/v5/env/sensors",
        status: "degraded",
        message: "Live UNVR sensor feed offline — showing last known room status.",
        checkedAt: now,
      },
    ],
    staleAfterSeconds: 900,
    sensors: MOCK_ENV_SENSORS.sensors.map((s) => ({
      ...s,
      freshness: s.freshness === "mock" ? "offline" : s.freshness,
      status: s.freshness === "mock" ? "waiting" : s.status,
      co2_ppm: s.freshness === "mock" ? null : s.co2_ppm,
      pm25: s.freshness === "mock" ? null : s.pm25,
      voc_index: s.freshness === "mock" ? null : s.voc_index,
      temp_f: s.freshness === "mock" ? null : s.temp_f,
      humidity_pct: s.freshness === "mock" ? null : s.humidity_pct,
    })),
    chyron: [
      {
        id: "ch-offline-1",
        kind: "sensor",
        text: "UNVR UP-AirQuality feed offline — waiting for telemetry",
        severity: "watch",
        at: now,
        targetDeck: "env-comms",
      },
      ...MOCK_ENV_SENSORS.chyron.slice(1),
    ],
  };
}

export function useLoop3EnvData(): UseLoop3EnvDataResult {
  const searchParams = useSearchParams();
  const modeParam = searchParams.get(MODE_QUERY_PARAM);
  const mode: DataMode = resolveDataMode(modeParam);

  // Mock / shell: fixed clear-sky evening epoch. Live: real UTC clock over mid-latitude reference coordinates.
  const [sky, setSky] = useState(() => (mode === "mock" ? buildMockEveningSky() : buildLiveSky()));
  const [fullSky, setFullSky] = useState(() => (mode === "mock" ? buildMockFullSky() : buildLiveFullSky()));
  const planetarium = sky.config;
  const [sensorsData, setSensorsData] = useState<EnvSensorsResponse>(() =>
    mode === "mock" ? MOCK_ENV_SENSORS : buildOfflineFallbackSensors()
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    if (mode === "mock") {
      setSky(buildMockEveningSky());
      setFullSky(buildMockFullSky());
      setSensorsData(MOCK_ENV_SENSORS);
      setLoading(false);
      return () => {
        active = false;
      };
    }

    setLoading(true);
    setSky(buildLiveSky());
    setFullSky(buildLiveFullSky());
    // Keep the live sky current as the real UTC clock advances
    const skyTimer = window.setInterval(() => {
      if (active) {
        setSky(buildLiveSky());
        setFullSky(buildLiveFullSky());
      }
    }, 60000);

    Promise.all([
      fetch("/api/v5/env/sensors")
        .then((r) => (r.ok ? (r.json() as Promise<EnvSensorsResponse>) : null))
        .catch(() => null),
    ]).then(([sensorRes]) => {
      if (!active) return;
      if (sensorRes && Array.isArray(sensorRes.sensors)) {
        setSensorsData(sensorRes);
      } else {
        setSensorsData(buildOfflineFallbackSensors());
      }
      setLoading(false);
    });

    return () => {
      active = false;
      window.clearInterval(skyTimer);
    };
  }, [mode]);

  return {
    mode,
    planetarium,
    starMeta: sky.meta,
    fullPlanetarium: fullSky.config,
    fullStarMeta: fullSky.meta,
    constellationLabels: fullSky.constellationLabels,
    sensorsData,
    loading,
  };
}
