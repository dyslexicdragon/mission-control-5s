/**
 * Mission Control 5S — Core Deck & Fleet Contract
 * Version: v1.0.0
 *
 * Shared TypeScript types and starter-crew demo fixtures for all 8 decks.
 * Contains zero secrets, credentials, personal paths, or private endpoints.
 */

export const CONTRACT_VERSION = "v1.0-loop1-frozen" as const;
export const LOOP1_PORT = 3081 as const;
export const LEGACY_PORT = 3080 as const;
export const LOOP1_LAN_URL = "http://localhost:3081" as const;

export function resolveDataMode(modeParam: string | null): DataMode {
  if (modeParam === "mock" || modeParam === "degraded") return "mock";
  if (modeParam === "live") return "live";
  return process.env.NEXT_PUBLIC_MC5S_LIVE_API === "true" ? "live" : "mock";
}


/* ------------------------------------------------------------------ */
/* 1. Deck registry                                                    */
/* ------------------------------------------------------------------ */

export type DeckId =
  | "bridge"
  | "ready-room"
  | "engineering"
  | "crew-computer"
  | "tactical"
  | "env-comms"
  | "specialty-bays"
  | "holodeck";

export type DeckNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

/** Hit-target ids baked into the salvaged ship-msd-cutaway.svg (data-deck="..."). */
export type MsdHitId =
  | "deck-1" | "deck-2" | "deck-3" | "deck-4"
  | "deck-5" | "deck-6" | "deck-7" | "deck-8-holodeck";

export type RoomPresetKey =
  | "bridge-command"
  | "ready-room-lounge"
  | "engineering-core"
  | "crew-computer-core"
  | "tactical-ops"
  | "env-comms-sensors"
  | "specialty-bays-hangar"
  | "holodeck-grid";

export type ModuleId =
  | "bridge-overview"
  | "bridge-needs-you"
  | "bridge-alert"
  | "bridge-crew-beacons"
  | "bridge-deck-status"
  | "ready-queue"
  | "ready-projects"
  | "ready-approvals"
  | "eng-usage-particles"
  | "eng-pc-health"
  | "eng-trigger-feed"
  | "crew-roster"
  | "crew-conflicts"
  | "crew-computer-status"
  | "tac-stop-all"
  | "tac-opsec-preflight"
  | "tac-security-ledger"
  | "env-air-quality"
  | "env-space-feeds"
  | "env-chyron"
  | "env-house-comms"
  | "bay-fab-lab"
  | "bay-plugins"
  | "holo-projects"
  | "holo-prototypes";

export interface DeckDef {
  id: DeckId;
  number: DeckNumber;
  slug: DeckId;
  label: string;
  shortLabel: string;
  /** Frontend route. "/" redirects to "/deck/bridge". */
  route: `/deck/${DeckId}`;
  roomPreset: RoomPresetKey;
  msdHitId: MsdHitId;
  /** Emblem file basename (salvaged ship-art/deck-emblems). */
  emblem: string;
  primaryModules: readonly ModuleId[];
  /** Only the Bridge may repeat content that lives on another deck. */
  allowsRedundancy: boolean;
}

