/**
 * Mission Control 5S — Loop 2 Shared Contract (FROZEN)
 * Version: v2.0-loop2-frozen (builds on v1.0-loop1-frozen; loop1.ts is unchanged)
 * Public v1.0.0 shared contract.
 *
 * Default local port: 3081.
 * Copy this file verbatim to: src/contracts/loop2.ts  (next to src/contracts/loop1.ts)
 * It imports from "./loop1". Both lanes import from "@/contracts/loop2".
 *
 * This file contains no secrets, credentials, or contact details.
 */

import type {
  AudioBus,
  BotStatus,
  DataMode,
  DeckId,
  FeedHealth,
  ModuleId,
  PrivacyZone,
  SharedRoomEngineHandle,
  SharedRoomEngineProps,
  UndoLabel,
} from "./loop1";

export const LOOP2_CONTRACT_VERSION = "v2.0-loop2-frozen" as const;
export const LOOP2_BASE_CONTRACT_VERSION = "v1.0-loop1-frozen" as const;
export const LOOP2_PORT = 3081 as const;

/* ------------------------------------------------------------------ */
/* 0. Scope staging: Loop 2 vs Loop 3                                  */
/* ------------------------------------------------------------------ */

export type LoopStage = "loop2-ships" | "loop2-contract-only" | "loop3";

export interface StageItem {
  id: string;
  item: string;
  stage: LoopStage;
  note: string;
}

export const LOOP2_STAGING: readonly StageItem[] = [
  { id: "crew-walk", item: "Articulated walking crew on Bridge (12 mascot slots)", stage: "loop2-ships", note: "Deck 1 only" },
  { id: "beacons", item: "Real-state status beacons (idle | active | needs-you | blocked)", stage: "loop2-ships", note: "Over Bridge crew" },
  { id: "needs-you", item: "Needs-You 5-second glance queue + 5 s undo", stage: "loop2-ships", note: "Bridge glance; Ready Room stays home of approvals" },
  { id: "approvals", item: "Full-content approval cards with irreversible flag + confirm gate", stage: "loop2-ships", note: "" },
  { id: "point-chat", item: "Click-a-Bot Point & Chat crew drawer", stage: "loop2-ships", note: "Honest stub delivery in Loop 2" },
  { id: "panes-bridge", item: "Window-pane open/close animation on Bridge panels", stage: "loop2-ships", note: "Closed by default" },
  { id: "netdiver-toggle", item: "One-tap NetDiver on/off toggle in Bridge/shell header + in-app overlay", stage: "loop2-ships", note: "GET/POST /api/v5/netdiver/toggle" },
  { id: "netdiver-hook", item: "NetDiverCompanionHook contract for Windows desktop companion", stage: "loop2-contract-only", note: "Types + status route only" },
  { id: "planetarium-types", item: "PlanetariumDomeConfig, HolographicStarNode, ConstellationEdge, CameraPitchLimits", stage: "loop2-contract-only", note: "Frozen types for Loop 3" },
  { id: "pitch-hook", item: "Optional camera-pitch unlock hook in SharedRoomEngine", stage: "loop2-contract-only", note: "May ship as no-op-safe optional prop" },
  { id: "desktop-companion", item: "Transparent click-through Windows desktop NetDiver companion exe/tray bridge", stage: "loop3", note: "Not built in Loop 2" },
  { id: "planetarium-build", item: "Deck 6 full 3D holographic star + constellation dome and upward pitch to +85 deg", stage: "loop3", note: "Not built in Loop 2" },
  { id: "panes-other-decks", item: "Window-pane animation on Decks 2-8", stage: "loop3", note: "Same pane state machine reused" },
] as const;

/* ------------------------------------------------------------------ */
/* 1. Crew mascots (12 salvaged cel mascots)                           */
/* ------------------------------------------------------------------ */

export type MascotKey =
  | "cel-1-ghost" | "cel-2-phantom" | "cel-3-octo" | "cel-4-alien"
  | "cel-5-bat" | "cel-6-skull" | "cel-7-kitsune" | "cel-8-axo"
  | "cel-9-slime" | "cel-10-owl" | "cel-11-neko" | "cel-12-wyrm";

export interface MascotAsset {
  key: MascotKey;
  /** File basenames as salvaged (visuals\\avatars\\ and visuals\\personal-pack\\mascots\\). */
  svg: string;
  png512: string;
  png128: string;
  png48: string;
  /** Procedural canvas drawing module (visuals\\avatars\\). */
  canvas2d: string;
}

