/**
 * Mission Control 5S — Deck 6 Stellar Cartography v2 Shared Contract (FROZEN)
 * Version: v2.0-deck6-sc-frozen (additive on v3.0-loop3-frozen; loop1/loop2/loop3 unchanged)
 * Public v1.0.0 shared contract.
 *
 * Default local port: 3081.
 * Copy verbatim to: src/contracts/deck6StellarCartography.ts (next to loop1.ts, loop2.ts, loop3.ts).
 * Both lanes import from "@/contracts/deck6StellarCartography".
 *
 * Privacy: this file contains no secrets, credentials, contact details, observer
 * home coordinates, or LAN mount addresses. Personal observer + mount settings
 * live only in src/personal/deck6/ (never bundled, never in the Free-Range shell).
 */

import type { DataMode, DeckId, FeedHealth, PrivacyZone } from "./loop1";
import type { HolographicStarNode } from "./loop2";
import type { PlanetariumDomeLoop3Config, SensorFreshness } from "./loop3";

export const DECK6_SC_CONTRACT_VERSION = "v2.0-deck6-sc-frozen" as const;
export const DECK6_SC_BASE_CONTRACT_VERSION = "v3.0-loop3-frozen" as const;
export const DECK6_SC_DECK_ID: DeckId = "env-comms";

/* ------------------------------------------------------------------ */
/* 1. Telescope GoTo — star identity + coordinate conversion           */
/* ------------------------------------------------------------------ */

/**
 * Compatibility note: the frozen Loop 2 HolographicStarNode carries only
 * horizontal sky angles (azimuthDeg, altitudeDeg). J2000 RA/Dec live in
 * Built-in catalog (src/planetarium/skyProjection.ts -> CatalogStar, keyed by
 * the SAME star id). Loop 1-3 types are NOT modified; this contract joins
 * by star id instead.
 */
export interface StarCatalogCoords {
  /** Same id as HolographicStarNode.id (e.g. "polaris", "vega"). */
  starId: string;
  name: string | null;
  constellationId: string | null;
  /** J2000.0 right ascension in decimal hours, 0 <= ra < 24. */
  raHoursJ2000: number;
  /** J2000.0 declination in degrees, -90..+90. */
  decDegJ2000: number;
  magnitude: number;
}

export type EquinoxLabel = "J2000" | "JNow";

export interface EquatorialCoords {
  raHours: number;
  decDeg: number;
  equinox: EquinoxLabel;
  /** Decimal year of the equinox (2000.0 for J2000; e.g. 2026.98 for JNow). */
  epochYear: number;
}

export interface HorizontalCoords {
  altitudeDeg: number;
  /** Degrees from North through East, 0..360. */
  azimuthDeg: number;
  lstHours: number;
  isAboveHorizon: boolean;
}

/** Observer used for Alt/Az. Mock/shell uses the generic Mid-Latitude Reference sky; personal uses src/personal/deck6. */
export interface ObserverSite {
  latitudeDeg: number;
  /** East positive. */
  longitudeDeg: number;
  elevationM: number | null;
  /** "generic" = public Mid-Latitude Reference sky; "personal" = private site from src/personal/deck6. */
  precision: "generic" | "personal";
}

export const DECK6_GENERIC_OBSERVER: ObserverSite = {
  latitudeDeg: 40.0,
  longitudeDeg: -105.0,
  elevationM: null,
  precision: "generic",
};

/** What the UI sends when a star is clicked. */
export interface StarClickTarget {
  starId: HolographicStarNode["id"];
  /** UTC ISO time of the click / observation. */
  observedAt: string;
}

/** Result of the coordinate conversion contract (pure function, no hardware). */
export interface SlewCoordinates {
  starId: string;
  name: string | null;
  observedAt: string;
  j2000: EquatorialCoords;
  /** Precessed to the equinox of observedAt (IAU 1976 precession; nutation/aberration omitted, < 0.01 deg). */
  jnow: EquatorialCoords;
  horizontal: HorizontalCoords;
  observer: ObserverSite;
  /** Great-circle separation from the Sun at observedAt, degrees 0..180. */
  sunSeparationDeg: number;
}

/**
 * Pure coordinate projection helper.
 * Requirements: deterministic, finite outputs only (never NaN/Infinity),
 * raHours normalized to [0, 24), angles clamped to valid ranges.
 */
export type ConvertStarForSlew = (
  star: StarCatalogCoords,
  observer: ObserverSite,
  observedAtIso: string,
) => SlewCoordinates;

/* ------------------------------------------------------------------ */
/* 2. Pluggable mount drivers                                          */
/* ------------------------------------------------------------------ */