export const DECKS: readonly DeckDef[] = [
  { id: "bridge", number: 1, slug: "bridge", label: "Deck 1: Bridge", shortLabel: "Bridge",
    route: "/deck/bridge", roomPreset: "bridge-command", msdHitId: "deck-1", emblem: "deck-1-main-bridge",
    primaryModules: ["bridge-overview", "bridge-needs-you", "bridge-alert", "bridge-crew-beacons", "bridge-deck-status"],
    allowsRedundancy: true },
  { id: "ready-room", number: 2, slug: "ready-room", label: "Deck 2: Ready Room", shortLabel: "Ready Room",
    route: "/deck/ready-room", roomPreset: "ready-room-lounge", msdHitId: "deck-2", emblem: "deck-2-ready-room",
    primaryModules: ["ready-queue", "ready-projects", "ready-approvals"],
    allowsRedundancy: false },
  { id: "engineering", number: 3, slug: "engineering", label: "Deck 3: Engineering", shortLabel: "Engineering",
    route: "/deck/engineering", roomPreset: "engineering-core", msdHitId: "deck-3", emblem: "deck-3-engineering",
    primaryModules: ["eng-usage-particles", "eng-pc-health", "eng-trigger-feed"],
    allowsRedundancy: false },
  { id: "crew-computer", number: 4, slug: "crew-computer", label: "Deck 4: Crew & Computer", shortLabel: "Crew",
    route: "/deck/crew-computer", roomPreset: "crew-computer-core", msdHitId: "deck-4", emblem: "deck-4-crew-computer",
    primaryModules: ["crew-roster", "crew-conflicts", "crew-computer-status"],
    allowsRedundancy: false },
  { id: "tactical", number: 5, slug: "tactical", label: "Deck 5: Tactical", shortLabel: "Tactical",
    route: "/deck/tactical", roomPreset: "tactical-ops", msdHitId: "deck-5", emblem: "deck-5-tactical",
    primaryModules: ["tac-stop-all", "tac-opsec-preflight", "tac-security-ledger"],
    allowsRedundancy: false },
  { id: "env-comms", number: 6, slug: "env-comms", label: "Deck 6: Environmental & Comms", shortLabel: "Env & Comms",
    route: "/deck/env-comms", roomPreset: "env-comms-sensors", msdHitId: "deck-6", emblem: "deck-6-env-comms",
    primaryModules: ["env-air-quality", "env-space-feeds", "env-chyron", "env-house-comms"],
    allowsRedundancy: false },
  { id: "specialty-bays", number: 7, slug: "specialty-bays", label: "Deck 7: Specialty Bays", shortLabel: "Bays",
    route: "/deck/specialty-bays", roomPreset: "specialty-bays-hangar", msdHitId: "deck-7", emblem: "deck-7-specialty-bays",
    primaryModules: ["bay-fab-lab", "bay-plugins"],
    allowsRedundancy: false },
  { id: "holodeck", number: 8, slug: "holodeck", label: "Deck 8: Holodeck", shortLabel: "Holodeck",
    route: "/deck/holodeck", roomPreset: "holodeck-grid", msdHitId: "deck-8-holodeck", emblem: "deck-8-holodeck",
    primaryModules: ["holo-projects", "holo-prototypes"],
    allowsRedundancy: false },
] as const;

export const DECK_IDS: readonly DeckId[] = DECKS.map((d) => d.id);

export function isDeckId(value: unknown): value is DeckId {
  return typeof value === "string" && (DECK_IDS as readonly string[]).includes(value);
}

export function deckById(id: DeckId): DeckDef {
  const deck = DECKS.find((d) => d.id === id);
  if (!deck) throw new Error("Unknown deck: " + String(id));
  return deck;
}

export function deckByMsdHit(hit: string): DeckDef | undefined {
  return DECKS.find((d) => d.msdHitId === hit);
}

/** Frontend pages (8-deck frontend routes). */
export const PAGE_ROUTES = {
  home: "/",
  deck: "/deck/[deckId]",
  showroom: "/showroom",
  bins: "/bins",
  bin: "/bin/[code]",
} as const;

/* ------------------------------------------------------------------ */
/* 2. Privacy wall + data mode                                         */
/* ------------------------------------------------------------------ */

/** "shell" = standalone demo shell. "personal" = user-connected live data feed. */
export type PrivacyZone = "shell" | "personal";

/** "live" = real reused backend. "mock" = frozen MOCK_LOOP1_DATA (demo/show-and-tell, no personal data). */
export type DataMode = "live" | "mock";

export interface RuntimeConfig {
  zone: PrivacyZone;
  dataMode: DataMode;
  port: typeof LOOP1_PORT;
  contractVersion: typeof CONTRACT_VERSION;
}

/** Server env names (values never committed): MC_ZONE, MC_DATA_MODE. Client override: ?mode=mock | ?mode=live. */
export const RUNTIME_ENV_KEYS = { zone: "MC_ZONE", dataMode: "MC_DATA_MODE" } as const;
export const MODE_QUERY_PARAM = "mode" as const;

export const DEFAULT_RUNTIME: RuntimeConfig = {
  zone: "personal",
  dataMode: "live",
  port: LOOP1_PORT,
  contractVersion: CONTRACT_VERSION,
};

