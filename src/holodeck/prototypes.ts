"use client";

export type PrototypeVote = "love" | "skip";

export type PrototypeId =
  | "legofication-preview"
  | "bin-qr-scanner"
  | "voice-dispatch-orb"
  | "workstation-thermal"
  | "pantry-quick-add"
  | "wasm-hotswap";

export interface HolodeckPrototypeDef {
  id: PrototypeId;
  title: string;
  shortTitle: string;
  tag: string;
  proposedBy: string;
  summary: string;
  accentHex: string;
  targetNote: string;
}

export const HOLODECK_PROTOTYPES: readonly HolodeckPrototypeDef[] = [
  {
    id: "legofication-preview",
    title: "Legofication Quick-Drop Preview",
    shortTitle: "Legofication",
    tag: "3D BRICKS",
    proposedBy: "Visual Bot",
    summary: "Tune brick density and ABS color palette for an instant studded mosaic preview before opening the full studio.",
    accentHex: "#facc15",
    targetNote: "Links to Studio App",
  },
  {
    id: "bin-qr-scanner",
    title: "Bin QR Scanner / Shelf Finder",
    shortTitle: "Bin Finder",
    tag: "FAB LAB",
    proposedBy: "Fabrication Bot",
    summary: "Jump straight to BIN-001 through BIN-004 and highlight the exact rack bay and parts inventory.",
    accentHex: "#38bdf8",
    targetNote: "Workshop Shelf Grid",
  },
  {
    id: "voice-dispatch-orb",
    title: "Voice Command / Quick-Dispatch Orb",
    shortTitle: "Dispatch Orb",
    tag: "COMMAND",
    proposedBy: "Command Bot",
    summary: "Tap the pulse orb or a one-tap command chip to preview instant crew dispatch routing.",
    accentHex: "#f59e0b",
    targetNote: "1-Tap Crew Dispatch",
  },
  {
    id: "workstation-thermal",
    title: "Workstation Live Thermal / GPU Gauge",
    shortTitle: "Thermal Gauge",
    tag: "TELEMETRY",
    proposedBy: "Systems Bot",
    summary: "Preview live GPU load, die temperature, and fan RPM across Idle, Render, and Build workloads.",
    accentHex: "#22d3ee",
    targetNote: "Rig Telemetry Widget",
  },
  {
    id: "pantry-quick-add",
    title: "Pantry & Grocery Quick-Add Widget",
    shortTitle: "Grocery Quick-Add",
    tag: "PANTRY",
    proposedBy: "Wellness Bot",
    summary: "One-tap restock chips to queue kitchen staples into your active shopping list.",
    accentHex: "#34d399",
    targetNote: "1-Tap Restock Card",
  },
  {
    id: "wasm-hotswap",
    title: "WASM Module Hot-Swap Visualizer",
    shortTitle: "WASM Hot-Swap",
    tag: "RUNTIME",
    proposedBy: "Architect Bot",
    summary: "Swap live .wasm module slots from v1 to v2 with sub-millisecond cutover telemetry.",
    accentHex: "#a78bfa",
    targetNote: "Zero-Downtime Slot Swap",
  },
] as const;

const VOTES_STORAGE_KEY = "mc-holodeck-proto-votes-v1";

export function readPrototypeVotes(): Partial<Record<PrototypeId, PrototypeVote>> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem(VOTES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Partial<Record<PrototypeId, PrototypeVote>> = {};
    for (const proto of HOLODECK_PROTOTYPES) {
      const v = parsed[proto.id];
      if (v === "love" || v === "skip") out[proto.id] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export function savePrototypeVote(
  id: PrototypeId,
  vote: PrototypeVote | null
): Partial<Record<PrototypeId, PrototypeVote>> {
  const current = readPrototypeVotes();
  if (vote === null) {
    delete current[id];
  } else {
    current[id] = vote;
  }
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(VOTES_STORAGE_KEY, JSON.stringify(current));
    } catch {
      /* ignore storage quota errors */
    }
  }
  return current;
}