export const TELESCOPE_DRIVER_TYPES = [
  "simulator",
  "ascom_alpaca",
  "indi",
  "lx200_nexstar",
  "stellarium_rc",
] as const;
export type TelescopeDriverType = (typeof TELESCOPE_DRIVER_TYPES)[number];

/** Default whenever no hardware mount is configured or reachable. */
export const DEFAULT_TELESCOPE_DRIVER: TelescopeDriverType = "simulator";

export type MountConnectionState = "connected" | "disconnected" | "unreachable" | "simulated";

export type SlewState =
  | "idle"
  | "slewing"
  | "tracking"
  | "aborted"
  | "rejected"
  | "error";

/**
 * Driver connection settings. Host/port are stored ONLY in src/personal/deck6/
 * and are never returned by any API response (responses expose only
 * driverType + connection state).
 */
export interface TelescopeDriverConfig {
  driverType: TelescopeDriverType;
  /** Personal-zone only; omitted from all responses. */
  host?: string;
  port?: number;
  /** ASCOM Alpaca device number (usually 0). */
  alpacaDeviceNumber?: number;
  /** Serial path for LX200/NexStar bridges, personal-zone only. */
  serialPath?: string;
  /** Simulated slew speed in degrees/second (simulator only). */
  simulatedSlewRateDegPerSec?: number;
}

export interface MountPosition {
  raHoursJNow: number | null;
  decDegJNow: number | null;
  altitudeDeg: number | null;
  azimuthDeg: number | null;
}

export interface MountSnapshot {
  driverType: TelescopeDriverType;
  connection: MountConnectionState;
  tracking: boolean;
  slewing: boolean;
  parked: boolean | null;
  position: MountPosition;
  /** true when no real hardware was commanded. */
  dryRun: boolean;
}

/**
 * Every driver implements this. Drivers receive coordinates that have ALREADY
 * passed the safety interlocks in the server; drivers must still refuse to
 * move if abortRequested is set.
 */
export interface TelescopeMountDriver {
  readonly driverType: TelescopeDriverType;
  /** true if this driver can command real hardware (simulator = false). */
  readonly controlsHardware: boolean;
  connect(): Promise<MountSnapshot>;
  disconnect(): Promise<void>;
  snapshot(): Promise<MountSnapshot>;
  /** Slew to JNow RA/Dec. Resolves when the slew has STARTED, not finished. */
  slewToCoordinates(jnow: EquatorialCoords): Promise<MountSnapshot>;
  setTracking(on: boolean): Promise<MountSnapshot>;
  /** Must be safe to call at any time, including while idle. */
  abortSlew(): Promise<MountSnapshot>;
}

/** Protocol cheat-sheet reference specification (reference only; not runtime data). */
export interface DriverProtocolNote {
  driverType: TelescopeDriverType;
  transport: string;
  defaultPort: number | null;
  slewCommand: string;
  abortCommand: string;
  statusCommands: readonly string[];
  notes: string;
}

export const DRIVER_PROTOCOL_NOTES: readonly DriverProtocolNote[] = [
  {
    driverType: "simulator",
    transport: "in-process",
    defaultPort: null,
    slewCommand: "interpolate position at simulatedSlewRateDegPerSec (default 3 deg/s)",
    abortCommand: "stop interpolation, state = aborted",
    statusCommands: ["snapshot()"],
    notes: "DEFAULT. Always dryRun: true. Safe with no hardware attached.",
  },
  {
    driverType: "ascom_alpaca",
    transport: "HTTP REST on LAN",
    defaultPort: 11111,
    slewCommand: "PUT /api/v1/telescope/{device}/slewtocoordinatesasync  (RightAscension=<hours>, Declination=<deg>)",
    abortCommand: "PUT /api/v1/telescope/{device}/abortslew",
    statusCommands: [
      "GET /api/v1/telescope/{device}/connected",
      "GET /api/v1/telescope/{device}/rightascension",
      "GET /api/v1/telescope/{device}/declination",
      "GET /api/v1/telescope/{device}/slewing",
      "GET /api/v1/telescope/{device}/tracking",
      "PUT /api/v1/telescope/{device}/tracking (Tracking=true|false)",
      "PUT /api/v1/telescope/{device}/connected (Connected=true|false)",
    ],
    notes: "Plain HTTP from Next.js/Node fetch; no native drivers. Alpaca replies carry ErrorNumber (0 = ok). Send ClientID + ClientTransactionID.",
  },
  {
    driverType: "indi",
    transport: "XML over TCP (INDI server) or INDI Web Manager HTTP bridge",
    defaultPort: 7624,
    slewCommand: "newNumberVector EQUATORIAL_EOD_COORD with RA (hours) + DEC (deg) while ON_COORD_SET = TRACK",
    abortCommand: "newSwitchVector TELESCOPE_ABORT with ABORT = On",
    statusCommands: ["getProperties", "EQUATORIAL_EOD_COORD", "TELESCOPE_TRACK_STATE"],
    notes: "Node opens a TCP socket to the INDI server; INDI Web Manager (default port 8624) only starts/stops drivers.",
  },
  {
    driverType: "lx200_nexstar",
    transport: "TCP bridge (e.g. ser2net) or serial",
    defaultPort: 4030,
    slewCommand: ":Sr HH:MM:SS# then :Sd sDD*MM:SS# then :MS#  (reply 0 = ok)",
    abortCommand: ":Q#",
    statusCommands: [":GR#", ":GD#", ":GA#", ":GZ#"],
    notes: "NexStar hand controllers accept the LX200 command subset used here. Serial needs a Node serial library; TCP bridge needs none.",
  },
  {
    driverType: "stellarium_rc",
    transport: "HTTP REST (Stellarium Remote Control plugin)",
    defaultPort: 8090,
    slewCommand: "POST /api/main/focus  (target=<star name>) then move view; telescope control plugin slews if enabled",
    abortCommand: "no standard abort; app marks request aborted and shows manual stop reminder",
    statusCommands: ["GET /api/main/status", "GET /api/objects/info?name=<name>&format=json", "GET /api/main/view"],
    notes: "Primarily moves the Stellarium view. Treat as dryRun: true unless a telescope-control plugin is confirmed; never counts as hardware.",
  },
];