/* ------------------------------------------------------------------ */
/* 3. Reused backend shapes (exact, from proven plumbing)              */
/* ------------------------------------------------------------------ */

export const BOT_STATUSES = ["green", "amber", "cyan", "slate"] as const;
export type BotStatus = (typeof BOT_STATUSES)[number];

export const BOT_DOMAINS = [
  "Command",
  "Hardware & PC",
  "Engineering & AI",
  "Creative & Media",
  "Lifestyle & Deals",
] as const;
export type BotDomain = (typeof BOT_DOMAINS)[number];

export interface Bot {
  id: string;
  name: string;
  status: BotStatus;
  domain: BotDomain;
  voice: string;
  roleSummary: string;
  focus: string;
  openQuestions: string[];
  note: string;
  sortOrder: number;
}

export interface ActionItem {
  id: string;
  title: string;
  category: string;
  owners: string;
  done: boolean;
  sortOrder: number;
}

/** GET /api/state 200 body (unchanged from existing MissionState). */
export interface MissionState {
  viewerName: string;
  bots: Bot[];
  actions: ActionItem[];
}

export type AirQualityStatus = "good" | "moderate" | "poor" | "waiting" | "connected";

export interface AirQualityReading {
  sensor_id: string;
  room: string;
  label: string;
  co2_ppm: number | null;
  pm1: number | null;
  pm25: number | null;
  pm4: number | null;
  pm10: number | null;
  voc_index: number | null;
  nox_index: number | null;
  temp_f: number | null;
  temp_c: number | null;
  humidity_pct: number | null;
  aqi: number | null;
  tvoc: number | null;
  vape: number | null;
  mac: string;
  sensor_name: string;
  link_state: string;
  status: AirQualityStatus;
  recorded_at: string | null;
}

export interface AirQualityPoint {
  co2_ppm: number;
  pm25: number;
  temp_f: number;
  recorded_at: string;
}

/** GET /api/air-quality 200 body. */
export interface AirQualityLiveView {
  live: boolean;
  latest: AirQualityReading | null;
  history: AirQualityPoint[];
}

/** GET /api/local-audio/manifest 200 body. */
export interface LocalAudioManifest {
  available: boolean;
  sfx: string[];
  tunes: string[];
}

export interface ApiError {
  error: string;
}

/* ------------------------------------------------------------------ */
/* 4. API route table                                                  */
/* ------------------------------------------------------------------ */

export type HttpMethod = "GET" | "POST" | "PATCH";
export type RouteOwner = "core" | "extended" | "api";

export interface ApiRouteDef {
  method: HttpMethod;
  path: string;
  owner: RouteOwner;
  zone: PrivacyZone | "both";
  okStatus: 200 | 201;
  notes: string;
}

