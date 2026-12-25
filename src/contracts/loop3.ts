/**
 * Mission Control 5S — Loop 3 Shared Contract (FROZEN)
 * Version: v3.0-loop3-frozen (builds on v2.0-loop2-frozen and v1.0-loop1-frozen; both unchanged)
 * Public v1.0.0 shared contract.
 *
 * Default local port: 3081.
 * Copy verbatim to: src/contracts/loop3.ts (next to loop1.ts and loop2.ts).
 * Imports from "./loop1" and "./loop2". Both lanes import from "@/contracts/loop3".
 *
 * This file contains no secrets, credentials, or contact details.
 */

import type {
  AirQualityStatus,
  DataMode,
  DeckId,
  FeedHealth,
  PrivacyZone,
  UsageGraph,
} from "./loop1";
import type {
  CameraPitchLimits,
  ConstellationEdge,
  CrewChatMessage,
  HolographicStarNode,
  MessageDelivery,
  NetDiverCompanionStatus,
  PlanetariumDomeConfig,
} from "./loop2";

export const LOOP3_CONTRACT_VERSION = "v3.0-loop3-frozen" as const;
export const LOOP3_BASE_CONTRACT_VERSION = "v2.0-loop2-frozen" as const;

/* ------------------------------------------------------------------ */
/* 0. Loop 2 baseline facts                                            */
/* ------------------------------------------------------------------ */

export const LOOP2_BASELINE = {
  loop2TypesSha256: "948693bfe0c59f751191405c6df1ec89e20f40b15401dfcfaa51fd9240fd746c",
  unitTestsPassed: 210,
  refereeGatesPassed: 16,
  refereeGatesTotal: 18,
  privacyChecksPassed: 8,
  privacyChecksTotal: 9,
  failingPrivacyCheck: "P9",
} as const;

/* ------------------------------------------------------------------ */
/* 1. Hardening                                                        */
/* ------------------------------------------------------------------ */

/** Personal assets move out of public/ into this non-public store (outside app/public). */
export const PERSONAL_ASSET_STORE_DIRNAME = "personal-assets" as const;
export const PERSONAL_ASSET_STORE_HINT = "./local-assets" as const;
/** Folders that must no longer exist under app/public after remediation. */
export const PUBLIC_PERSONAL_FOLDERS_TO_MOVE = ["public/avatars", "public/personal-pack"] as const;

export const DB_MODE_ENV_KEY = "MC_DB_MODE" as const;
export type DbMode = "file" | "memory";

export interface HardeningSpec {
  defaultDeckMode: "live";
  mockStillSupported: true;
  shellZoneForcesMock: true;
  privacyTestDbMode: "memory";
  gracefulShutdownSignals: readonly ["SIGINT", "SIGTERM", "CTRL_C_EVENT", "CTRL_BREAK_EVENT"];
  shutdownDrainMs: number;
}

export const LOOP3_HARDENING: HardeningSpec = {
  defaultDeckMode: "live",
  mockStillSupported: true,
  shellZoneForcesMock: true,
  privacyTestDbMode: "memory",
  gracefulShutdownSignals: ["SIGINT", "SIGTERM", "CTRL_C_EVENT", "CTRL_BREAK_EVENT"],
  shutdownDrainMs: 5000,
};

/* ------------------------------------------------------------------ */
/* 2. Deck 6 planetarium + sensors + chyron                            */
/* ------------------------------------------------------------------ */

/** Loop 3 Deck 6 dome: same Loop 2 config, now rendered. */
export interface PlanetariumDomeLoop3Config extends PlanetariumDomeConfig {
  renderedInLoop3: true;
  /** Stars are instanced 3D points / point cloud placed by real 3D coordinates. */
  starRender: "instanced-points" | "point-cloud";
  constellationRender: "3d-line" | "3d-tube";
  pitchLimits: CameraPitchLimits;
}

export type Loop3StarNode = HolographicStarNode;
export type Loop3ConstellationEdge = ConstellationEdge;

export type SensorFreshness = "live" | "stale" | "offline" | "mock";