/* ------------------------------------------------------------------ */
/* 3. Safety interlocks                                                */
/* ------------------------------------------------------------------ */

export const DEFAULT_MIN_ALTITUDE_DEG = 5 as const;
export const SOLAR_EXCLUSION_DEG = 15 as const;

export interface TelescopeSafetyConfig {
  minAltitudeDeg: number;
  /** Fixed at 15; may be raised, never lowered below 15. */
  solarExclusionDeg: number;
  /** Always true. Solar lock cannot be disabled through the API. */
  solarSafetyLock: true;
}

export const DEFAULT_TELESCOPE_SAFETY: TelescopeSafetyConfig = {
  minAltitudeDeg: DEFAULT_MIN_ALTITUDE_DEG,
  solarExclusionDeg: SOLAR_EXCLUSION_DEG,
  solarSafetyLock: true,
};

export type SlewRejectReason =
  | "unknown-star"
  | "below-horizon-floor"
  | "solar-exclusion"
  | "mount-unreachable"
  | "driver-error"
  | "invalid-request"
  | "shell-zone";

export interface SlewSafetyVerdict {
  allowed: boolean;
  reason: SlewRejectReason | null;
  /** Human-readable plain-English message for the UI. */
  message: string;
  altitudeDeg: number;
  minAltitudeDeg: number;
  sunSeparationDeg: number;
  solarExclusionDeg: number;
  /** true when a below-floor target was allowed by explicit override. */
  horizonOverrideApplied: boolean;
}

/* ------------------------------------------------------------------ */
/* 4. Telescope API shapes                                             */
/* ------------------------------------------------------------------ */

export interface TelescopeStatusResponse {
  contractVersion: typeof DECK6_SC_CONTRACT_VERSION;
  mode: DataMode;
  zone: PrivacyZone;
  generatedAt: string;
  driverType: TelescopeDriverType;
  /** Driver types the server can use right now (simulator always included). */
  availableDrivers: TelescopeDriverType[];
  mount: MountSnapshot;
  safety: TelescopeSafetyConfig;
  slewState: SlewState;
  /** Star of the current/last slew, if any. */
  activeTarget: SlewCoordinates | null;
  lastReject: SlewSafetyVerdict | null;
}

export interface SlewRequest {
  starId: string;
  /** Optional UTC ISO override (mock/testing). Default: server now. */
  observedAt?: string;
  /**
   * Explicit horizon-floor override for below-minAltitude targets only.
   * NEVER bypasses the solar exclusion lock.
   */
  overrideHorizonFloor?: boolean;
  /** Preview only: run conversion + safety checks, never command the mount. */
  previewOnly?: boolean;
}

export interface SlewResponse {
  contractVersion: typeof DECK6_SC_CONTRACT_VERSION;
  mode: DataMode;
  accepted: boolean;
  slewState: SlewState;
  dryRun: boolean;
  driverType: TelescopeDriverType;
  target: SlewCoordinates | null;
  safety: SlewSafetyVerdict;
  message: string;
}

