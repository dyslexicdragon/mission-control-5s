"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type {
  AlertLevel,
  DeckChangeSource,
  DeckId,
  DeckShellProps,
  ModuleId,
} from "@/contracts/loop1";
import {
  DECK6_PITCH_LIMITS,
  LOOP1_PITCH_LIMITS,
  PANE_TIMING,
  type BridgeDressingHandle,
  type NeedsYouActionId,
} from "@/contracts/loop2";
import type { ExtendedAudioBus } from "@/audio/AudioBus";
import {
  SharedRoomEngine,
  type SharedRoomEngineLoop3Handle,
} from "@/engine/SharedRoomEngine";
import { buildRoomPanels, MODULE_LABELS } from "@/engine/roomPresets";
import { DeckModule } from "@/components/DeckModule";
import { MsdDeckJumper } from "@/components/MsdDeckJumper";
import { usePaneState } from "@/panes/usePaneState";
import { WindowPane } from "@/panes/WindowPane";
import { NetDiverToggle } from "@/netdiver/NetDiverToggle";
import { NetDiverOverlay } from "@/netdiver/NetDiverOverlay";
import { TaskWorkerBotOverlay } from "@/netdiver/TaskWorkerBotOverlay";
import { useInAppTaskWorkerTriggers } from "@/netdiver/useInAppTaskWorkerTriggers";
import { BridgeCrewProxies } from "@/bridge/BridgeCrewProxies";
import { DiscoToggle } from "@/bridge/DiscoToggle";
import { WarpDriveToggle } from "@/bridge/WarpDriveToggle";
import { setBridgeWarpEngaged } from "@/engine/starfleetBulkhead3d";
import { DiscoTransportBar } from "@/bridge/DiscoTransportBar";
import { getDiscoAudio } from "@/audio/discoAudio";
import { setWarpCoreTelemetryLoad } from "@/engine/warpCore3d";
import { NeedsYouGlance } from "@/bridge/NeedsYouGlance";
import { ApprovalCard } from "@/bridge/ApprovalCard";
import { CrewChatDrawer } from "@/bridge/CrewChatDrawer";
import type { Loop3CrewChatThread, UseLoop2DataResult } from "@/bridge/useLoop2Data";
import type { UseLoop3EnvDataResult } from "@/planetarium/useLoop3EnvData";
import type { UseUsageGraph3DResult } from "@/usage3d/useUsageGraph3D";
import { SensorChyron } from "@/planetarium/SensorChyron";
import { PlanetariumInstrument } from "@/planetarium/PlanetariumInstrument";
import { FabLabInspector } from "@/fablab/FabLabInspector";
import { FabLabPlannerToolbar } from "@/fablab/FabLabPlannerToolbar";
import { planetariumBus } from "@/planetarium/planetariumBus";
import { HolodeckShowcaseBay } from "@/holodeck/HolodeckShowcaseBay";
import type { HolodeckPrototypeDef } from "@/holodeck/prototypes";
import { CrewCoreStage } from "@/crewcore/CrewCoreStage";
import { useFleetTelemetry } from "@/engineering/useFleetTelemetry";
import { FleetTelemetryConsole } from "@/engineering/FleetTelemetryConsole";
import {
  BridgeHudTile,
  BridgeTileRestoreChips,
  useBridgeTiles,
  type BridgeTileId,
} from "@/bridge/BridgeHudTile";

export type HudLayoutMode = "full" | "corner" | "clean";
const HUD_MODE_KEY = "mc-hud-layout-mode";
const HUD_PREV_KEY = "mc-hud-layout-prev";

export interface ExtendedDeckShellProps extends DeckShellProps {
  audio: ExtendedAudioBus;
  onToggleQueueItem?: (id: string) => void;
  undoQueueItem?: { id: string; title: string } | null;
  onUndoQueueItem?: () => void;
  loop2: UseLoop2DataResult;
  loop3Env: UseLoop3EnvDataResult;
  loop3Usage: UseUsageGraph3DResult;
}

/**
 * NO SETTINGS BUTTON / KEY RULE (Intentional Architectural Policy):
 * Mission Control 5S intentionally has ZERO Settings buttons, gear icons, or
 * Settings keyboard shortcuts anywhere in the shell or decks. All configuration,
 * preferences, and deck behavior changes happen directly through the user's
 * Grok Bots — never through an in-app Settings menu.
 */
