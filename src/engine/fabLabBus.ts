import type { FurniturePresetKey, PlannerSelection, PlannerState } from "./fabLabPlanner";
export type FabLabBusEvent =
  | { type: "hover"; zoneId: string | null; x: number; y: number }
  | { type: "select"; zoneId: string | null };

type Listener = (ev: FabLabBusEvent) => void;

class FabLabBus {
  private listeners = new Set<Listener>();
  private selectedZoneId: string | null = null;
  private clearHandler: (() => void) | null = null;
  private selectHandler: ((zoneId: string | null) => void) | null = null;

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  emit(ev: FabLabBusEvent): void {
    if (ev.type === "select") {
      this.selectedZoneId = ev.zoneId;
    }
    this.listeners.forEach((fn) => fn(ev));
  }

  getSelectedZoneId(): string | null {
    return this.selectedZoneId;
  }

  registerEngineHandlers(handlers: {
    selectZone: (zoneId: string | null) => void;
    clearSelection: () => void;
  }): () => void {
    this.selectHandler = handlers.selectZone;
    this.clearHandler = handlers.clearSelection;
    return () => {
      this.selectHandler = null;
      this.clearHandler = null;
    };
  }

  selectFromHud(zoneId: string | null): void {
    this.selectedZoneId = zoneId;
    this.selectHandler?.(zoneId);
    this.emit({ type: "select", zoneId });
  }

  clearFromHud(): void {
    this.selectedZoneId = null;
    this.clearHandler?.();
    this.emit({ type: "select", zoneId: null });
  }
}

export const fabLabBus = new FabLabBus();

// ---------------------------------------------------------------------------
// Interactive Racks & Bins planner channel (Deck 7)
// ---------------------------------------------------------------------------

export interface FabLabPlannerSnapshot {
  state: PlannerState;
  selection: PlannerSelection | null;
  /** Bin code currently waiting for an open slot (highlighted open slots) */
  movingBin: string | null;
  /** True when the lightweight double-click object action menu is open */
  menuOpen: boolean;
  /** True when Move mode is active (whole item glowing + orbit paused for floor drag) */
  moveMode: boolean;
  /** Projected 2D viewport position of the selected item for anchoring the action menu */
  anchorScreen: { x: number; y: number } | null;
  message: string;
  /** Number of edits available to undo (Deck 7 step-by-step undo stack) */
  undoCount?: number;
}

export type FabLabPlannerCommand =
  | { type: "addRack" }
  | { type: "addBin" }
  | { type: "addFurniturePreset"; preset: Exclude<FurniturePresetKey, "custom"> }
  | {
      type: "addCustomFurniture";
      label: string;
      widthIn: number;
      depthIn: number;
      heightIn: number;
      colorHex: string;
    }
  | { type: "enterMoveMode" }
  | { type: "exitMoveMode" }
  | { type: "rotate" }
  | { type: "duplicate" }
  | { type: "delete" }
  | { type: "closeMenu" }
  | { type: "reset" }
  | { type: "selectRack"; rackId: string | null }
  | { type: "undo" };

type PlannerListener = (snap: FabLabPlannerSnapshot) => void;
type PlannerCommandHandler = (cmd: FabLabPlannerCommand) => void;

class FabLabPlannerChannel {
  private listeners = new Set<PlannerListener>();
  private handler: PlannerCommandHandler | null = null;
  private snapshot: FabLabPlannerSnapshot | null = null;
  /** True while Move mode or a rack/bin drag is active: room camera orbit is paused */
  interactionLocked = false;

  subscribe(fn: PlannerListener): () => void {
    this.listeners.add(fn);
    if (this.snapshot) fn(this.snapshot);
    return () => {
      this.listeners.delete(fn);
    };
  }

  publish(snap: FabLabPlannerSnapshot): void {
    this.snapshot = snap;
    this.listeners.forEach((fn) => fn(snap));
  }

  getSnapshot(): FabLabPlannerSnapshot | null {
    return this.snapshot;
  }

  registerHandler(fn: PlannerCommandHandler): () => void {
    this.handler = fn;
    return () => {
      if (this.handler === fn) this.handler = null;
    };
  }

  command(cmd: FabLabPlannerCommand): void {
    this.handler?.(cmd);
  }
}

export const fabLabPlannerBus = new FabLabPlannerChannel();