export interface AbortResponse {
  contractVersion: typeof DECK6_SC_CONTRACT_VERSION;
  mode: DataMode;
  aborted: boolean;
  slewState: SlewState;
  dryRun: boolean;
  driverType: TelescopeDriverType;
  message: string;
}

export interface TelescopeConfigRequest {
  driverType: TelescopeDriverType;
  host?: string;
  port?: number;
  alpacaDeviceNumber?: number;
  serialPath?: string;
  minAltitudeDeg?: number;
  /** May only be >= 15. */
  solarExclusionDeg?: number;
}

export interface TelescopeConfigResponse {
  contractVersion: typeof DECK6_SC_CONTRACT_VERSION;
  mode: DataMode;
  saved: boolean;
  driverType: TelescopeDriverType;
  safety: TelescopeSafetyConfig;
  connection: MountConnectionState;
  message: string;
}

export interface Deck6ApiError {
  code: SlewRejectReason | "not-found" | "upstream-unavailable";
  message: string;
}

/* ------------------------------------------------------------------ */
/* 5. 4-way central globe                                              */
/* ------------------------------------------------------------------ */

export const CENTRAL_GLOBE_BODIES = ["earth", "sun", "mars", "moon"] as const;
export type CentralGlobeBodyId = (typeof CENTRAL_GLOBE_BODIES)[number];
export const DEFAULT_CENTRAL_GLOBE: CentralGlobeBodyId = "earth";

export type GlobeLayerId =
  | "earth-day"
  | "earth-night-lights"
  | "earth-clouds"
  | "earth-day-night-terminator"
  | "sun-aia-171"
  | "sun-aia-304"
  | "sun-hmi-continuum"
  | "mars-color"
  | "moon-lro";

export interface GlobeLayer {
  id: GlobeLayerId;
  label: string;
  /** Local bundled texture path under the app's own public assets (no hotlinking). */
  localTexturePath: string | null;
  /** Server-proxied live image route (Sun only), or null. */
  liveImageRoute: string | null;
  enabledByDefault: boolean;
  attribution: string;
}

export interface VerifiedLink {
  id: string;
  label: string;
  url: string;
  /** Final HTTP status observed by curl on verifiedAt. */
  httpStatus: number;
  /** Redirect chain note, e.g. "301 -> 200". */
  redirectNote: string | null;
  verifiedAt: string;
}

export interface GlobeFact {
  label: string;
  value: string;
}

export type LunarPhaseName =
  | "new"
  | "waxing-crescent"
  | "first-quarter"
  | "waxing-gibbous"
  | "full"
  | "waning-gibbous"
  | "third-quarter"
  | "waning-crescent";

export interface LunarPhase {
  computedAt: string;
  /** Days since last new moon, 0..29.53. */
  ageDays: number;
  /** 0..1 through the synodic cycle. */
  phaseFraction: number;
  /** 0..1 illuminated fraction. */
  illuminatedFraction: number;
  phaseName: LunarPhaseName;
  method: "synodic-mean-utc";
}

export interface SubsolarPoint {
  computedAt: string;
  latitudeDeg: number;
  longitudeDeg: number;
}

export type SunImageChannel = "aia171" | "aia304" | "hmiif";
export const SUN_IMAGE_CHANNELS: readonly SunImageChannel[] = ["aia171", "aia304", "hmiif"];

export interface SunImageSource {
  channel: SunImageChannel;
  label: string;
  upstreamUrl: string;
  proxyRoute: string;
  sizePx: 1024 | 512;
}

export interface SpaceWeatherSummary {
  generatedAt: string;
  freshness: SensorFreshness;
  kp: { value: number; timeTag: string } | null;
  f107Flux: { value: number; timeTag: string; ninetyDayMean: number | null } | null;
  latestFlare: {
    currentClass: string | null;
    maxClass: string | null;
    beginTime: string | null;
    maxTime: string | null;
    endTime: string | null;
  } | null;
  feeds: FeedHealth[];
}

export interface EarthLiveImagery {
  /** Newest NASA EPIC natural-color frame, served via the globe route's proxy field. */
  epicLatestImageProxy: string | null;
  epicCapturedAt: string | null;
  iss: { latitudeDeg: number; longitudeDeg: number; altitudeKm: number; at: string } | null;
  freshness: SensorFreshness;
}

export interface CentralGlobeResponse {
  contractVersion: typeof DECK6_SC_CONTRACT_VERSION;
  mode: DataMode;
  generatedAt: string;
  body: CentralGlobeBodyId;
  title: string;
  layers: GlobeLayer[];
  facts: GlobeFact[];
  links: VerifiedLink[];
  lunarPhase: LunarPhase | null;
  subsolar: SubsolarPoint | null;
  earthLive: EarthLiveImagery | null;
  spaceWeather: SpaceWeatherSummary | null;
}

