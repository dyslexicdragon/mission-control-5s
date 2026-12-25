// Holodeck Showcase Mode & Computer Art channel (Deck 8): preset & art selector <-> 3D engine.
import type { HolodeckArtProgramId } from "@/engine/holodeckArt3d";

export type HolodeckShowcasePreset = "standby" | "tactical" | "beach" | "nebula";

export interface HolodeckShowcasePresetDef {
  id: HolodeckShowcasePreset;
  label: string;
  shortLabel: string;
  description: string;
}

export const HOLODECK_SHOWCASE_PRESETS: readonly HolodeckShowcasePresetDef[] = [
  { id: "standby", label: "Holodeck Grid (Standby)", shortLabel: "Standby", description: "Classic black and gold Holodeck grid" },
  { id: "tactical", label: "Tactical Training Sim", shortLabel: "Tactical", description: "Holo-cover barriers, target drones and scanning beams" },
  { id: "beach", label: "Beach with Open-Space Viewport", shortLabel: "Beach", description: "Sunlit sand cove and ocean facing a starship viewport into space" },
  { id: "nebula", label: "Deep-Space Nebula", shortLabel: "Nebula", description: "360 degree nebula clouds and multi-depth starfield" },
];

export interface HolodeckShowcaseSnapshot {
  preset: HolodeckShowcasePreset;
  /** Preset currently materializing (null when idle) */
  transitioningTo: HolodeckShowcasePreset | null;
  /** Number of completed materializations since page load */
  materializations: number;
  /** Active live generative 3D Computer Art program */
  artProgram: HolodeckArtProgramId;
}

type Listener = (snap: HolodeckShowcaseSnapshot) => void;
type RequestHandler = (preset: HolodeckShowcasePreset) => void;
type ArtHandler = (program: HolodeckArtProgramId) => void;

const ART_ORDER: readonly HolodeckArtProgramId[] = ["attractor", "hypertorus", "quantum", "lattice"];

class HolodeckShowcaseBus {
  private listeners = new Set<Listener>();
  private handler: RequestHandler | null = null;
  private artHandler: ArtHandler | null = null;
  private snapshot: HolodeckShowcaseSnapshot = {
    preset: "standby",
    transitioningTo: null,
    materializations: 0,
    artProgram: "attractor",
  };

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.snapshot);
    return () => {
      this.listeners.delete(fn);
    };
  }

  getSnapshot(): HolodeckShowcaseSnapshot {
    return this.snapshot;
  }

  publish(snap: Partial<HolodeckShowcaseSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...snap };
    this.listeners.forEach((fn) => fn(this.snapshot));
  }

  registerEngine(fn: RequestHandler, onArt?: ArtHandler): () => void {
    this.handler = fn;
    this.artHandler = onArt ?? null;
    return () => {
      if (this.handler === fn) this.handler = null;
      if (this.artHandler === onArt) this.artHandler = null;
    };
  }

  /** UI asks the engine to materialize a preset (engine runs the gold-grid sweep). */
  request(preset: HolodeckShowcasePreset): void {
    if (this.handler) {
      this.handler(preset);
    } else {
      this.publish({ preset });
    }
  }

  /** Switch to a specific generative 3D Computer Art program. */
  requestArt(program: HolodeckArtProgramId): void {
    this.publish({ artProgram: program });
    this.artHandler?.(program);
  }

  /** Cycle to the next Computer Art program (triggered by clicking the Arch Control Monitor). */
  cycleArt(): HolodeckArtProgramId {
    const idx = ART_ORDER.indexOf(this.snapshot.artProgram);
    const next = ART_ORDER[(idx + 1) % ART_ORDER.length];
    this.requestArt(next);
    return next;
  }

  /** Leaving the Holodeck resets to standby for the next visit. */
  reset(): void {
    this.publish({
      preset: "standby",
      transitioningTo: null,
      materializations: this.snapshot.materializations,
      artProgram: "attractor",
    });
  }
}

export const holodeckBus = new HolodeckShowcaseBus();