const mascot = (key: MascotKey): MascotAsset => ({
  key,
  svg: "public-mascot-" + key + ".svg",
  png512: "public-mascot-" + key + "-512.png",
  png128: "public-mascot-" + key + "-128.png",
  png48: "public-mascot-" + key + "-48.png",
  canvas2d: "public-mascot-" + key + "-canvas2d.js",
});

export const MASCOTS: readonly MascotAsset[] = [
  mascot("cel-1-ghost"), mascot("cel-2-phantom"), mascot("cel-3-octo"), mascot("cel-4-alien"),
  mascot("cel-5-bat"), mascot("cel-6-skull"), mascot("cel-7-kitsune"), mascot("cel-8-axo"),
  mascot("cel-9-slime"), mascot("cel-10-owl"), mascot("cel-11-neko"), mascot("cel-12-wyrm"),
];

/** Personal-zone media route that serves a mascot file (404 in shell zone). */
export const CREW_ASSET_ROUTE = "/api/v5/crew-assets/[file]" as const;

/**
 * What the UI receives for a crew member's look.
 * personal zone: kind "mascot" with URLs under CREW_ASSET_ROUTE.
 * shell / mock zone: kind "generic" with a slot index; shell draws a neutral procedural figure.
 */
export type CrewLook =
  | { kind: "mascot"; mascot: MascotKey; svgUrl: string; pngUrl: string }
  | { kind: "generic"; slot: number; hue: number };

/* ------------------------------------------------------------------ */
/* 2. Beacons                                                          */
/* ------------------------------------------------------------------ */

export const BEACON_STATES = ["idle", "active", "needs-you", "blocked"] as const;
export type BeaconState = (typeof BEACON_STATES)[number];

export interface BeaconStyle {
  state: BeaconState;
  hex: string;
  /** Pulses per second; 0 = steady. Reduced motion forces 0. */
  pulseHz: number;
  /** Accessible text badge shown next to / instead of color. */
  label: string;
  icon: "dot" | "pulse" | "question" | "stop";
}

export const BEACON_STYLES: Record<BeaconState, BeaconStyle> = {
  idle: { state: "idle", hex: "#64748B", pulseHz: 0, label: "Idle", icon: "dot" },
  active: { state: "active", hex: "#28F5A0", pulseHz: 1.8, label: "Working", icon: "pulse" },
  "needs-you": { state: "needs-you", hex: "#FFB020", pulseHz: 2.2, label: "Needs you", icon: "question" },
  blocked: { state: "blocked", hex: "#FF3B4E", pulseHz: 3.5, label: "Blocked", icon: "stop" },
};

/* ------------------------------------------------------------------ */
/* 3. Bridge crew + locomotion                                         */
/* ------------------------------------------------------------------ */

export type CrewAnimState = "walk" | "idle" | "alert" | "blocked";
export type Facing = "north" | "south" | "east" | "west" | "north-east" | "north-west" | "south-east" | "south-west";

export type BridgeStationId =
  | "captains-chair"
  | "helm"
  | "ops"
  | "tactical-station"
  | "engineering-station"
  | "science-station"
  | "comms-station"
  | "center-aisle-fore"
  | "center-aisle-mid"
  | "center-aisle-aft"
  | "port-alcove"
  | "starboard-alcove";

export interface BridgeStation {
  id: BridgeStationId;
  label: string;
  /** Room-space position on the Bridge floor (engine units). */
  x: number;
  z: number;
  facing: Facing;
  /** Station ids reachable in one walk. */
  links: BridgeStationId[];
}