export const API_ROUTES: readonly ApiRouteDef[] = [
  { method: "GET", path: "/api/state", owner: "api", zone: "personal", okStatus: 200, notes: "MissionState. Fix live HTTP 500 first." },
  { method: "GET", path: "/api/csrf", owner: "api", zone: "personal", okStatus: 200, notes: "{ token }" },
  { method: "PATCH", path: "/api/actions/[id]", owner: "api", zone: "personal", okStatus: 200, notes: "{ done: boolean } -> ActionItem; CSRF" },
  { method: "POST", path: "/api/queue", owner: "api", zone: "personal", okStatus: 201, notes: "{ title, category? } -> MissionState" },
  { method: "PATCH", path: "/api/bots/[id]", owner: "api", zone: "personal", okStatus: 200, notes: "{ status?, note? } -> Bot" },
  { method: "GET", path: "/api/snapshot", owner: "api", zone: "personal", okStatus: 200, notes: "{ snapshot, updated_at, stale }" },
  { method: "GET", path: "/api/air-quality", owner: "api", zone: "personal", okStatus: 200, notes: "AirQualityLiveView" },
  { method: "GET", path: "/api/public-feeds", owner: "api", zone: "both", okStatus: 200, notes: "USGS quakes + NOAA space weather (chyron)" },
  { method: "GET", path: "/api/sdo-latest", owner: "api", zone: "both", okStatus: 200, notes: "NASA SDO solar disk image proxy" },
  { method: "GET", path: "/api/local-audio/manifest", owner: "api", zone: "personal", okStatus: 200, notes: "LocalAudioManifest" },
  { method: "GET", path: "/api/local-audio/[category]/[filename]", owner: "api", zone: "personal", okStatus: 200, notes: "Audio stream, range support" },
  { method: "GET", path: "/api/local-media/manifest", owner: "api", zone: "personal", okStatus: 200, notes: "{ totalCount, ... } personal-pack visuals" },
  { method: "GET", path: "/api/local-media/[...slug]", owner: "api", zone: "personal", okStatus: 200, notes: "Personal-pack media file" },
  { method: "GET", path: "/api/bot-events", owner: "api", zone: "personal", okStatus: 200, notes: "SSE stream of bot activity" },
  { method: "POST", path: "/api/bot-activity", owner: "api", zone: "personal", okStatus: 200, notes: "Bot event ingest (fail closed)" },
  { method: "POST", path: "/api/actions", owner: "api", zone: "personal", okStatus: 200, notes: "Action router webhook (live flag off by default)" },
  { method: "POST", path: "/api/snapshot", owner: "api", zone: "personal", okStatus: 200, notes: "Snapshot ingest" },
  { method: "POST", path: "/api/reset", owner: "api", zone: "personal", okStatus: 200, notes: "HARD TO UNDO. Not wired to any Loop 1 button." },
  { method: "GET", path: "/api/v5/deck-data", owner: "api", zone: "personal", okStatus: 200, notes: "Read-only aggregate: Loop1Data. ?mode=mock returns MOCK_LOOP1_DATA." },
  { method: "GET", path: "/api/v5/showroom", owner: "api", zone: "both", okStatus: 200, notes: "ShowroomManifest" },
  { method: "GET", path: "/bins", owner: "api", zone: "personal", okStatus: 200, notes: "Standalone HTML bin index (keep as is)" },
  { method: "GET", path: "/bin/[code]", owner: "api", zone: "personal", okStatus: 200, notes: "Standalone HTML QR bin page; /bin/BIN-001 must be 200" },
] as const;

/* ------------------------------------------------------------------ */
/* 5. Loop 1 view-model (what every deck renders)                      */
/* ------------------------------------------------------------------ */

export type FeedStatus = "ok" | "degraded" | "unavailable" | "mock";

export interface FeedHealth {
  source: string;
  status: FeedStatus;
  /** Plain-English note shown in the UI when not ok. */
  message: string | null;
  checkedAt: string;
}

export type AttentionState = "needs-you" | "working" | "waiting" | "idle" | "offline";

export interface CrewCard {
  id: string;
  name: string;
  domain: BotDomain;
  status: BotStatus;
  attention: AttentionState;
  focus: string;
  openQuestions: string[];
  note: string;
}

export interface QueueCard {
  id: string;
  title: string;
  category: string;
  owners: string;
  done: boolean;
  /** Undo window for check-offs (benchmark: 5 s undo). */
  undoSeconds: 5;
}

export interface ApprovalCard {
  id: string;
  title: string;
  requestedBy: string;
  undo: UndoLabel;
  detail: string;
}

export type UndoLabel = "easy-to-undo" | "hard-to-undo";

export interface UsageParticle {
  /** Bot id or "other". */
  botId: string;
  /** Share of weekly limit, percent. */
  share: number;
  /** Number of glowing particles to draw (1 particle = 1 unit of share). */
  particles: number;
}

export interface UsageGraph {
  usedPct: number;
  cutoffPct: number | null;
  resetLabel: string;
  pulledLabel: string;
  byBot: UsageParticle[];
  byDay: { label: string; share: number }[];
}

export interface PcHealth {
  id: string;
  label: string;
  state: "online" | "offline" | "unknown";
  detail: string;
}

export interface TriggerEvent {
  id: string;
  label: string;
  at: string;
  kind: "zero-token" | "scheduled" | "manual";
}

export interface InstructionConflict {
  id: string;
  botIds: string[];
  summary: string;
}

