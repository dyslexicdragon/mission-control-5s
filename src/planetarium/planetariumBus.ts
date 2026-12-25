/**
 * Bridge between the Deck 6 planetarium DOM controls (zoom, labels, focus, picking,
 * Full 3D Celestial Sphere mode, and 4-Way Central Globe) and the SharedRoomEngine scene.
 * Module-level singleton, client-only.
 */
import type { CentralGlobeResponse, SunImageChannel } from "@/contracts/deck6StellarCartography";
import type { DataMode } from "@/contracts/loop1";

export const PLANETARIUM_FOV_DEFAULT = 58;
export const PLANETARIUM_FOV_MIN = 22;
export const PLANETARIUM_FOV_MAX = 78;

export interface ProjectedStar {
  id: string;
  name: string | null;
  magnitude: number;
  x: number;
  y: number;
  visible: boolean;
}

export interface CentralGlobeEngineSpec {
  data: CentralGlobeResponse;
  sunChannel: SunImageChannel;
  mode: DataMode;
  transitionMs: number;
  reducedMotion: boolean;
}

export interface PlanetariumEnginePort {
  setFov: (fovDeg: number) => void;
  getFov: () => number;
  setLabels: (visible: boolean) => void;
  setSphereMode?: (active: boolean) => void;
  setGlobeSpec?: (spec: CentralGlobeEngineSpec) => void;
  focusStar: (starId: string) => boolean;
  highlight: (starId: string | null) => void;
  projectStars: () => ProjectedStar[];
  pickStar: (clientX: number, clientY: number, radiusPx: number) => string | null;
}

export type PlanetariumEvent =
  | { type: "select"; starId: string }
  | { type: "hover"; starId: string | null; x: number; y: number }
  | { type: "fov"; fovDeg: number }
  | { type: "labels"; visible: boolean }
  | { type: "sphereMode"; active: boolean }
  | { type: "globeTap" };

type Listener = (e: PlanetariumEvent) => void;

let port: PlanetariumEnginePort | null = null;
const listeners = new Set<Listener>();
let fov = PLANETARIUM_FOV_DEFAULT;
let labelsVisible = true;
let sphereModeActive = false;
let lastGlobeSpec: CentralGlobeEngineSpec | null = null;
/** True while the pointer hovers over or grabs the Deck 6 central globe (room orbit pauses). */
let globeInteractionLocked = false;

export const planetariumBus = {
  register(p: PlanetariumEnginePort | null) {
    port = p;
    if (port) {
      port.setFov(fov);
      port.setLabels(labelsVisible);
      port.setSphereMode?.(sphereModeActive);
      if (lastGlobeSpec) {
        port.setGlobeSpec?.(lastGlobeSpec);
      }
    }
  },
  get ready() {
    return port !== null;
  },
  getFov() {
    return fov;
  },
  zoomFactor() {
    return PLANETARIUM_FOV_DEFAULT / fov;
  },
  setFov(next: number) {
    fov = Math.max(PLANETARIUM_FOV_MIN, Math.min(PLANETARIUM_FOV_MAX, next));
    port?.setFov(fov);
    emit({ type: "fov", fovDeg: fov });
  },
  zoomIn() {
    this.setFov(fov / 1.18);
  },
  zoomOut() {
    this.setFov(fov * 1.18);
  },
  resetZoom() {
    this.setFov(PLANETARIUM_FOV_DEFAULT);
  },
  getLabels() {
    return labelsVisible;
  },
  setLabels(v: boolean) {
    labelsVisible = v;
    port?.setLabels(v);
    emit({ type: "labels", visible: v });
  },
  getSphereMode() {
    return sphereModeActive;
  },
  setSphereMode(active: boolean) {
    if (sphereModeActive === active) {
      port?.setSphereMode?.(active);
      return;
    }
    sphereModeActive = active;
    port?.setSphereMode?.(active);
    emit({ type: "sphereMode", active });
  },
  setGlobeInteractionLocked(locked: boolean) {
    globeInteractionLocked = locked;
  },
  isGlobeInteractionLocked() {
    return globeInteractionLocked;
  },
  setGlobeSpec(spec: CentralGlobeEngineSpec) {
    lastGlobeSpec = spec;
    port?.setGlobeSpec?.(spec);
  },
  focusStar(starId: string) {
    return port?.focusStar(starId) ?? false;
  },
  highlight(starId: string | null) {
    port?.highlight(starId);
  },
  projectStars(): ProjectedStar[] {
    return port?.projectStars() ?? [];
  },
  subscribe(l: Listener) {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
  emit,
};

function emit(e: PlanetariumEvent) {
  for (const l of listeners) l(e);
}