export interface HomeSensorReading {
  sensorId: string;
  room: string;
  /** Model label, e.g. "UP-AirQuality". */
  model: "UP-AirQuality" | string;
  source: "unvr" | "local-latest-json" | "mock";
  freshness: SensorFreshness;
  status: AirQualityStatus;
  co2_ppm: number | null;
  pm25: number | null;
  voc_index: number | null;
  temp_f: number | null;
  humidity_pct: number | null;
  recorded_at: string | null;
  /** Seconds since recorded_at; null if unknown. */
  ageSeconds: number | null;
}

export interface EnvSensorsResponse {
  contractVersion: typeof LOOP3_CONTRACT_VERSION;
  mode: DataMode;
  zone: PrivacyZone;
  generatedAt: string;
  feeds: FeedHealth[];
  /** Readings older than this are "stale". */
  staleAfterSeconds: number;
  sensors: HomeSensorReading[];
  chyron: SensorChyronItem[];
}

export type ChyronSeverity = "info" | "watch" | "warning";

export interface SensorChyronItem {
  id: string;
  kind: "sensor" | "earthquake" | "solar-flare" | "geomagnetic" | "space-weather-alert";
  text: string;
  severity: ChyronSeverity;
  at: string;
  /** Deck/module the item links to when tapped; null = not tappable. */
  targetDeck: DeckId | null;
}

export interface PlanetariumResponse {
  contractVersion: typeof LOOP3_CONTRACT_VERSION;
  mode: DataMode;
  generatedAt: string;
  dome: PlanetariumDomeLoop3Config;
}

/* ------------------------------------------------------------------ */
/* 3. Deck 3 3D particle usage graph                                   */
/* ------------------------------------------------------------------ */

export type UsageTimeframe = "today" | "week" | "month";
export const USAGE_TIMEFRAMES: readonly UsageTimeframe[] = ["today", "week", "month"];

export interface UsageParticle3D {
  id: string;
  botId: string;
  clusterId: string;
  /** Position in graph space, engine units. */
  x: number;
  y: number;
  z: number;
  /** Usage weight this particle represents. */
  weight: number;
  colorHex: string;
}

export interface UsageCluster3D {
  id: string;
  botId: string;
  label: string;
  sharePct: number;
  particleCount: number;
  cx: number;
  cy: number;
  cz: number;
  colorHex: string;
}

export interface UsageGraph3DResponse {
  contractVersion: typeof LOOP3_CONTRACT_VERSION;
  mode: DataMode;
  generatedAt: string;
  feeds: FeedHealth[];
  timeframe: UsageTimeframe;
  availableTimeframes: readonly UsageTimeframe[];
  summary: UsageGraph;
  clusters: UsageCluster3D[];
  particles: UsageParticle3D[];
  cutoffPct: number | null;
}

export interface UsageGraph3DProps {
  data: UsageGraph3DResponse;
  reducedMotion: boolean;
  selectedClusterId: string | null;
  onSelectCluster: (clusterId: string | null) => void;
  onTimeframeChange: (t: UsageTimeframe) => void;
}

/* ------------------------------------------------------------------ */
/* 4. Live Click-a-Bot chat delivery                                   */
/* ------------------------------------------------------------------ */

export const CHAT_DELIVERY_STATES = ["queued", "dispatched", "delivered", "failed"] as const;
export type ChatDeliveryState = (typeof CHAT_DELIVERY_STATES)[number];

/** Loop 2 stored "stub"; Loop 3 maps legacy "stub" rows to "queued" with stubbed=true. */
export type LegacyMessageDelivery = MessageDelivery;

export interface ChatDeliveryRecord {
  messageId: string;
  botId: string;
  state: ChatDeliveryState;
  attempts: number;
  maxAttempts: number;
  /** true when no live transport exists; state must never become "delivered". */
  stubbed: boolean;
  lastError: string | null;
  retryable: boolean;
  updatedAt: string;
}

export interface Loop3ChatMessage extends Omit<CrewChatMessage, "delivery"> {
  delivery: ChatDeliveryState;
  deliveryDetail: ChatDeliveryRecord;
}

export interface Loop3CrewChatResponse {
  contractVersion: typeof LOOP3_CONTRACT_VERSION;
  mode: DataMode;
  botId: string;
  displayName: string;
  messages: Loop3ChatMessage[];
  /** "live" only when a real delivery transport is configured. */
  sendCapability: "live" | "queue-only";
}

