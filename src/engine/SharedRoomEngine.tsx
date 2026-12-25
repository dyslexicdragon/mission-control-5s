"use client";

import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import * as THREE from "three";
import type {
  ModuleId,
  RoomPanel,
  SharedRoomEngineHandle,
} from "@/contracts/loop1";
import {
  LOOP1_PITCH_LIMITS,
  type BridgeCrewMember,
  type CrewLook,
  type SharedRoomEngineLoop2Props,
} from "@/contracts/loop2";
import { ROOM_PRESETS, MODULE_LABELS, type PresetPalette } from "./roomPresets";
import type { PlanetariumDomeLoop3Config } from "@/contracts/loop3";
import {
  buildCrewLayer,
  disposeCrewLayer,
  triggerCrewEmote,
  updateCrewLayer,
  type CrewLayerRuntime,
} from "./crew3d";
import {
  buildPlanetariumLayer,
  buildCelestialSphereLayer,
  disposePlanetariumLayer,
  updatePlanetariumLayer,
  setPlanetariumHighlight,
  setPlanetariumLabelsVisible,
  type PlanetariumLayerRuntime,
} from "@/planetarium/planetarium3d";
import {
  buildCentralGlobeRuntime,
  applyCentralGlobeData,
  updateCentralGlobe,
  disposeCentralGlobe,
  beginCentralGlobeDrag,
  dragCentralGlobe,
  endCentralGlobeDrag,
  triggerCentralGlobeEasterEgg,
  type CentralGlobeRuntime,
} from "@/planetarium/CentralGlobe";
import {
  planetariumBus,
  PLANETARIUM_FOV_DEFAULT,
  type CentralGlobeEngineSpec,
  type ProjectedStar,
} from "@/planetarium/planetariumBus";
import {
  buildDiscoLayer,
  setDiscoActive,
  updateDiscoLayer,
  type DiscoLayerRuntime,
} from "./disco3d";
import {
  buildStarfleetBulkheadLayer,
  buildStarfleetDetailColumn,
  disposeStarfleetBulkheadLayer,
  type StarfleetBulkheadRuntime,
} from "./starfleetBulkhead3d";
import {
  buildWarpCoreLayer,
  disposeWarpCoreLayer,
  updateWarpCoreLayer,
  type WarpCoreLayerRuntime,
} from "./warpCore3d";
import {
  buildUsageColumnChart,
  type UsageColumnChartRuntime,
} from "./usageColumnChart3d";
import type { UsageGraph3DResponse } from "@/contracts/loop3";
import {
  buildFabLabBasementLayer,
  disposeFabLabBasementLayer,
  FAB_LAB_CENTER_X,
  FAB_LAB_CENTER_Z,
  setFabLabHover,
  setFabLabSelection,
  updateFabLabBasementLayer,
  type FabLabBasementRuntime,
} from "./fabLabBasement3d";
import { fabLabBus, fabLabPlannerBus, type FabLabPlannerCommand } from "./fabLabBus";
import {
  applyHolodeckShowcasePreset,
  createHolodeckShowcaseRuntime,
  disposeHolodeckShowcaseRuntime,
  requestHolodeckShowcasePreset,
  restoreHolodeckRoom,
  updateHolodeckShowcase,
  type HolodeckShowcaseRuntime,
} from "./holodeckShowcase3d";
import { holodeckBus, type HolodeckShowcasePreset } from "@/holodeck/holodeckBus";
import {
  addBin,
  addFurnitureItem,
  addFurniturePreset,
  addRack,
  binAtSlot,
  clearPlannerStorage,
  defaultPlannerState,
  duplicateBin,
  duplicateFurniture,
  duplicateRack,
  loadPlannerState,
  moveBinToSlot,
  moveFurniture,
  moveRack,
  rackSlots,
  removeBin,
  removeFurniture,
  removeRack,
  rotateFurniture,
  rotateRack,
  savePlannerState,
  type PlannerSelection,
  type PlannerState,
} from "./fabLabPlanner";
import {
  buildCrewCoreGlowUp,
  buildEngineRoomVats,
  buildReadyRoomGlowUp,
  buildStellarPedestalGlowUp,
  buildTacticalDefenseGlowUp,
  type AnimatedDiegeticHandle,
  type EngineRoomVatsRuntime,
} from "./deckGlowUp3d";
import {
  buildCentralHoloPedestal,

  buildConsolidatedTagConsole,
  type HoloConsoleUnitHandle,
} from "./holoEmitter3d";
import {
  buildDeckCrewPresence,
  type DeckCrewPresenceRuntime,
} from "./deckCrew3d";
import type { FleetTelemetryResponse } from "@/engineering/useFleetTelemetry";
import { fleetHoloBus, type FleetHoloKey } from "@/engineering/fleetHoloBus";
import {
  HOLODECK_ART_PROGRAMS,
  buildHolodeckComputerArt,
  buildHolodeckProjectHologram,
  buildRelocatedHolodeckArch,
  type HolodeckArchRuntime,
  type HolodeckArtProgramId,
  type HolodeckArtRuntime,
} from "./holodeckArt3d";
import {
  createFabLabPlannerRuntime,
  disposeFabLabPlanner,
  pickFabLabPlanner,
  pickFabLabPlannerOpenSlot,
  selectedObjectWorldTop,
  setFabLabPlannerSelection,
  syncFabLabPlanner,
  updateFabLabPlanner,
  worldToCad,
  type FabLabPlannerRuntime,
} from "./fabLabPlanner3d";
import { getFabLabZone } from "./fabLabData";

export interface HolodeckProjectionSpec {
  id: string;
  title: string;
  tag: string;
  accentHex: string;
}

export interface CoreAvatarSpec {
  botId: string;
  displayName: string;
  roleSummary: string;
  status: string;
  look: CrewLook;
}

export interface SharedRoomEngineLoop3Props extends SharedRoomEngineLoop2Props {
  planetarium?: PlanetariumDomeLoop3Config | null;
  fullSky?: PlanetariumDomeLoop3Config | null;
  constellationLabels?: ReadonlyMap<string, string>;
  onPitchChange?: (pitchRad: number) => void;
  /** Bridge-only Party Mode (Disco). Ignored on Decks 2-8. */
  discoActive?: boolean;
  /** Holodeck-only active prototype projection in center of COMPUTER ARCH. */
  holodeckProjection?: HolodeckProjectionSpec | null;
  /** Crew / Computer Core selected bot avatar for center stage (null = empty stage). */
  coreSelectedAvatar?: CoreAvatarSpec | null;
  /** Normalized Engineering telemetry load 0..1 driving the 3D Warp Core pulse rate. */
  engineeringLoad?: number;
  /** Engineering-only usage-graph payload driving the 3D per-bot usage particle columns. */
  usageGraph?: UsageGraph3DResponse | null;
  /** Engineering-only fleet telemetry driving the Bonus Fuel tank & 3D ceiling-arc holo-emitters. */
  fleetTelemetry?: FleetTelemetryResponse | null;
  /** Decks 2-8 focused module label projected above the room's central holographic emitter pedestal. */
  focusedModuleLabel?: string | null;
  /** Full crew roster used for Privacy-Wall-clean lived-in deck-owner presence on Decks 2-8. */
  deckCrew?: readonly BridgeCrewMember[];
}

export interface SharedRoomEngineLoop3Handle extends SharedRoomEngineHandle {
  setPitch: (pitchRad: number) => void;
  getPitch: () => number;
}

const ROOM_RADIUS = 7.4;
const ROOM_HEIGHT = 5.4;
const WALL_MARGIN = 0.7;
const MAX_CAM_RADIUS = ROOM_RADIUS - WALL_MARGIN;

function makeHolodeckGridTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#08080b";
    ctx.fillRect(0, 0, 512, 512);

    // Crisp bright yellow holodeck grid lines
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 4;
    const step = 64;
    for (let i = 0; i <= 512; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
    // Subtle inner crosshairs
    ctx.strokeStyle = "rgba(254, 240, 138, 0.25)";
    ctx.lineWidth = 1.5;
    for (let i = step / 2; i < 512; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const CORE_BADGE_TEX_SIZE = 1024;

/**
 * Crew Deck center badge. The NetDiver anime cel mascot pack (public-mascot-cel-*)
 * stays exclusive to NetDiver, so those URLs are never drawn on the Crew Deck.
 */
function isNetDiverAnimeArtwork(look: CrewLook): boolean {
  if (look.kind !== "mascot") return false;
  const hay = (look.mascot + " " + look.pngUrl + " " + look.svgUrl).toLowerCase();
  return hay.includes("mascot-cel-") || /(^|[^a-z])cel-\d/.test(hay) || hay.includes("anime");
}

type CrewLookWithProfile = CrewLook & { profileAvatarUrl?: string };

function liveCoreAvatarUrl(look: CrewLook): string | null {
  const profileUrl = ((look as CrewLookWithProfile).profileAvatarUrl ?? "").trim();
  if (profileUrl) return profileUrl;
  if (look.kind !== "mascot") return null;
  const url = (look.pngUrl || look.svgUrl || "").trim();
  if (!url || isNetDiverAnimeArtwork(look)) return null;
  return url;
}

function sharpenCoreTexture(tex: THREE.Texture): THREE.CanvasTexture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 16;
  tex.needsUpdate = true;
  return tex as THREE.CanvasTexture;
}

/**
 * Crisp high-DPI circular crew badge: status-colored halo ring, and either the
 * Privacy-Wall neutral crew emblem (silver bust in a delta chevron) or the bot's
 * own live avatar image drawn inside the ring.
 */
function makeCoreAvatarBadgeTexture(
  hue: number,
  status: string,
  slot: number,
  avatarImg: (CanvasImageSource & { width: number; height: number }) | null
): THREE.CanvasTexture {
  const size = CORE_BADGE_TEX_SIZE;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    const m = size / 2;
    const statusColor =
      status === "green" ? "#34d399" : status === "amber" ? "#fbbf24" : status === "cyan" ? "#38bdf8" : "#94a3b8";

    const halo = ctx.createRadialGradient(m, m, size * 0.3, m, m, m);
    halo.addColorStop(0, statusColor + "00");
    halo.addColorStop(0.72, statusColor + "55");
    halo.addColorStop(0.86, statusColor + "22");
    halo.addColorStop(1, statusColor + "00");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, size, size);

    const discR = size * 0.37;
    ctx.beginPath();
    ctx.arc(m, m, discR, 0, Math.PI * 2);
    const disc = ctx.createRadialGradient(m, m - discR * 0.3, 20, m, m, discR);
    disc.addColorStop(0, "#1b2740");
    disc.addColorStop(1, "#070c18");
    ctx.fillStyle = disc;
    ctx.fill();

    if (avatarImg && avatarImg.width && avatarImg.height) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(m, m, discR - 22, 0, Math.PI * 2);
      ctx.clip();
      const inner = (discR - 22) * 2 * 0.94;
      const k = Math.min(inner / avatarImg.width, inner / avatarImg.height);
      const dw = avatarImg.width * k;
      const dh = avatarImg.height * k;
      ctx.drawImage(avatarImg, m - dw / 2, m - dh / 2, dw, dh);
      ctx.restore();
    } else {
      const u = size / 512;
      ctx.save();
      ctx.translate(m, m);
      ctx.scale(u * 0.86, u * 0.86);
      ctx.translate(-256, -256);
      ctx.beginPath();
      ctx.moveTo(256, 92);
      ctx.quadraticCurveTo(296, 250, 406, 372);
      ctx.quadraticCurveTo(326, 330, 256, 336);
      ctx.quadraticCurveTo(186, 330, 106, 372);
      ctx.quadraticCurveTo(216, 250, 256, 92);
      ctx.closePath();
      const delta = ctx.createLinearGradient(256, 92, 256, 372);
      delta.addColorStop(0, "#ffe7a3");
      delta.addColorStop(1, "#d9a441");
      ctx.fillStyle = delta;
      ctx.fill();

      const silver = ctx.createLinearGradient(256, 140, 256, 410);
      silver.addColorStop(0, "#ffffff");
      silver.addColorStop(1, "#b9c6d8");
      ctx.fillStyle = silver;
      ctx.beginPath();
      ctx.arc(256, 214, 62, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(138, 404);
      ctx.quadraticCurveTo(144, 300, 256, 296);
      ctx.quadraticCurveTo(368, 300, 374, 404);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "hsl(" + hue + ", 72%, 52%)";
      ctx.fillRect(186, 330, 140, 16);
      ctx.fillStyle = "#0b1220";
      ctx.font = "700 54px system-ui, -apple-system, Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (slot > 0) ctx.fillText(String(slot).padStart(2, "0"), 256, 382);
      ctx.restore();
    }

    ctx.lineWidth = 22;
    ctx.strokeStyle = "hsl(" + hue + ", 70%, 72%)";
    ctx.beginPath();
    ctx.arc(m, m, discR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 8;
    ctx.strokeStyle = statusColor;
    ctx.beginPath();
    ctx.arc(m, m, discR + 30, 0, Math.PI * 2);
    ctx.stroke();
  }
  return sharpenCoreTexture(new THREE.CanvasTexture(c));
}

function disposeObject3D(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
      child.geometry.dispose();
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        if ("map" in m && m.map instanceof THREE.Texture) {
          m.map.dispose();
        }
        m.dispose();
      }
    }
  });
}

function buildCenterpiece(preset: PresetPalette): {
  group: THREE.Group;
  animated: THREE.Object3D[];
} {
  const group = new THREE.Group();
  const animated: THREE.Object3D[] = [];

  const accentMat = new THREE.MeshStandardMaterial({
    color: preset.accentHex,
    emissive: preset.accentHex,
    emissiveIntensity: 0.7,
    roughness: 0.3,
    metalness: 0.6,
  });
  const hullMat = new THREE.MeshStandardMaterial({
    color: preset.ribHex,
    roughness: 0.55,
    metalness: 0.65,
  });

  switch (preset.centerpiece) {
    case "command-pedestal": {
      const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.9, 0.22, 32), hullMat);
      dais.position.set(0, 0.11, 0.2);
      dais.name = "bridge-command-dais";
      group.add(dais);

      const trim = new THREE.Mesh(new THREE.TorusGeometry(1.72, 0.04, 12, 48), accentMat);
      trim.name = "bridge-command-dais";
      trim.rotation.x = Math.PI / 2;
      trim.position.set(0, 0.23, 0.2);
      group.add(trim);

      // Command chair facing forward (-Z) toward the 90° curved main viewscreen (overhead rotating ring removed)
      const chairBase = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.52, 16), hullMat);
      chairBase.name = "bridge-command-chair";
      chairBase.position.set(0, 0.48, 0.42);
      group.add(chairBase);

      const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.42, 0.16), hullMat);
      chairBack.name = "bridge-command-chair";
      chairBack.position.set(0, 0.76, 0.72);
      group.add(chairBack);
      break;
    }

    case "conference-table": {
      // Center/mid-room structural columns removed; replaced by central volumetric emitter pedestal in buildReadyRoomGlowUp()
      break;
    }

    case "warp-core": {
      // Rendered by dedicated high-resolution WarpCoreLayerRuntime (src/engine/warpCore3d.ts)
      // 4 detailed Starfleet Engineering Amber/Copper structural columns framing the outer bay (walkway wide open)
      const engColOffsets: [number, number][] = [
        [-3.65, -3.15],
        [3.65, -3.15],
        [-3.65, 2.55],
        [3.65, 2.55],
      ];
      for (const [cx, cz] of engColOffsets) {
        const col = buildStarfleetDetailColumn({
          height: ROOM_HEIGHT,
          radius: 0.3,
          hullHex: 0x352b24,
          ribHex: 0x8a5630,
          accentHex: 0xf59e0b,
          secondaryHex: 0xd97706,
        });
        col.position.set(cx, 0, cz);
        group.add(col);
      }
      break;
    }

    case "computer-core": {
      break;
    }

    case "tactical-ring": {
      // Center/mid-room structural columns removed; replaced by central volumetric emitter pedestal in buildTacticalDefenseGlowUp()
      break;
    }

    case "sensor-dome": {
      break;
    }

    case "hangar-gantry": {
      // Rendered by dedicated interactive 3D Apartment/Basement hologram (src/engine/fabLabBasement3d.ts)
      break;
    }

    case "holodeck-arch": {
      break;
    }
  }

  return { group, animated };
}