export interface CentralGlobeSelectorProps {
  selected: CentralGlobeBodyId;
  onSelect: (body: CentralGlobeBodyId) => void;
  /** Minimum touch target in px. */
  minTouchPx: 44;
  disabled?: boolean;
}

export interface CentralGlobeProps {
  data: CentralGlobeResponse;
  /** Crossfade / rotate transition duration in ms. */
  transitionMs: number;
  reducedMotion: boolean;
}

export interface GlobeInfoPanelProps {
  data: CentralGlobeResponse;
  open: boolean;
  onClose: () => void;
}

export interface StarClickSlewPanelProps {
  star: HolographicStarNode | null;
  status: TelescopeStatusResponse | null;
  preview: SlewResponse | null;
  onPreview: (starId: string) => void;
  onSlew: (req: SlewRequest) => void;
  onAbort: () => void;
  minTouchPx: 44;
}

/** Deck 6 dome config extended additively (Loop 3 config unchanged). */
export interface PlanetariumDomeDeck6V2Config extends PlanetariumDomeLoop3Config {
  centralGlobe: CentralGlobeBodyId;
  globeSelectorEnabled: true;
  starClickSlewEnabled: true;
}

/* ------------------------------------------------------------------ */
/* 6. Routes                                                           */
/* ------------------------------------------------------------------ */

export interface Deck6V2RouteDef {
  method: "GET" | "POST";
  path: string;
  okStatus: number;
  mockSupported: true;
  response: string;
  note: string;
}

export const DECK6_V2_ROUTES: readonly Deck6V2RouteDef[] = [
  { method: "GET", path: "/api/v5/deck6/telescope/status", okStatus: 200, mockSupported: true, response: "TelescopeStatusResponse", note: "never exposes host/port/serial" },
  { method: "POST", path: "/api/v5/deck6/telescope/slew", okStatus: 200, mockSupported: true, response: "SlewResponse", note: "body SlewRequest; rejected slews return 200 accepted:false or 409; shell zone hardware = 404 shell_zone" },
  { method: "POST", path: "/api/v5/deck6/telescope/abort", okStatus: 200, mockSupported: true, response: "AbortResponse", note: "always reachable; idempotent" },
  { method: "POST", path: "/api/v5/deck6/telescope/config", okStatus: 200, mockSupported: true, response: "TelescopeConfigResponse", note: "personal zone only; writes src/personal/deck6/" },
  { method: "GET", path: "/api/v5/deck6/globe/[body]", okStatus: 200, mockSupported: true, response: "CentralGlobeResponse", note: "body = earth|sun|mars|moon" },
  { method: "GET", path: "/api/v5/deck6/sun/image/[channel]", okStatus: 200, mockSupported: true, response: "image/jpeg", note: "channel = aia171|aia304|hmiif; server proxy, 10 min cache, 8 s timeout, last-good fallback" },
  { method: "GET", path: "/api/v5/deck6/sun/space-weather", okStatus: 200, mockSupported: true, response: "SpaceWeatherSummary", note: "proxies NOAA SWPC JSON; never 500" },
  { method: "GET", path: "/api/v5/deck6/earth/epic-latest", okStatus: 200, mockSupported: true, response: "image/jpeg", note: "proxies newest NASA EPIC natural frame" },
];

/* ------------------------------------------------------------------ */
/* 7. Verified upstream sources + links (curl, 2026-12-24 ~2:15 PM MT)  */
/* ------------------------------------------------------------------ */

export const SUN_IMAGE_SOURCES: readonly SunImageSource[] = [
  { channel: "aia171", label: "SDO AIA 171 A", upstreamUrl: "https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_0171.jpg", proxyRoute: "/api/v5/deck6/sun/image/aia171", sizePx: 1024 },
  { channel: "aia304", label: "SDO AIA 304 A", upstreamUrl: "https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_0304.jpg", proxyRoute: "/api/v5/deck6/sun/image/aia304", sizePx: 1024 },
  { channel: "hmiif", label: "SDO HMI Continuum", upstreamUrl: "https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_HMIIF.jpg", proxyRoute: "/api/v5/deck6/sun/image/hmiif", sizePx: 1024 },
];

export const SPACE_WEATHER_UPSTREAM = {
  kp: "https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json",
  f107: "https://services.swpc.noaa.gov/json/f107_cm_flux.json",
  flaresLatest: "https://services.swpc.noaa.gov/json/goes/primary/xray-flares-latest.json",
  flares7Day: "https://services.swpc.noaa.gov/json/goes/primary/xray-flares-7-day.json",
} as const;