export interface AirSummary {
  room: string;
  status: AirQualityStatus;
  co2_ppm: number | null;
  pm25: number | null;
  temp_f: number | null;
  humidity_pct: number | null;
  recorded_at: string | null;
}

export interface SpaceFeedItem {
  id: string;
  kind: "earthquake" | "solar-flare" | "geomagnetic" | "space-weather-alert";
  headline: string;
  at: string;
  severity: "info" | "watch" | "warning";
}

export interface HouseCommsRoom {
  id: string;
  label: string;
  active: boolean;
}

export interface BayLink {
  id: string;
  label: string;
  /** Internal href. Fab Lab bay links to "/bins". */
  href: string;
  description: string;
  enabled: boolean;
}

export interface HolodeckItem {
  id: string;
  label: string;
  kind: "project" | "prototype";
  summary: string;
  assignedDeck: DeckId | null;
}

export type AlertLevel = "normal" | "yellow" | "red";

export interface Loop1Data {
  contractVersion: typeof CONTRACT_VERSION;
  mode: DataMode;
  zone: PrivacyZone;
  generatedAt: string;
  viewerName: string;
  alert: AlertLevel;
  feeds: FeedHealth[];
  crew: CrewCard[];
  queue: QueueCard[];
  approvals: ApprovalCard[];
  usage: UsageGraph;
  pcHealth: PcHealth[];
  triggers: TriggerEvent[];
  conflicts: InstructionConflict[];
  air: AirSummary[];
  spaceFeeds: SpaceFeedItem[];
  houseComms: HouseCommsRoom[];
  bays: BayLink[];
  holodeck: HolodeckItem[];
  /** Per-deck MSD pulse state. */
  deckPulse: Record<DeckId, "idle" | "working" | "waiting" | "alert">;
}

/* ------------------------------------------------------------------ */
/* 6. Component interfaces                                             */
/* ------------------------------------------------------------------ */

export type DeckChangeSource = "msd" | "deck-bar" | "deeplink" | "keyboard";

export interface SharedRoomEngineProps {
  deck: DeckDef;
  /** Changes trigger the deck transition inside the same engine instance. */
  preset: RoomPresetKey;
  /** 3D display panels mounted inside the room for this deck. */
  panels: readonly RoomPanel[];
  onPanelActivate: (panelId: ModuleId) => void;
  reducedMotion: boolean;
  /** Called once the room is drawn; Referee waits for this. */
  onReady?: (deckId: DeckId) => void;
  onWebGlUnavailable?: () => void;
}

export interface RoomPanel {
  moduleId: ModuleId;
  label: string;
  /** Position slot inside the shared room (same slots on every deck). */
  slot: "main-wall-left" | "main-wall-center" | "main-wall-right" | "console-left" | "console-right" | "floor";
}

export interface SharedRoomEngineHandle {
  jumpTo: (deckId: DeckId, source: DeckChangeSource) => void;
  dispose: () => void;
}

export interface DeckShellProps {
  deck: DeckDef;
  data: Loop1Data;
  audio: AudioBus;
  onJump: (deckId: DeckId, source: DeckChangeSource) => void;
}

export interface DeckModuleProps {
  moduleId: ModuleId;
  deck: DeckDef;
  data: Loop1Data;
  audio: AudioBus;
  open: boolean;
  onClose: () => void;
}

export interface MsdDeckJumperProps {
  current: DeckId;
  pulse: Record<DeckId, "idle" | "working" | "waiting" | "alert">;
  open: boolean;
  onJump: (deckId: DeckId, source: "msd") => void;
  onClose: () => void;
}

/* Audio: crisp UI clicks for every button; big SFX only in 3D moments. */
export type UiSound = "ui-click" | "ui-confirm" | "ui-error";
export type SceneSound =
  | "deck-transition"
  | "msd-jump"
  | "panel-open-3d"
  | "panel-close-3d"
  | "holodeck-materialize"
  | "holodeck-dematerialize"
  | "alert-klaxon";

export interface AudioBus {
  /** Always a short crisp click/beep. Never a big effect. */
  playUi: (sound: UiSound) => void;
  /** Big effects; the bus ignores calls whose context is not a 3D moment. */
  playScene: (sound: SceneSound, context: "3d-moment") => void;
  setMuted: (muted: boolean) => void;
  setVolume: (level: number) => void; // 0..2
  unlock: () => void; // call on first user gesture
}