function draw2DFallback(
  canvas: HTMLCanvasElement,
  preset: PresetPalette,
  deckLabel: string
): void {
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(300, Math.floor(rect.width || 390));
  const h = Math.max(300, Math.floor(rect.height || 640));
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.fillStyle = preset.cssBg;
  ctx.fillRect(0, 0, w, h);

  const cx = w / 2;
  const cy = h * 0.46;

  if (preset.holodeckGrid) {
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 1.5;
    for (let x = 0; x <= w; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(cx + (x - cx) * 0.35, cy);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.lineTo(cx + (x - cx) * 0.35, cy);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  } else {
    // Curved hull radial perspective lines
    const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(w, h) * 0.7);
    grad.addColorStop(0, preset.cssAccent + "44");
    grad.addColorStop(1, preset.cssBg);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = preset.cssAccent + "66";
    ctx.lineWidth = 2;
    for (let r = 45; r < Math.max(w, h); r += 65) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  ctx.fillStyle = "#f8fafc";
  ctx.font = "600 14px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(deckLabel + " — 2D Architectural Fallback", cx, h - 110);
}

export const SharedRoomEngine = forwardRef<SharedRoomEngineLoop3Handle, SharedRoomEngineLoop3Props>(
  function SharedRoomEngine(
    {
      deck,
      preset,
      panels,
      onPanelActivate,
      reducedMotion,
      onReady,
      onWebGlUnavailable,
      crewLayer,
      pitchLimits,
      onCrewLayerReady,
      planetarium,
      fullSky,
      constellationLabels,
      onPitchChange,
      discoActive = false,
      holodeckProjection = null,
      coreSelectedAvatar = null,
      engineeringLoad = 0.3,
      usageGraph = null,
      fleetTelemetry = null,
      focusedModuleLabel = null,
      deckCrew,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [webglUnavailable, setWebglUnavailable] = useState(false);

    // Keep latest callbacks in refs so we never recreate the single WebGL engine
    const onPanelActivateRef = useRef(onPanelActivate);
    onPanelActivateRef.current = onPanelActivate;
    const onReadyRef = useRef(onReady);
    onReadyRef.current = onReady;
    const onWebGlUnavailableRef = useRef(onWebGlUnavailable);
    onWebGlUnavailableRef.current = onWebGlUnavailable;
    const reducedMotionRef = useRef(reducedMotion);
    reducedMotionRef.current = reducedMotion;
    const crewLayerRef = useRef(crewLayer);
    crewLayerRef.current = crewLayer;
    const effectivePitchLimits = pitchLimits ?? LOOP1_PITCH_LIMITS;
    const pitchLimitsRef = useRef(effectivePitchLimits);
    pitchLimitsRef.current = effectivePitchLimits;
    const deckIdRef = useRef(deck.id);
    deckIdRef.current = deck.id;
    const focusedModuleLabelRef = useRef<string | null>(focusedModuleLabel);
    focusedModuleLabelRef.current = focusedModuleLabel;
    const onPitchChangeRef = useRef(onPitchChange);
    onPitchChangeRef.current = onPitchChange;
    const onCrewLayerReadyRef = useRef(onCrewLayerReady);
    onCrewLayerReadyRef.current = onCrewLayerReady;
    const discoActiveRef = useRef(discoActive);
    discoActiveRef.current = discoActive;
    const engineeringLoadRef = useRef(engineeringLoad);
    const usageGraphRef = useRef<UsageGraph3DResponse | null>(usageGraph);
    usageGraphRef.current = usageGraph;
    const fleetTelemetryRef = useRef<FleetTelemetryResponse | null>(fleetTelemetry);
    fleetTelemetryRef.current = fleetTelemetry;
    engineeringLoadRef.current = engineeringLoad;
    const activeCrewCount = deck.id === "bridge" && crewLayer ? Math.min(12, crewLayer.crew.length) : 0;

    // Persistent engine state refs
    const engineRef = useRef<{
      renderer: THREE.WebGLRenderer;
      scene: THREE.Scene;
      camera: THREE.PerspectiveCamera;
      ambient: THREE.AmbientLight;
      keyLight: THREE.PointLight;
      rimLight: THREE.PointLight;
      wallMat: THREE.MeshStandardMaterial;
      floorMat: THREE.MeshStandardMaterial;
      ceilingMat: THREE.MeshStandardMaterial;
      ceilingMesh: THREE.Mesh;
      ribMat: THREE.MeshStandardMaterial;
      holoGridTex: THREE.CanvasTexture;
      holoFloorTex: THREE.CanvasTexture;
      roomShellGroup: THREE.Group;
      legacyRibGroup: THREE.Group;
      bulkheadGroup: THREE.Group;
      bulkheadRuntime: StarfleetBulkheadRuntime | null;
      dynamicGroup: THREE.Group;
      stageGroup: THREE.Group;
      stageBob: THREE.Object3D[];
      elapsedNow: number;
      coreEmoteAt: number;
      panelGroup: THREE.Group;
      crewGroup: THREE.Group;
      planetariumGroup: THREE.Group;
      celestialSphereGroup: THREE.Group;
      centralGlobeGroup: THREE.Group;
      crewRuntime: CrewLayerRuntime | null;
      planetariumRuntime: PlanetariumLayerRuntime | null;
      celestialSphereRuntime: PlanetariumLayerRuntime | null;
      centralGlobeRuntime: CentralGlobeRuntime | null;
      pendingGlobeSpec: CentralGlobeEngineSpec | null;
      sphereMode: boolean;
      discoGroup: THREE.Group;
      discoRuntime: DiscoLayerRuntime | null;
      warpCoreRuntime: WarpCoreLayerRuntime | null;
      usageChartRuntime: UsageColumnChartRuntime | null;
      fabLabRuntime: FabLabBasementRuntime | null;
      fabPlannerRuntime: FabLabPlannerRuntime | null;
      fabPlannerState: PlannerState;
      fabPlannerSel: PlannerSelection | null;
      fabPlannerMovingBin: string | null;
      fabPlannerMenuOpen: boolean;
      fabPlannerMoveMode: boolean;
      fabPlannerAnchor: { x: number; y: number } | null;
      fabPlannerMsg: string;
      holodeckRuntime: HolodeckShowcaseRuntime | null;
      diegeticHandle: AnimatedDiegeticHandle | null;
      engineVatsRuntime: EngineRoomVatsRuntime | null;
      holoArchRuntime: HolodeckArchRuntime | null;
      holoArtRuntime: HolodeckArtRuntime | null;
      holoArtProgram: HolodeckArtProgramId;
      holoConsoles: HoloConsoleUnitHandle[];
      deckCrewRuntime: DeckCrewPresenceRuntime | null;
      panelMeshes: THREE.Object3D[];
      animated: THREE.Object3D[];
      camYaw: number;
      camPitch: number;
      camDist: number;
      targetYaw: number;
      targetPitch: number;
      targetDist: number;
      fabPanX: number;
      fabPanY: number;
      fabPanZ: number;
      fabTargetPanX: number;
      fabTargetPanY: number;
      fabTargetPanZ: number;
      rafId: number;
      disposed: boolean;
    } | null>(null);

    useImperativeHandle(
      ref,
      () => ({
        jumpTo() {
          const eng = engineRef.current;
          if (!eng) return;
          eng.targetYaw = 0;
          eng.targetPitch = pitchLimitsRef.current.defaultPitchRad;
          eng.targetDist = deckIdRef.current === "bridge" ? 5.35 : 4.6;
        },
        setPitch(pitchRad: number) {
          const eng = engineRef.current;
          if (!eng) return;
          const limits = pitchLimitsRef.current;
          const clamped = Math.max(limits.minPitchRad, Math.min(limits.maxPitchRad, pitchRad));
          eng.targetPitch = clamped;
          if (reducedMotionRef.current) {
            eng.camPitch = clamped;
          }
          onPitchChangeRef.current?.(clamped);
        },
        getPitch() {
          return engineRef.current?.camPitch ?? pitchLimitsRef.current.defaultPitchRad;
        },
        dispose() {
          const eng = engineRef.current;
          if (!eng || eng.disposed) return;
          eng.disposed = true;
          cancelAnimationFrame(eng.rafId);
          disposeObject3D(eng.scene);
          eng.holoGridTex.dispose();
          eng.holoFloorTex.dispose();
          eng.renderer.dispose();
          engineRef.current = null;
        },
      }),
      []
    );

    // 1. Mount ONE persistent Three.js WebGL scene
    useEffect(() => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          canvas,
          antialias: true,
          alpha: false,
          powerPreference: "high-performance",
        });
      } catch {
        setWebglUnavailable(true);
        onWebGlUnavailableRef.current?.();
        return;
      }

      canvas.setAttribute("data-engine", "shared-room");
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      const width = container.clientWidth || window.innerWidth || 390;
      const height = container.clientHeight || window.innerHeight || 844;
      renderer.setSize(width, height, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(58, width / Math.max(1, height), 0.1, 40);

      const ambient = new THREE.AmbientLight(0xffffff, 0.8);
      const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e1b18, 0.55);
      const keyLight = new THREE.PointLight(0xffd28a, 1.5, 22);
      keyLight.position.set(0, 4.4, -1.2);
      const rimLight = new THREE.PointLight(0x38bdf8, 1.1, 22);
      rimLight.position.set(0, 2.8, 3.6);
      scene.add(ambient, hemiLight, keyLight, rimLight);

      const holoGridTex = makeHolodeckGridTexture();
      holoGridTex.repeat.set(10, 3);
      const holoFloorTex = makeHolodeckGridTexture();
      holoFloorTex.repeat.set(6, 6);

      // Shared curved starship hull room geometry (grouped so Full 3D Celestial Sphere mode hides it cleanly)
      const roomShellGroup = new THREE.Group();
      roomShellGroup.name = "shared-room-shell";
      scene.add(roomShellGroup);

      const wallMat = new THREE.MeshStandardMaterial({
        color: 0x162238,
        roughness: 0.72,
        metalness: 0.28,
        side: THREE.BackSide,
      });
      const wallMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(ROOM_RADIUS, ROOM_RADIUS, ROOM_HEIGHT, 32, 1, true),
        wallMat
      );
      wallMesh.position.y = ROOM_HEIGHT / 2;
      roomShellGroup.add(wallMesh);

      const floorMat = new THREE.MeshStandardMaterial({
        color: 0x0c1424,
        roughness: 0.62,
        metalness: 0.35,
      });
      const floorMesh = new THREE.Mesh(new THREE.CircleGeometry(ROOM_RADIUS, 36), floorMat);
      floorMesh.rotation.x = -Math.PI / 2;
      roomShellGroup.add(floorMesh);

      const ceilingMat = new THREE.MeshStandardMaterial({
        color: 0x0c1424,
        roughness: 0.75,
        metalness: 0.25,
      });
      const ceilingMesh = new THREE.Mesh(new THREE.CircleGeometry(ROOM_RADIUS, 36), ceilingMat);
      ceilingMesh.rotation.x = Math.PI / 2;
      ceilingMesh.position.y = ROOM_HEIGHT;
      roomShellGroup.add(ceilingMesh);

      // Legacy structural hull ribs (kept for Holodeck-grid exempt bays; replaced by Starfleet bulkheads elsewhere)
      const legacyRibGroup = new THREE.Group();
      legacyRibGroup.name = "legacy-hull-ribs";
      roomShellGroup.add(legacyRibGroup);
      const ribMat = new THREE.MeshStandardMaterial({
        color: 0x2a3b5c,
        roughness: 0.5,
        metalness: 0.6,
      });
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.24, ROOM_HEIGHT, 0.28), ribMat);
        rib.position.set(
          Math.sin(angle) * (ROOM_RADIUS - 0.14),
          ROOM_HEIGHT / 2,
          Math.cos(angle) * (ROOM_RADIUS - 0.14)
        );
        rib.rotation.y = angle;
        legacyRibGroup.add(rib);
      }

      // Reusable Starfleet starship interior bulkhead layer (exempt on Holodeck & Deck 7 Fab Lab)
      const bulkheadGroup = new THREE.Group();
      bulkheadGroup.name = "starfleet-bulkhead-group";
      roomShellGroup.add(bulkheadGroup);

      const dynamicGroup = new THREE.Group();
      const stageGroup = new THREE.Group();
      const panelGroup = new THREE.Group();
      const crewGroup = new THREE.Group();
      const planetariumGroup = new THREE.Group();
      const celestialSphereGroup = new THREE.Group();
      celestialSphereGroup.visible = false;
      const centralGlobeGroup = new THREE.Group();
      const discoGroup = new THREE.Group();
      scene.add(
        dynamicGroup,
        stageGroup,
        panelGroup,
        crewGroup,
        planetariumGroup,
        celestialSphereGroup,
        centralGlobeGroup,
        discoGroup
      );

      const state = {
        renderer,
        scene,
        camera,
        ambient,
        keyLight,
        rimLight,
        wallMat,
        floorMat,
        ceilingMat,
        ceilingMesh,
        ribMat,
        holoGridTex,
        holoFloorTex,
        roomShellGroup,
        legacyRibGroup,
        bulkheadGroup,
        bulkheadRuntime: null as StarfleetBulkheadRuntime | null,
        dynamicGroup,
        stageGroup,
        stageBob: [] as THREE.Object3D[],
        elapsedNow: 0,
        coreEmoteAt: -10,
        panelGroup,
        crewGroup,
        planetariumGroup,
        celestialSphereGroup,
        centralGlobeGroup,
        crewRuntime: null as CrewLayerRuntime | null,
        planetariumRuntime: null as PlanetariumLayerRuntime | null,
        celestialSphereRuntime: null as PlanetariumLayerRuntime | null,
        centralGlobeRuntime: null as CentralGlobeRuntime | null,
        pendingGlobeSpec: null as CentralGlobeEngineSpec | null,
        sphereMode: false,
        discoGroup,
        discoRuntime: null as DiscoLayerRuntime | null,
        warpCoreRuntime: null as WarpCoreLayerRuntime | null,
        usageChartRuntime: null as UsageColumnChartRuntime | null,
        fabLabRuntime: null as FabLabBasementRuntime | null,
        fabPlannerRuntime: null as FabLabPlannerRuntime | null,
        fabPlannerState: defaultPlannerState(),
        fabPlannerSel: null as PlannerSelection | null,
        fabPlannerMovingBin: null as string | null,
        fabPlannerMenuOpen: false,
        fabPlannerMoveMode: false,
        fabPlannerAnchor: null as { x: number; y: number } | null,
        fabPlannerMsg: "Drag to orbit · double-click any item to edit",
        holodeckRuntime: null as HolodeckShowcaseRuntime | null,
        diegeticHandle: null as AnimatedDiegeticHandle | null,
        engineVatsRuntime: null as EngineRoomVatsRuntime | null,
        holoArchRuntime: null as HolodeckArchRuntime | null,
        holoArtRuntime: null as HolodeckArtRuntime | null,
        holoArtProgram: "attractor" as HolodeckArtProgramId,
        holoConsoles: [] as HoloConsoleUnitHandle[],
        deckCrewRuntime: null as DeckCrewPresenceRuntime | null,
        panelMeshes: [] as THREE.Object3D[],
        animated: [] as THREE.Object3D[],
        camYaw: 0,
        camPitch: 0.14,
        camDist: 4.6,
        targetYaw: 0,
        targetPitch: 0.14,
        targetDist: 4.6,
        fabPanX: 0,
        fabPanY: 0,
        fabPanZ: 0,
        fabTargetPanX: 0,
        fabTargetPanY: 0,
        fabTargetPanZ: 0,
        rafId: 0,
        disposed: false,
      };
      engineRef.current = state;

      // Pointer drag orbit + raycast panel click
      let dragging = false;
      let moved = false;
      let startX = 0;
      let startY = 0;
      let lastX = 0;
      let lastY = 0;
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();

      const activePointers = new Map<number, { x: number; y: number }>();
      let pinching = false;
      let panning = false;
      let pinchStartDist = 0;
      let pinchStartFov = PLANETARIUM_FOV_DEFAULT;
      let pinchStartCamDist = 6.2;
      let pinchLastMidX = 0;
      let pinchLastMidY = 0;
      const activeStarRuntime = () =>
        state.sphereMode ? state.celestialSphereRuntime : state.planetariumRuntime;
      const isDeck6 = () => deckIdRef.current === "env-comms" && Boolean(activeStarRuntime());
      const isDeck7 = () => deckIdRef.current === "specialty-bays" && Boolean(state.fabLabRuntime);
      const pinchDistance = () => {
        const pts = Array.from(activePointers.values());
        return pts.length >= 2 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0;
      };
      const pinchMidpoint = () => {
        const pts = Array.from(activePointers.values());
        return pts.length >= 2
          ? { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 }
          : { x: 0, y: 0 };
      };
      const applyFabLabPan = (dx: number, dy: number) => {
        const scale = Math.max(0.0022, state.camDist * 0.00145);
        const cosY = Math.cos(state.camYaw);
        const sinY = Math.sin(state.camYaw);
        state.fabTargetPanX = Math.max(-2.6, Math.min(2.6, state.fabTargetPanX - (dx * cosY + dy * sinY) * scale));
        state.fabTargetPanZ = Math.max(-2.6, Math.min(2.6, state.fabTargetPanZ - (-dx * sinY + dy * cosY) * scale));
      };

      // Deck 6 central globe grab-to-spin (all 4 bodies) + room camera orbit lock
      let globeDragging = false;
      let globeHover = false;
      let globeMoved = false;
      let globeStartX = 0;
      let globeStartY = 0;
      let globeLastX = 0;
      let globeLastY = 0;
      let globeTapTimer: number | null = null;
      let lastGlobeTapAt = 0;
      const globeActive = () =>
        deckIdRef.current === "env-comms" &&
        !state.sphereMode &&
        Boolean(state.centralGlobeRuntime) &&
        state.centralGlobeGroup.visible;
      const globeHitAt = (clientX: number, clientY: number) => {
        if (!globeActive() || !state.centralGlobeRuntime) return false;
        const rect = canvas.getBoundingClientRect();
        pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        return raycaster.intersectObject(state.centralGlobeRuntime.hitbox, false).length > 0;
      };
      const syncGlobeLock = () => {
        const locked = globeDragging || globeHover;
        planetariumBus.setGlobeInteractionLocked(locked);
        canvas.dataset.globeLock = locked ? "on" : "off";
      };
      const clearGlobeTapTimer = () => {
        if (globeTapTimer !== null) {
          window.clearTimeout(globeTapTimer);
          globeTapTimer = null;
        }
      };
      /** Single tap opens the Globe Info Panel (deferred so a double-tap can become the Easter egg). */
      const handleGlobeTap = (pointerType: string) => {
        const now = performance.now();
        if (globeTapTimer !== null || now - lastGlobeTapAt < 320) {
          clearGlobeTapTimer();
          lastGlobeTapAt = 0;
          if (state.centralGlobeRuntime) triggerCentralGlobeEasterEgg(state.centralGlobeRuntime);
          canvas.dataset.globeEgg = String(Number(canvas.dataset.globeEgg ?? "0") + 1);
          return;
        }
        lastGlobeTapAt = now;
        clearGlobeTapTimer();
        globeTapTimer = window.setTimeout(() => {
          globeTapTimer = null;
          planetariumBus.emit({ type: "globeTap" });
        }, pointerType === "mouse" ? 260 : 300);
      };

      // Deck 7 interactive racks & bins planner: selection, rack drag, bin relocation
      type PlannerGesture = {
        pointerId: number;
        kind: "rack" | "bin" | "slot" | "furniture" | "other";
        id: string;
        startX: number;
        startY: number;
        moved: boolean;
        dragging: boolean;
        grabDX: number;
        grabDZ: number;
        /** Bin drag that moves its rack instead (only when no shelf slot anywhere is open). */
        rackFromBin: string | null;
      };
      let plannerGesture: PlannerGesture | null = null;
      const plannerFloorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const plannerFloorHit = new THREE.Vector3();

      const computePlannerAnchor = (): { x: number; y: number } | null => {
        if (!state.fabPlannerRuntime || !state.fabPlannerSel) return null;
        const top = selectedObjectWorldTop(state.fabPlannerRuntime, state.fabPlannerSel);
        if (!top) return null;
        const rect = canvas.getBoundingClientRect();
        top.project(camera);
        if (top.z > 1) return null;
        return {
          x: Math.round(rect.left + ((top.x + 1) / 2) * rect.width),
          y: Math.round(rect.top + ((1 - top.y) / 2) * rect.height),
        };
      };
      const publishPlanner = () => {
        state.fabPlannerAnchor = state.fabPlannerMenuOpen && state.fabPlannerSel ? computePlannerAnchor() : null;
        fabLabPlannerBus.publish({
          state: state.fabPlannerState,
          selection: state.fabPlannerSel,
          movingBin: state.fabPlannerMovingBin,
          menuOpen: state.fabPlannerMenuOpen,
          moveMode: state.fabPlannerMoveMode,
          anchorScreen: state.fabPlannerAnchor,
          message: state.fabPlannerMsg,
          undoCount: plannerUndoStack.length,
        });
        if (state.fabPlannerRuntime) {
          setFabLabPlannerSelection(
            state.fabPlannerRuntime,
            state.fabPlannerSel,
            state.fabPlannerMovingBin,
            state.fabPlannerMoveMode
          );
        }
        canvas.dataset.fabMoveMode = state.fabPlannerMoveMode ? "on" : "off";
        canvas.dataset.fabPlanner = JSON.stringify({
          racks: state.fabPlannerState.racks.map((r) => ({ id: r.id, cx: Math.round(r.cx), cz: Math.round(r.cz), rot: r.rot })),
          furniture: (state.fabPlannerState.furniture ?? []).map((f) => ({
            id: f.id,
            label: f.label,
            cx: Math.round(f.cx),
            cz: Math.round(f.cz),
            rotDeg: f.rotDeg,
            w: f.widthIn,
            d: f.depthIn,
          })),
          bins: state.fabPlannerState.bins.map((b) => b.code + "@" + (b.slot ?? "floor")),
          selection: state.fabPlannerSel,
          movingBin: state.fabPlannerMovingBin,
          menuOpen: state.fabPlannerMenuOpen,
          moveMode: state.fabPlannerMoveMode,
        });
      };
      // Deck 7 step-by-step undo history (layout snapshots taken right before each edit)
      const plannerUndoStack: PlannerState[] = [];
      let plannerDragSnapshot: PlannerState | null = null;
      const clonePlanner = (st: PlannerState): PlannerState => JSON.parse(JSON.stringify(st)) as PlannerState;
      const pushPlannerUndo = (prev: PlannerState) => {
        plannerUndoStack.push(clonePlanner(prev));
        if (plannerUndoStack.length > 60) plannerUndoStack.shift();
      };
      const commitPlanner = (next: PlannerState) => {
        if (JSON.stringify(next) !== JSON.stringify(state.fabPlannerState)) pushPlannerUndo(state.fabPlannerState);
        state.fabPlannerState = next;
        if (state.fabPlannerRuntime) syncFabLabPlanner(state.fabPlannerRuntime, state.fabPlannerState);
        savePlannerState(state.fabPlannerState);
        publishPlanner();
      };
      const setPlannerLock = (locked: boolean) => {
        fabLabPlannerBus.interactionLocked = locked;
        canvas.dataset.fabOrbitLock = locked ? "on" : "off";
      };
      const setRayFromClient = (clientX: number, clientY: number) => {
        const rect = canvas.getBoundingClientRect();
        pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
      };
      const plannerFloorCadAt = (clientX: number, clientY: number) => {
        const fl = state.fabLabRuntime;
        if (!fl) return null;
        setRayFromClient(clientX, clientY);
        const p = new THREE.Vector3();
        fl.modelRoot.getWorldPosition(p);
        plannerFloorPlane.constant = -p.y;
        const hit = raycaster.ray.intersectPlane(plannerFloorPlane, plannerFloorHit);
        if (!hit) return null;
        return worldToCad(fl.modelRoot, hit);
      };
      const selectPlanner = (sel: PlannerSelection | null, moving: string | null, msg?: string) => {
        state.fabPlannerSel = sel;
        state.fabPlannerMovingBin = moving;
        if (msg) state.fabPlannerMsg = msg;
        publishPlanner();
      };
      const plannerHasOpenSlot = () =>
        state.fabPlannerState.racks.some((r) => rackSlots(r.id).some((slot) => !binAtSlot(state.fabPlannerState, slot)));
      /** Open slot under the pointer, else the nearest open slot within ~70 px on screen. */
      const plannerDropSlotAt = (clientX: number, clientY: number): string | null => {
        const rt = state.fabPlannerRuntime;
        if (!rt) return null;
        setRayFromClient(clientX, clientY);
        const direct = pickFabLabPlannerOpenSlot(rt, raycaster);
        if (direct) return direct;
        const rect = canvas.getBoundingClientRect();
        const v = new THREE.Vector3();
        let best: string | null = null;
        let bestD = 70;
        rt.slots.forEach((sv, slot) => {
          if (binAtSlot(state.fabPlannerState, slot)) return;
          sv.hit.getWorldPosition(v);
          v.project(camera);
          if (v.z > 1) return;
          const sx = rect.left + ((v.x + 1) / 2) * rect.width;
          const sy = rect.top + ((1 - v.y) / 2) * rect.height;
          const d = Math.hypot(sx - clientX, sy - clientY);
          if (d < bestD) {
            bestD = d;
            best = slot;
          }
        });
        return best;
      };
      const placeMovingBin = (slot: string) => {
        if (!state.fabPlannerMovingBin) return;
        const code = state.fabPlannerMovingBin;
        const next = moveBinToSlot(state.fabPlannerState, code, slot);
        state.fabPlannerSel = { kind: "bin", id: code };
        state.fabPlannerMovingBin = null;
        state.fabPlannerMsg = code + " moved to " + slot;
        commitPlanner(next);
      };

      const onPlannerCommand = (cmd: FabLabPlannerCommand) => {
        if (!state.fabPlannerRuntime) return;
        if (cmd.type === "addRack") {
          const res = addRack(state.fabPlannerState);
          state.fabPlannerSel = { kind: "rack", id: res.rack.id };
          state.fabPlannerMovingBin = null;
          state.fabPlannerMenuOpen = true;
          state.fabPlannerMoveMode = false;
          setPlannerLock(false);
          state.fabPlannerMsg = res.rack.id + " added · click Move or Rotate";
          commitPlanner(res.state);
        } else if (cmd.type === "addBin") {
          const prefer = state.fabPlannerSel?.kind === "rack" ? state.fabPlannerSel.id : null;
          const res = addBin(state.fabPlannerState, prefer);
          state.fabPlannerSel = { kind: "bin", id: res.bin.code };
          state.fabPlannerMovingBin = null;
          state.fabPlannerMenuOpen = true;
          state.fabPlannerMoveMode = false;
          setPlannerLock(false);
          state.fabPlannerMsg = res.bin.code + " added" + (res.bin.slot ? " at " + res.bin.slot : " (staged on floor)");
          commitPlanner(res.state);
        } else if (cmd.type === "addFurniturePreset") {
          const res = addFurniturePreset(state.fabPlannerState, cmd.preset);
          state.fabPlannerSel = { kind: "furniture", id: res.item.id };
          state.fabPlannerMovingBin = null;
          state.fabPlannerMenuOpen = true;
          state.fabPlannerMoveMode = false;
          setPlannerLock(false);
          state.fabPlannerMsg = res.item.label + " added · click Move or Rotate";
          commitPlanner(res.state);
        } else if (cmd.type === "addCustomFurniture") {
          const res = addFurnitureItem(state.fabPlannerState, {
            label: cmd.label,
            category: "custom",
            widthIn: cmd.widthIn,
            depthIn: cmd.depthIn,
            heightIn: cmd.heightIn,
            colorHex: cmd.colorHex,
          });
          state.fabPlannerSel = { kind: "furniture", id: res.item.id };
          state.fabPlannerMovingBin = null;
          state.fabPlannerMenuOpen = true;
          state.fabPlannerMoveMode = false;
          setPlannerLock(false);
          state.fabPlannerMsg = res.item.label + " (" + res.item.widthIn + "×" + res.item.depthIn + '") added';
          commitPlanner(res.state);
        } else if (cmd.type === "enterMoveMode") {
          if (!state.fabPlannerSel) return;
          state.fabPlannerMoveMode = true;
          state.fabPlannerMenuOpen = true;
          setPlannerLock(true);
          if (state.fabPlannerSel.kind === "bin") {
            state.fabPlannerMovingBin = state.fabPlannerSel.id;
            state.fabPlannerMsg = state.fabPlannerSel.id + " · drag to a green open slot";
          } else {
            state.fabPlannerMovingBin = null;
            state.fabPlannerMsg = "Drag anywhere to move on the floor · click Done when finished";
          }
          canvas.style.cursor = "grab";
          publishPlanner();
        } else if (cmd.type === "exitMoveMode") {
          state.fabPlannerMoveMode = false;
          state.fabPlannerMovingBin = null;
          plannerGesture = null;
          setPlannerLock(false);
          canvas.style.cursor = "grab";
          state.fabPlannerMsg = "Drag to orbit · double-click any item to edit";
          publishPlanner();
        } else if (cmd.type === "closeMenu") {
          state.fabPlannerMoveMode = false;
          state.fabPlannerMenuOpen = false;
          state.fabPlannerSel = null;
          state.fabPlannerMovingBin = null;
          plannerGesture = null;
          setPlannerLock(false);
          canvas.style.cursor = "grab";
          state.fabPlannerMsg = "Drag to orbit · double-click any item to edit";
          publishPlanner();
        } else if (cmd.type === "rotate") {
          if (state.fabPlannerSel?.kind === "rack") {
            const next = rotateRack(state.fabPlannerState, state.fabPlannerSel.id);
            const r = next.racks.find((x) => x.id === state.fabPlannerSel?.id);
            state.fabPlannerMsg = state.fabPlannerSel.id + " rotated to " + (r?.rot ?? 0) + "°";
            commitPlanner(next);
          } else if (state.fabPlannerSel?.kind === "furniture") {
            const next = rotateFurniture(state.fabPlannerState, state.fabPlannerSel.id);
            const f = next.furniture.find((x) => x.id === state.fabPlannerSel?.id);
            state.fabPlannerMsg = (f?.label ?? state.fabPlannerSel.id) + " rotated to " + (f?.rotDeg ?? 0) + "°";
            commitPlanner(next);
          }
        } else if (cmd.type === "duplicate") {
          if (!state.fabPlannerSel) return;
          state.fabPlannerMoveMode = false;
          state.fabPlannerMovingBin = null;
          setPlannerLock(false);
          if (state.fabPlannerSel.kind === "furniture") {
            const res = duplicateFurniture(state.fabPlannerState, state.fabPlannerSel.id);
            if (!res) return;
            state.fabPlannerSel = { kind: "furniture", id: res.item.id };
            state.fabPlannerMenuOpen = true;
            state.fabPlannerMsg = res.item.label + " duplicated (" + res.item.id + ")";
            commitPlanner(res.state);
          } else if (state.fabPlannerSel.kind === "rack") {
            const res = duplicateRack(state.fabPlannerState, state.fabPlannerSel.id);
            if (!res) return;
            state.fabPlannerSel = { kind: "rack", id: res.rack.id };
            state.fabPlannerMenuOpen = true;
            state.fabPlannerMsg = res.rack.id + " duplicated nearby";
            commitPlanner(res.state);
          } else if (state.fabPlannerSel.kind === "bin") {
            const res = duplicateBin(state.fabPlannerState, state.fabPlannerSel.id);
            if (!res) return;
            state.fabPlannerSel = { kind: "bin", id: res.bin.code };
            state.fabPlannerMenuOpen = true;
            state.fabPlannerMsg = res.bin.code + " duplicated" + (res.bin.slot ? " at " + res.bin.slot : " on floor");
            commitPlanner(res.state);
          }
        } else if (cmd.type === "delete") {
          if (!state.fabPlannerSel) return;
          state.fabPlannerMoveMode = false;
          state.fabPlannerMenuOpen = false;
          setPlannerLock(false);
          if (state.fabPlannerSel.kind === "rack") {
            const id = state.fabPlannerSel.id;
            const next = removeRack(state.fabPlannerState, id);
            state.fabPlannerMsg = id + " removed · its bins moved to open slots";
            state.fabPlannerSel = null;
            state.fabPlannerMovingBin = null;
            commitPlanner(next);
          } else if (state.fabPlannerSel.kind === "furniture") {
            const id = state.fabPlannerSel.id;
            state.fabPlannerSel = null;
            state.fabPlannerMovingBin = null;
            state.fabPlannerMsg = id + " removed";
            commitPlanner(removeFurniture(state.fabPlannerState, id));
          } else {
            const code = state.fabPlannerSel.id;
            state.fabPlannerSel = null;
            state.fabPlannerMovingBin = null;
            state.fabPlannerMsg = code + " removed";
            commitPlanner(removeBin(state.fabPlannerState, code));
          }
        } else if (cmd.type === "undo") {
          const prev = plannerUndoStack.pop();
          if (!prev) return;
          state.fabPlannerState = prev;
          if (state.fabPlannerRuntime) syncFabLabPlanner(state.fabPlannerRuntime, state.fabPlannerState);
          savePlannerState(state.fabPlannerState);
          // Drop selection if the selected item no longer exists after stepping back
          const sel = state.fabPlannerSel;
          const exists =
            !sel ||
            (sel.kind === "rack" && prev.racks.some((r) => r.id === sel.id)) ||
            (sel.kind === "furniture" && (prev.furniture ?? []).some((f) => f.id === sel.id)) ||
            (sel.kind === "bin" && prev.bins.some((b) => b.code === sel.id));
          if (!exists) {
            state.fabPlannerSel = null;
            state.fabPlannerMenuOpen = false;
            state.fabPlannerMoveMode = false;
            state.fabPlannerMovingBin = null;
            setPlannerLock(false);
          }
          state.fabPlannerMsg = "Undo · stepped back one edit (" + plannerUndoStack.length + " left)";
          publishPlanner();
        } else if (cmd.type === "reset") {
          if (JSON.stringify(state.fabPlannerState) !== JSON.stringify(defaultPlannerState())) pushPlannerUndo(state.fabPlannerState);
          clearPlannerStorage();
          state.fabPlannerSel = null;
          state.fabPlannerMovingBin = null;
          state.fabPlannerMenuOpen = false;
          state.fabPlannerMoveMode = false;
          setPlannerLock(false);
          state.fabPlannerMsg = "Layout reset to default";
          state.fabPlannerState = defaultPlannerState();
          if (state.fabPlannerRuntime) syncFabLabPlanner(state.fabPlannerRuntime, state.fabPlannerState);
          publishPlanner();
        } else if (cmd.type === "selectRack") {
          selectPlanner(cmd.rackId ? { kind: "rack", id: cmd.rackId } : null, null);
        }
      };
      const unregisterPlannerBus = fabLabPlannerBus.registerHandler(onPlannerCommand);

      const onPointerDown = (e: PointerEvent) => {
        if (e.target !== canvas) return;
        if (
          !globeDragging &&
          activePointers.size === 0 &&
          !(e.pointerType === "mouse" && e.button !== 0) &&
          globeHitAt(e.clientX, e.clientY) &&
          state.centralGlobeRuntime
        ) {
          // Grab the globe itself: only the globe spins, the room camera stays locked
          globeDragging = true;
          globeMoved = false;
          globeStartX = globeLastX = e.clientX;
          globeStartY = globeLastY = e.clientY;
          activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
          beginCentralGlobeDrag(state.centralGlobeRuntime);
          syncGlobeLock();
          canvas.style.cursor = "grabbing";
          canvas.dataset.globeDrag = "on";
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          return;
        }
        if (
          isDeck7() &&
          state.fabPlannerRuntime &&
          state.fabPlannerMoveMode &&
          state.fabPlannerSel &&
          !plannerGesture &&
          activePointers.size === 0 &&
          !(e.pointerType === "mouse" && (e.button !== 0 || e.shiftKey))
        ) {
          const sel = state.fabPlannerSel;
          plannerDragSnapshot = clonePlanner(state.fabPlannerState);
          const g: PlannerGesture = {
            pointerId: e.pointerId,
            kind: sel.kind,
            id: sel.id,
            startX: e.clientX,
            startY: e.clientY,
            moved: false,
            dragging: false,
            grabDX: 0,
            grabDZ: 0,
            rackFromBin: null,
          };
          if (sel.kind === "furniture") {
            const item = (state.fabPlannerState.furniture ?? []).find((f) => f.id === sel.id);
            const cad = plannerFloorCadAt(e.clientX, e.clientY);
            if (item && cad) {
              g.grabDX = item.cx - cad.x;
              g.grabDZ = item.cz - cad.z;
            }
          } else if (sel.kind === "rack") {
            const rack = state.fabPlannerState.racks.find((r) => r.id === sel.id);
            const cad = plannerFloorCadAt(e.clientX, e.clientY);
            if (rack && cad) {
              g.grabDX = rack.cx - cad.x;
              g.grabDZ = rack.cz - cad.z;
            }
          } else if (sel.kind === "bin") {
            setRayFromClient(e.clientX, e.clientY);
            const pick = pickFabLabPlanner(state.fabPlannerRuntime, raycaster);
            if (pick?.kind === "slot") {
              g.kind = "slot";
              g.id = pick.slot;
            } else {
              const bin = state.fabPlannerState.bins.find((b) => b.code === sel.id);
              const hostRack = bin?.slot ? bin.slot.split("-")[0] : null;
              if (hostRack && !plannerHasOpenSlot()) {
                g.rackFromBin = hostRack;
                const rack = state.fabPlannerState.racks.find((r) => r.id === hostRack);
                const cad = plannerFloorCadAt(e.clientX, e.clientY);
                if (rack && cad) {
                  g.grabDX = rack.cx - cad.x;
                  g.grabDZ = rack.cz - cad.z;
                }
              }
            }
          }
          plannerGesture = g;
          activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
          setPlannerLock(true);
          canvas.style.cursor = "grabbing";
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          return;
        }
        const deck7PanButton = isDeck7() && e.pointerType === "mouse" && (e.button === 1 || e.button === 2 || (e.button === 0 && e.shiftKey));
        if (e.pointerType === "mouse" && e.button !== 0 && !deck7PanButton) return;
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (plannerGesture && activePointers.size === 2) {
          plannerGesture = null;
          setPlannerLock(false);
        }
        if (activePointers.size === 2 && (isDeck6() || isDeck7())) {
          if (globeDragging && state.centralGlobeRuntime) {
            globeDragging = false;
            endCentralGlobeDrag(state.centralGlobeRuntime);
            canvas.dataset.globeDrag = "off";
            syncGlobeLock();
          }
          pinching = true;
          panning = false;
          moved = true;
          pinchStartDist = pinchDistance();
          pinchStartFov = planetariumBus.getFov();
          pinchStartCamDist = state.targetDist;
          const mid = pinchMidpoint();
          pinchLastMidX = mid.x;
          pinchLastMidY = mid.y;
          return;
        }
        dragging = true;
        panning = deck7PanButton;
        moved = false;
        startX = e.clientX;
        startY = e.clientY;
        lastX = e.clientX;
        lastY = e.clientY;
        canvas.style.cursor = panning ? "move" : "grabbing";
        canvas.setPointerCapture(e.pointerId);
      };

      const onPointerMove = (e: PointerEvent) => {
        if (activePointers.has(e.pointerId)) {
          activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }
        if (plannerGesture && plannerGesture.pointerId === e.pointerId && state.fabPlannerRuntime) {
          const g = plannerGesture;
          if (Math.hypot(e.clientX - g.startX, e.clientY - g.startY) > 5) g.moved = true;
          if (g.moved && (g.kind === "rack" || g.kind === "bin" || g.kind === "furniture")) {
            g.dragging = true;
            canvas.style.cursor = "grabbing";
            if (g.kind === "furniture") {
              const cad = plannerFloorCadAt(e.clientX, e.clientY);
              if (cad) {
                state.fabPlannerState = moveFurniture(state.fabPlannerState, g.id, cad.x + g.grabDX, cad.z + g.grabDZ);
                syncFabLabPlanner(state.fabPlannerRuntime, state.fabPlannerState);
                publishPlanner();
              }
            } else {
              const rackDragId = g.kind === "rack" ? g.id : g.rackFromBin;
              if (rackDragId) {
                const cad = plannerFloorCadAt(e.clientX, e.clientY);
                if (cad) {
                  state.fabPlannerState = moveRack(state.fabPlannerState, rackDragId, cad.x + g.grabDX, cad.z + g.grabDZ);
                  syncFabLabPlanner(state.fabPlannerRuntime, state.fabPlannerState);
                  publishPlanner();
                }
              }
            }
          }
          return;
        }
        if (globeDragging && state.centralGlobeRuntime) {
          const dx = e.clientX - globeLastX;
          const dy = e.clientY - globeLastY;
          globeLastX = e.clientX;
          globeLastY = e.clientY;
          if (Math.hypot(e.clientX - globeStartX, e.clientY - globeStartY) > 4) globeMoved = true;
          if (globeMoved) dragCentralGlobe(state.centralGlobeRuntime, dx, dy);
          canvas.style.cursor = "grabbing";
          return;
        }
        if (pinching) {
          const d = pinchDistance();
          if (d > 0 && pinchStartDist > 0) {
            if (isDeck6()) {
              planetariumBus.setFov(pinchStartFov * (pinchStartDist / d));
            } else if (isDeck7()) {
              state.targetDist = Math.max(0.55, Math.min(6.8, pinchStartCamDist * (pinchStartDist / d)));
              const mid = pinchMidpoint();
              applyFabLabPan(mid.x - pinchLastMidX, mid.y - pinchLastMidY);
              pinchLastMidX = mid.x;
              pinchLastMidY = mid.y;
            }
          }
          return;
        }
        if (!dragging) {
          // Desktop hover: highlight + tooltip for the star or Fab Lab zone under the cursor
          if (e.pointerType === "mouse" && globeActive() && globeHitAt(e.clientX, e.clientY)) {
            // Hovering the globe: grab cursor + pause room orbit / camera motion
            globeHover = true;
            syncGlobeLock();
            canvas.style.cursor = "grab";
            const starRt = activeStarRuntime();
            if (starRt) setPlanetariumHighlight(starRt, null, camera);
            planetariumBus.emit({ type: "hover", starId: null, x: e.clientX, y: e.clientY });
            return;
          }
          if (globeHover) {
            globeHover = false;
            syncGlobeLock();
          }
          if (e.pointerType === "mouse" && isDeck6()) {
            const hit = pickPlanetariumStar(e.clientX, e.clientY, 16);
            const starRt = activeStarRuntime();
            if (starRt) setPlanetariumHighlight(starRt, hit, camera);
            canvas.style.cursor = hit ? "pointer" : "grab";
            planetariumBus.emit({ type: "hover", starId: hit, x: e.clientX, y: e.clientY });
          } else if (e.pointerType === "mouse" && isDeck7() && state.fabLabRuntime) {
            const rect = canvas.getBoundingClientRect();
            pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
            raycaster.setFromCamera(pointerNdc, camera);
            const hits = raycaster.intersectObjects(state.fabLabRuntime.hitboxes, false);
            const hitZoneId = hits.length > 0 ? (hits[0].object.userData.fabLabZoneId as string | undefined) ?? null : null;
            setFabLabHover(state.fabLabRuntime, hitZoneId);
            canvas.style.cursor = hitZoneId ? "pointer" : "grab";
            if (state.fabPlannerRuntime) {
              const plannerHover = pickFabLabPlanner(state.fabPlannerRuntime, raycaster);
              if (plannerHover && plannerHover.kind !== "slot") canvas.style.cursor = "grab";
            }
            fabLabBus.emit({ type: "hover", zoneId: hitZoneId, x: e.clientX, y: e.clientY });
          } else if (e.pointerType === "mouse" && deckIdRef.current === "engineering") {
            const rect = canvas.getBoundingClientRect();
            pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
            raycaster.setFromCamera(pointerNdc, camera);
            const holoKey = state.engineVatsRuntime ? state.engineVatsRuntime.pickHoloEmitter(raycaster) : null;
            canvas.dataset.fleetHoloHover = holoKey ?? "";
            const colId = !holoKey && state.usageChartRuntime ? state.usageChartRuntime.pick(raycaster) : null;
            if (state.usageChartRuntime) state.usageChartRuntime.setHover(colId);
            canvas.dataset.usageHover = colId ?? "";
            canvas.style.cursor = holoKey || colId ? "pointer" : "grab";
          } else if (e.pointerType === "mouse") {
            canvas.style.cursor = "grab";
          }
          return;
        }
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        if (Math.hypot(e.clientX - startX, e.clientY - startY) > 4) moved = true;
        lastX = e.clientX;
        lastY = e.clientY;
        if (panning && isDeck7()) {
          applyFabLabPan(dx, dy);
          return;
        }
        state.targetYaw -= dx * 0.006;
        const limits = state.sphereMode
          ? { minPitchRad: -Math.PI / 2 + 0.015, maxPitchRad: Math.PI / 2 - 0.015 }
          : isDeck7()
            ? { minPitchRad: -0.22, maxPitchRad: 1.18 }
            : pitchLimitsRef.current;
        const pitchSensitivity = state.sphereMode || isDeck7() || limits.maxPitchRad > 0.5 ? 0.0065 : 0.004;
        state.targetPitch = Math.max(
          limits.minPitchRad,
          Math.min(limits.maxPitchRad, state.targetPitch + dy * pitchSensitivity)
        );
        if (!state.sphereMode) onPitchChangeRef.current?.(state.targetPitch);
      };

      const onPointerUp = (e: PointerEvent) => {
        activePointers.delete(e.pointerId);
        if (plannerGesture && plannerGesture.pointerId === e.pointerId) {
          const g = plannerGesture;
          if (g.dragging && plannerDragSnapshot && JSON.stringify(plannerDragSnapshot) !== JSON.stringify(state.fabPlannerState)) {
            pushPlannerUndo(plannerDragSnapshot);
          }
          plannerDragSnapshot = null;
          plannerGesture = null;
          setPlannerLock(state.fabPlannerMoveMode);
          canvas.style.cursor = "grab";
          try {
            canvas.releasePointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          if (e.type === "pointercancel") {
            if ((g.kind === "rack" || g.rackFromBin) && g.dragging) savePlannerState(state.fabPlannerState);
            return;
          }
          if (g.kind === "bin" && g.rackFromBin && g.dragging) {
            const r = state.fabPlannerState.racks.find((x) => x.id === g.rackFromBin);
            state.fabPlannerMsg = g.rackFromBin + " moved" + (r ? " · " + r.rot + "°" : "");
            savePlannerState(state.fabPlannerState);
            publishPlanner();
            return;
          }
          if (g.kind === "furniture") {
            if (g.dragging) {
              const f = (state.fabPlannerState.furniture ?? []).find((x) => x.id === g.id);
              state.fabPlannerMsg = (f?.label ?? g.id) + " moved" + (f ? " · " + f.rotDeg + "°" : "");
              savePlannerState(state.fabPlannerState);
              publishPlanner();
            } else if (state.fabPlannerMoveMode || state.fabPlannerMenuOpen) {
              // A single click (no drag) outside the edited item exits move/edit mode.
              setRayFromClient(e.clientX, e.clientY);
              const hit = state.fabPlannerRuntime ? pickFabLabPlanner(state.fabPlannerRuntime, raycaster) : null;
              const onEdited = hit && hit.kind === "furniture" && hit.furnitureId === g.id;
              if (!onEdited) onPlannerCommand({ type: "closeMenu" });
            }
            return;
          }
          if (g.kind === "rack") {
            if (g.dragging) {
              const r = state.fabPlannerState.racks.find((x) => x.id === g.id);
              state.fabPlannerMsg = g.id + " moved" + (r ? " · " + r.rot + "°" : "");
              savePlannerState(state.fabPlannerState);
              publishPlanner();
            } else if (state.fabPlannerMoveMode || state.fabPlannerMenuOpen) {
              setRayFromClient(e.clientX, e.clientY);
              const hit = state.fabPlannerRuntime ? pickFabLabPlanner(state.fabPlannerRuntime, raycaster) : null;
              const onEdited = hit && hit.kind === "rack" && hit.rackId === g.id;
              if (!onEdited) onPlannerCommand({ type: "closeMenu" });
            }
            return;
          }
          if (g.kind === "bin") {
            if (g.dragging && state.fabPlannerRuntime) {
              const slot = plannerDropSlotAt(e.clientX, e.clientY);
              if (slot) {
                placeMovingBin(slot);
              } else {
                publishPlanner();
              }
            }
            return;
          }
          if (g.kind === "slot" && !g.moved && state.fabPlannerMovingBin) {
            placeMovingBin(g.id);
          }
          return;
        }
        if (globeDragging && state.centralGlobeRuntime) {
          globeDragging = false;
          endCentralGlobeDrag(state.centralGlobeRuntime);
          canvas.dataset.globeDrag = "off";
          try {
            canvas.releasePointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          const stillOver = e.pointerType === "mouse" && e.type !== "pointercancel" && globeHitAt(e.clientX, e.clientY);
          globeHover = stillOver;
          syncGlobeLock();
          canvas.style.cursor = stillOver ? "grab" : "grab";
          if (!globeMoved && e.type !== "pointercancel") handleGlobeTap(e.pointerType);
          return;
        }
        if (pinching) {
          if (activePointers.size < 2) {
            pinching = false;
            dragging = false;
          }
          return;
        }
        if (!dragging) return;
        const wasPanning = panning;
        dragging = false;
        panning = false;
        canvas.style.cursor = "grab";
        try {
          canvas.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        if (!moved && isDeck6()) {
          const radius = e.pointerType === "mouse" ? 18 : 30;
          const hit = pickPlanetariumStar(e.clientX, e.clientY, radius);
          if (hit) {
            planetariumBus.emit({ type: "select", starId: hit });
            return;
          }
        }
        if (!moved && !wasPanning) {
          const rect = canvas.getBoundingClientRect();
          pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
          raycaster.setFromCamera(pointerNdc, camera);

          if (state.crewRuntime && state.crewRuntime.hitboxes.length > 0) {
            const crewHits = raycaster.intersectObjects(state.crewRuntime.hitboxes, false);
            if (crewHits.length > 0) {
              const botId = crewHits[0].object.userData.botId as string | undefined;
              if (botId) {
                if (state.crewRuntime) triggerCrewEmote(state.crewRuntime, botId, clock.elapsedTime);
                crewLayerRef.current?.onCrewTap(botId);
                return;
              }
            }
          }

          // Engineering: click a 3D ceiling-arc holographic emitter -> toggle its detailed holographic chart
          if (deckIdRef.current === "engineering" && state.engineVatsRuntime) {
            const holoKey = state.engineVatsRuntime.pickHoloEmitter(raycaster);
            if (holoKey) {
              fleetHoloBus.toggle(holoKey);
              canvas.dataset.fleetHoloLastClicked = holoKey;
              return;
            }
          }

          // Engineering: click a usage particle column (or TOTAL) -> select + pulse wave readout
          if (deckIdRef.current === "engineering" && state.usageChartRuntime) {
            const colId = state.usageChartRuntime.pick(raycaster);
            if (colId) {
              state.usageChartRuntime.setSelected(colId, true);
              canvas.dataset.usageSelected = colId;
              return;
            }
            if (state.usageChartRuntime.getSelected()) {
              state.usageChartRuntime.setSelected(null);
              canvas.dataset.usageSelected = "";
            }
          }

          // Deck 7: Single-click on a planner item does not hijack orbit or jerk the camera
          // (double-click / double-tap opens the clean Move / Rotate / Duplicate / Delete menu).
          if (isDeck7() && state.fabLabRuntime) {
            const plannerHit = state.fabPlannerRuntime ? pickFabLabPlanner(state.fabPlannerRuntime, raycaster) : null;
            const hitIsEdited =
              plannerHit &&
              state.fabPlannerSel &&
              ((plannerHit.kind === "rack" && state.fabPlannerSel.kind === "rack" && plannerHit.rackId === state.fabPlannerSel.id) ||
                (plannerHit.kind === "furniture" && state.fabPlannerSel.kind === "furniture" && plannerHit.furnitureId === state.fabPlannerSel.id) ||
                (plannerHit.kind === "bin" && state.fabPlannerSel.kind === "bin" && plannerHit.code === state.fabPlannerSel.id));
            // Single click anywhere outside the edited item exits edit/move mode and closes the menu
            if (
              (state.fabPlannerMenuOpen || state.fabPlannerMoveMode) &&
              !hitIsEdited &&
              !(state.fabPlannerMoveMode && plannerHit && plannerHit.kind === "slot")
            ) {
              onPlannerCommand({ type: "closeMenu" });
              return;
            }
            if (plannerHit) {
              if (e.pointerType !== "mouse") {
                const now = performance.now();
                if (
                  now - lastFabTouchTapTime < 380 &&
                  Math.hypot(e.clientX - lastFabTouchTapX, e.clientY - lastFabTouchTapY) < 34
                ) {
                  lastFabTouchTapTime = 0;
                  openFabLabObjectMenuAt(e.clientX, e.clientY);
                } else {
                  lastFabTouchTapTime = now;
                  lastFabTouchTapX = e.clientX;
                  lastFabTouchTapY = e.clientY;
                }
              }
              return;
            }
            if (state.fabPlannerMenuOpen && !state.fabPlannerMoveMode) {
              onPlannerCommand({ type: "closeMenu" });
              return;
            }
            const zoneHits = raycaster.intersectObjects(state.fabLabRuntime.hitboxes, false);
            if (zoneHits.length > 0) {
              const zoneId = zoneHits[0].object.userData.fabLabZoneId as string | undefined;
              if (zoneId) {
                setFabLabSelection(state.fabLabRuntime, zoneId);
                fabLabBus.emit({ type: "select", zoneId });
                const spec = getFabLabZone(zoneId);
                if (spec) {
                  state.targetYaw = spec.focusYaw;
                }
                return;
              }
            } else if (state.fabLabRuntime.selectedId) {
              setFabLabSelection(state.fabLabRuntime, null);
              fabLabBus.emit({ type: "select", zoneId: null });
            }
          }

          // Deck 8 Holodeck: Tap glowing Arch Control Monitor -> cycle Computer Art programs
          if (deckIdRef.current === "holodeck" && state.holoArchRuntime) {
            const archHits = raycaster.intersectObject(state.holoArchRuntime.consoleHitbox, false);
            if (archHits.length > 0) {
              holodeckBus.cycleArt();
              return;
            }
          }

          // Deck 6: Tap central globe -> open Globe Info Panel (handled on pointer release
          // by the globe grab path; this remains a fallback for taps that began elsewhere)
          if (deckIdRef.current === "env-comms" && !state.sphereMode && state.centralGlobeRuntime) {
            const globeHits = raycaster.intersectObject(state.centralGlobeRuntime.hitbox, false);
            if (globeHits.length > 0) {
              handleGlobeTap(e.pointerType);
              return;
            }
          }

          if (!state.sphereMode && state.panelMeshes.length > 0) {
            const hits = raycaster.intersectObjects(state.panelMeshes, false);
            if (hits.length > 0) {
              const modId = hits[0].object.userData.moduleId as ModuleId | undefined;
              if (modId) {
                onPanelActivateRef.current(modId);
                return;
              }
            }
          }

          // Deck 6 Room View: Clicking the star field enters Full 3D Celestial Sphere Mode
          if (deckIdRef.current === "env-comms" && !state.sphereMode && state.celestialSphereRuntime) {
            if (pointerNdc.y > -0.15 || state.camPitch > 0.45) {
              planetariumBus.setSphereMode(true);
              return;
            }
          }
        }
      };

      const onWheel = (e: WheelEvent) => {
        // Never hijack HUD scrolling: only intercept wheel events directly on the 3D canvas
        if (e.target !== canvas) return;
        e.preventDefault();
        if (isDeck6()) {
          // Plain wheel (and trackpad pinch) smoothly zooms the Deck 6 Planetarium 3D FOV
          planetariumBus.setFov(planetariumBus.getFov() * Math.exp(e.deltaY * 0.0022));
          return;
        }
        if (isDeck7()) {
          // Deck 7 Fab Lab: deep exponential scroll zoom right inside the basement rooms
          state.targetDist = Math.max(0.55, Math.min(6.8, state.targetDist * Math.exp(e.deltaY * 0.0014)));
          return;
        }
        // All other 3D rooms: plain wheel smoothly dollies/zooms the 3D camera in/out
        state.targetDist = Math.max(2.2, Math.min(MAX_CAM_RADIUS - 0.35, state.targetDist + e.deltaY * 0.0032));
      };

      const projectPlanetariumStars = (): ProjectedStar[] => {
        const runtime = activeStarRuntime();
        if (!runtime) return [];
        camera.updateMatrixWorld();
        const rect = canvas.getBoundingClientRect();
        const v = new THREE.Vector3();
        const camDir = new THREE.Vector3();
        camera.getWorldDirection(camDir);
        return runtime.stars.map((s) => {
          const world = s.position.clone();
          runtime.group.localToWorld(world);
          const inFront = world.clone().sub(camera.position).dot(camDir) > 0;
          v.copy(world).project(camera);
          const x = rect.left + ((v.x + 1) / 2) * rect.width;
          const y = rect.top + ((1 - v.y) / 2) * rect.height;
          const visible = inFront && v.x >= -1 && v.x <= 1 && v.y >= -1 && v.y <= 1;
          return { id: s.id, name: s.name, magnitude: s.magnitude, x, y, visible };
        });
      };

      function pickPlanetariumStar(clientX: number, clientY: number, radiusPx: number): string | null {
        let best: string | null = null;
        let bestScore = Infinity;
        for (const p of projectPlanetariumStars()) {
          if (!p.visible) continue;
          const d = Math.hypot(p.x - clientX, p.y - clientY);
          if (d > radiusPx) continue;
          // Prefer nearer pointer hits, with a small bias toward brighter stars
          const score = d + Math.max(0, p.magnitude) * 0.8;
          if (score < bestScore) {
            bestScore = score;
            best = p.id;
          }
        }
        return best;
      }

      const onPointerLeave = () => {
        if (state.usageChartRuntime) {
          state.usageChartRuntime.setHover(null);
          canvas.dataset.usageHover = "";
        }
        if (globeHover && !globeDragging) {
          globeHover = false;
          syncGlobeLock();
        }
        const starRt = activeStarRuntime();
        if (starRt) setPlanetariumHighlight(starRt, null, camera);
        planetariumBus.emit({ type: "hover", starId: null, x: 0, y: 0 });
      };
      canvas.addEventListener("pointerleave", onPointerLeave);

      planetariumBus.register({
        setFov: (f) => {
          canvas.dataset.planetariumFov = f.toFixed(1);
        },
        getFov: () => planetariumBus.getFov(),
        setLabels: (v) => {
          if (state.planetariumRuntime) setPlanetariumLabelsVisible(state.planetariumRuntime, v);
          if (state.celestialSphereRuntime) setPlanetariumLabelsVisible(state.celestialSphereRuntime, v);
        },
        setSphereMode: (active) => {
          const next = active && deckIdRef.current === "env-comms";
          state.sphereMode = next;
          canvas.dataset.celestialSphere = next ? "on" : "off";
          state.roomShellGroup.visible = !next;
          state.dynamicGroup.visible = !next;
          state.stageGroup.visible = !next;
          state.panelGroup.visible = !next;
          state.planetariumGroup.visible = !next;
          state.centralGlobeGroup.visible = !next;
          state.celestialSphereGroup.visible = next;
          if (next) {
            state.targetPitch = 0.08;
            if (reducedMotionRef.current) state.camPitch = 0.08;
          } else {
            const limits = pitchLimitsRef.current;
            state.targetPitch = Math.max(limits.minPitchRad, Math.min(limits.maxPitchRad, limits.defaultPitchRad));
            if (reducedMotionRef.current) state.camPitch = state.targetPitch;
          }
          renderer.render(scene, camera);
        },
        setGlobeSpec: (spec) => {
          state.pendingGlobeSpec = spec;
          if (state.centralGlobeRuntime) {
            applyCentralGlobeData(state.centralGlobeRuntime, spec);
            renderer.render(scene, camera);
          }
        },
        focusStar: (starId) => {
          const runtime = activeStarRuntime();
          if (!runtime || !isDeck6()) return false;
          const star = runtime.stars.find((s) => s.id === starId);
          if (!star) return false;
          const camPos = state.sphereMode ? new THREE.Vector3(0, 0, 0) : camera.position.clone();
          const dx = star.position.x - camPos.x;
          const dy = star.position.y - camPos.y;
          const dz = star.position.z - camPos.z;
          const horiz = Math.hypot(dx, dz);
          state.targetYaw = Math.atan2(-dx, -dz);
          const limits = state.sphereMode
            ? { minPitchRad: -Math.PI / 2 + 0.015, maxPitchRad: Math.PI / 2 - 0.015 }
            : pitchLimitsRef.current;
          const pitch = Math.atan2(dy, horiz);
          const framed = pitch - 0.18;
          state.targetPitch = Math.max(limits.minPitchRad, Math.min(limits.maxPitchRad, framed));
          if (!state.sphereMode) onPitchChangeRef.current?.(state.targetPitch);
          planetariumBus.setFov(Math.min(planetariumBus.getFov(), 42));
          setPlanetariumHighlight(runtime, starId, camera);
          return true;
        },
        highlight: (starId) => {
          const runtime = activeStarRuntime();
          if (runtime) setPlanetariumHighlight(runtime, starId, camera);
        },
        projectStars: projectPlanetariumStars,
        pickStar: pickPlanetariumStar,
      });

      const unregisterFabLabBus = fabLabBus.registerEngineHandlers({
        selectZone: (zoneId) => {
          if (!state.fabLabRuntime) return;
          setFabLabSelection(state.fabLabRuntime, zoneId);
          const spec = getFabLabZone(zoneId);
          if (spec) state.targetYaw = spec.focusYaw;
        },
        clearSelection: () => {
          if (!state.fabLabRuntime) return;
          setFabLabSelection(state.fabLabRuntime, null);
        },
      });

      let lastFabTouchTapTime = 0;
      let lastFabTouchTapX = 0;
      let lastFabTouchTapY = 0;

      const openFabLabObjectMenuAt = (clientX: number, clientY: number): boolean => {
        if (!isDeck7() || !state.fabPlannerRuntime) return false;
        setRayFromClient(clientX, clientY);
        const pick = pickFabLabPlanner(state.fabPlannerRuntime, raycaster);
        if (!pick || pick.kind === "slot") return false;
        if (state.fabLabRuntime?.selectedId) {
          setFabLabSelection(state.fabLabRuntime, null);
          fabLabBus.emit({ type: "select", zoneId: null });
        }
        if (pick.kind === "furniture") {
          const item = (state.fabPlannerState.furniture ?? []).find((f) => f.id === pick.furnitureId);
          state.fabPlannerSel = { kind: "furniture", id: pick.furnitureId };
          state.fabPlannerMsg = (item?.label ?? pick.furnitureId) + " selected";
        } else if (pick.kind === "rack") {
          state.fabPlannerSel = { kind: "rack", id: pick.rackId };
          state.fabPlannerMsg = pick.rackId + " selected";
        } else if (pick.kind === "bin") {
          state.fabPlannerSel = { kind: "bin", id: pick.code };
          state.fabPlannerMsg = pick.code + " selected";
        }
        state.fabPlannerMenuOpen = true;
        state.fabPlannerMoveMode = false;
        state.fabPlannerMovingBin = null;
        setPlannerLock(false);
        publishPlanner();
        return true;
      };

      const onCanvasDblClick = (e: MouseEvent) => {
        if (e.target !== canvas || !isDeck7()) return;
        if (openFabLabObjectMenuAt(e.clientX, e.clientY)) {
          e.preventDefault();
        }
      };

      const onFabLabKeyDown = (e: KeyboardEvent) => {
        if (deckIdRef.current !== "specialty-bays") return;
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        if ((e.target as HTMLElement | null)?.isContentEditable) return;
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === "z" || e.key === "Z")) {
          e.preventDefault();
          onPlannerCommand({ type: "undo" });
          return;
        }
        if (e.key === "Escape") {
          if (state.fabPlannerMoveMode || state.fabPlannerMenuOpen || state.fabPlannerSel) {
            onPlannerCommand({ type: "closeMenu" });
          }
          return;
        }
        if (e.key === "r" || e.key === "R") {
          if (state.fabPlannerSel?.kind === "furniture" || state.fabPlannerSel?.kind === "rack") {
            onPlannerCommand({ type: "rotate" });
          } else {
            state.targetYaw = -0.34;
            state.targetPitch = 0.52;
            state.targetDist = 3.55;
            state.fabTargetPanX = 0;
            state.fabTargetPanY = 0;
            state.fabTargetPanZ = 0;
          }
        }
      };
      window.addEventListener("keydown", onFabLabKeyDown);

      const onContextMenu = (e: MouseEvent) => {
        if (isDeck7()) e.preventDefault();
      };
      canvas.addEventListener("contextmenu", onContextMenu);
      canvas.addEventListener("dblclick", onCanvasDblClick);
      // Deck 7 planner ONLY intercepts pointerdown when Move mode is explicitly active,
      // so normal single-click drag ALWAYS orbits the camera cleanly.
      const onPlannerPointerDownCapture = (e: PointerEvent) => {
        if (!isDeck7() || !state.fabPlannerRuntime || !state.fabPlannerMoveMode || !state.fabPlannerSel || plannerGesture) return;
        if (activePointers.size > 0) return;
        if (e.pointerType === "mouse" && (e.button !== 0 || e.shiftKey)) return;
        onPointerDown(e);
        if (plannerGesture) {
          e.stopPropagation();
          e.stopImmediatePropagation();
        }
      };
      canvas.addEventListener("pointerdown", onPlannerPointerDownCapture, { capture: true });
      canvas.addEventListener("pointerdown", onPointerDown);
      canvas.addEventListener("pointermove", onPointerMove);
      canvas.addEventListener("pointerup", onPointerUp);
      canvas.addEventListener("pointercancel", onPointerUp);
      canvas.addEventListener("wheel", onWheel, { passive: false });

      const onResize = () => {
        if (!container || state.disposed) return;
        const w = container.clientWidth || window.innerWidth || 390;
        const h = container.clientHeight || window.innerHeight || 844;
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      };
      window.addEventListener("resize", onResize);

      const clock = new THREE.Clock();
      state.elapsedNow = 0;
      const holodeckRefs = () => ({
        roomShellGroup: state.roomShellGroup,
        dynamicGroup: state.dynamicGroup,
        panelGroup: state.panelGroup,
        stageGroup: state.stageGroup,
      });
      const publishHolodeck = () => {
        const hr = state.holodeckRuntime;
        const preset = hr ? hr.current : "standby";
        const transitioningTo = hr ? hr.pending : null;
        holodeckBus.publish({
          preset,
          transitioningTo,
          materializations: hr ? hr.completed : 0,
        });
        canvas.dataset.holodeckEnv = deckIdRef.current === "holodeck" ? (transitioningTo ?? preset) : "";
        canvas.dataset.holodeckSweep = hr && hr.sweepT >= 0 ? "active" : "idle";
      };
      const rebuildHolodeckArt = (programId: HolodeckArtProgramId) => {
        if (state.holoArtRuntime) {
          state.holoArtRuntime.group.removeFromParent();
          disposeObject3D(state.holoArtRuntime.group);
          state.holoArtRuntime.dispose();
          state.holoArtRuntime = null;
        }
        state.holoArtProgram = programId;
        if (deckIdRef.current === "holodeck") {
          const art = buildHolodeckComputerArt(programId);
          art.group.visible = !state.stageGroup.children.length;
          state.dynamicGroup.add(art.group);
          state.holoArtRuntime = art;
          const def = HOLODECK_ART_PROGRAMS.find((p) => p.id === programId);
          state.holoArchRuntime?.updateScreen(def?.shortLabel ?? programId);
          canvas.dataset.holodeckArt = programId;
        }
      };
      const onHolodeckRequest = (preset: HolodeckShowcasePreset) => {
        const hr = state.holodeckRuntime;
        if (!hr || deckIdRef.current !== "holodeck") return;
        requestHolodeckShowcasePreset(hr, preset, holodeckRefs(), reducedMotionRef.current);
        publishHolodeck();
      };
      const unregisterHolodeckBus = holodeckBus.registerEngine(onHolodeckRequest, rebuildHolodeckArt);

      const animate = () => {
        if (state.disposed) return;
        state.rafId = requestAnimationFrame(animate);
        const dt = Math.min(clock.getDelta(), 0.05);
        state.elapsedNow = clock.elapsedTime;
        const lerp = reducedMotionRef.current ? 1 : Math.min(1, dt * 8);

        state.camYaw += (state.targetYaw - state.camYaw) * lerp;
        state.camPitch += (state.targetPitch - state.camPitch) * lerp;
        state.camDist += (state.targetDist - state.camDist) * lerp;
        state.fabPanX += (state.fabTargetPanX - state.fabPanX) * lerp;
        state.fabPanY += (state.fabTargetPanY - state.fabPanY) * lerp;
        state.fabPanZ += (state.fabTargetPanZ - state.fabPanZ) * lerp;

        // Wall clamp: keep camera strictly inside ROOM_RADIUS - 0.7 margin
        const clampedDist = Math.min(MAX_CAM_RADIUS, Math.max(2.0, state.camDist));
        let camX = Math.sin(state.camYaw) * clampedDist;
        let camZ = Math.cos(state.camYaw) * clampedDist;
        const radial = Math.hypot(camX, camZ);
        if (radial > MAX_CAM_RADIUS) {
          const scale = MAX_CAM_RADIUS / radial;
          camX *= scale;
          camZ *= scale;
        }
        const limits = pitchLimitsRef.current;
        const isPlanetariumPitch = deckIdRef.current === "env-comms" && limits.maxPitchRad > 0.5;
        const isBridgePortrait = deckIdRef.current === "bridge" && camera.aspect < 0.75;

        if (deckIdRef.current === "env-comms" && state.sphereMode) {
          // Full 3D Celestial Sphere mode: camera at sphere center, full 360° yaw & -90°..+90° pitch
          camera.position.set(0, 0, 0);
          const pitchClamped = Math.max(-Math.PI / 2 + 0.015, Math.min(Math.PI / 2 - 0.015, state.camPitch));
          const horizLook = Math.cos(pitchClamped) * 10.0;
          const lookX = -Math.sin(state.camYaw) * horizLook;
          const lookY = Math.sin(pitchClamped) * 10.0;
          const lookZ = -Math.cos(state.camYaw) * horizLook;
          camera.lookAt(lookX, lookY, lookZ);
        } else if (isPlanetariumPitch) {
          // Keep viewer near Deck 6 center and tilt gaze smoothly up into the 3D dome (+85 deg)
          const camY = 1.65;
          camera.position.set(camX * 0.22, camY, camZ * 0.22);
          const pitchClamped = Math.max(limits.minPitchRad, Math.min(limits.maxPitchRad, state.camPitch));
          const horizLook = Math.cos(pitchClamped) * 7.0;
          const lookX = camera.position.x - Math.sin(state.camYaw) * horizLook;
          const lookY = camY + Math.sin(pitchClamped) * 7.5;
          const lookZ = camera.position.z - Math.cos(state.camYaw) * horizLook;
          camera.lookAt(lookX, lookY, lookZ);
        } else if (deckIdRef.current === "specialty-bays") {
          // Deck 7 Fab Lab: true spherical free-orbit + pan + deep zoom right inside the rooms
          const isPortrait = camera.aspect < 0.8;
          const dist = Math.min(isPortrait ? 8.4 : 6.8, Math.max(0.55, state.camDist * (isPortrait ? 1.38 : 1.0)));
          const elevAngle = Math.max(0.14, Math.min(1.42, 0.42 + state.camPitch));
          const targetX = FAB_LAB_CENTER_X + state.fabPanX;
          const targetY = 0.86 + state.fabPanY;
          const targetZ = FAB_LAB_CENTER_Z + state.fabPanZ;
          const horizR = Math.cos(elevAngle) * dist;
          const camPosX = targetX + Math.sin(state.camYaw) * horizR;
          const camPosY = Math.max(0.68, Math.min(5.4, targetY + Math.sin(elevAngle) * dist));
          const camPosZ = targetZ + Math.cos(state.camYaw) * horizR;
          camera.position.set(camPosX, camPosY, camPosZ);
          camera.lookAt(targetX, targetY, targetZ);
        } else if (isBridgePortrait) {
          // Phone-viewport Bridge framing: elevated behind horseshoe looking forward over crew & 90° curved viewscreen
          const camY = Math.max(1.8, Math.min(4.2, 2.68 + Math.sin(state.camPitch) * 1.35));
          camera.position.set(camX, camY, camZ);
          camera.lookAt(0, 1.18, -2.15);
        } else if (deckIdRef.current === "bridge") {
          // Starfleet Bridge hero viewpoint: behind/elevated over command horseshoe looking forward over crew toward 90° viewscreen
          const camY = Math.max(1.2, Math.min(4.2, 2.48 + Math.sin(state.camPitch) * 2.0));
          camera.position.set(camX, camY, camZ);
          camera.lookAt(0, 1.82, -2.45);
        } else {
          const camY = Math.max(1.2, Math.min(4.2, 2.0 + Math.sin(state.camPitch) * 2.1));
          camera.position.set(camX, camY, camZ);
          camera.lookAt(0, 1.9, -1.6);
        }

        if (canvas.dataset.pitch !== state.camPitch.toFixed(2)) {
          canvas.dataset.pitch = state.camPitch.toFixed(2);
        }
        if (canvas.dataset.camDist !== state.camDist.toFixed(2)) {
          canvas.dataset.camDist = state.camDist.toFixed(2);
        }
        if (canvas.dataset.camYaw !== state.camYaw.toFixed(2)) {
          canvas.dataset.camYaw = state.camYaw.toFixed(2);
        }

        if (!reducedMotionRef.current) {
          const t = clock.elapsedTime;
          for (let i = 0; i < state.animated.length; i++) {
            const obj = state.animated[i];
            obj.rotation.y += dt * (0.35 + (i % 3) * 0.12);
            if (obj.position.y > 0.5 && obj.position.y < 3.5) {
              obj.rotation.z = Math.sin(t * 0.8 + i) * 0.08;
            }
          }
          for (let i = 0; i < state.stageBob.length; i++) {
            const obj = state.stageBob[i];
            const baseY = (obj.userData.baseY as number | undefined) ?? obj.position.y;
            obj.position.y = baseY + Math.sin(t * 1.9 + i * 0.9) * 0.05;
            if (obj.userData.coreRing) {
              const et = (t - state.coreEmoteAt) / 1.1;
              const m = obj as THREE.Mesh;
              const mat = m.material as THREE.MeshBasicMaterial;
              if (et >= 0 && et < 1 && !reducedMotionRef.current) {
                obj.scale.setScalar(0.7 + et * 1.3);
                mat.opacity = 0.95 * (1 - et) + 0.05;
              } else {
                obj.scale.setScalar(1 + Math.sin(t * 1.6) * 0.04);
                mat.opacity = 0.85;
              }
            }
            if (obj.userData.coreAvatar) {
              const et = (t - state.coreEmoteAt) / 1.1;
              if (et >= 0 && et < 1) {
                obj.position.y += Math.sin(Math.PI * Math.min(1, et * 1.15)) * 0.38;
                obj.rotation.y = et * Math.PI * 2;
                obj.rotation.z = Math.sin(et * Math.PI * 4) * 0.12 * (1 - et);
                const sc = 1 + Math.sin(Math.PI * et) * 0.14;
                obj.scale.setScalar(sc);
              } else {
                obj.rotation.y = 0;
                obj.rotation.z = 0;
                obj.scale.setScalar(1 + Math.sin(t * 1.3) * 0.015);
              }
            }
          }
        }

        if (state.crewRuntime) {
          updateCrewLayer(
            state.crewRuntime,
            dt,
            clock.elapsedTime,
            reducedMotionRef.current,
            crewLayerRef.current?.selectedBotId ?? null,
            deckIdRef.current === "bridge" && discoActiveRef.current
          );
        }
        if (state.deckCrewRuntime) {
          state.deckCrewRuntime.update(dt, clock.elapsedTime, reducedMotionRef.current);
        }
        for (const hc of state.holoConsoles) {
          hc.update(dt, clock.elapsedTime, reducedMotionRef.current);
          if (hc.group.name === "holo-console-consolidated-tags") {
            // Keep the single side tag console inside the frame on every deck and on portrait phones.
            const portrait = camera.aspect < 0.8;
            const id = deckIdRef.current;
            const g = hc.group;
            if (id === "specialty-bays") {
              if (portrait) {
                g.position.set(-0.35, 1.15, 1.35);
                g.rotation.y = 0.0;
                g.rotation.x = -0.95;
                g.scale.setScalar(0.4);
              } else {
                g.position.set(-1.7, 0.0, -1.3);
                g.rotation.y = -0.15;
                g.rotation.x = 0;
                g.scale.setScalar(0.62);
              }
            } else if (id === "env-comms") {
              // Deck 6 camera sits near the room center, so the side console must sit closer in.
              if (portrait) {
                g.position.set(-0.78, 1.3, -1.5);
                g.rotation.y = 0.15;
                g.scale.setScalar(0.4);
              } else {
                g.position.set(-1.45, 0.55, -2.0);
                g.rotation.y = 0.3;
                g.scale.setScalar(0.58);
              }
            } else if (portrait && id === "engineering") {
              g.position.set(-0.30, 0.62, 1.55);
              g.rotation.y = 0.18;
              g.scale.setScalar(0.36);
            } else if (portrait) {
              g.position.set(0.02, 0.55, 1.55);
              g.rotation.y = 0.18;
              g.scale.setScalar(0.42);
            } else {
              g.position.set(-3.25, 0, -0.9);
              g.rotation.y = 0.58;
              g.scale.setScalar(1);
            }
            // Clicked tag leaves the side console entirely while its center detail card is open.
            const focused = focusedModuleLabelRef.current;
            for (const child of g.children) {
              if (!child.name.startsWith("consolidated-tag-")) continue;
              const mid = child.userData.moduleId as keyof typeof MODULE_LABELS | undefined;
              child.visible = !(focused && mid && MODULE_LABELS[mid] === focused);
            }
          }
        }

        let wantFov = PLANETARIUM_FOV_DEFAULT;
        if (deckIdRef.current === "specialty-bays" && camera.aspect < 0.8) {
          wantFov = 70;
        } else if (deckIdRef.current === "env-comms" && state.planetariumRuntime) {
          wantFov = planetariumBus.getFov();
          // Portrait phones: Three.js FOV is vertical, so keep the horizontal sky span
          // close to the desktop view instead of a narrow ~29 deg slice.
          if (camera.aspect < 1) {
            const half = Math.tan(THREE.MathUtils.degToRad(wantFov) / 2);
            const widened = THREE.MathUtils.radToDeg(2 * Math.atan(half / Math.max(0.3, camera.aspect)));
            wantFov = Math.min(112, widened);
          }
        }
        if (Math.abs(camera.fov - wantFov) > 0.01) {
          camera.fov = reducedMotionRef.current ? wantFov : camera.fov + (wantFov - camera.fov) * lerp;
          if (Math.abs(camera.fov - wantFov) < 0.05) camera.fov = wantFov;
          camera.updateProjectionMatrix();
        }

        if (state.planetariumRuntime && !state.sphereMode) {
          if (state.planetariumRuntime.highlight.visible) {
            state.planetariumRuntime.highlight.quaternion.copy(camera.quaternion);
          }
          updatePlanetariumLayer(
            state.planetariumRuntime,
            clock.elapsedTime,
            reducedMotionRef.current
          );
        }

        if (state.celestialSphereRuntime && state.sphereMode) {
          if (state.celestialSphereRuntime.highlight.visible) {
            state.celestialSphereRuntime.highlight.quaternion.copy(camera.quaternion);
          }
          updatePlanetariumLayer(
            state.celestialSphereRuntime,
            clock.elapsedTime,
            reducedMotionRef.current
          );
        }

        if (state.centralGlobeRuntime && deckIdRef.current === "env-comms" && !state.sphereMode) {
          updateCentralGlobe(
            state.centralGlobeRuntime,
            dt,
            clock.elapsedTime,
            reducedMotionRef.current
          );
          const gy = state.centralGlobeRuntime.globeMesh.rotation.y.toFixed(3);
          if (canvas.dataset.globeYaw !== gy) canvas.dataset.globeYaw = gy;
          const ge = ((state.centralGlobeRuntime.pulseRing.material as THREE.MeshBasicMaterial).opacity).toFixed(2) + (state.centralGlobeRuntime.pulseRing.visible ? "v" : "h");
          if (canvas.dataset.globePulse !== ge) canvas.dataset.globePulse = ge;
          const gp = state.centralGlobeRuntime.spin.pitch.toFixed(3);
          if (canvas.dataset.globePitch !== gp) canvas.dataset.globePitch = gp;
        } else if (planetariumBus.isGlobeInteractionLocked() && !globeDragging) {
          globeHover = false;
          syncGlobeLock();
        }

        if (deckIdRef.current === "bridge") {
          const party = discoActiveRef.current;
          state.dynamicGroup.traverse((o) => {
            if (o.name === "bridge-command-chair" || (party && o.name === "bridge-command-dais")) {
              o.visible = !party;
            } else if (o.name === "bridge-command-dais") {
              o.visible = true;
            }
          });
        }

        if (state.warpCoreRuntime && deckIdRef.current === "engineering") {
          updateWarpCoreLayer(
            state.warpCoreRuntime,
            dt,
            clock.elapsedTime,
            engineeringLoadRef.current,
            reducedMotionRef.current
          );
        }

        if (state.engineVatsRuntime && deckIdRef.current === "engineering") {
          state.engineVatsRuntime.update(
            dt,
            clock.elapsedTime,
            usageGraphRef.current,
            fleetTelemetryRef.current,
            engineeringLoadRef.current,
            reducedMotionRef.current
          );
          if (!canvas.dataset.fleetHoloEmitters || Math.round(clock.elapsedTime * 10) % 5 === 0) {
            const rect = canvas.getBoundingClientRect();
            const worldMap = state.engineVatsRuntime.getEmitterWorldPositions();
            const projected: Record<FleetHoloKey, [number, number]> = {
              "tasks-output": [0, 0],
              "plan-usage": [0, 0],
              "bonus-fuel": [0, 0],
            };
            (["tasks-output", "plan-usage", "bonus-fuel"] as FleetHoloKey[]).forEach((k) => {
              const v = worldMap[k].clone().project(camera);
              projected[k] = [
                Math.round(rect.left + ((v.x + 1) / 2) * rect.width),
                Math.round(rect.top + ((1 - v.y) / 2) * rect.height),
              ];
            });
            canvas.dataset.fleetHoloEmitters = JSON.stringify(projected);
          }
        }

        if (state.diegeticHandle) {
          state.diegeticHandle.update(dt, clock.elapsedTime, reducedMotionRef.current);
        }

        if (state.holoArtRuntime && deckIdRef.current === "holodeck") {
          state.holoArtRuntime.group.visible = state.stageGroup.children.length === 0;
          if (state.holoArtRuntime.group.visible) {
            state.holoArtRuntime.update(dt, clock.elapsedTime, reducedMotionRef.current);
          }
          if (state.holoArchRuntime && (!canvas.dataset.holodeckArchConsole || Math.round(clock.elapsedTime * 10) % 4 === 0)) {
            const rect = canvas.getBoundingClientRect();
            const v = new THREE.Vector3();
            state.holoArchRuntime.consoleHitbox.getWorldPosition(v);
            v.project(camera);
            const sx = Math.round(rect.left + ((v.x + 1) / 2) * rect.width);
            const sy = Math.round(rect.top + ((1 - v.y) / 2) * rect.height);
            canvas.dataset.holodeckArchConsole = JSON.stringify([sx, sy]);
          }
        }

        if (state.usageChartRuntime && deckIdRef.current === "engineering") {
          state.usageChartRuntime.setData(usageGraphRef.current);
          const isPortrait = camera.aspect < 0.75;
          state.usageChartRuntime.setCompact(isPortrait);
          if (isPortrait) {
            state.usageChartRuntime.group.position.set(0.70, 0.28, 1.2);
            state.usageChartRuntime.group.scale.setScalar(0.42);
            state.usageChartRuntime.group.rotation.y = -0.08;
          } else {
            // Right-side holographic graph table: pulled forward of the Bonus Fuel tank and turned to face the viewer
            state.usageChartRuntime.group.position.set(1.95, 0, 1.25);
            state.usageChartRuntime.group.scale.setScalar(0.82);
            state.usageChartRuntime.group.rotation.y = -0.12;
          }
          if (state.engineVatsRuntime) {
            const portraitGraphs = camera.aspect < 0.8;
            const specs: Array<[string, [number, number, number], [number, number, number]]> = portraitGraphs
              ? [
                  ["tasks-output", [-0.42, 2.42, 1.15], [-0.62, 3.74, -0.1]],
                  ["plan-usage", [0, 3.02, 0.85], [0, 3.08, 0.15]],
                  ["bonus-fuel", [0.42, 2.42, 1.15], [2.62, 3.74, -0.1]],
                ]
              : [];
            for (const key of ["tasks-output", "plan-usage", "bonus-fuel"]) {
              const eg = state.engineVatsRuntime.group.getObjectByName("ceiling-holo-emitter-" + key);
              if (!eg) continue;
              if (portraitGraphs) {
                const s = specs.find((x) => x[0] === key);
                if (s) eg.position.set(s[1][0], s[1][1], s[1][2]);
                eg.scale.setScalar(key === "plan-usage" ? 0.40 : 0.32);
                eg.rotation.y = 0;
              } else {
                const orig: Record<string, [number, number, number]> = {
                  "tasks-output": [-2.62, 3.74, -0.1],
                  "plan-usage": [0, 3.08, 0.15],
                  "bonus-fuel": [2.62, 3.74, -0.1],
                };
                const o = orig[key];
                eg.position.set(o[0], o[1], o[2]);
                eg.scale.setScalar(1);
                eg.rotation.y = key === "tasks-output" ? 0.26 : key === "bonus-fuel" ? -0.26 : 0;
              }
            }
          }
          state.usageChartRuntime.update(dt, clock.elapsedTime, reducedMotionRef.current);
          const colCount = String(state.usageChartRuntime.columns.length);
          if (canvas.dataset.usageColumns !== colCount) canvas.dataset.usageColumns = colCount;
        }

        if (state.fabPlannerRuntime && deckIdRef.current === "specialty-bays") {
          updateFabLabPlanner(state.fabPlannerRuntime, dt, clock.elapsedTime, reducedMotionRef.current);
          // Screen-space positions of racks / bins / slots (used by visual verification)
          if (Math.round(clock.elapsedTime * 10) % 3 === 0) {
            const pr = state.fabPlannerRuntime;
            const rect = canvas.getBoundingClientRect();
            const proj = (v: THREE.Vector3 | null) => {
              if (!v) return null;
              const q = v.clone().project(camera);
              return [Math.round(rect.left + ((q.x + 1) / 2) * rect.width), Math.round(rect.top + ((1 - q.y) / 2) * rect.height)];
            };
            const racks: Record<string, (number[] | null)> = {};
            pr.racks.forEach((rv, id) => {
              const v = new THREE.Vector3();
              rv.group.getWorldPosition(v);
              v.y += 0.45;
              racks[id] = proj(v);
            });
            const bins: Record<string, (number[] | null)> = {};
            pr.bins.forEach((bv, code) => {
              const v = new THREE.Vector3();
              bv.mesh.getWorldPosition(v);
              bins[code] = proj(v);
            });
            const slots: Record<string, (number[] | null)> = {};
            pr.slots.forEach((sv, slot) => {
              const v = new THREE.Vector3();
              sv.hit.getWorldPosition(v);
              slots[slot] = proj(v);
            });
            const furniture: Record<string, (number[] | null)> = {};
            pr.furniture.forEach((fv, id) => {
              const v = new THREE.Vector3();
              fv.group.getWorldPosition(v);
              v.y += 0.25;
              furniture[id] = proj(v);
            });
            canvas.dataset.fabScreen = JSON.stringify({ racks, furniture, bins, slots });
          }
        }

        if (state.fabLabRuntime && deckIdRef.current === "specialty-bays") {
          updateFabLabBasementLayer(
            state.fabLabRuntime,
            dt,
            clock.elapsedTime,
            reducedMotionRef.current
          );
        }

        if (state.discoRuntime) {
          updateDiscoLayer(
            state.discoRuntime,
            dt,
            clock.elapsedTime,
            reducedMotionRef.current,
            camera
          );
        }

        if (deckIdRef.current === "bridge" && state.bulkheadRuntime) {
          const discoP = state.discoRuntime
            ? state.discoRuntime.progress
            : discoActiveRef.current
              ? 1
              : 0;
          state.bulkheadRuntime.setBridgeDiscoProgress(
            discoP,
            scene,
            { ambient, keyLight, rimLight },
            { wallMat, floorMat, ceilingMat }
          );
          state.bulkheadRuntime.update(clock.elapsedTime, discoP, reducedMotionRef.current);
        }

        if (state.holodeckRuntime && deckIdRef.current === "holodeck") {
          const hr = state.holodeckRuntime;
          const beforePending = hr.pending;
          const beforeDone = hr.completed;
          updateHolodeckShowcase(hr, dt, clock.elapsedTime, holodeckRefs(), reducedMotionRef.current);
          if (beforePending !== hr.pending || beforeDone !== hr.completed || hr.sweepT >= 0) publishHolodeck();
        }

        renderer.render(scene, camera);
      };
      animate();

      return () => {
        window.removeEventListener("resize", onResize);
        window.removeEventListener("keydown", onFabLabKeyDown);
        unregisterFabLabBus();
        unregisterPlannerBus();
        unregisterHolodeckBus();
        fabLabPlannerBus.interactionLocked = false;
        canvas.removeEventListener("contextmenu", onContextMenu);
        canvas.removeEventListener("dblclick", onCanvasDblClick);
        canvas.removeEventListener("pointerdown", onPlannerPointerDownCapture, { capture: true });
        canvas.removeEventListener("pointerdown", onPointerDown);
        canvas.removeEventListener("pointermove", onPointerMove);
        canvas.removeEventListener("pointerup", onPointerUp);
        canvas.removeEventListener("pointercancel", onPointerUp);
        canvas.removeEventListener("wheel", onWheel);
        canvas.removeEventListener("pointerleave", onPointerLeave);
        clearGlobeTapTimer();
        planetariumBus.setGlobeInteractionLocked(false);
        planetariumBus.register(null);
        state.disposed = true;
        cancelAnimationFrame(state.rafId);
        if (state.warpCoreRuntime) {
          disposeWarpCoreLayer(state.warpCoreRuntime);
          state.warpCoreRuntime = null;
        }
        if (state.usageChartRuntime) {
          state.usageChartRuntime.dispose();
          state.usageChartRuntime = null;
        }
        if (state.fabPlannerRuntime) {
          disposeFabLabPlanner(state.fabPlannerRuntime);
          state.fabPlannerRuntime = null;
        }
        if (state.fabLabRuntime) {
          disposeFabLabBasementLayer(state.fabLabRuntime);
          state.fabLabRuntime = null;
        }
        if (state.bulkheadRuntime) {
          disposeStarfleetBulkheadLayer(state.bulkheadRuntime);
          state.bulkheadRuntime = null;
        }
        if (state.holodeckRuntime) {
          disposeHolodeckShowcaseRuntime(state.holodeckRuntime);
          state.holodeckRuntime = null;
        }
        disposeObject3D(scene);
        holoGridTex.dispose();
        holoFloorTex.dispose();
        renderer.dispose();
        engineRef.current = null;
      };
    }, []);

    // 2. Morph preset + 3D panels inside the SAME engine whenever deck/preset/panels change
    useEffect(() => {
      const palette = ROOM_PRESETS[preset];

      if (webglUnavailable) {
        if (canvasRef.current) {
          draw2DFallback(canvasRef.current, palette, deck.label);
        }
        onReadyRef.current?.(deck.id);
        return;
      }

      const eng = engineRef.current;
      if (!eng || eng.disposed) return;

      eng.scene.background = new THREE.Color(palette.bgHex);
      eng.scene.fog = new THREE.FogExp2(palette.fogHex, 0.042);

      eng.ambient.intensity = palette.ambientIntensity;
      eng.keyLight.color.setHex(palette.keyLightHex);
      eng.keyLight.intensity = palette.keyLightIntensity;
      eng.rimLight.color.setHex(palette.rimLightHex);
      eng.rimLight.intensity = palette.rimLightIntensity;

      // Rebuild ship-wide Starfleet bulkhead interior (STRICT EXEMPTION for Holodeck & Deck 7 Fab Lab)
      if (eng.bulkheadRuntime) {
        eng.bulkheadGroup.remove(eng.bulkheadRuntime.group);
        disposeStarfleetBulkheadLayer(eng.bulkheadRuntime);
        eng.bulkheadRuntime = null;
      }

      if (palette.holodeckGrid) {
        eng.legacyRibGroup.visible = true;

        eng.wallMat.color.setHex(0xffffff);
        eng.wallMat.map = eng.holoGridTex;
        eng.wallMat.emissive.setHex(0xfacc15);
        eng.wallMat.emissiveMap = eng.holoGridTex;
        eng.wallMat.emissiveIntensity = 0.48;

        eng.floorMat.color.setHex(0xffffff);
        eng.floorMat.map = eng.holoFloorTex;
        eng.floorMat.emissive.setHex(0xfacc15);
        eng.floorMat.emissiveMap = eng.holoFloorTex;
        eng.floorMat.emissiveIntensity = 0.45;

        eng.ceilingMat.color.setHex(0xffffff);
        eng.ceilingMat.map = eng.holoFloorTex;
        eng.ceilingMat.emissive.setHex(0xfacc15);
        eng.ceilingMat.emissiveMap = eng.holoFloorTex;
        eng.ceilingMat.emissiveIntensity = 0.35;
      } else {
        eng.legacyRibGroup.visible = false;
        const bh = buildStarfleetBulkheadLayer(deck.id, preset, palette, ROOM_RADIUS, ROOM_HEIGHT);
        eng.bulkheadGroup.add(bh.group);
        eng.bulkheadRuntime = bh;

        if (deck.id === "env-comms") {
          // Deck 6 Observatory: keep upper wall dark & open for celestial dome, lower bulkhead ring carries architecture
          eng.wallMat.color.setHex(palette.wallHex);
          eng.wallMat.map = null;
        } else {
          eng.wallMat.color.setHex(0xffffff);
          eng.wallMat.map = bh.wallTex;
        }
        eng.wallMat.emissive.setHex(0x000000);
        eng.wallMat.emissiveMap = null;
        eng.wallMat.emissiveIntensity = 0;

        eng.floorMat.color.setHex(0xffffff);
        eng.floorMat.map = bh.floorTex;
        eng.floorMat.emissive.setHex(0x000000);
        eng.floorMat.emissiveMap = null;
        eng.floorMat.emissiveIntensity = 0;

        eng.ceilingMat.color.setHex(deck.id === "bridge" ? 0x9aa4b2 : deck.id === "crew-computer" ? 0xb8cddb : palette.floorHex);
        eng.ceilingMat.map = null;
        eng.ceilingMat.emissive.setHex(0x000000);
        eng.ceilingMat.emissiveMap = null;
        eng.ceilingMat.emissiveIntensity = 0;

        if (deck.id === "bridge") {
          const initialDiscoP = discoActiveRef.current ? 1 : 0;
          bh.setBridgeDiscoProgress(
            initialDiscoP,
            eng.scene,
            { ambient: eng.ambient, keyLight: eng.keyLight, rimLight: eng.rimLight },
            { wallMat: eng.wallMat, floorMat: eng.floorMat, ceilingMat: eng.ceilingMat }
          );
        }
      }
      eng.wallMat.needsUpdate = true;
      eng.floorMat.needsUpdate = true;
      eng.ceilingMat.needsUpdate = true;
      eng.ceilingMesh.visible = deck.id !== "env-comms";
      eng.ribMat.color.setHex(palette.ribHex);

      // Tune floor finish for crisp Warp Core cyan reflections on Engineering
      eng.floorMat.roughness = palette.centerpiece === "warp-core" ? 0.32 : 0.62;
      eng.floorMat.metalness = palette.centerpiece === "warp-core" ? 0.52 : 0.35;
      eng.floorMat.needsUpdate = true;

      // Rebuild deck centerpiece
      if (eng.warpCoreRuntime) {
        disposeWarpCoreLayer(eng.warpCoreRuntime);
        eng.warpCoreRuntime = null;
      }
      if (eng.usageChartRuntime) {
        eng.usageChartRuntime.dispose();
        eng.usageChartRuntime = null;
      }
      if (eng.fabPlannerRuntime) {
        disposeFabLabPlanner(eng.fabPlannerRuntime);
        eng.fabPlannerRuntime = null;
      }
      if (eng.fabLabRuntime) {
        disposeFabLabBasementLayer(eng.fabLabRuntime);
        eng.fabLabRuntime = null;
        fabLabBus.emit({ type: "hover", zoneId: null, x: 0, y: 0 });
        fabLabBus.emit({ type: "select", zoneId: null });
      }
      // Deck 8 Holodeck Showcase environments (created only on the Holodeck)
      if (eng.holodeckRuntime && deck.id !== "holodeck") {
        disposeHolodeckShowcaseRuntime(eng.holodeckRuntime);
        eng.holodeckRuntime = null;
        restoreHolodeckRoom({
          roomShellGroup: eng.roomShellGroup,
          dynamicGroup: eng.dynamicGroup,
          panelGroup: eng.panelGroup,
          stageGroup: eng.stageGroup,
        });
        holodeckBus.reset();
      }
      if (deck.id === "holodeck" && !eng.holodeckRuntime) {
        const hr = createHolodeckShowcaseRuntime();
        eng.scene.add(hr.root);
        eng.holodeckRuntime = hr;
        applyHolodeckShowcasePreset(hr, "standby", {
          roomShellGroup: eng.roomShellGroup,
          dynamicGroup: eng.dynamicGroup,
          panelGroup: eng.panelGroup,
          stageGroup: eng.stageGroup,
        });
        holodeckBus.publish({ preset: "standby", transitioningTo: null, materializations: 0 });
      }
      while (eng.dynamicGroup.children.length > 0) {
        const child = eng.dynamicGroup.children[0];
        eng.dynamicGroup.remove(child);
        disposeObject3D(child);
      }
      if (eng.diegeticHandle) {
        eng.diegeticHandle.dispose();
        eng.diegeticHandle = null;
      }
      if (eng.engineVatsRuntime) {
        eng.engineVatsRuntime.dispose();
        eng.engineVatsRuntime = null;
      }
      if (eng.holoArchRuntime) {
        eng.holoArchRuntime.dispose();
        eng.holoArchRuntime = null;
      }
      if (eng.holoArtRuntime) {
        eng.holoArtRuntime.dispose();
        eng.holoArtRuntime = null;
      }

      const { group: centerpieceGroup, animated } = buildCenterpiece(palette);
      eng.dynamicGroup.add(centerpieceGroup);

      if (palette.centerpiece === "conference-table") {
        const rr = buildReadyRoomGlowUp();
        eng.dynamicGroup.add(rr.group);
        eng.diegeticHandle = rr;
      } else if (palette.centerpiece === "computer-core") {
        const cc = buildCrewCoreGlowUp();
        eng.dynamicGroup.add(cc.group);
        eng.diegeticHandle = cc;
      } else if (palette.centerpiece === "tactical-ring") {
        const tac = buildTacticalDefenseGlowUp();
        eng.dynamicGroup.add(tac.group);
        eng.diegeticHandle = tac;
      } else if (palette.centerpiece === "sensor-dome") {
        const ped = buildStellarPedestalGlowUp();
        eng.dynamicGroup.add(ped.group);
        eng.diegeticHandle = ped;
      } else if (palette.centerpiece === "holodeck-arch") {
        const activeArtId = holodeckBus.getSnapshot().artProgram;
        const artDef = HOLODECK_ART_PROGRAMS.find((p) => p.id === activeArtId);
        const archRt = buildRelocatedHolodeckArch(artDef?.shortLabel ?? "Ribbon");
        eng.dynamicGroup.add(archRt.group);
        eng.holoArchRuntime = archRt;

        const artRt = buildHolodeckComputerArt(activeArtId);
        eng.dynamicGroup.add(artRt.group);
        eng.holoArtRuntime = artRt;
        eng.holoArtProgram = activeArtId;
        if (canvasRef.current) canvasRef.current.dataset.holodeckArt = activeArtId;

        const holoPad = buildCentralHoloPedestal({
          accentHex: 0xfacc15,
          secondaryHex: 0x38bdf8,
          accentCss: "#facc15",
          position: [0, 0, -0.9],
          scale: 0.9,
          idleBeam: true,
        });
        eng.dynamicGroup.add(holoPad.group);
        eng.diegeticHandle = holoPad;
      } else if (palette.centerpiece === "warp-core") {
        const wc = buildWarpCoreLayer(ROOM_HEIGHT);
        eng.dynamicGroup.add(wc.group);
        eng.warpCoreRuntime = wc;
        updateWarpCoreLayer(wc, 0.016, eng.elapsedNow, engineeringLoadRef.current, reducedMotionRef.current);

        const vats = buildEngineRoomVats(usageGraphRef.current, fleetTelemetryRef.current);
        eng.dynamicGroup.add(vats.group);
        eng.engineVatsRuntime = vats;

        const chart = buildUsageColumnChart({ maxHeight: 1.55, spacing: 0.62, scale: 0.6, emitterConsole: true });
        chart.group.position.set(2.55, 0, -0.7);
        chart.group.rotation.y = -0.35;
        chart.setData(usageGraphRef.current);
        eng.scene.add(chart.group);
        eng.usageChartRuntime = chart;
      } else if (palette.centerpiece === "hangar-gantry") {
        const fl = buildFabLabBasementLayer();
        fl.modelRoot.scale.setScalar(1.22);
        eng.dynamicGroup.add(fl.group);
        eng.fabLabRuntime = fl;
        eng.fabPlannerState = loadPlannerState();
        eng.fabPlannerSel = null;
        eng.fabPlannerMovingBin = null;
        eng.fabPlannerMenuOpen = false;
        eng.fabPlannerMoveMode = false;
        eng.fabPlannerAnchor = null;
        const planner = createFabLabPlannerRuntime(fl.modelRoot, eng.fabPlannerState);
        syncFabLabPlanner(planner, eng.fabPlannerState);
        eng.fabPlannerRuntime = planner;
        fabLabPlannerBus.publish({
          state: eng.fabPlannerState,
          selection: null,
          movingBin: null,
          menuOpen: false,
          moveMode: false,
          anchorScreen: null,
          message: eng.fabPlannerMsg,
        });
        canvasRef.current?.setAttribute("data-fab-move-mode", "off");
        canvasRef.current?.setAttribute(
          "data-fab-planner",
          JSON.stringify({
            racks: eng.fabPlannerState.racks.map((r) => ({ id: r.id, cx: Math.round(r.cx), cz: Math.round(r.cz), rot: r.rot })),
            furniture: (eng.fabPlannerState.furniture ?? []).map((f) => ({
              id: f.id,
              label: f.label,
              cx: Math.round(f.cx),
              cz: Math.round(f.cz),
              rotDeg: f.rotDeg,
              w: f.widthIn,
              d: f.depthIn,
            })),
            bins: eng.fabPlannerState.bins.map((b) => b.code + "@" + (b.slot ?? "floor")),
            selection: null,
            movingBin: null,
            menuOpen: false,
            moveMode: false,
          })
        );
        eng.targetYaw = -0.34;
        eng.targetPitch = 0.52;
        eng.targetDist = 3.55;
        eng.fabTargetPanX = 0;
        eng.fabTargetPanY = 0;
        eng.fabTargetPanZ = 0;
        if (reducedMotionRef.current) {
          eng.camYaw = -0.34;
          eng.camPitch = 0.52;
          eng.camDist = 3.55;
          eng.fabPanX = 0;
          eng.fabPanY = 0;
          eng.fabPanZ = 0;
        }
        updateFabLabBasementLayer(fl, 0.016, eng.elapsedNow, reducedMotionRef.current);
      }
      eng.animated = animated;

      // Rebuild 3D clickable display panels / pushed-back holographic consoles
      for (const hc of eng.holoConsoles) {
        hc.dispose();
      }
      eng.holoConsoles = [];
      while (eng.panelGroup.children.length > 0) {
        const child = eng.panelGroup.children[0];
        eng.panelGroup.remove(child);
        disposeObject3D(child);
      }
      eng.panelMeshes = [];

      if (deck.id === "bridge") {
        // Unified 90° curved panoramic viewscreen replaces the smaller separate back-wall screens on the Bridge
        const vsMesh = eng.bulkheadRuntime?.viewscreenMesh;
        if (vsMesh) {
          vsMesh.userData.moduleId = "bridge-overview";
          eng.panelMeshes.push(vsMesh);
        }
      } else {
        // Ship-wide 5S: front/back wall behind the centerpiece stays clear. All module tags live together
        // on ONE side console (Deck 3: left side; the right side holds the holographic graph table).
        if (panels.length > 0) {
          const tagConsole = buildConsolidatedTagConsole({
            tags: panels.map((panel) => ({ label: panel.label, moduleId: panel.moduleId })),
            accentHex: palette.accentHex,
            accentCss: palette.cssAccent,
            secondaryCss: palette.cssSecondary,
            dimMode: deck.id === "env-comms",
          });
          // Left-side foreground spot, fully inside the default camera frame and angled toward the viewer
          if (deck.id === "specialty-bays") {
            tagConsole.group.position.set(-1.7, 0.0, -1.3);
            tagConsole.group.rotation.y = -0.15;
            tagConsole.group.scale.setScalar(0.62);
          } else {
            tagConsole.group.position.set(-3.25, 0, -0.9);
            tagConsole.group.rotation.y = 0.58;
          }
          eng.panelGroup.add(tagConsole.group);
          eng.holoConsoles.push(tagConsole);
          eng.panelMeshes.push(...tagConsole.hitMeshes);
        }
      }

      if (deck.id !== "specialty-bays") {
        eng.targetYaw = 0;
        eng.targetPitch = deck.id === "ready-room" ? 0.14 : pitchLimitsRef.current.defaultPitchRad;
        eng.targetDist = deck.id === "bridge" ? 5.35 : deck.id === "ready-room" ? 4.95 : 4.55;
      }

      // Render one immediate frame and signal ready
      eng.renderer.render(eng.scene, eng.camera);
      onReadyRef.current?.(deck.id);
    }, [deck.id, deck.label, preset, panels, webglUnavailable]);

    // 2b. Sync dynamic Holodeck Prototype projection & Crew / Computer Core avatar stage
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng || eng.disposed || webglUnavailable) return;

      while (eng.stageGroup.children.length > 0) {
        const child = eng.stageGroup.children[0];
        eng.stageGroup.remove(child);
        disposeObject3D(child);
      }
      eng.stageBob = [];

      if (deck.id === "holodeck" && holodeckProjection) {
        const proj = buildHolodeckProjectHologram(holodeckProjection.id, holodeckProjection.accentHex);
        eng.stageGroup.add(proj.group);
        for (const t of proj.bobTargets) eng.stageBob.push(t);
        if (eng.holoArtRuntime) eng.holoArtRuntime.group.visible = false;
        if (canvasRef.current) canvasRef.current.dataset.holodeckHologram = holodeckProjection.id;
      } else if (deck.id === "holodeck") {
        if (eng.holoArtRuntime) eng.holoArtRuntime.group.visible = true;
        if (canvasRef.current) canvasRef.current.dataset.holodeckHologram = "";
      } else if (deck.id === "crew-computer" && coreSelectedAvatar) {
        const hue = coreSelectedAvatar.look.kind === "generic" ? coreSelectedAvatar.look.hue : 262;
        const accentColor = new THREE.Color(`hsl(${hue}, 82%, 64%)`);

        // Glowing floor aura ring under materialized bot avatar
        const auraRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.88, 0.032, 10, 48),
          new THREE.MeshBasicMaterial({ color: accentColor, transparent: true, opacity: 0.85 })
        );
        auraRing.rotation.x = Math.PI / 2;
        auraRing.position.set(0, 0.34, -0.8);
        eng.stageGroup.add(auraRing);
        eng.stageBob.push(auraRing);
        auraRing.userData.coreRing = true;
        auraRing.userData.baseY = 0.34;

        // Centered crew avatar badge: neutral Privacy-Wall emblem, or the bot's live avatar.
        // NetDiver anime cel artwork is never drawn here (it stays in NetDiver only).
        const look = coreSelectedAvatar.look;
        const slotMatch = /slot-(\d+)$/i.exec(coreSelectedAvatar.botId);
        const slotNum =
          look.kind === "generic" ? look.slot : slotMatch ? parseInt(slotMatch[1], 10) : 0;
        const fallbackTex = makeCoreAvatarBadgeTexture(hue, coreSelectedAvatar.status, slotNum, null);
        const avatarMat = new THREE.MeshBasicMaterial({
          map: fallbackTex,
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const avatarPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), avatarMat);
        avatarPlane.position.set(0, 1.92, -0.8);
        avatarPlane.userData.baseY = 1.92;
        eng.stageGroup.add(avatarPlane);
        eng.stageBob.push(avatarPlane);
        eng.coreEmoteAt = eng.elapsedNow;
        document.documentElement.setAttribute("data-core-emote", coreSelectedAvatar.botId);
        avatarPlane.userData.coreAvatar = true;

        const liveUrl = liveCoreAvatarUrl(look);
        const animeSkipped = look.kind === "mascot" && !liveUrl;
        avatarPlane.userData.coreAvatarArt = liveUrl
          ? "loading"
          : animeSkipped
          ? "neutral-anime-kept-in-netdiver"
          : "neutral";
        document.documentElement.setAttribute(
          "data-core-avatar-art",
          avatarPlane.userData.coreAvatarArt as string
        );
        if (liveUrl) {
          const stageGroup = eng.stageGroup;
          const loader = new THREE.TextureLoader();
          loader.setCrossOrigin("anonymous");
          loader.load(
            liveUrl,
            (loadedTex) => {
              const stillShown = !eng.disposed && avatarPlane.parent === stageGroup;
              const img = loadedTex.image as
                | (CanvasImageSource & { width: number; height: number })
                | undefined;
              if (!stillShown || !img || !img.width) {
                loadedTex.dispose();
                if (stillShown) {
                  avatarPlane.userData.coreAvatarArt = "neutral";
                  document.documentElement.setAttribute("data-core-avatar-art", "neutral");
                }
                return;
              }
              let badge: THREE.CanvasTexture;
              try {
                badge = makeCoreAvatarBadgeTexture(hue, coreSelectedAvatar.status, slotNum, img);
              } catch {
                loadedTex.dispose();
                avatarPlane.userData.coreAvatarArt = "neutral";
                document.documentElement.setAttribute("data-core-avatar-art", "neutral");
                return;
              }
              loadedTex.dispose();
              avatarMat.map = badge;
              avatarMat.needsUpdate = true;
              fallbackTex.dispose();
              avatarPlane.userData.coreAvatarArt = "live-avatar";
              document.documentElement.setAttribute("data-core-avatar-art", "live-avatar");
              eng.renderer.render(eng.scene, eng.camera);
            },
            undefined,
            () => {
              // Graceful fallback to the neutral emblem; never throw or spam console
              if (!eng.disposed && avatarPlane.parent === stageGroup) {
                avatarPlane.userData.coreAvatarArt = "neutral";
                document.documentElement.setAttribute("data-core-avatar-art", "neutral");
              }
            }
          );
        }
      }

      eng.renderer.render(eng.scene, eng.camera);
    }, [deck.id, holodeckProjection, coreSelectedAvatar, webglUnavailable]);

    const crewMembers = crewLayer?.crew;

    // 3. Sync optional Bridge 3D crew layer (Deck 1 only; 0 crew on Decks 2-8)
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng || eng.disposed || webglUnavailable) return;

      const rebuildCrew = (members: BridgeCrewMember[]) => {
        if (eng.crewRuntime) {
          eng.crewGroup.remove(eng.crewRuntime.group);
          disposeCrewLayer(eng.crewRuntime);
          eng.crewRuntime = null;
        }
        if (deck.id !== "bridge" || members.length === 0) return;
        const runtime = buildCrewLayer(members, crewLayerRef.current?.selectedBotId ?? null);
        eng.crewGroup.add(runtime.group);
        eng.crewRuntime = runtime;
        eng.renderer.render(eng.scene, eng.camera);
      };

      rebuildCrew(deck.id === "bridge" && crewMembers ? crewMembers : []);

      if (deck.id === "bridge" && onCrewLayerReadyRef.current) {
        onCrewLayerReadyRef.current({
          setCrew: (nextCrew) => rebuildCrew(nextCrew),
          focusCrew: (botId) => {
            const rig = eng.crewRuntime?.rigs.find((r) => r.botId === botId);
            if (!rig) return;
            if (eng.crewRuntime) triggerCrewEmote(eng.crewRuntime, botId, eng.elapsedNow);
            const pos = rig.root.position;
            eng.targetYaw = Math.atan2(pos.x, Math.max(0.5, pos.z + 2.5)) * 0.55;
            eng.targetPitch = 0.14;
          },
        });
      }
    }, [deck.id, crewMembers, webglUnavailable]);

    // 3b. Sync Decks 2-8 central holographic emitter focus projection when a console is clicked
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng || eng.disposed || webglUnavailable) return;
      if (deck.id !== "bridge") {
        eng.diegeticHandle?.setFocused?.(focusedModuleLabel ?? null);
        eng.renderer.render(eng.scene, eng.camera);
      }
    }, [deck.id, focusedModuleLabel, webglUnavailable]);

    // 3c. Sync Decks 2-8 Privacy-Wall-clean lived-in deck-owner crew presence (off to the side, never blocking sightlines)
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng || eng.disposed || webglUnavailable) return;

      if (eng.deckCrewRuntime) {
        eng.crewGroup.remove(eng.deckCrewRuntime.group);
        eng.deckCrewRuntime.dispose();
        disposeObject3D(eng.deckCrewRuntime.group);
        eng.deckCrewRuntime = null;
      }

      if (deck.id !== "bridge" && deckCrew && deckCrew.length > 0) {
        const presence = buildDeckCrewPresence(deck.id, deckCrew);
        eng.crewGroup.add(presence.group);
        eng.deckCrewRuntime = presence;
        eng.renderer.render(eng.scene, eng.camera);
      }
    }, [deck.id, deckCrew, webglUnavailable]);

    // 4. Sync Deck 6 true 3D holographic planetarium ceiling dome + Full 3D Celestial Sphere + 4-Way Central Globe
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng || eng.disposed || webglUnavailable) return;

      if (deck.id !== "env-comms" && eng.sphereMode) {
        planetariumBus.setSphereMode(false);
      }

      if (eng.planetariumRuntime) {
        eng.planetariumGroup.remove(eng.planetariumRuntime.group);
        disposePlanetariumLayer(eng.planetariumRuntime);
        eng.planetariumRuntime = null;
      }
      if (eng.celestialSphereRuntime) {
        eng.celestialSphereGroup.remove(eng.celestialSphereRuntime.group);
        disposePlanetariumLayer(eng.celestialSphereRuntime);
        eng.celestialSphereRuntime = null;
      }

      if (deck.id === "env-comms" && planetarium && planetarium.stars.length > 0) {
        const runtime = buildPlanetariumLayer(planetarium, ROOM_RADIUS, ROOM_HEIGHT, constellationLabels);
        eng.planetariumGroup.add(runtime.group);
        eng.planetariumRuntime = runtime;
        setPlanetariumLabelsVisible(runtime, planetariumBus.getLabels());

        const sphereConfig = fullSky && fullSky.stars.length > 0 ? fullSky : planetarium;
        const sphereRuntime = buildCelestialSphereLayer(sphereConfig, constellationLabels);
        eng.celestialSphereGroup.add(sphereRuntime.group);
        eng.celestialSphereRuntime = sphereRuntime;
        setPlanetariumLabelsVisible(sphereRuntime, planetariumBus.getLabels());

        if (!eng.centralGlobeRuntime) {
          const globeRt = buildCentralGlobeRuntime();
          eng.centralGlobeGroup.add(globeRt.group);
          eng.centralGlobeRuntime = globeRt;
          if (eng.pendingGlobeSpec) {
            applyCentralGlobeData(globeRt, eng.pendingGlobeSpec);
          }
        }
        eng.centralGlobeGroup.visible = !eng.sphereMode;
        eng.renderer.render(eng.scene, eng.camera);
      } else {
        if (eng.centralGlobeRuntime) {
          eng.centralGlobeGroup.remove(eng.centralGlobeRuntime.group);
          disposeCentralGlobe(eng.centralGlobeRuntime);
          eng.centralGlobeRuntime = null;
        }
      }
    }, [deck.id, planetarium, fullSky, constellationLabels, webglUnavailable]);

    // 5. Bridge-only disco ball layer (Party Mode). Built lazily on first Bridge visit.
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng || eng.disposed || webglUnavailable) return;
      const canvas = canvasRef.current;
      if (deck.id !== "bridge") {
        if (eng.discoRuntime) setDiscoActive(eng.discoRuntime, false, true);
        if (canvas) delete canvas.dataset.disco;
        return;
      }
      if (!eng.discoRuntime) {
        const runtime = buildDiscoLayer();
        eng.discoGroup.add(runtime.group);
        eng.discoRuntime = runtime;
      }
      setDiscoActive(eng.discoRuntime, discoActive, reducedMotionRef.current);
      if (eng.bulkheadRuntime) {
        eng.bulkheadRuntime.setBridgeDiscoProgress(
          eng.discoRuntime.progress,
          eng.scene,
          { ambient: eng.ambient, keyLight: eng.keyLight, rimLight: eng.rimLight },
          { wallMat: eng.wallMat, floorMat: eng.floorMat, ceilingMat: eng.ceilingMat }
        );
      }
      if (canvas) canvas.dataset.disco = discoActive ? "on" : "off";
      eng.renderer.render(eng.scene, eng.camera);
    }, [deck.id, discoActive, webglUnavailable]);

    const isPlanetariumActive = deck.id === "env-comms" && Boolean(planetarium);

    return (
      <div
        ref={containerRef}
        data-planetarium={isPlanetariumActive ? "3d" : undefined}
        className="relative h-full w-full overflow-hidden select-none"
        style={{ touchAction: "none" }}
      >
        <canvas
          ref={canvasRef}
          data-engine="shared-room"
          data-deck={deck.id}
          data-preset={preset}
          data-crew-count={String(activeCrewCount)}
          data-pitch-max={String(effectivePitchLimits.maxPitchRad)}
          data-planetarium-stars={isPlanetariumActive && planetarium ? String(planetarium.stars.length) : undefined}
          data-planetarium-edges={isPlanetariumActive && planetarium ? String(planetarium.edges.length) : undefined}
          aria-label={deck.label + " 3D room"}
          className="block h-full w-full cursor-grab active:cursor-grabbing"
        />

        {webglUnavailable && (
          <div className="pointer-events-none absolute inset-x-3 top-20 flex flex-wrap justify-center gap-2">
            {panels.map((p) => (
              <button
                key={p.moduleId}
                type="button"
                data-action={"fallback-open-" + p.moduleId}
                onClick={() => onPanelActivate(p.moduleId)}
                className="pointer-events-auto min-h-[44px] rounded-xl border border-amber-400/50 bg-slate-950/90 px-3.5 py-2 text-xs font-semibold tracking-wide text-amber-200 shadow-lg"
              >
                {p.label}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }
);