export const EARTH_UPSTREAM = {
  epicNaturalLatest: "https://epic.gsfc.nasa.gov/api/natural",
  issPosition: "https://api.wheretheiss.at/v1/satellites/25544",
} as const;

const V = "2026-12-24T14:15:00-07:00";

export const GLOBE_LINKS: Readonly<Record<CentralGlobeBodyId, readonly VerifiedLink[]>> = {
  earth: [
    { id: "nasa-worldview", label: "NASA Worldview", url: "https://worldview.earthdata.nasa.gov/", httpStatus: 200, redirectNote: null, verifiedAt: V },
    { id: "nasa-epic", label: "NASA EPIC (DSCOVR)", url: "https://epic.gsfc.nasa.gov/", httpStatus: 200, redirectNote: null, verifiedAt: V },
    { id: "nasa-spot-station", label: "NASA Spot the Station", url: "https://www.nasa.gov/spot-the-station/", httpStatus: 200, redirectNote: null, verifiedAt: V },
    { id: "iss-tracker", label: "ISS Live Tracker", url: "https://isstracker.pl/en", httpStatus: 200, redirectNote: null, verifiedAt: V },
  ],
  sun: [
    { id: "nasa-sdo", label: "NASA SDO Data", url: "https://sdo.gsfc.nasa.gov/data/", httpStatus: 200, redirectNote: null, verifiedAt: V },
    { id: "noaa-swpc", label: "NOAA Space Weather", url: "https://www.swpc.noaa.gov/", httpStatus: 200, redirectNote: "301 -> https://www.spaceweather.gov/ 200", verifiedAt: V },
    { id: "helioviewer", label: "Helioviewer", url: "https://helioviewer.org/", httpStatus: 200, redirectNote: "302 -> NASA helioviewer mirror host, 200", verifiedAt: V },
  ],
  mars: [
    { id: "google-mars", label: "Google Mars", url: "https://www.google.com/maps/space/mars/", httpStatus: 200, redirectNote: "legacy https://www.google.com/mars/ 301 here; legacy URL hit a Google 429 rate-limit page from the box", verifiedAt: V },
    { id: "nasa-mars-trek", label: "NASA Mars Trek", url: "https://trek.nasa.gov/mars/", httpStatus: 200, redirectNote: null, verifiedAt: V },
    { id: "perseverance", label: "Mars 2020 Perseverance", url: "https://science.nasa.gov/mission/mars-2020-perseverance/", httpStatus: 200, redirectNote: null, verifiedAt: V },
    { id: "curiosity", label: "MSL Curiosity", url: "https://science.nasa.gov/mission/msl-curiosity/", httpStatus: 200, redirectNote: null, verifiedAt: V },
  ],
  moon: [
    { id: "nasa-moon-trek", label: "NASA Moon Trek", url: "https://trek.nasa.gov/moon/", httpStatus: 200, redirectNote: null, verifiedAt: V },
    { id: "lro-quickmap", label: "LRO QuickMap", url: "https://quickmap.lroc.im-ldi.com/", httpStatus: 200, redirectNote: "legacy https://quickmap.lroc.asu.edu/ 301 here", verifiedAt: V },
    { id: "google-moon", label: "Google Moon", url: "https://www.google.com/maps/space/moon/", httpStatus: 200, redirectNote: "legacy https://www.google.com/moon/ 301 here; legacy URL hit a Google 429 rate-limit page from the box", verifiedAt: V },
  ],
};

/* ------------------------------------------------------------------ */
/* 8. Mock sample data (built-in starter fixtures)          */
/* ------------------------------------------------------------------ */

const MOCK_AT = "2026-03-20T04:30:00.000Z";

export const MOCK_STAR_CATALOG_COORDS: readonly StarCatalogCoords[] = [
  { starId: "polaris", name: "Polaris", constellationId: "ursa-minor", raHoursJ2000: 2.5303, decDegJ2000: 89.264, magnitude: 1.98 },
  { starId: "dubhe", name: "Dubhe", constellationId: "ursa-major", raHoursJ2000: 11.0621, decDegJ2000: 61.751, magnitude: 1.79 },
  { starId: "vega", name: "Vega", constellationId: "lyra", raHoursJ2000: 18.6156, decDegJ2000: 38.7837, magnitude: 0.03 },
  { starId: "sirius", name: "Sirius", constellationId: "canis-major", raHoursJ2000: 6.7525, decDegJ2000: -16.7161, magnitude: -1.46 },
];