export const BRIDGE_STATIONS: readonly BridgeStation[] = [
  { id: "captains-chair", label: "Captain's Chair", x: 0, z: 0.6, facing: "north", links: ["center-aisle-mid"] },
  { id: "helm", label: "Helm", x: -1.2, z: -2.6, facing: "north", links: ["center-aisle-fore", "ops"] },
  { id: "ops", label: "Ops", x: 1.2, z: -2.6, facing: "north", links: ["center-aisle-fore", "helm"] },
  { id: "tactical-station", label: "Tactical", x: 0, z: 2.4, facing: "south", links: ["center-aisle-aft"] },
  { id: "engineering-station", label: "Engineering", x: -3.2, z: 1.4, facing: "west", links: ["port-alcove"] },
  { id: "science-station", label: "Science", x: 3.2, z: 1.4, facing: "east", links: ["starboard-alcove"] },
  { id: "comms-station", label: "Comms", x: 3.0, z: -1.2, facing: "east", links: ["starboard-alcove"] },
  { id: "center-aisle-fore", label: "Aisle Fore", x: 0, z: -2.2, facing: "north", links: ["helm", "ops", "center-aisle-mid"] },
  { id: "center-aisle-mid", label: "Aisle Mid", x: 0, z: -0.6, facing: "north", links: ["center-aisle-fore", "center-aisle-aft", "captains-chair"] },
  { id: "center-aisle-aft", label: "Aisle Aft", x: 0, z: 1.6, facing: "south", links: ["center-aisle-mid", "tactical-station", "port-alcove", "starboard-alcove"] },
  { id: "port-alcove", label: "Port Alcove", x: -2.6, z: 0.2, facing: "west", links: ["engineering-station", "center-aisle-aft"] },
  { id: "starboard-alcove", label: "Starboard Alcove", x: 2.6, z: 0.2, facing: "east", links: ["science-station", "comms-station", "center-aisle-aft"] },
];

export interface CrewHitbox {
  /** Minimum touch size in CSS px (Loop 1 gate: >= 44). */
  minPx: 44;
  /** Engine units around the crew root used for raycast picking. */
  radiusUnits: number;
  heightUnits: number;
}

export interface BridgeCrewMember {
  botId: string;
  displayName: string;
  look: CrewLook;
  beacon: BeaconState;
  anim: CrewAnimState;
  station: BridgeStationId;
  /** Ordered stations to walk when moving; empty = standing. */
  path: BridgeStationId[];
  facing: Facing;
  /** Short "what this bot is doing" line (Q1). */
  currentTask: string;
  status: BotStatus;
  hitbox: CrewHitbox;
}

export interface BridgeCrewResponse {
  contractVersion: typeof LOOP2_CONTRACT_VERSION;
  mode: DataMode;
  zone: PrivacyZone;
  generatedAt: string;
  feeds: FeedHealth[];
  crew: BridgeCrewMember[];
}

/** Maps beacon to the crew animation it drives. */
export const BEACON_TO_ANIM: Record<BeaconState, CrewAnimState> = {
  idle: "idle",
  active: "idle",
  "needs-you": "alert",
  blocked: "blocked",
};

/* ------------------------------------------------------------------ */
/* 4. Needs-You glance queue + approvals                               */
/* ------------------------------------------------------------------ */

export const UNDO_WINDOW_MS = 5000 as const;

export type NeedsYouKind = "approval" | "question" | "task" | "alert";
export type NeedsYouActionId = "approve" | "reject" | "done" | "snooze" | "open";

export interface NeedsYouAction {
  id: NeedsYouActionId;
  label: string;
  /** false => irreversible: requires explicit confirm gate. */
  reversible: boolean;
}

export interface NeedsYouCard {
  id: string;
  kind: NeedsYouKind;
  title: string;
  requestedBy: string;
  requestedByBotId: string | null;
  createdAt: string;
  /** COMPLETE payload text. Never truncated in the UI. */
  fullContent: string;
  /** Structured payload shown in full (pretty JSON) when present. */
  payload: Record<string, string | number | boolean | null> | null;
  reversible: boolean;
  undo: UndoLabel;
  /** Required non-empty when reversible === false. */
  irreversibleWarning: string | null;
  /** true when reversible === false: UI must show a confirm step. */
  confirmRequired: boolean;
  actions: NeedsYouAction[];
  /** Lower = more urgent; Bridge glance sorts ascending, then newest. */
  priority: number;
  homeDeck: DeckId;
}

export interface NeedsYouResponse {
  contractVersion: typeof LOOP2_CONTRACT_VERSION;
  mode: DataMode;
  generatedAt: string;
  feeds: FeedHealth[];
  undoWindowMs: typeof UNDO_WINDOW_MS;
  cards: NeedsYouCard[];
}

export interface NeedsYouActRequest {
  action: NeedsYouActionId;
  /** Must be true for irreversible actions; otherwise 409 confirm_required. */
  confirm?: boolean;
}