export interface Loop3CrewChatSendResponse {
  ok: true;
  message: Loop3ChatMessage;
}

export interface ChatRetryRequest {
  messageId: string;
}

export interface ChatRetryResponse {
  ok: true;
  delivery: ChatDeliveryRecord;
}

export interface ChatDeliveryStatusResponse {
  contractVersion: typeof LOOP3_CONTRACT_VERSION;
  mode: DataMode;
  botId: string;
  deliveries: ChatDeliveryRecord[];
}

export interface ChatDeliveryPillProps {
  record: ChatDeliveryRecord;
  onRetry: (messageId: string) => Promise<ChatRetryResponse>;
}

/* ------------------------------------------------------------------ */
/* 5. Desktop NetDiver companion overlay                               */
/* ------------------------------------------------------------------ */

/** Loop 3 resolution: companion talks to loopback 3081 (v5). 8788 (old Command Center) and 3080 are not used. */
export const COMPANION_LOOPBACK_BASE = "http://127.0.0.1:3081" as const;
export const COMPANION_TRANSPORTS = ["http-poll", "sse"] as const;
export type Loop3CompanionTransport = (typeof COMPANION_TRANSPORTS)[number];

export type CompanionSfxKind = "bot-action" | "overlay-on" | "overlay-off" | "handoff";

export interface CompanionSfxPolicy {
  respectAppMute: true;
  respectCompanionMute: true;
  /** Companion sounds are 3D/overlay moments; never UI clicks. */
  category: "scene";
  maxPerSecond: number;
  quietWhenFullscreen: true;
}

export interface CompanionOverlayState {
  contractVersion: typeof LOOP3_CONTRACT_VERSION;
  /** Mirrors the Loop 2 one-tap toggle (GET /api/v5/netdiver/toggle). */
  enabled: boolean;
  /** Always true while visible: mouse/touch pass through to Windows. */
  clickThrough: true;
  transparent: true;
  topMost: true;
  sfx: CompanionSfxPolicy;
  companion: NetDiverCompanionStatus;
  transport: Loop3CompanionTransport;
  updatedAt: string;
}

export interface CompanionEvent {
  id: string;
  botId: string;
  actionKey: string;
  animation: string | null;
  sfx: CompanionSfxKind | null;
  at: string;
}

export interface CompanionEventsResponse {
  contractVersion: typeof LOOP3_CONTRACT_VERSION;
  enabled: boolean;
  events: CompanionEvent[];
  nextCursor: string | null;
}

export interface CompanionHeartbeatLoop3 {
  companionVersion: string;
  host: "main-pc" | "tool-room-pc";
  visible: boolean;
  clickThrough: boolean;
  muted: boolean;
}

/** Safe startup boundary for the companion exe. */
export interface CompanionStartupBoundary {
  manualLaunchOnly: true;
  autoStart: false;
  installsServices: false;
  writesRegistry: false;
  scheduledTasks: false;
  loopbackOnly: true;
  failSafeHiddenWhenUnreachable: true;
}

export const COMPANION_STARTUP: CompanionStartupBoundary = {
  manualLaunchOnly: true,
  autoStart: false,
  installsServices: false,
  writesRegistry: false,
  scheduledTasks: false,
  loopbackOnly: true,
  failSafeHiddenWhenUnreachable: true,
};

/* ------------------------------------------------------------------ */
/* 6. Routes                                                           */
/* ------------------------------------------------------------------ */

export interface Loop3RouteDef {
  method: "GET" | "POST";
  path: string;
  okStatus: 200 | 201 | 202;
  mockSupported: true;
  response: string;
  note: string;
}