export function DeckShell({
  deck,
  data,
  audio,
  onJump,
  onToggleQueueItem,
  undoQueueItem,
  onUndoQueueItem,
  loop2,
  loop3Env,
  loop3Usage,
}: ExtendedDeckShellProps) {
  const engineRef = useRef<SharedRoomEngineLoop3Handle | null>(null);
  const bridgeHandleRef = useRef<BridgeDressingHandle | null>(null);
  const prevDeckRef = useRef<DeckId>(deck.id);

  const [openModule, setOpenModule] = useState<ModuleId | null>(null);
  const [msdOpen, setMsdOpen] = useState(false);
  const [muted, setMuted] = useState<boolean>(() => audio.isMuted());
  const [reducedMotion, setReducedMotion] = useState(false);
  useInAppTaskWorkerTriggers();
  const [readyDeck, setReadyDeck] = useState<DeckId | null>(null);
  const [alertPreview, setAlertPreview] = useState<AlertLevel | undefined>(undefined);

  // Loop 2 Bridge-only state
  const [selectedBotId, setSelectedBotId] = useState<string | null>(null);
  const [crewChatOpen, setCrewChatOpen] = useState(false);
  const [crewChatData, setCrewChatData] = useState<Loop3CrewChatThread | null>(null);
  const [celestialSphereOn, setCelestialSphereOn] = useState(false);

  useEffect(() => {
    setCelestialSphereOn(planetariumBus.getSphereMode());
    return planetariumBus.subscribe((e) => {
      if (e.type === "sphereMode") setCelestialSphereOn(e.active);
    });
  }, []);
  const [inspectedCardId, setInspectedCardId] = useState<string | null>(null);
  const [needsYouAllOpen, setNeedsYouAllOpen] = useState(false);
  // Bridge Disco / Party Mode (OFF = Crew at Stations, the default)
  const [discoOn, setDiscoOn] = useState(false);
  // Bridge Warp Drive (cosmetic viewscreen starfield): OFF = impulse, ON = warp streaks
  const [warpOn, setWarpOn] = useState(false);
  // Holodeck active projected prototype (null = arch idle)
  const [activeHolodeckProto, setActiveHolodeckProto] = useState<HolodeckPrototypeDef | null>(null);
  // Crew / Computer Core selected bot (null = completely empty center stage & zero pillar panes)
  const [coreSelectedBotId, setCoreSelectedBotId] = useState<string | null>(null);

  // Loop 3.1 HUD layout: "full" (default) -> "corner" (corner dock) -> "clean" (Hide UI / clean 3D view)
  const [hudMode, setHudMode] = useState<HudLayoutMode>("full");
  const lastVisibleHudRef = useRef<"full" | "corner">("full");
  // Bridge HUD tiles: individually closable + draggable
  const bridgeTiles = useBridgeTiles();

  const isBridge = deck.id === "bridge";

  useEffect(() => {
    if (!isBridge) {
      setWarpOn(false);
      setBridgeWarpEngaged(false);
    }
  }, [isBridge]);

  const isEngineering = deck.id === "engineering";
  const fleetTelemetry = useFleetTelemetry(isEngineering);
  const effectiveUsageGraph = useMemo(() => {
    if (!isEngineering) return loop3Usage.data;
    const usedPct = fleetTelemetry.planUsage.weekly.weeklyLimitUsedPct;
    if (!Number.isFinite(usedPct)) return loop3Usage.data;
    return {
      ...loop3Usage.data,
      summary: {
        ...loop3Usage.data.summary,
        usedPct,
      },
    };
  }, [isEngineering, loop3Usage.data, fleetTelemetry.planUsage.weekly.weeklyLimitUsedPct]);
  const isEnvComms = deck.id === "env-comms";
  const isHolodeck = deck.id === "holodeck";
  const isSpecialtyBays = deck.id === "specialty-bays";
  const isCrewCore = deck.id === "crew-computer";
  const activePitchLimits = isEnvComms ? DECK6_PITCH_LIMITS : LOOP1_PITCH_LIMITS;
  // Deck 6: the Live Chyron bar stays pinned on screen, so its redundant "Live Chyron" tab / wall panel is filtered out.
  const panels = useMemo(
    () =>
      buildRoomPanels(
        deck.id === "env-comms"
          ? deck.primaryModules.filter((m) => m !== "env-chyron")
          : deck.primaryModules
      ),
    [deck.id, deck.primaryModules]
  );

  // Bridge WindowPane state machines (closed by default)
  const bridgeModulePane = usePaneState({ reducedMotion });
  const needsYouPane = usePaneState({ reducedMotion });
  const closeBridgeModulePane = bridgeModulePane.close;
  const closeNeedsYouPane = needsYouPane.close;

  // Restore persisted HUD layout (client only; default stays "full" for SSR + existing checks)
  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(HUD_MODE_KEY) ?? window.localStorage.getItem(HUD_MODE_KEY);
      const prev = window.sessionStorage.getItem(HUD_PREV_KEY) ?? window.localStorage.getItem(HUD_PREV_KEY);
      if (prev === "corner" || prev === "full") lastVisibleHudRef.current = prev;
      if (saved === "corner" || saved === "clean") setHudMode(saved);
    } catch {
      /* storage unavailable: keep default */
    }
  }, []);

  const applyHudMode = useCallback(
    (next: HudLayoutMode) => {
      audio.unlock();
      audio.playUi("ui-click");
      if (next !== "clean") lastVisibleHudRef.current = next;
      setHudMode(next);
      try {
        for (const store of [window.sessionStorage, window.localStorage]) {
          store.setItem(HUD_MODE_KEY, next);
          store.setItem(HUD_PREV_KEY, lastVisibleHudRef.current);
        }
      } catch {
        /* ignore */
      }
    },
    [audio]
  );

  const toggleCleanView = useCallback(() => {
    applyHudMode(hudMode === "clean" ? lastVisibleHudRef.current : "clean");
  }, [applyHudMode, hudMode]);

  const toggleCornerDock = useCallback(() => {
    applyHudMode(hudMode === "corner" ? "full" : "corner");
  }, [applyHudMode, hudMode]);

  // Desktop keyboard shortcut: H toggles Clean 3D View <-> previous visible HUD mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "h" && e.key !== "H") return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t) {
        const tag = t.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || t.isContentEditable) return;
      }
      e.preventDefault();
      toggleCleanView();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleCleanView]);

  // Optional preview deep-link: /deck/bridge?disco=1 starts in Party Mode (silent until a tap)
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (new URLSearchParams(window.location.search).get("disco") === "1") {
      setDiscoOn(true);
    }
  }, []);

  // Leaving the Bridge (or unmounting) always stops disco audio and resets Party Mode
  useEffect(() => {
    if (!isBridge) {
      getDiscoAudio().stop();
      setDiscoOn(false);
    }
  }, [isBridge]);
  useEffect(() => {
    return () => {
      getDiscoAudio().stop();
    };
  }, []);

  // Sync mute state
  useEffect(() => {
    setMuted(audio.isMuted());
    return audio.subscribe(() => setMuted(audio.isMuted()));
  }, [audio]);

  // Derive live Engineering Warp Core telemetry load (0.18..1.0) from PC health & usage
  const engineeringLoad = useMemo(() => {
    const pctMatches: number[] = [];
    let onlineCount = 0;
    for (const pc of data.pcHealth) {
      if (pc.state === "online") onlineCount += 1;
      const m = pc.detail.match(/(\d+(?:\.\d+)?)\s*%/);
      if (m) pctMatches.push(Math.max(0, Math.min(100, Number(m[1]))));
    }
    const pcLoad = pctMatches.length > 0
      ? pctMatches.reduce((a, b) => a + b, 0) / pctMatches.length / 100
      : onlineCount > 0
        ? 0.28 + Math.min(0.25, onlineCount * 0.08)
        : 0.25;
    const usageLoad = Number.isFinite(data.usage.usedPct)
      ? Math.max(0, Math.min(1, data.usage.usedPct / 100))
      : 0.3;
    return Math.max(0.18, Math.min(1.0, pcLoad * 0.6 + usageLoad * 0.4));
  }, [data.pcHealth, data.usage.usedPct]);

  useEffect(() => {
    setWarpCoreTelemetryLoad(engineeringLoad);
  }, [engineeringLoad]);

  // Per-deck ambient audio layer with ~600 ms crossfade + Bridge Disco ducking
  useEffect(() => {
    audio.setAmbientDeck(deck.id);
  }, [audio, deck.id]);

  useEffect(() => {
    audio.setAmbientDucking(isBridge && discoOn);
  }, [audio, isBridge, discoOn]);

  // Detect prefers-reduced-motion
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  // Close open module panel & drawers when deck changes + trigger 3D scene audio cue
  useEffect(() => {
    const prev = prevDeckRef.current;
    if (prev !== deck.id) {
      setOpenModule(null);
      closeBridgeModulePane();
      closeNeedsYouPane();
      setCrewChatOpen(false);
      setInspectedCardId(null);
      setNeedsYouAllOpen(false);
      setActiveHolodeckProto(null);
      setCoreSelectedBotId(null);
      if (deck.id === "holodeck") {
        audio.playScene("holodeck-materialize", "3d-moment");
      } else if (prev === "holodeck") {
        audio.playScene("holodeck-dematerialize", "3d-moment");
      } else {
        audio.playScene("deck-transition", "3d-moment");
      }
      prevDeckRef.current = deck.id;
    }
  }, [deck.id, audio, closeBridgeModulePane, closeNeedsYouPane]);

  // Escape key closes open module panel or MSD cleanly on Decks 2-8 (WindowPane handles Escape on Bridge)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (msdOpen) {
          audio.playUi("ui-click");
          setMsdOpen(false);
        } else if (!isBridge && openModule) {
          audio.playScene("panel-close-3d", "3d-moment");
          setOpenModule(null);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [msdOpen, openModule, isBridge, audio]);

  const handlePanelActivate = useCallback(
    (moduleId: ModuleId) => {
      audio.unlock();
      if (isBridge) {
        audio.playUi("ui-click");
        if (openModule === moduleId && bridgeModulePane.isOpenOrOpening) {
          audio.playScene("panel-close-3d", "3d-moment");
          bridgeModulePane.close();
        } else {
          audio.playScene("panel-open-3d", "3d-moment");
          setOpenModule(moduleId);
          bridgeModulePane.open();
        }
        return;
      }

      if (openModule === moduleId) {
        audio.playScene("panel-close-3d", "3d-moment");
        setOpenModule(null);
      } else {
        audio.playScene("panel-open-3d", "3d-moment");
        setOpenModule(moduleId);
      }
    },
    [audio, isBridge, openModule, bridgeModulePane]
  );

  const handleClosePanel = useCallback(() => {
    audio.playScene("panel-close-3d", "3d-moment");
    if (isBridge) {
      bridgeModulePane.close();
    } else {
      setOpenModule(null);
    }
  }, [audio, isBridge, bridgeModulePane]);

  const handleSelectCrew = useCallback(
    (botId: string) => {
      audio.unlock();
      audio.playScene("panel-open-3d", "3d-moment");
      setSelectedBotId(botId);
      setCrewChatOpen(true);
      bridgeHandleRef.current?.focusCrew(botId);
      void loop2.loadCrewChat(botId).then((chat) => {
        setCrewChatData(chat);
      });
    },
    [audio, loop2]
  );

  const handleOpenNeedsYouCard = useCallback(
    (cardId: string) => {
      audio.unlock();
      audio.playScene("panel-open-3d", "3d-moment");
      setInspectedCardId(cardId);
      setNeedsYouAllOpen(false);
      needsYouPane.open();
    },
    [audio, needsYouPane]
  );

  const handleOpenNeedsYouAll = useCallback(() => {
    audio.unlock();
    audio.playScene("panel-open-3d", "3d-moment");
    setInspectedCardId(null);
    setNeedsYouAllOpen(true);
    needsYouPane.open();
  }, [audio, needsYouPane]);

  const handleConfirmIrreversible = useCallback(
    async (cardId: string, action: NeedsYouActionId) => {
      await loop2.actNeedsYou(cardId, { action, confirm: true });
      setInspectedCardId(null);
      if (!needsYouAllOpen) {
        needsYouPane.close();
      }
    },
    [loop2, needsYouAllOpen, needsYouPane]
  );

  const handleReversibleFromCard = useCallback(
    async (cardId: string, action: NeedsYouActionId) => {
      await loop2.actNeedsYou(cardId, { action });
      setInspectedCardId(null);
      if (!needsYouAllOpen) {
        needsYouPane.close();
      }
    },
    [loop2, needsYouAllOpen, needsYouPane]
  );

  const handleJump = useCallback(
    (targetDeck: DeckId, source: DeckChangeSource) => {
      audio.unlock();
      setMsdOpen(false);
      setOpenModule(null);
      bridgeModulePane.close();
      needsYouPane.close();
      setCrewChatOpen(false);
      if (source === "msd") {
        audio.playScene("msd-jump", "3d-moment");
      }
      engineRef.current?.jumpTo(targetDeck, source);
      onJump(targetDeck, source);
    },
    [audio, onJump, bridgeModulePane, needsYouPane]
  );

  const handleToggleMute = useCallback(() => {
    audio.unlock();
    const next = !muted;
    audio.setMuted(next);
    if (!next) {
      audio.playUi("ui-click");
    }
  }, [audio, muted]);

  const handleCycleAlertPreview = useCallback(() => {
    audio.unlock();
    const cur = alertPreview ?? data.alert;
    const next: AlertLevel = cur === "normal" ? "yellow" : cur === "yellow" ? "red" : "normal";
    setAlertPreview(next);
    if (next === "red" || next === "yellow") {
      audio.playScene("alert-klaxon", "3d-moment");
    } else {
      audio.playUi("ui-confirm");
    }
  }, [audio, alertPreview, data.alert]);

  const degradedFeed = data.feeds.find((f) => f.status === "degraded" || f.status === "unavailable");

  const crewLayerProps = useMemo(
    () =>
      isBridge
        ? {
            crew: loop2.crewData.crew,
            reducedMotion,
            selectedBotId,
            onCrewTap: handleSelectCrew,
          }
        : undefined,
    [isBridge, loop2.crewData.crew, reducedMotion, selectedBotId, handleSelectCrew]
  );

  const inspectedCard = useMemo(
    () => (inspectedCardId ? loop2.needsYouData.cards.find((c) => c.id === inspectedCardId) ?? null : null),
    [inspectedCardId, loop2.needsYouData.cards]
  );

  const coreSelectedAvatar = useMemo(() => {
    if (!isCrewCore || !coreSelectedBotId) return null;
    const member = loop2.crewData.crew.find((c) => c.botId === coreSelectedBotId);
    if (!member) return null;
    const botMeta = data.crew.find((b) => b.id === coreSelectedBotId);
    return {
      botId: member.botId,
      displayName: member.displayName,
      roleSummary: botMeta?.focus ?? member.currentTask ?? "Crew Station Specialist",
      status: member.status,
      look: member.look,
    };
  }, [isCrewCore, coreSelectedBotId, loop2.crewData.crew, data.crew]);

  const holodeckProjectionSpec = useMemo(() => {
    if (!isHolodeck || !activeHolodeckProto) return null;
    return {
      id: activeHolodeckProto.id,
      title: activeHolodeckProto.title,
      tag: activeHolodeckProto.tag,
      accentHex: activeHolodeckProto.accentHex,
    };
  }, [isHolodeck, activeHolodeckProto]);

  return (
    <div
      data-deck-shell={deck.id}
      data-mode={loop2.mode}
      data-engine-ready={readyDeck === deck.id ? "true" : "false"}
      data-hud-mode={hudMode}
      className="relative h-[100dvh] w-full overflow-hidden bg-slate-950 text-slate-100"
    >
      {/* Persistent Single 3D Shared Room Engine */}
      <SharedRoomEngine
        ref={engineRef}
        deck={deck}
        preset={deck.roomPreset}
        panels={panels}
        onPanelActivate={handlePanelActivate}
        reducedMotion={reducedMotion}
        onReady={(d) => setReadyDeck(d)}
        crewLayer={crewLayerProps}
        pitchLimits={activePitchLimits}
        planetarium={isEnvComms ? loop3Env.planetarium : null}
        fullSky={isEnvComms ? loop3Env.fullPlanetarium : null}
        constellationLabels={isEnvComms ? loop3Env.constellationLabels : undefined}
        discoActive={isBridge && discoOn}
        holodeckProjection={holodeckProjectionSpec}
        coreSelectedAvatar={coreSelectedAvatar}
        engineeringLoad={engineeringLoad}
        usageGraph={effectiveUsageGraph}
        fleetTelemetry={isEngineering ? fleetTelemetry : null}
        focusedModuleLabel={!isBridge && openModule ? MODULE_LABELS[openModule] : null}
        deckCrew={!isBridge ? loop2.crewData.crew : undefined}
        onCrewLayerReady={(h) => {
          bridgeHandleRef.current = h;
        }}
      />

      {/* Deck 6 Planetarium Instrument: zoom, labels, Full 3D Celestial Sphere, 4-Way Central Globe, Star Inspector + GoTo Slew */}
      {isEnvComms && (
        <PlanetariumInstrument
          planetarium={loop3Env.planetarium}
          meta={loop3Env.starMeta}
          fullSky={loop3Env.fullPlanetarium}
          fullMeta={loop3Env.fullStarMeta}
          mode={loop3Env.mode}
          audio={audio}
          reducedMotion={reducedMotion}
        />
      )}

      {/* Deck 7 Fab Lab: Interactive 3D Apartment/Basement Room & Bin Drill-Down Inspector */}
      {isSpecialtyBays && <FabLabInspector audio={audio} reducedMotion={reducedMotion} />}
      {/* Deck 7 Fab Lab: minimal floating racks & bins planner controls */}
      {isSpecialtyBays && <FabLabPlannerToolbar audio={audio} />}

      {/* Deck 8 Holodeck: Team Prototype Showcase Bay */}
      {isHolodeck && (
        <HolodeckShowcaseBay
          audio={audio}
          activeId={activeHolodeckProto?.id ?? null}
          onSelectPrototype={setActiveHolodeckProto}
        />
      )}

      {/* Deck 3 Engineering: Closeable Holographic Telemetry Charts (opened by clicking 3D ceiling-arc emitters) */}
      {isEngineering && hudMode !== "clean" && <FleetTelemetryConsole telemetry={fleetTelemetry} />}

      {/* Deck 4 Crew / Computer Core: Selection-Driven Avatar Stage + Flanking WindowPane Pillar Panes */}
      {isCrewCore && (
        <CrewCoreStage
          crew={loop2.crewData.crew}
          bots={data.crew}
          selectedBotId={coreSelectedBotId}
          onSelectBot={setCoreSelectedBotId}
          reducedMotion={reducedMotion}
          audio={audio}
        />
      )}

      {/* Zero-Occlusion Flying Task Worker Bot Overlay (~1.5s per real UI or out-of-app task) */}
      <TaskWorkerBotOverlay reducedMotion={reducedMotion} />

      {/* In-App NetDiver Ambient Overlay (renders nothing when off) */}
      <NetDiverOverlay
        enabled={loop2.netDiver.enabled}
        reducedMotion={reducedMotion}
        activeCrewCount={loop2.crewData.crew.length}
        companion={loop2.companionOverlay.companion}
        sprites={loop2.netDiverSprites}
        onSelectSprite={(spriteId) => {
          if (loop2.crewData.crew.some((m) => m.botId === spriteId)) handleSelectCrew(spriteId);
        }}
      />

      {/* Minimal Top HUD (Deck Name, MSD, NetDiver Toggle, Mute, Showroom) */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 p-2">
        <div className="pointer-events-auto mx-auto flex w-full max-w-lg items-center justify-between gap-1 rounded-2xl border border-amber-400/35 bg-slate-950/84 px-2 py-1.5 shadow-xl backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-1.5">
            <img
              src={"/ship-art/deck-emblems/" + deck.emblem + "-128.png"}
              alt=""
              className="h-7 w-7 shrink-0 rounded-lg object-contain"
            />
            <div className="min-w-0">
              <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-amber-400">
                Deck {deck.number}
              </p>
              <h1 className="truncate text-xs font-extrabold text-slate-50">
                {deck.shortLabel}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              data-action="open-msd"
              onClick={() => {
                audio.unlock();
                audio.playUi("ui-click");
                setMsdOpen(true);
              }}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-amber-400/60 bg-amber-500/20 px-2 text-[11px] font-extrabold tracking-wider text-amber-100 hover:bg-amber-500/30"
            >
              MSD
            </button>

            <NetDiverToggle
              state={loop2.netDiver}
              audio={audio}
              onToggle={loop2.toggleNetDiver}
            />

            <button
              type="button"
              data-action="toggle-mute"
              aria-pressed={muted}
              onClick={handleToggleMute}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900/90 px-2 text-[11px] font-semibold text-slate-200 hover:border-amber-400/50"
            >
              {muted ? "Off" : "SFX"}
            </button>

            <Link
              href="/showroom"
              data-action="open-showroom"
              onClick={() => audio.playUi("ui-click")}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900/90 px-2 text-[11px] font-semibold text-sky-200 hover:border-sky-400/60"
            >
              Show
            </Link>
          </div>
        </div>

        {/* Loop 3.1 HUD switcher row: subtle No-Settings policy label + Corner Dock & Hide UI */}
        <div
          data-hud-switcher="true"
          className="pointer-events-none mx-auto mt-1.5 flex w-full max-w-lg items-center justify-between gap-1.5 px-0.5"
        >
          <span
            data-no-settings-rule="true"
            className="pointer-events-none min-w-0 truncate rounded-full border border-slate-700/60 bg-slate-950/75 px-2.5 py-1 text-[10px] font-medium text-slate-300/90 backdrop-blur-md"
          >
            Configured via Grok Bots — no Settings menu
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            data-action="toggle-corner-dock"
            aria-pressed={hudMode === "corner"}
            aria-label={hudMode === "corner" ? "Return to full HUD" : "Dock HUD in corner"}
            title={hudMode === "corner" ? "Full HUD" : "Corner Dock"}
            onClick={toggleCornerDock}
            className={
              "pointer-events-auto flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-xl border px-2.5 text-[11px] font-extrabold shadow-lg backdrop-blur-md transition " +
              (hudMode === "corner"
                ? "border-amber-300 bg-amber-500/30 text-amber-50"
                : "border-slate-600/80 bg-slate-950/84 text-slate-100 hover:border-amber-400/60")
            }
          >
            <span aria-hidden="true">{hudMode === "corner" ? "▣" : "◳"}</span>
            <span>{hudMode === "corner" ? "Full" : "Corner"}</span>
          </button>
          <button
            type="button"
            data-action="toggle-clean-view"
            aria-pressed={hudMode === "clean"}
            aria-label="Hide UI"
            title="Hide UI (H)"
            onClick={toggleCleanView}
            className="pointer-events-auto flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-xl border border-sky-400/60 bg-slate-950/84 px-2.5 text-[11px] font-extrabold text-sky-100 shadow-lg backdrop-blur-md transition hover:bg-sky-500/25"
          >
            <span aria-hidden="true">◉</span>
            <span>Hide UI</span>
          </button>
          </div>
        </div>

        {/* Deck 6 Planetarium Upward Pitch Control (+85° Dome Gaze) */}
        {isEnvComms && !celestialSphereOn && (
          <div className="pointer-events-auto mx-auto mt-1.5 flex w-full max-w-lg items-center justify-between gap-2 rounded-2xl border border-sky-400/35 bg-slate-950/86 px-2.5 py-1 shadow-lg backdrop-blur-md">
            <div className="min-w-0">
              <p className="truncate text-[10px] font-bold uppercase tracking-wider text-sky-300">
                3D Planetarium Ceiling Dome
              </p>
              <p className="truncate text-[11px] text-slate-300">
                {loop3Env.planetarium.liveSky
                  ? "Reference Sky (40.00°N, 105.00°W) · " + String(loop3Env.planetarium.stars.length) + " stars"
                  : "Sample Evening Sky · Reference · " + String(loop3Env.planetarium.stars.length) + " stars"}
              </p>
            </div>
            <span className="shrink-0 rounded-full border border-sky-400/35 bg-sky-500/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-sky-200">
              Click Sky · Drag 360°
            </span>
          </div>
        )}

        {/* Bridge-only Disco / Party Mode switch + compact Disco Transport Bar (ONLY while Disco is ON) */}
        {isBridge && (
          <>
            <div className="pointer-events-none mx-auto mt-1.5 flex w-full max-w-lg items-center justify-between gap-2 px-0.5">
              <span
                data-bridge-mode={discoOn ? "party" : "stations"}
                className={
                  "pointer-events-none truncate rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider backdrop-blur-md " +
                  (discoOn
                    ? "border-fuchsia-300/70 bg-fuchsia-950/70 text-fuchsia-100"
                    : "border-amber-300/55 bg-slate-900/80 text-amber-100")
                }
              >
                {discoOn ? "Party Mode · ON" : "Starfleet Bridge · Crew at Stations"}
              </span>
              <div className="pointer-events-auto flex items-center gap-1.5">
                <WarpDriveToggle
                  engaged={warpOn}
                  onChange={(next) => {
                    // WarpDriveToggle plays the cinematic warp engage / drop-out SFX itself.
                    setWarpOn(next);
                    setBridgeWarpEngaged(next);
                  }}
                />
                <DiscoToggle on={discoOn} mode={loop2.mode} audio={audio} onChange={setDiscoOn} />
              </div>
            </div>
            {discoOn && <DiscoTransportBar audio={audio} mode={loop2.mode} />}
          </>
        )}

        {/* Subtle degraded feed banner only when a feed is degraded/unavailable */}
        {degradedFeed && degradedFeed.message && (
          <div className="pointer-events-auto mx-auto mt-1.5 max-w-lg rounded-xl border border-amber-500/40 bg-slate-950/90 px-3 py-1.5 text-center text-xs text-amber-200">
            {degradedFeed.message}
          </div>
        )}
      </header>

      {/* Bottom Dock: Bridge Crew Strip + Needs-You Glance (Bridge only) + Primary Module Panel Triggers */}
      <footer className={"pointer-events-none fixed inset-x-0 bottom-0 z-20 space-y-1.5 " + (isEnvComms ? "pb-[calc(2.75rem+env(safe-area-inset-bottom,0px))]" : "pb-2") + (isEnvComms && celestialSphereOn ? " hidden" : "")}>
        {isBridge && (
          <>
            {!bridgeTiles.state.closed["crew-strip"] && (
              <BridgeHudTile
                id="crew-strip"
                label="Crew"
                pos={bridgeTiles.state.pos["crew-strip"] ?? null}
                onPosChange={(p) => bridgeTiles.setPos("crew-strip", p)}
                onClose={() => bridgeTiles.setClosed("crew-strip", true)}
                className="mc-bridge-tile-crew"
              >
                <BridgeCrewProxies
                  crew={loop2.crewData.crew}
                  selectedBotId={selectedBotId}
                  reducedMotion={reducedMotion}
                  audio={audio}
                  onSelectCrew={handleSelectCrew}
                />
              </BridgeHudTile>
            )}
            {!bridgeTiles.state.closed["needs-you"] && (
              <BridgeHudTile
                id="needs-you"
                label="Needs You"
                pos={bridgeTiles.state.pos["needs-you"] ?? null}
                onPosChange={(p) => bridgeTiles.setPos("needs-you", p)}
                onClose={() => bridgeTiles.setClosed("needs-you", true)}
                className="mc-bridge-tile-needs"
              >
                <NeedsYouGlance
                  data={loop2.needsYouData}
                  audio={audio}
                  onAct={loop2.actNeedsYou}
                  onUndo={loop2.undoNeedsYou}
                  onOpenCard={handleOpenNeedsYouCard}
                  onSeeAll={handleOpenNeedsYouAll}
                  onOpenBotChat={handleSelectCrew}
                />
              </BridgeHudTile>
            )}
          </>
        )}

      </footer>

      {isBridge && hudMode !== "clean" && (
        <BridgeTileRestoreChips
          closed={bridgeTiles.state.closed}
          onRestore={(id: BridgeTileId) => bridgeTiles.setClosed(id, false)}
        />
      )}

      {/* Bridge Window-Pane Module Overlay (Deck 1 only; closed by default) */}
      {isBridge && (
        <WindowPane
          paneId="bridge-module"
          moduleId={openModule ?? "bridge-overview"}
          deckId="bridge"
          title={openModule ? MODULE_LABELS[openModule] : "Bridge Module"}
          subtitle="Deck 1 · Bridge"
          defaultOpen={false}
          state={bridgeModulePane.state}
          reducedMotion={reducedMotion}
          animationAsset={null}
          openMs={PANE_TIMING.openMs}
          closeMs={PANE_TIMING.closeMs}
          onToggle={bridgeModulePane.toggle}
          onClose={() => bridgeModulePane.close()}
          onAnimationEnd={bridgeModulePane.onAnimationEnd}
          audio={audio}
        >
          {openModule && (
            <DeckModule
              moduleId={openModule}
              deck={deck}
              data={data}
              audio={audio}
              open={true}
              embedded={true}
              onClose={handleClosePanel}
              onJumpDeck={(target) => handleJump(target, "deck-bar")}
              onToggleQueueItem={onToggleQueueItem}
              undoQueueItem={undoQueueItem}
              onUndoQueueItem={onUndoQueueItem}
              alertPreview={alertPreview}
              onCycleAlertPreview={handleCycleAlertPreview}
            />
          )}
        </WindowPane>
      )}

      {/* Bridge Needs-You Full Queue & Full-Content Approval Card Pane (closed by default) */}
      {isBridge && (
        <WindowPane
          paneId="needs-you-drawer"
          moduleId="bridge-needs-you"
          deckId="bridge"
          title={inspectedCard ? "Review Request" : "Needs You Queue"}
          subtitle="Deck 1 · Bridge Glance"
          defaultOpen={false}
          state={needsYouPane.state}
          reducedMotion={reducedMotion}
          animationAsset={null}
          openMs={PANE_TIMING.openMs}
          closeMs={PANE_TIMING.closeMs}
          onToggle={needsYouPane.toggle}
          onClose={() => {
            needsYouPane.close();
            setInspectedCardId(null);
            setNeedsYouAllOpen(false);
          }}
          onAnimationEnd={needsYouPane.onAnimationEnd}
          audio={audio}
        >
          {inspectedCard ? (
            <ApprovalCard
              card={inspectedCard}
              audio={audio}
              renderFullContent={true}
              onConfirmIrreversible={handleConfirmIrreversible}
              onReversibleAction={handleReversibleFromCard}
              onCancel={() => {
                setInspectedCardId(null);
                if (!needsYouAllOpen) {
                  needsYouPane.close();
                }
              }}
            />
          ) : (
            <div className="space-y-3">
              {loop2.needsYouData.cards.length === 0 ? (
                <p className="py-4 text-center text-xs text-emerald-300">
                  Nothing waiting on you right now.
                </p>
              ) : (
                loop2.needsYouData.cards.map((card) => (
                  <ApprovalCard
                    key={card.id}
                    card={card}
                    audio={audio}
                    renderFullContent={true}
                    onConfirmIrreversible={handleConfirmIrreversible}
                    onReversibleAction={handleReversibleFromCard}
                    onCancel={() => {
                      needsYouPane.close();
                      setNeedsYouAllOpen(false);
                    }}
                  />
                ))
              )}
            </div>
          )}
        </WindowPane>
      )}

      {/* Bridge Click-a-Bot Point & Chat Drawer (closed by default) */}
      {isBridge && (
        <CrewChatDrawer
          open={crewChatOpen}
          botId={selectedBotId}
          data={crewChatData}
          audio={audio}
          reducedMotion={reducedMotion}
          onSend={loop2.sendCrewChat}
          onRetry={loop2.retryCrewChat}
          onPollDelivery={loop2.pollCrewChatDelivery}
          onClose={() => setCrewChatOpen(false)}
          onJumpDeck={(target) => handleJump(target, "deck-bar")}
        />
      )}

      {/* Decks 2-8 Module Overlay */}
      {!isBridge && openModule && (
        <DeckModule
          moduleId={openModule}
          deck={deck}
          data={data}
          audio={audio}
          open={true}
          reducedMotion={reducedMotion}
          loop3Env={loop3Env}
          loop3Usage={loop3Usage}
          onClose={handleClosePanel}
          onJumpDeck={(target) => handleJump(target, "deck-bar")}
          onToggleQueueItem={onToggleQueueItem}
          undoQueueItem={undoQueueItem}
          onUndoQueueItem={onUndoQueueItem}
          alertPreview={alertPreview}
          onCycleAlertPreview={handleCycleAlertPreview}
        />
      )}

      {/* Deck 6 ONLY: slim full-width broadcast Sensor Chyron pinned to the very bottom edge (single place) */}
      {isEnvComms && !celestialSphereOn && hudMode !== "clean" && (
        <SensorChyron
          items={loop3Env.sensorsData.chyron}
          reducedMotion={reducedMotion}
          audio={audio}
          variant="ticker"
          onSelectItem={() => handlePanelActivate("env-air-quality")}
          onJumpDeck={(target) => handleJump(target, "deck-bar")}
        />
      )}

      {/* Loop 3.1 Clean 3D View: the ONLY control left on screen */}
      {hudMode === "clean" && (
        <button
          type="button"
          data-action="show-ui"
          aria-label="Show UI"
          title="Show UI (H)"
          onClick={toggleCleanView}
          className="fixed right-3 top-3 z-[60] flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-full border border-sky-300/50 bg-slate-950/55 px-3.5 text-xs font-extrabold text-sky-50 shadow-lg backdrop-blur-md transition hover:bg-sky-500/30"
        >
          <span aria-hidden="true">◫</span>
          <span>Show UI</span>
        </button>
      )}

      {/* MSD Cutaway Deck Jumper */}
      <MsdDeckJumper
        current={deck.id}
        pulse={data.deckPulse}
        open={msdOpen}
        onJump={(target) => handleJump(target, "msd")}
        onClose={() => {
          audio.playUi("ui-click");
          setMsdOpen(false);
        }}
      />
    </div>
  );
}