export const UI_SOUND_FILES: Record<UiSound, string> = {
  "ui-click": "sfx/ui-click.mp3",
  "ui-confirm": "sfx/ui-success.mp3",
  "ui-error": "sfx/ui-error.mp3",
};

export const SCENE_SOUND_FILES: Record<SceneSound, string> = {
  "deck-transition": "sfx/ship-turbolift-glide.mp3",
  "msd-jump": "sfx/ship-turbolift-doors.mp3",
  "panel-open-3d": "sfx/ship-monitor-zoom.mp3",
  "panel-close-3d": "sfx/ship-console-switch-click.mp3",
  "holodeck-materialize": "sfx/ship-holodeck-materialize.mp3",
  "holodeck-dematerialize": "sfx/ship-holodeck-dematerialize.mp3",
  "alert-klaxon": "sfx/ship-bulkhead-alert.mp3",
};

/* Showroom */
export interface ShowroomShot {
  id: string;
  deckId: DeckId | "showroom" | "bins" | "bin-detail";
  viewport: "phone-390x844" | "desktop-1440x900";
  before: string | null;
  after: string;
  caption: string;
}

export interface ShowroomChange {
  id: string;
  summary: string;
  undo: UndoLabel;
  lane: "backend" | "frontend" | "shared";
}

export interface ShowroomManifest {
  loop: 1;
  contractVersion: typeof CONTRACT_VERSION;
  demoUrl: typeof LOOP1_LAN_URL;
  generatedAt: string;
  shots: ShowroomShot[];
  changes: ShowroomChange[];
}

export interface ShowroomGalleryProps {
  manifest: ShowroomManifest;
}

/* Client data access (optional backend adapter). */
export interface Loop1Client {
  getDeckData: (mode?: DataMode) => Promise<Loop1Data>;
  getShowroom: () => Promise<ShowroomManifest>;
  setActionDone: (id: string, done: boolean) => Promise<ActionItem>;
}

/* ------------------------------------------------------------------ */
/* 7. Frozen mock sample data (generic names; safe for demo mode)      */
/* ------------------------------------------------------------------ */

const T0 = "2026-12-24T15:00:00.000Z";

export const MOCK_MISSION_STATE: MissionState = {
  viewerName: "Commander",
  bots: [
    { id: "lead-bot", name: "Lead Bot", status: "amber", domain: "Command", voice: "default", roleSummary: "Coordinates the crew.", focus: "Loop 1 build", openQuestions: ["Approve Showroom?"], note: "", sortOrder: 1 },
    { id: "systems-bot", name: "Systems Bot", status: "green", domain: "Hardware & PC", voice: "default", roleSummary: "Keeps machines healthy.", focus: "Backend reuse", openQuestions: [], note: "", sortOrder: 2 },
    { id: "visual-bot", name: "Visual Bot", status: "green", domain: "Creative & Media", voice: "default", roleSummary: "Art and 3D.", focus: "Shared room engine", openQuestions: [], note: "", sortOrder: 3 },
    { id: "safety-bot", name: "Safety Bot", status: "amber", domain: "Hardware & PC", voice: "default", roleSummary: "Security checks.", focus: "Privacy wall", openQuestions: ["Review OPSEC list"], note: "", sortOrder: 4 },
    { id: "archive-bot", name: "Archive Bot", status: "slate", domain: "Command", voice: "default", roleSummary: "Memory and notes.", focus: "Idle", openQuestions: [], note: "", sortOrder: 5 },
    { id: "scout-bot", name: "Scout Bot", status: "cyan", domain: "Engineering & AI", voice: "default", roleSummary: "Research.", focus: "Waiting on input", openQuestions: [], note: "", sortOrder: 6 },
  ],
  actions: [
    { id: "mock-action-1", title: "Review Loop 1 Showroom on phone", category: "Review", owners: "Lead Bot", done: false, sortOrder: 1 },
    { id: "mock-action-2", title: "Label Fab Lab bins BIN-009 onward", category: "Fab Lab", owners: "Systems Bot", done: false, sortOrder: 2 },
    { id: "mock-action-3", title: "Pick Holodeck prototype favorites", category: "Holodeck", owners: "Visual Bot", done: false, sortOrder: 3 },
    { id: "mock-action-4", title: "Back up spare devices", category: "Backup", owners: "Systems Bot", done: true, sortOrder: 4 },
  ],
};