export const LOOP3_ROUTES: readonly Loop3RouteDef[] = [
  { method: "GET", path: "/api/v5/env/sensors", okStatus: 200, mockSupported: true, response: "EnvSensorsResponse", note: "UNVR / UP-AirQuality readings + chyron; stale/offline states" },
  { method: "GET", path: "/api/v5/env/planetarium", okStatus: 200, mockSupported: true, response: "PlanetariumResponse", note: "3D star + constellation data" },
  { method: "GET", path: "/api/v5/engineering/usage-graph", okStatus: 200, mockSupported: true, response: "UsageGraph3DResponse", note: "?timeframe=today|week|month" },
  { method: "GET", path: "/api/v5/bridge/crew/[botId]/chat", okStatus: 200, mockSupported: true, response: "Loop3CrewChatResponse", note: "Loop 2 route, upgraded delivery states" },
  { method: "POST", path: "/api/v5/bridge/crew/[botId]/chat", okStatus: 201, mockSupported: true, response: "Loop3CrewChatSendResponse", note: "queued -> dispatched -> delivered | failed" },
  { method: "GET", path: "/api/v5/bridge/crew/[botId]/chat/delivery", okStatus: 200, mockSupported: true, response: "ChatDeliveryStatusResponse", note: "poll delivery states" },
  { method: "POST", path: "/api/v5/bridge/crew/[botId]/chat/retry", okStatus: 202, mockSupported: true, response: "ChatRetryResponse", note: "retry a failed retryable message" },
  { method: "GET", path: "/api/v5/netdiver/companion", okStatus: 200, mockSupported: true, response: "CompanionOverlayState", note: "companion + overlay state" },
  { method: "GET", path: "/api/v5/netdiver/companion/events", okStatus: 200, mockSupported: true, response: "CompanionEventsResponse | SSE stream", note: "?transport=sse for stream; ?cursor=" },
  { method: "POST", path: "/api/v5/netdiver/companion/heartbeat", okStatus: 200, mockSupported: true, response: "NetDiverCompanionStatus", note: "loopback only" },
  { method: "GET", path: "/api/v5/netdiver/companion/status", okStatus: 200, mockSupported: true, response: "Loop 2 NetDiverToggleState", note: "kept for Loop 2 compatibility" },
  { method: "GET", path: "/api/v5/crew-assets/[file]", okStatus: 200, mockSupported: true, response: "image", note: "now reads from personal-assets store" },
];

/* ------------------------------------------------------------------ */
/* 7. Frozen mock sample data                                          */
/* ------------------------------------------------------------------ */

const T2 = "2026-12-24T19:00:00.000Z";

const DECK6_PITCH: CameraPitchLimits = {
  deckId: "env-comms", minPitchRad: -0.22, maxPitchRad: 1.48, defaultPitchRad: 0.14,
  allowUpwardTouchDrag: true, allowScrollTilt: true,
};

export const MOCK_PLANETARIUM_LOOP3: PlanetariumDomeLoop3Config = {
  deckId: "env-comms",
  stage: "loop3",
  true3dDepth: true,
  skyboxTextureAllowed: false,
  domeRadiusUnits: 9,
  liveSky: false,
  observer: null,
  renderedInLoop3: true,
  starRender: "instanced-points",
  constellationRender: "3d-line",
  pitchLimits: DECK6_PITCH,
  pitch: DECK6_PITCH,
  showConstellationLabels: true,
  stars: [
    { id: "s-vega", name: "Vega", azimuthDeg: 40, altitudeDeg: 72, depth: 1, magnitude: 0.03, glow: 1.4, colorHex: "#DCE8FF", constellationId: "lyra" },
    { id: "s-sheliak", name: "Sheliak", azimuthDeg: 44, altitudeDeg: 66, depth: 0.96, magnitude: 3.5, glow: 0.9, colorHex: "#E8F0FF", constellationId: "lyra" },
    { id: "s-sulafat", name: "Sulafat", azimuthDeg: 47, altitudeDeg: 68, depth: 0.93, magnitude: 3.3, glow: 0.9, colorHex: "#E8F0FF", constellationId: "lyra" },
    { id: "s-delta-lyr", name: null, azimuthDeg: 42, altitudeDeg: 64, depth: 0.9, magnitude: 4.3, glow: 0.7, colorHex: "#E8F0FF", constellationId: "lyra" },
    { id: "s-polaris", name: "Polaris", azimuthDeg: 0, altitudeDeg: 41, depth: 1, magnitude: 2.0, glow: 1.1, colorHex: "#FFF4D6", constellationId: "ursa-minor" },
    { id: "s-kochab", name: "Kochab", azimuthDeg: 350, altitudeDeg: 48, depth: 0.95, magnitude: 2.1, glow: 1.0, colorHex: "#FFE2B8", constellationId: "ursa-minor" },
    { id: "s-pherkad", name: "Pherkad", azimuthDeg: 346, altitudeDeg: 50, depth: 0.92, magnitude: 3.0, glow: 0.9, colorHex: "#FFE2B8", constellationId: "ursa-minor" },
    { id: "s-field-1", name: null, azimuthDeg: 120, altitudeDeg: 55, depth: 0.8, magnitude: 5.1, glow: 0.5, colorHex: "#FFFFFF", constellationId: null },
    { id: "s-field-2", name: null, azimuthDeg: 210, altitudeDeg: 80, depth: 0.7, magnitude: 4.8, glow: 0.6, colorHex: "#FFFFFF", constellationId: null },
  ],
  edges: [
    { id: "e-lyra-1", constellationId: "lyra", fromStarId: "s-vega", toStarId: "s-sheliak", glowHex: "#6FD3FF", geometry: "3d-line" },
    { id: "e-lyra-2", constellationId: "lyra", fromStarId: "s-sheliak", toStarId: "s-sulafat", glowHex: "#6FD3FF", geometry: "3d-line" },
    { id: "e-lyra-3", constellationId: "lyra", fromStarId: "s-sulafat", toStarId: "s-delta-lyr", glowHex: "#6FD3FF", geometry: "3d-line" },
    { id: "e-umi-1", constellationId: "ursa-minor", fromStarId: "s-polaris", toStarId: "s-kochab", glowHex: "#6FD3FF", geometry: "3d-tube" },
    { id: "e-umi-2", constellationId: "ursa-minor", fromStarId: "s-kochab", toStarId: "s-pherkad", glowHex: "#6FD3FF", geometry: "3d-tube" },
  ],
};