/** Polaris at the Loop 3 mock epoch, generic Mid-Latitude Reference observer. Reference values for unit tests (tolerance 0.05 deg). */
export const MOCK_SLEW_TARGET_POLARIS: SlewCoordinates = {
  starId: "polaris",
  name: "Polaris",
  observedAt: MOCK_AT,
  j2000: { raHours: 2.5303, decDeg: 89.264, equinox: "J2000", epochYear: 2000 },
  jnow: { raHours: 3.1028, decDeg: 89.3723, equinox: "JNow", epochYear: 2026.21 },
  horizontal: { altitudeDeg: 40.69, azimuthDeg: 359.03, lstHours: 8.8891, isAboveHorizon: true },
  observer: DECK6_GENERIC_OBSERVER,
  sunSeparationDeg: 89.59,
};

/** Vega at the same mock epoch is below the horizon -> horizon-floor rejection demo. */
export const MOCK_SLEW_TARGET_VEGA_BELOW: SlewCoordinates = {
  starId: "vega",
  name: "Vega",
  observedAt: MOCK_AT,
  j2000: { raHours: 18.6156, decDeg: 38.7837, equinox: "J2000", epochYear: 2000 },
  jnow: { raHours: 18.6303, decDeg: 38.8074, equinox: "JNow", epochYear: 2026.21 },
  horizontal: { altitudeDeg: -4.59, azimuthDeg: 26.01, lstHours: 8.8891, isAboveHorizon: false },
  observer: DECK6_GENERIC_OBSERVER,
  sunSeparationDeg: 82.62,
};

export const MOCK_TELESCOPE_STATUS: TelescopeStatusResponse = {
  contractVersion: DECK6_SC_CONTRACT_VERSION,
  mode: "mock",
  zone: "personal",
  generatedAt: MOCK_AT,
  driverType: "simulator",
  availableDrivers: ["simulator"],
  mount: {
    driverType: "simulator",
    connection: "simulated",
    tracking: false,
    slewing: false,
    parked: false,
    position: { raHoursJNow: null, decDegJNow: null, altitudeDeg: null, azimuthDeg: null },
    dryRun: true,
  },
  safety: DEFAULT_TELESCOPE_SAFETY,
  slewState: "idle",
  activeTarget: null,
  lastReject: null,
};

export const MOCK_SLEW_ACCEPTED_POLARIS: SlewResponse = {
  contractVersion: DECK6_SC_CONTRACT_VERSION,
  mode: "mock",
  accepted: true,
  slewState: "slewing",
  dryRun: true,
  driverType: "simulator",
  target: MOCK_SLEW_TARGET_POLARIS,
  safety: {
    allowed: true, reason: null, message: "Simulated slew to Polaris (dry run, no telescope attached).",
    altitudeDeg: 40.69, minAltitudeDeg: 5, sunSeparationDeg: 89.59, solarExclusionDeg: 15, horizonOverrideApplied: false,
  },
  message: "Dry-run slew started.",
};

export const MOCK_SLEW_REJECTED_VEGA: SlewResponse = {
  contractVersion: DECK6_SC_CONTRACT_VERSION,
  mode: "mock",
  accepted: false,
  slewState: "rejected",
  dryRun: true,
  driverType: "simulator",
  target: MOCK_SLEW_TARGET_VEGA_BELOW,
  safety: {
    allowed: false, reason: "below-horizon-floor", message: "Vega is below the 5 degree horizon floor right now.",
    altitudeDeg: -4.59, minAltitudeDeg: 5, sunSeparationDeg: 82.62, solarExclusionDeg: 15, horizonOverrideApplied: false,
  },
  message: "Slew rejected: target too low.",
};

export const MOCK_ABORT: AbortResponse = {
  contractVersion: DECK6_SC_CONTRACT_VERSION,
  mode: "mock",
  aborted: true,
  slewState: "aborted",
  dryRun: true,
  driverType: "simulator",
  message: "Slew stopped.",
};

const earthLayers: GlobeLayer[] = [
  { id: "earth-day", label: "Day", localTexturePath: "/deck6/globes/earth-day.jpg", liveImageRoute: null, enabledByDefault: true, attribution: "NASA" },
  { id: "earth-night-lights", label: "Night lights", localTexturePath: "/deck6/globes/earth-night.jpg", liveImageRoute: null, enabledByDefault: false, attribution: "NASA" },
  { id: "earth-clouds", label: "Clouds", localTexturePath: "/deck6/globes/earth-clouds.png", liveImageRoute: null, enabledByDefault: true, attribution: "NASA" },
  { id: "earth-day-night-terminator", label: "Day/night line", localTexturePath: null, liveImageRoute: null, enabledByDefault: true, attribution: "computed" },
];