export const MOCK_LOOP1_DATA: Loop1Data = {
  contractVersion: CONTRACT_VERSION,
  mode: "mock",
  zone: "shell",
  generatedAt: T0,
  viewerName: "Commander",
  alert: "normal",
  feeds: [
    { source: "/api/state", status: "mock", message: null, checkedAt: T0 },
    { source: "/api/air-quality", status: "mock", message: null, checkedAt: T0 },
    { source: "/api/public-feeds", status: "mock", message: null, checkedAt: T0 },
  ],
  crew: [
    { id: "lead-bot", name: "Lead Bot", domain: "Command", status: "amber", attention: "needs-you", focus: "Loop 1 build", openQuestions: ["Approve Showroom?"], note: "" },
    { id: "systems-bot", name: "Systems Bot", domain: "Hardware & PC", status: "green", attention: "working", focus: "Backend reuse", openQuestions: [], note: "" },
    { id: "visual-bot", name: "Visual Bot", domain: "Creative & Media", status: "green", attention: "working", focus: "Shared room engine", openQuestions: [], note: "" },
    { id: "safety-bot", name: "Safety Bot", domain: "Hardware & PC", status: "amber", attention: "needs-you", focus: "Privacy wall", openQuestions: ["Review OPSEC list"], note: "" },
    { id: "archive-bot", name: "Archive Bot", domain: "Command", status: "slate", attention: "offline", focus: "Idle", openQuestions: [], note: "" },
    { id: "scout-bot", name: "Scout Bot", domain: "Engineering & AI", status: "cyan", attention: "waiting", focus: "Waiting on input", openQuestions: [], note: "" },
  ],
  queue: [
    { id: "mock-action-1", title: "Review Loop 1 Showroom on phone", category: "Review", owners: "Lead Bot", done: false, undoSeconds: 5 },
    { id: "mock-action-2", title: "Label Fab Lab bins BIN-009 onward", category: "Fab Lab", owners: "Systems Bot", done: false, undoSeconds: 5 },
    { id: "mock-action-3", title: "Pick Holodeck prototype favorites", category: "Holodeck", owners: "Visual Bot", done: false, undoSeconds: 5 },
    { id: "mock-action-4", title: "Back up spare devices", category: "Backup", owners: "Systems Bot", done: true, undoSeconds: 5 },
  ],
  approvals: [
    { id: "mock-approval-1", title: "Switch demo to live data", requestedBy: "Lead Bot", undo: "easy-to-undo", detail: "Changes only what the demo shows." },
    { id: "mock-approval-2", title: "Retire old 2D board after sign-off", requestedBy: "Safety Bot", undo: "hard-to-undo", detail: "Permanent removal; needs explicit yes." },
  ],
  usage: {
    usedPct: 37.4,
    cutoffPct: 50,
    resetLabel: "Weekly reset Mon 09:00 UTC",
    pulledLabel: "Mock snapshot",
    byBot: [
      { botId: "lead-bot", share: 35, particles: 35 },
      { botId: "systems-bot", share: 18, particles: 18 },
      { botId: "visual-bot", share: 16, particles: 16 },
      { botId: "scout-bot", share: 8, particles: 8 },
      { botId: "safety-bot", share: 6, particles: 6 },
      { botId: "other", share: 17, particles: 17 },
    ],
    byDay: [
      { label: "Sun", share: 2 }, { label: "Mon", share: 9 }, { label: "Tue", share: 7 },
      { label: "Wed", share: 15 }, { label: "Thu", share: 29 }, { label: "Fri", share: 14 }, { label: "Sat", share: 19 },
    ],
  },
  pcHealth: [
    { id: "primary-node", label: "Primary Workstation", state: "online", detail: "Serving demo on 3081" },
    { id: "secondary-node", label: "Compute Node", state: "unknown", detail: "No reading yet" },
  ],
  triggers: [
    { id: "trg-1", label: "Event bus throttle check", at: T0, kind: "zero-token" },
    { id: "trg-2", label: "Nightly capsule", at: T0, kind: "scheduled" },
  ],
  conflicts: [
    { id: "conf-1", botIds: ["lead-bot", "safety-bot"], summary: "Two bots claim the same review step." },
  ],
  air: [
    { room: "Fab Lab", status: "good", co2_ppm: 620, pm25: 3, temp_f: 68, humidity_pct: 31, recorded_at: T0 },
    { room: "Workshop Bay", status: "good", co2_ppm: 700, pm25: 4, temp_f: 67, humidity_pct: 30, recorded_at: T0 },
    { room: "Kitchen", status: "moderate", co2_ppm: 1050, pm25: 9, temp_f: 70, humidity_pct: 35, recorded_at: T0 },
  ],
  spaceFeeds: [
    { id: "sf-1", kind: "earthquake", headline: "M4.2 earthquake, mock region", at: T0, severity: "info" },
    { id: "sf-2", kind: "solar-flare", headline: "C-class solar flare", at: T0, severity: "watch" },
    { id: "sf-3", kind: "geomagnetic", headline: "Kp 3, quiet", at: T0, severity: "info" },
  ],
  houseComms: [
    { id: "living-room", label: "Living Room", active: true },
    { id: "office", label: "Office", active: false },
  ],
  bays: [
    { id: "fab-lab", label: "Fab Lab Bins", href: "/bins", description: "Search every bin; QR pages stay standalone.", enabled: true },
    { id: "vehicle", label: "Vehicle Bay", href: "/deck/specialty-bays?bay=vehicle", description: "Plug-in bay (coming later).", enabled: false },
    { id: "manuals", label: "Manuals Locker", href: "/deck/specialty-bays?bay=manuals", description: "Plug-in bay (coming later).", enabled: false },
  ],
  holodeck: [
    { id: "holo-1", label: "Shared 3D room engine", kind: "project", summary: "Loop 1 tracer bullet.", assignedDeck: null },
    { id: "holo-2", label: "3D usage particle graph", kind: "project", summary: "Deck 3 module.", assignedDeck: "engineering" },
    { id: "holo-3", label: "Point & Chat prototype", kind: "prototype", summary: "Click a bot, then anything, to ask.", assignedDeck: null },
  ],
  deckPulse: {
    bridge: "waiting",
    "ready-room": "waiting",
    engineering: "working",
    "crew-computer": "working",
    tactical: "idle",
    "env-comms": "idle",
    "specialty-bays": "idle",
    holodeck: "working",
  },
};