export interface NeedsYouActResponse {
  ok: true;
  cardId: string;
  action: NeedsYouActionId;
  committed: boolean;
  /** Present for reversible actions: use with /undo before undoExpiresAt. */
  undoToken: string | null;
  undoExpiresAt: string | null;
  undoWindowMs: typeof UNDO_WINDOW_MS;
}

export interface NeedsYouUndoRequest {
  undoToken: string;
}

export interface NeedsYouUndoResponse {
  ok: true;
  cardId: string;
  restored: true;
}

export interface Loop2ApiError {
  error: string;
  code: "bad_request" | "not_found" | "confirm_required" | "undo_expired" | "conflict" | "shell_zone";
}

/* ------------------------------------------------------------------ */
/* 5. Click-a-Bot Point & Chat                                         */
/* ------------------------------------------------------------------ */

export interface CrewChatMessage {
  id: string;
  botId: string;
  from: "viewer" | "bot" | "system";
  text: string;
  at: string;
  delivery: MessageDelivery;
}

export type MessageDelivery = "queued" | "delivered" | "stub" | "failed";

export interface CrewChatResponse {
  contractVersion: typeof LOOP2_CONTRACT_VERSION;
  mode: DataMode;
  botId: string;
  displayName: string;
  beacon: BeaconState;
  currentTask: string;
  summary: string;
  messages: CrewChatMessage[];
  recentEvents: { id: string; label: string; at: string }[];
  quickActions: { id: NeedsYouActionId | "open-home-deck"; label: string; targetDeck: DeckId | null }[];
  /** Honest capability flag: "stub" means messages are stored/queued only, not delivered to the bot. */
  sendCapability: "live" | "stub";
}

export interface CrewChatSendRequest {
  text: string;
}

export interface CrewChatSendResponse {
  ok: true;
  message: CrewChatMessage;
}

/* ------------------------------------------------------------------ */
/* 6. Window panes                                                     */
/* ------------------------------------------------------------------ */

export type PaneState = "closed" | "opening" | "open" | "closing";
export type PaneEvent = "open" | "close" | "toggle" | "animation-end";

export const PANE_TRANSITIONS: Record<PaneState, Partial<Record<PaneEvent, PaneState>>> = {
  closed: { open: "opening", toggle: "opening" },
  opening: { "animation-end": "open", close: "closing", toggle: "closing" },
  open: { close: "closing", toggle: "closing" },
  closing: { "animation-end": "closed", open: "opening", toggle: "opening" },
};

/** Salvaged window-pane animation GIFs (visuals\\personal-pack\\animations\\window\\). Personal zone only. */
export const WINDOW_PANE_ANIMATIONS = [
  "win-1-holo-unfold.gif", "win-2-crt-beam-snap.gif", "win-3-orbital-iris-zoom.gif",
  "win-4-tactical-airlock-split.gif", "win-5-matrix-wireframe-materialize.gif", "win-6-magnetic-flip-dock.gif",
  "win-7-origami-tessellation.gif", "win-8-quantum-wormhole.gif", "win-9-ferrofluid-coalesce.gif",
  "win-10-sumie-ink-sweep.gif", "win-11-swarm-assembly.gif", "win-12-vhs-glitch-phase.gif",
] as const;
export type WindowPaneAnimation = (typeof WINDOW_PANE_ANIMATIONS)[number];

export interface WindowPaneProps {
  paneId: string;
  moduleId: ModuleId;
  deckId: DeckId;
  title: string;
  /** Always false: panes are closed by default. */
  defaultOpen: false;
  state: PaneState;
  reducedMotion: boolean;
  /** Optional personal-pack animation; null = built-in CSS pane animation (shell-safe). */
  animationAsset: WindowPaneAnimation | null;
  openMs: number;
  closeMs: number;
  onToggle: () => void;
  onClose: () => void;
  audio: AudioBus;
  children?: unknown;
}

export const PANE_TIMING = { openMs: 320, closeMs: 240, reducedMotionMs: 0 } as const;

/* ------------------------------------------------------------------ */
/* 7. NetDiver toggle + companion hook                                 */
/* ------------------------------------------------------------------ */

export interface NetDiverToggleState {
  contractVersion: typeof LOOP2_CONTRACT_VERSION;
  enabled: boolean;
  updatedAt: string;
  /** Whether the Windows desktop companion is reachable (Loop 3). */
  companion: NetDiverCompanionStatus;
}