export const MOCK_GLOBE_EARTH: CentralGlobeResponse = {
  contractVersion: DECK6_SC_CONTRACT_VERSION, mode: "mock", generatedAt: MOCK_AT, body: "earth", title: "Earth - God's-Eye View",
  layers: earthLayers,
  facts: [
    { label: "Diameter", value: "12,742 km" },
    { label: "Day length", value: "23 h 56 min" },
    { label: "Moons", value: "1" },
  ],
  links: [...GLOBE_LINKS.earth],
  lunarPhase: null,
  subsolar: { computedAt: MOCK_AT, latitudeDeg: -0.17, longitudeDeg: 114.39 },
  earthLive: { epicLatestImageProxy: "/api/v5/deck6/earth/epic-latest", epicCapturedAt: null, iss: null, freshness: "mock" },
  spaceWeather: null,
};

export const MOCK_GLOBE_SUN: CentralGlobeResponse = {
  contractVersion: DECK6_SC_CONTRACT_VERSION, mode: "mock", generatedAt: MOCK_AT, body: "sun", title: "Sun - Live SDO Feed",
  layers: [
    { id: "sun-aia-171", label: "AIA 171", localTexturePath: "/deck6/globes/sun-fallback.jpg", liveImageRoute: "/api/v5/deck6/sun/image/aia171", enabledByDefault: true, attribution: "NASA/SDO" },
    { id: "sun-aia-304", label: "AIA 304", localTexturePath: "/deck6/globes/sun-fallback.jpg", liveImageRoute: "/api/v5/deck6/sun/image/aia304", enabledByDefault: false, attribution: "NASA/SDO" },
    { id: "sun-hmi-continuum", label: "HMI Continuum", localTexturePath: "/deck6/globes/sun-fallback.jpg", liveImageRoute: "/api/v5/deck6/sun/image/hmiif", enabledByDefault: false, attribution: "NASA/SDO" },
  ],
  facts: [
    { label: "Diameter", value: "1.39 million km" },
    { label: "Surface", value: "about 5,500 C" },
    { label: "Light travel to Earth", value: "8 min 20 s" },
  ],
  links: [...GLOBE_LINKS.sun],
  lunarPhase: null, subsolar: null, earthLive: null,
  spaceWeather: {
    generatedAt: MOCK_AT, freshness: "mock",
    kp: { value: 2.0, timeTag: "2026-03-20T03:00:00" },
    f107Flux: { value: 120, timeTag: "2026-03-20T20:00:00", ninetyDayMean: 130 },
    latestFlare: { currentClass: "B3.1", maxClass: "C1.2", beginTime: "2026-03-19T22:10:00Z", maxTime: "2026-03-19T22:25:00Z", endTime: "2026-03-19T22:40:00Z" },
    feeds: [],
  },
};

export const MOCK_GLOBE_MARS: CentralGlobeResponse = {
  contractVersion: DECK6_SC_CONTRACT_VERSION, mode: "mock", generatedAt: MOCK_AT, body: "mars", title: "Mars",
  layers: [{ id: "mars-color", label: "Mars color", localTexturePath: "/deck6/globes/mars-color.jpg", liveImageRoute: null, enabledByDefault: true, attribution: "NASA / USGS" }],
  facts: [
    { label: "Diameter", value: "6,779 km" },
    { label: "Day length", value: "24 h 37 min" },
    { label: "Moons", value: "2 (Phobos, Deimos)" },
  ],
  links: [...GLOBE_LINKS.mars],
  lunarPhase: null, subsolar: null, earthLive: null, spaceWeather: null,
};

export const MOCK_GLOBE_MOON: CentralGlobeResponse = {
  contractVersion: DECK6_SC_CONTRACT_VERSION, mode: "mock", generatedAt: MOCK_AT, body: "moon", title: "Moon",
  layers: [{ id: "moon-lro", label: "LRO mosaic", localTexturePath: "/deck6/globes/moon-lro.jpg", liveImageRoute: null, enabledByDefault: true, attribution: "NASA/LRO" }],
  facts: [
    { label: "Diameter", value: "3,475 km" },
    { label: "Distance", value: "about 384,400 km" },
    { label: "Synodic month", value: "29.53 days" },
  ],
  links: [...GLOBE_LINKS.moon],
  lunarPhase: { computedAt: MOCK_AT, ageDays: 1.517, phaseFraction: 0.0514, illuminatedFraction: 0.0258, phaseName: "new", method: "synodic-mean-utc" },
  subsolar: null, earthLive: null, spaceWeather: null,
};

export const MOCK_GLOBES: Readonly<Record<CentralGlobeBodyId, CentralGlobeResponse>> = {
  earth: MOCK_GLOBE_EARTH,
  sun: MOCK_GLOBE_SUN,
  mars: MOCK_GLOBE_MARS,
  moon: MOCK_GLOBE_MOON,
};