export const MOCK_ENV_SENSORS: EnvSensorsResponse = {
  contractVersion: LOOP3_CONTRACT_VERSION,
  mode: "mock",
  zone: "shell",
  generatedAt: T2,
  feeds: [{ source: "/api/air-quality", status: "mock", message: null, checkedAt: T2 }],
  staleAfterSeconds: 900,
  sensors: [
    { sensorId: "sensor-a", room: "Fab Lab", model: "UP-AirQuality", source: "mock", freshness: "mock", status: "good", co2_ppm: 620, pm25: 3, voc_index: 40, temp_f: 68, humidity_pct: 31, recorded_at: T2, ageSeconds: 30 },
    { sensorId: "sensor-b", room: "Workshop Bay", model: "UP-AirQuality", source: "mock", freshness: "mock", status: "good", co2_ppm: 700, pm25: 4, voc_index: 55, temp_f: 67, humidity_pct: 30, recorded_at: T2, ageSeconds: 45 },
    { sensorId: "sensor-c", room: "Kitchen", model: "UP-AirQuality", source: "mock", freshness: "stale", status: "moderate", co2_ppm: 1050, pm25: 9, voc_index: 90, temp_f: 70, humidity_pct: 35, recorded_at: "2026-12-24T17:30:00.000Z", ageSeconds: 5400 },
    { sensorId: "sensor-d", room: "Living Room", model: "UP-AirQuality", source: "mock", freshness: "offline", status: "waiting", co2_ppm: null, pm25: null, voc_index: null, temp_f: null, humidity_pct: null, recorded_at: null, ageSeconds: null },
  ],
  chyron: [
    { id: "ch-1", kind: "sensor", text: "Fab Lab air: good, CO2 620 ppm", severity: "info", at: T2, targetDeck: "env-comms" },
    { id: "ch-2", kind: "sensor", text: "Kitchen reading is stale (90 min old)", severity: "watch", at: T2, targetDeck: "env-comms" },
    { id: "ch-3", kind: "sensor", text: "Living Room sensor offline", severity: "warning", at: T2, targetDeck: "env-comms" },
    { id: "ch-4", kind: "solar-flare", text: "C-class solar flare (mock)", severity: "watch", at: T2, targetDeck: "env-comms" },
    { id: "ch-5", kind: "earthquake", text: "M4.2 earthquake, mock region", severity: "info", at: T2, targetDeck: null },
  ],
};