export interface NetDiverToggleRequest {
  enabled: boolean;
}

export type CompanionTransport = "http-poll" | "websocket" | "local-ipc";

export interface NetDiverCompanionStatus {
  /** "not-installed" in Loop 2 (companion ships Loop 3). */
  state: "not-installed" | "offline" | "online";
  transport: CompanionTransport;
  lastSeenAt: string | null;
  companionVersion: string | null;
}

/** Frozen contract for the future Windows desktop companion (Loop 3). */
export interface NetDiverCompanionHook {
  protocolVersion: 1;
  /** Loopback-only base URL on the PC running the companion. */
  loopbackBaseUrl: "http://127.0.0.1:3081";
  endpoints: {
    /** Companion polls this; mirrors NetDiverToggleState. */
    status: "GET /api/v5/netdiver/companion/status";
    /** Companion reports heartbeat/version. Loop 3. */
    heartbeat: "POST /api/v5/netdiver/companion/heartbeat";
    /** Bot activity stream the companion animates (existing reused route). */
    events: "GET /api/bot-events";
  };
  pollIntervalMs: 3000;
  rules: {
    loopbackOnly: true;
    clickThrough: true;
    /** Companion must fail safe to hidden when status is unreachable. */
    failSafeOff: true;
  };
}

export interface NetDiverCompanionHeartbeat {
  companionVersion: string;
  host: "main-pc" | "tool-room-pc";
  visible: boolean;
}

/* ------------------------------------------------------------------ */
/* 8. Deck 6 planetarium (types frozen now, built in Loop 3)           */
/* ------------------------------------------------------------------ */

export interface CameraPitchLimits {
  deckId: DeckId;
  /** Radians. Positive = looking up. */
  minPitchRad: number;
  maxPitchRad: number;
  defaultPitchRad: number;
  allowUpwardTouchDrag: boolean;
  allowScrollTilt: boolean;
}

export const LOOP1_PITCH_LIMITS: CameraPitchLimits = {
  deckId: "bridge", minPitchRad: -0.22, maxPitchRad: 0.42, defaultPitchRad: 0.14,
  allowUpwardTouchDrag: true, allowScrollTilt: false,
};

/** Deck 6 unlock (Loop 3): look straight up to zenith +85 deg = 1.48 rad. */
export const DECK6_PITCH_LIMITS: CameraPitchLimits = {
  deckId: "env-comms", minPitchRad: -0.22, maxPitchRad: 1.48, defaultPitchRad: 0.14,
  allowUpwardTouchDrag: true, allowScrollTilt: true,
};

export const ZENITH_PITCH_RAD = 1.48 as const;

export interface HolographicStarNode {
  id: string;
  name: string | null;
  /** Horizontal sky angles in degrees. */
  azimuthDeg: number;
  altitudeDeg: number;
  /** 0..1 depth inside the dome (1 = on dome surface, <1 = nearer viewer). */
  depth: number;
  magnitude: number;
  /** Luminous point size multiplier. */
  glow: number;
  colorHex: string;
  constellationId: string | null;
}

export interface ConstellationEdge {
  id: string;
  constellationId: string;
  fromStarId: string;
  toStarId: string;
  glowHex: string;
  /** Line geometry is true 3D (tube/line in dome space), never a texture. */
  geometry: "3d-line" | "3d-tube";
}

export interface PlanetariumDomeConfig {
  deckId: "env-comms";
  stage: "loop3";
  /** Must be true: no flat skybox textures. */
  true3dDepth: true;
  skyboxTextureAllowed: false;
  domeRadiusUnits: number;
  liveSky: boolean;
  observer: { latitudeDeg: number; longitudeDeg: number } | null;
  stars: HolographicStarNode[];
  edges: ConstellationEdge[];
  pitch: CameraPitchLimits;
  showConstellationLabels: boolean;
}

/* ------------------------------------------------------------------ */
/* 9. Engine / component extensions                                    */
/* ------------------------------------------------------------------ */

export interface CrewLayerProps {
  crew: BridgeCrewMember[];
  reducedMotion: boolean;
  selectedBotId: string | null;
  onCrewTap: (botId: string) => void;
}

export interface BridgeDressingHandle {
  setCrew: (crew: BridgeCrewMember[]) => void;
  focusCrew: (botId: string) => void;
}