export const MOCK_SHOWROOM: ShowroomManifest = {
  loop: 1,
  contractVersion: CONTRACT_VERSION,
  demoUrl: LOOP1_LAN_URL,
  generatedAt: T0,
  shots: DECKS.map((d) => ({
    id: "shot-" + d.id,
    deckId: d.id,
    viewport: "phone-390x844" as const,
    before: "/showroom/before/" + d.id + "-390x844.png",
    after: "/showroom/after/" + d.id + "-390x844.png",
    caption: d.label,
  })),
  changes: [
    { id: "chg-1", summary: "New side-by-side app on port 3081; old app on 3080 untouched", undo: "easy-to-undo", lane: "shared" },
    { id: "chg-2", summary: "One shared 3D room engine on all 8 decks", undo: "easy-to-undo", lane: "frontend" },
    { id: "chg-3", summary: "Fix GET /api/state 500 in the v5 copy", undo: "easy-to-undo", lane: "backend" },
    { id: "chg-4", summary: "2D board and First-Run Wizard left out of v5 (old app still has them)", undo: "easy-to-undo", lane: "frontend" },
  ],
};

/** Degraded example: live /api/state failed; decks still render with empty lists + plain note. */
export const MOCK_DEGRADED_DATA: Loop1Data = {
  ...MOCK_LOOP1_DATA,
  mode: "live",
  zone: "personal",
  feeds: [{ source: "/api/state", status: "unavailable", message: "Crew board data is unavailable right now.", checkedAt: T0 }],
  crew: [],
  queue: [],
  approvals: [],
};