const usageClusters: UsageCluster3D[] = [
  { id: "c-lead", botId: "lead-bot", label: "Lead Bot", sharePct: 35, particleCount: 35, cx: -2, cy: 0.5, cz: 0, colorHex: "#F59E0B" },
  { id: "c-systems", botId: "systems-bot", label: "Systems Bot", sharePct: 18, particleCount: 18, cx: 0, cy: 1.2, cz: -1, colorHex: "#28F5A0" },
  { id: "c-visual", botId: "visual-bot", label: "Visual Bot", sharePct: 16, particleCount: 16, cx: 2, cy: 0.4, cz: 0.5, colorHex: "#38BDF8" },
  { id: "c-other", botId: "other", label: "Other", sharePct: 31, particleCount: 31, cx: 0, cy: -1, cz: 1, colorHex: "#A78BFA" },
];

function clusterParticles(c: UsageCluster3D): UsageParticle3D[] {
  const out: UsageParticle3D[] = [];
  for (let i = 0; i < c.particleCount; i++) {
    const a = (i / c.particleCount) * Math.PI * 2;
    const r = 0.25 + (i % 5) * 0.08;
    out.push({
      id: c.id + "-p" + i, botId: c.botId, clusterId: c.id,
      x: +(c.cx + Math.cos(a) * r).toFixed(3),
      y: +(c.cy + Math.sin(a) * r).toFixed(3),
      z: +(c.cz + ((i % 3) - 1) * 0.15).toFixed(3),
      weight: 1, colorHex: c.colorHex,
    });
  }
  return out;
}

export const MOCK_USAGE_GRAPH_3D: UsageGraph3DResponse = {
  contractVersion: LOOP3_CONTRACT_VERSION,
  mode: "mock",
  generatedAt: T2,
  feeds: [{ source: "usage-snapshot", status: "mock", message: null, checkedAt: T2 }],
  timeframe: "week",
  availableTimeframes: USAGE_TIMEFRAMES,
  summary: {
    usedPct: 37.4, cutoffPct: 50, resetLabel: "Weekly reset", pulledLabel: "Mock snapshot",
    byBot: usageClusters.map((c) => ({ botId: c.botId, share: c.sharePct, particles: c.particleCount })),
    byDay: [{ label: "Mon", share: 9 }, { label: "Tue", share: 7 }, { label: "Wed", share: 15 }],
  },
  clusters: usageClusters,
  particles: usageClusters.flatMap(clusterParticles),
  cutoffPct: 50,
};

function rec(messageId: string, state: ChatDeliveryState, extra: Partial<ChatDeliveryRecord> = {}): ChatDeliveryRecord {
  return {
    messageId, botId: "crew-slot-03", state, attempts: 1, maxAttempts: 3, stubbed: false,
    lastError: null, retryable: false, updatedAt: T2, ...extra,
  };
}

export const MOCK_CHAT_DELIVERY: ChatDeliveryStatusResponse = {
  contractVersion: LOOP3_CONTRACT_VERSION,
  mode: "mock",
  botId: "crew-slot-03",
  deliveries: [
    rec("m-queued", "queued", { attempts: 0 }),
    rec("m-dispatched", "dispatched"),
    rec("m-delivered", "delivered"),
    rec("m-failed", "failed", { attempts: 3, lastError: "Bot did not answer in time.", retryable: true }),
    rec("m-stub", "queued", { attempts: 0, stubbed: true }),
  ],
};

export const MOCK_COMPANION_OVERLAY: CompanionOverlayState = {
  contractVersion: LOOP3_CONTRACT_VERSION,
  enabled: false,
  clickThrough: true,
  transparent: true,
  topMost: true,
  sfx: { respectAppMute: true, respectCompanionMute: true, category: "scene", maxPerSecond: 2, quietWhenFullscreen: true },
  companion: { state: "not-installed", transport: "http-poll", lastSeenAt: null, companionVersion: null },
  transport: "http-poll",
  updatedAt: T2,
};

export const MOCK_COMPANION_EVENTS: CompanionEventsResponse = {
  contractVersion: LOOP3_CONTRACT_VERSION,
  enabled: false,
  events: [
    { id: "ev-1", botId: "crew-slot-02", actionKey: "file-drop", animation: "anim-6-file-dropzone.gif", sfx: "bot-action", at: T2 },
  ],
  nextCursor: null,
};