/** SharedRoomEngine gains optional props; Loop 1 props keep working unchanged. */
export interface SharedRoomEngineLoop2Props extends SharedRoomEngineProps {
  crewLayer?: CrewLayerProps;
  pitchLimits?: CameraPitchLimits;
  onCrewLayerReady?: (handle: BridgeDressingHandle) => void;
}

export type SharedRoomEngineLoop2Handle = SharedRoomEngineHandle;

export interface StatusBeaconProps {
  botId: string;
  state: BeaconState;
  reducedMotion: boolean;
  /** Render the accessible text badge. */
  showLabel: boolean;
}

export interface NeedsYouGlanceProps {
  data: NeedsYouResponse;
  audio: AudioBus;
  onAct: (cardId: string, req: NeedsYouActRequest) => Promise<NeedsYouActResponse>;
  onUndo: (cardId: string, req: NeedsYouUndoRequest) => Promise<NeedsYouUndoResponse>;
  onOpenCard: (cardId: string) => void;
}

export interface ApprovalCardProps {
  card: NeedsYouCard;
  audio: AudioBus;
  /** Must render card.fullContent completely (no truncation, no ellipsis). */
  renderFullContent: true;
  onConfirmIrreversible: (cardId: string, action: NeedsYouActionId) => void;
  onCancel: () => void;
}

export interface CrewChatDrawerProps {
  open: boolean;
  botId: string | null;
  data: CrewChatResponse | null;
  audio: AudioBus;
  onSend: (botId: string, req: CrewChatSendRequest) => Promise<CrewChatSendResponse>;
  onClose: () => void;
}

export interface NetDiverToggleProps {
  state: NetDiverToggleState;
  audio: AudioBus;
  onToggle: (enabled: boolean) => Promise<NetDiverToggleState>;
}

export interface NetDiverOverlayProps {
  enabled: boolean;
  reducedMotion: boolean;
}

export interface Loop2Client {
  getBridgeCrew: (mode?: DataMode) => Promise<BridgeCrewResponse>;
  getNeedsYou: (mode?: DataMode) => Promise<NeedsYouResponse>;
  actNeedsYou: (cardId: string, req: NeedsYouActRequest, mode?: DataMode) => Promise<NeedsYouActResponse>;
  undoNeedsYou: (cardId: string, req: NeedsYouUndoRequest, mode?: DataMode) => Promise<NeedsYouUndoResponse>;
  getCrewChat: (botId: string, mode?: DataMode) => Promise<CrewChatResponse>;
  sendCrewChat: (botId: string, req: CrewChatSendRequest, mode?: DataMode) => Promise<CrewChatSendResponse>;
  getNetDiver: (mode?: DataMode) => Promise<NetDiverToggleState>;
  setNetDiver: (req: NetDiverToggleRequest, mode?: DataMode) => Promise<NetDiverToggleState>;
}

export interface Loop2RouteDef {
  method: "GET" | "POST";
  path: string;
  okStatus: 200 | 201 | 202;
  mockSupported: true;
  request: string;
  response: string;
}

export const LOOP2_ROUTES: readonly Loop2RouteDef[] = [
  { method: "GET", path: "/api/v5/bridge/crew", okStatus: 200, mockSupported: true, request: "-", response: "BridgeCrewResponse" },
  { method: "GET", path: "/api/v5/bridge/needs-you", okStatus: 200, mockSupported: true, request: "-", response: "NeedsYouResponse" },
  { method: "POST", path: "/api/v5/bridge/needs-you/[id]/act", okStatus: 202, mockSupported: true, request: "NeedsYouActRequest", response: "NeedsYouActResponse (200 when committed immediately)" },
  { method: "POST", path: "/api/v5/bridge/needs-you/[id]/undo", okStatus: 200, mockSupported: true, request: "NeedsYouUndoRequest", response: "NeedsYouUndoResponse" },
  { method: "GET", path: "/api/v5/bridge/crew/[botId]/chat", okStatus: 200, mockSupported: true, request: "-", response: "CrewChatResponse" },
  { method: "POST", path: "/api/v5/bridge/crew/[botId]/chat", okStatus: 201, mockSupported: true, request: "CrewChatSendRequest", response: "CrewChatSendResponse" },
  { method: "GET", path: "/api/v5/netdiver/toggle", okStatus: 200, mockSupported: true, request: "-", response: "NetDiverToggleState" },
  { method: "POST", path: "/api/v5/netdiver/toggle", okStatus: 200, mockSupported: true, request: "NetDiverToggleRequest", response: "NetDiverToggleState" },
  { method: "GET", path: "/api/v5/netdiver/companion/status", okStatus: 200, mockSupported: true, request: "-", response: "NetDiverToggleState" },
  { method: "GET", path: "/api/v5/crew-assets/[file]", okStatus: 200, mockSupported: true, request: "-", response: "image/svg+xml | image/png (personal zone only)" },
];

/* ------------------------------------------------------------------ */
/* 10. Frozen mock sample data (generic; safe for demo mode)           */
/* ------------------------------------------------------------------ */

const T1 = "2026-12-24T18:00:00.000Z";
const STATION_ORDER: BridgeStationId[] = BRIDGE_STATIONS.map((s) => s.id);

export const MOCK_BRIDGE_CREW: BridgeCrewResponse = {
  contractVersion: LOOP2_CONTRACT_VERSION,
  mode: "mock",
  zone: "shell",
  generatedAt: T1,
  feeds: [{ source: "/api/state", status: "mock", message: null, checkedAt: T1 }],
  crew: MASCOTS.map((_, i) => {
    const beacon: BeaconState = BEACON_STATES[i % 4];
    const station = STATION_ORDER[i];
    const st = BRIDGE_STATIONS[i];
    return {
      botId: "crew-slot-" + String(i + 1).padStart(2, "0"),
      displayName: "Crew Slot " + String(i + 1).padStart(2, "0"),
      look: { kind: "generic", slot: i + 1, hue: (i * 30) % 360 },
      beacon,
      anim: i % 3 === 0 ? "walk" : BEACON_TO_ANIM[beacon],
      station,
      path: i % 3 === 0 ? [station, st.links[0]] : [],
      facing: st.facing,
      currentTask: ["Standing by", "Sorting the queue", "Reviewing a draft", "Waiting on a blocked step"][i % 4],
      status: (["slate", "green", "amber", "cyan"] as BotStatus[])[i % 4],
      hitbox: { minPx: 44, radiusUnits: 0.45, heightUnits: 1.6 },
    };
  }),
};

export const MOCK_NEEDS_YOU: NeedsYouResponse = {
  contractVersion: LOOP2_CONTRACT_VERSION,
  mode: "mock",
  generatedAt: T1,
  feeds: [{ source: "/api/state", status: "mock", message: null, checkedAt: T1 }],
  undoWindowMs: UNDO_WINDOW_MS,
  cards: [
    {
      id: "ny-1", kind: "task", title: "Mark Showroom review as done", requestedBy: "Crew Slot 02", requestedByBotId: "crew-slot-02",
      createdAt: T1, fullContent: "Mark the Loop 2 Showroom review task as done. You can undo this for 5 seconds.",
      payload: { taskId: "showroom-review", done: true }, reversible: true, undo: "easy-to-undo",
      irreversibleWarning: null, confirmRequired: false,
      actions: [{ id: "done", label: "Mark done", reversible: true }, { id: "snooze", label: "Later", reversible: true }],
      priority: 2, homeDeck: "ready-room",
    },
    {
      id: "ny-2", kind: "question", title: "Answer: which mascot style for crew?", requestedBy: "Crew Slot 03", requestedByBotId: "crew-slot-03",
      createdAt: T1, fullContent: "Should Bridge crew use the cel mascots as flat sprites on 3D bodies, or fully procedural 3D figures? Reply in the crew drawer.",
      payload: null, reversible: true, undo: "easy-to-undo", irreversibleWarning: null, confirmRequired: false,
      actions: [{ id: "open", label: "Open chat", reversible: true }, { id: "snooze", label: "Later", reversible: true }],
      priority: 3, homeDeck: "ready-room",
    },
    {
      id: "ny-3", kind: "approval", title: "Approve: reset demo board to seed", requestedBy: "Crew Slot 04", requestedByBotId: "crew-slot-04",
      createdAt: T1,
      fullContent: "Reset the demo board to its seed state. This removes every check-off and note added since the seed and cannot be undone from the app. Full request: POST /api/reset with confirm=true.",
      payload: { route: "/api/reset", confirm: true, removesCheckoffs: true }, reversible: false, undo: "hard-to-undo",
      irreversibleWarning: "This cannot be undone. Review the full request before confirming.", confirmRequired: true,
      actions: [{ id: "approve", label: "Approve", reversible: false }, { id: "reject", label: "Reject", reversible: true }],
      priority: 1, homeDeck: "ready-room",
    },
    {
      id: "ny-4", kind: "approval", title: "Approve: switch demo to live data", requestedBy: "Crew Slot 01", requestedByBotId: "crew-slot-01",
      createdAt: T1, fullContent: "Switch the demo from mock data to live data. You can switch back at any time.",
      payload: { mode: "live" }, reversible: true, undo: "easy-to-undo", irreversibleWarning: null, confirmRequired: false,
      actions: [{ id: "approve", label: "Approve", reversible: true }, { id: "reject", label: "Reject", reversible: true }],
      priority: 4, homeDeck: "ready-room",
    },
  ],
};

export const MOCK_CREW_CHAT: CrewChatResponse = {
  contractVersion: LOOP2_CONTRACT_VERSION,
  mode: "mock",
  botId: "crew-slot-03",
  displayName: "Crew Slot 03",
  beacon: "needs-you",
  currentTask: "Reviewing a draft",
  summary: "Waiting for a style decision before continuing.",
  messages: [
    { id: "m1", botId: "crew-slot-03", from: "bot", text: "Which mascot style should the Bridge crew use?", at: T1, delivery: "delivered" },
    { id: "m2", botId: "crew-slot-03", from: "viewer", text: "Cel mascots on 3D bodies, please.", at: T1, delivery: "stub" },
  ],
  recentEvents: [{ id: "e1", label: "Draft review started", at: T1 }],
  quickActions: [
    { id: "open-home-deck", label: "Open Crew & Computer", targetDeck: "crew-computer" },
    { id: "snooze", label: "Remind later", targetDeck: null },
  ],
  sendCapability: "stub",
};

export const MOCK_NETDIVER: NetDiverToggleState = {
  contractVersion: LOOP2_CONTRACT_VERSION,
  enabled: false,
  updatedAt: T1,
  companion: { state: "not-installed", transport: "http-poll", lastSeenAt: null, companionVersion: null },
};

export const MOCK_PLANETARIUM: PlanetariumDomeConfig = {
  deckId: "env-comms",
  stage: "loop3",
  true3dDepth: true,
  skyboxTextureAllowed: false,
  domeRadiusUnits: 9,
  liveSky: false,
  observer: null,
  stars: [
    { id: "s-vega", name: "Vega", azimuthDeg: 40, altitudeDeg: 72, depth: 1, magnitude: 0.03, glow: 1.4, colorHex: "#DCE8FF", constellationId: "lyra" },
    { id: "s-sheliak", name: "Sheliak", azimuthDeg: 44, altitudeDeg: 66, depth: 0.96, magnitude: 3.5, glow: 0.9, colorHex: "#E8F0FF", constellationId: "lyra" },
    { id: "s-sulafat", name: "Sulafat", azimuthDeg: 47, altitudeDeg: 68, depth: 0.93, magnitude: 3.3, glow: 0.9, colorHex: "#E8F0FF", constellationId: "lyra" },
    { id: "s-polaris", name: "Polaris", azimuthDeg: 0, altitudeDeg: 41, depth: 1, magnitude: 2.0, glow: 1.1, colorHex: "#FFF4D6", constellationId: "ursa-minor" },
    { id: "s-kochab", name: "Kochab", azimuthDeg: 350, altitudeDeg: 48, depth: 0.95, magnitude: 2.1, glow: 1.0, colorHex: "#FFE2B8", constellationId: "ursa-minor" },
  ],
  edges: [
    { id: "e-lyra-1", constellationId: "lyra", fromStarId: "s-vega", toStarId: "s-sheliak", glowHex: "#6FD3FF", geometry: "3d-line" },
    { id: "e-lyra-2", constellationId: "lyra", fromStarId: "s-sheliak", toStarId: "s-sulafat", glowHex: "#6FD3FF", geometry: "3d-line" },
    { id: "e-umi-1", constellationId: "ursa-minor", fromStarId: "s-polaris", toStarId: "s-kochab", glowHex: "#6FD3FF", geometry: "3d-tube" },
  ],
  pitch: DECK6_PITCH_LIMITS,
  showConstellationLabels: true,
};
