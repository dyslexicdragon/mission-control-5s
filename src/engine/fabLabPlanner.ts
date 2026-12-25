/**
 * Deck 7 Fab Lab — Interactive Racks & Bins Planner (state + persistence)
 *
 * Decoupled labelling rule: permanent Bin IDs (BIN-001, BIN-009, ...) travel freely
 * across fixed shelf slot positions (R1-S1-01, R2-S3-02, ...).
 *
 * Coordinates are basement CAD inches (X = north from south wall, Z = east from west wall).
 */

export const FAB_PLANNER_STORAGE_KEY = "mc5s.deck7.racksBins.v1";

export const RACK_W_IN = 36; // along rack width (2 bin slots)
export const RACK_D_IN = 20; // depth
export const RACK_H_IN = 75;
export const RACK_SHELVES = 4;
export const RACK_SLOTS_PER_SHELF = 2;

/** Basement interior bounds (inches) */
export const FLOOR_X_MIN = 0;
export const FLOOR_X_MAX = 336;
export const FLOOR_Z_MIN = 0;
export const FLOOR_Z_MAX = 316;

export type BinColor = "blue" | "red" | "amber" | "slate";

export type FurniturePresetKey =
  | "workbench"
  | "shop-table"
  | "tool-chest"
  | "storage-rack"
  | "equip-stand"
  | "storage-tote"
  | "custom";

export interface FurniturePresetDef {
  key: Exclude<FurniturePresetKey, "custom">;
  label: string;
  shortLabel: string;
  widthIn: number;
  depthIn: number;
  heightIn: number;
  colorHex: string;
}

export const FURNITURE_PRESETS: readonly FurniturePresetDef[] = [
  { key: "workbench", label: "Workbench", shortLabel: "Workbench", widthIn: 60, depthIn: 24, heightIn: 36, colorHex: "#f59e0b" },
  { key: "shop-table", label: "Shop Table", shortLabel: "Table", widthIn: 48, depthIn: 30, heightIn: 30, colorHex: "#38bdf8" },
  { key: "tool-chest", label: "Rolling Tool Chest", shortLabel: "Tool Chest", widthIn: 42, depthIn: 18, heightIn: 40, colorHex: "#ef4444" },
  { key: "storage-rack", label: "Heavy Rack", shortLabel: "Heavy Rack", widthIn: 48, depthIn: 24, heightIn: 72, colorHex: "#a78bfa" },
  { key: "equip-stand", label: "Equip Stand", shortLabel: "Stand", widthIn: 24, depthIn: 24, heightIn: 32, colorHex: "#34d399" },
  { key: "storage-tote", label: "Storage Tote", shortLabel: "Tote", widthIn: 24, depthIn: 16, heightIn: 14, colorHex: "#22d3ee" },
] as const;

export interface PlannerFurniture {
  id: string; // "F1", "F2", ...
  num: number;
  label: string;
  category: FurniturePresetKey;
  /** Width (N-S at rotDeg=0), Depth (E-W at rotDeg=0), Height — CAD inches */
  widthIn: number;
  depthIn: number;
  heightIn: number;
  colorHex: string;
  /** Center of footprint, CAD inches */
  cx: number;
  cz: number;
  /** Rotation in 45° increments (0..315) */
  rotDeg: number;
}

export interface PlannerRack {
  id: string; // "R1", "R2", ...
  num: number;
  /** Center of footprint, CAD inches */
  cx: number;
  cz: number;
  /** 0 = width runs N–S (like the original Rack 1), 90 = width runs E–W */
  rot: 0 | 90;
}

export interface PlannerBin {
  code: string; // "BIN-001"
  /** Fixed shelf slot the bin currently sits in, or null when unplaced (floor staging) */
  slot: string | null;
  color: BinColor;
  title: string;
}

export interface PlannerState {
  version: 1;
  racks: PlannerRack[];
  bins: PlannerBin[];
  furniture: PlannerFurniture[];
  nextRackNum: number;
  nextBinNum: number;
  nextFurnitureNum: number;
}

export interface PlannerSelection {
  kind: "rack" | "bin" | "furniture";
  id: string;
}

export function slotId(rackId: string, shelf: number, slot: number): string {
  return rackId + "-S" + shelf + "-0" + slot;
}

export function parseSlotId(slot: string): { rackId: string; shelf: number; slot: number } | null {
  const m = /^(R\d+)-S(\d+)-(\d+)$/.exec(slot);
  if (!m) return null;
  return { rackId: m[1], shelf: Number(m[2]), slot: Number(m[3]) };
}

export function rackSlots(rackId: string): string[] {
  const out: string[] = [];
  for (let s = 1; s <= RACK_SHELVES; s++) {
    for (let k = 1; k <= RACK_SLOTS_PER_SHELF; k++) out.push(slotId(rackId, s, k));
  }
  return out;
}

export function rackHalfExtents(r: PlannerRack): { hx: number; hz: number } {
  return r.rot === 0
    ? { hx: RACK_W_IN / 2, hz: RACK_D_IN / 2 }
    : { hx: RACK_D_IN / 2, hz: RACK_W_IN / 2 };
}

export function clampRackCenter(r: PlannerRack, cx: number, cz: number): { cx: number; cz: number } {
  const { hx, hz } = rackHalfExtents(r);
  return {
    cx: Math.max(FLOOR_X_MIN + hx + 1, Math.min(FLOOR_X_MAX - hx - 1, cx)),
    cz: Math.max(FLOOR_Z_MIN + hz + 1, Math.min(FLOOR_Z_MAX - hz - 1, cz)),
  };
}

function overlaps(a: PlannerRack, b: PlannerRack, pad = 4): boolean {
  const ea = rackHalfExtents(a);
  const eb = rackHalfExtents(b);
  return Math.abs(a.cx - b.cx) < ea.hx + eb.hx + pad && Math.abs(a.cz - b.cz) < ea.hz + eb.hz + pad;
}

const DEFAULT_BIN_META: { color: BinColor; title: string }[] = [
  { color: "blue", title: "Home Repair Misc" },
  { color: "red", title: "Yard & Sprinklers" },
  { color: "blue", title: "Wood / Deck Screws & Nails" },
  { color: "red", title: "Bags & Wrap" },
  { color: "blue", title: "Tape & Floor Marking" },
  { color: "blue", title: "Pet Supplies" },
  { color: "blue", title: "Work Gloves" },
  { color: "red", title: "Household Cleaners" },
];

export function defaultPlannerState(): PlannerState {
  const bins: PlannerBin[] = DEFAULT_BIN_META.map((m, i) => {
    const shelf = Math.floor(i / 2) + 1;
    const slot = (i % 2) + 1;
    return {
      code: "BIN-" + String(i + 1).padStart(3, "0"),
      slot: slotId("R1", shelf, slot),
      color: m.color,
      title: m.title,
    };
  });
  const furniture: PlannerFurniture[] = [
    {
      id: "F1",
      num: 1,
      label: "Shop Worktable",
      category: "workbench",
      widthIn: 72,
      depthIn: 34,
      heightIn: 36,
      colorHex: "#14b8a6",
      cx: 104,
      cz: 35,
      rotDeg: 0,
    },
    {
      id: "F2",
      num: 2,
      label: "ESD Workbench",
      category: "workbench",
      widthIn: 72,
      depthIn: 32,
      heightIn: 36,
      colorHex: "#22d3ee",
      cx: 258,
      cz: 292,
      rotDeg: 0,
    },
    {
      id: "F3",
      num: 3,
      label: "Storage Rack A",
      category: "storage-rack",
      widthIn: 50,
      depthIn: 18,
      heightIn: 72,
      colorHex: "#f59e0b",
      cx: 73,
      cz: 143,
      rotDeg: 0,
    },
    {
      id: "F4",
      num: 4,
      label: "Storage Rack B",
      category: "storage-rack",
      widthIn: 48,
      depthIn: 18,
      heightIn: 72,
      colorHex: "#34d399",
      cx: 124,
      cz: 143,
      rotDeg: 0,
    },
    {
      id: "F5",
      num: 5,
      label: "Parts Rack",
      category: "storage-rack",
      widthIn: 38,
      depthIn: 18,
      heightIn: 72,
      colorHex: "#38bdf8",
      cx: 323,
      cz: 205,
      rotDeg: 90,
    },
  ];
  return {
    version: 1,
    racks: [{ id: "R1", num: 1, cx: 24, cz: 142, rot: 0 }],
    bins,
    furniture,
    nextRackNum: 2,
    nextBinNum: 9,
    nextFurnitureNum: 6,
  };
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

/** Safe parse of persisted layout; returns null when missing/corrupt. */
export function parsePlannerState(raw: string | null): PlannerState | null {
  if (!raw) return null;
  try {
    const obj = JSON.parse(raw) as Partial<PlannerState> | null;
    if (!obj || obj.version !== 1 || !Array.isArray(obj.racks) || !Array.isArray(obj.bins)) return null;
    const racks: PlannerRack[] = [];
    for (const r of obj.racks as Partial<PlannerRack>[]) {
      if (!r || typeof r.id !== "string" || !/^R\d+$/.test(r.id)) continue;
      if (!isFiniteNum(r.cx) || !isFiniteNum(r.cz)) continue;
      const num = Number(r.id.slice(1));
      const rack: PlannerRack = { id: r.id, num, cx: r.cx, cz: r.cz, rot: r.rot === 90 ? 90 : 0 };
      const c = clampRackCenter(rack, rack.cx, rack.cz);
      rack.cx = c.cx;
      rack.cz = c.cz;
      if (!racks.some((x) => x.id === rack.id)) racks.push(rack);
    }
    const validSlots = new Set(racks.flatMap((r) => rackSlots(r.id)));
    const used = new Set<string>();
    const bins: PlannerBin[] = [];
    for (const b of obj.bins as Partial<PlannerBin>[]) {
      if (!b || typeof b.code !== "string" || !/^BIN-\d{3,}$/.test(b.code)) continue;
      if (bins.some((x) => x.code === b.code)) continue;
      let slot: string | null = typeof b.slot === "string" && validSlots.has(b.slot) ? b.slot : null;
      if (slot && used.has(slot)) slot = null;
      if (slot) used.add(slot);
      const color: BinColor =
        b.color === "red" || b.color === "amber" || b.color === "slate" ? b.color : "blue";
      bins.push({ code: b.code, slot, color, title: typeof b.title === "string" ? b.title : "Storage Bin" });
    }
    const furniture: PlannerFurniture[] = [];
    if (Array.isArray(obj.furniture)) {
      for (const f of obj.furniture as Partial<PlannerFurniture>[]) {
        if (!f || typeof f.id !== "string" || !/^F\d+$/.test(f.id)) continue;
        if (!isFiniteNum(f.cx) || !isFiniteNum(f.cz)) continue;
        const widthIn = isFiniteNum(f.widthIn) ? Math.max(6, Math.min(180, f.widthIn)) : 36;
        const depthIn = isFiniteNum(f.depthIn) ? Math.max(6, Math.min(180, f.depthIn)) : 24;
        const heightIn = isFiniteNum(f.heightIn) ? Math.max(4, Math.min(90, f.heightIn)) : 36;
        const rotDeg = isFiniteNum(f.rotDeg) ? ((Math.round(f.rotDeg / 45) * 45) % 360 + 360) % 360 : 0;
        const item: PlannerFurniture = {
          id: f.id,
          num: Number(f.id.slice(1)),
          label: typeof f.label === "string" && f.label.trim() ? f.label.trim().slice(0, 28) : "Custom Item",
          category: (typeof f.category === "string" ? f.category : "custom") as FurniturePresetKey,
          widthIn,
          depthIn,
          heightIn,
          colorHex: typeof f.colorHex === "string" && /^#[0-9a-fA-F]{6}$/.test(f.colorHex) ? f.colorHex : "#38bdf8",
          cx: f.cx,
          cz: f.cz,
          rotDeg,
        };
        const c = clampFurnitureCenter(item, item.cx, item.cz);
        item.cx = c.cx;
        item.cz = c.cz;
        if (!furniture.some((x) => x.id === item.id)) furniture.push(item);
      }
    }
    const maxRack = racks.reduce((m, r) => Math.max(m, r.num), 0);
    const maxBin = bins.reduce((m, b) => Math.max(m, Number(b.code.slice(4))), 0);
    const maxFurn = furniture.reduce((m, f) => Math.max(m, f.num), 0);
    return {
      version: 1,
      racks,
      bins,
      furniture,
      nextRackNum: Math.max(isFiniteNum(obj.nextRackNum) ? obj.nextRackNum : 1, maxRack + 1),
      nextBinNum: Math.max(isFiniteNum(obj.nextBinNum) ? obj.nextBinNum : 1, maxBin + 1),
      nextFurnitureNum: Math.max(isFiniteNum(obj.nextFurnitureNum) ? obj.nextFurnitureNum : 1, maxFurn + 1),
    };
  } catch {
    return null;
  }
}

export function loadPlannerState(): PlannerState {
  if (typeof window === "undefined") return defaultPlannerState();
  try {
    return parsePlannerState(window.localStorage.getItem(FAB_PLANNER_STORAGE_KEY)) ?? defaultPlannerState();
  } catch {
    return defaultPlannerState();
  }
}

export function savePlannerState(state: PlannerState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FAB_PLANNER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // storage unavailable (private mode / quota) — layout stays in memory
  }
}

export function clearPlannerStorage(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(FAB_PLANNER_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/** Candidate open floor spots (CAD inches) on the main shop floor, tried in order. */
const SPAWN_SPOTS: { cx: number; cz: number }[] = [
  { cx: 76, cz: 140 },
  { cx: 120, cz: 140 },
  { cx: 164, cz: 140 },
  { cx: 60, cz: 100 },
  { cx: 110, cz: 100 },
  { cx: 170, cz: 100 },
  { cx: 30, cz: 90 },
  { cx: 170, cz: 40 },
  { cx: 30, cz: 40 },
  { cx: 270, cz: 60 },
  { cx: 270, cz: 200 },
  { cx: 70, cz: 240 },
];

export function addRack(state: PlannerState): { state: PlannerState; rack: PlannerRack } {
  const num = state.nextRackNum;
  const rack: PlannerRack = { id: "R" + num, num, cx: 76, cz: 140, rot: 0 };
  let placed = false;
  for (const spot of SPAWN_SPOTS) {
    const c = clampRackCenter(rack, spot.cx, spot.cz);
    const cand = { ...rack, cx: c.cx, cz: c.cz };
    if (!state.racks.some((r) => overlaps(cand, r))) {
      rack.cx = cand.cx;
      rack.cz = cand.cz;
      placed = true;
      break;
    }
  }
  if (!placed) {
    // Fallback: offset from the last rack
    const last = state.racks[state.racks.length - 1];
    const c = clampRackCenter(rack, (last?.cx ?? 100) + 44, last?.cz ?? 100);
    rack.cx = c.cx;
    rack.cz = c.cz;
  }
  return {
    state: { ...state, racks: [...state.racks, rack], nextRackNum: num + 1 },
    rack,
  };
}

export function moveRack(state: PlannerState, rackId: string, cx: number, cz: number): PlannerState {
  return {
    ...state,
    racks: state.racks.map((r) => {
      if (r.id !== rackId) return r;
      const c = clampRackCenter(r, cx, cz);
      return { ...r, cx: c.cx, cz: c.cz };
    }),
  };
}

export function rotateRack(state: PlannerState, rackId: string): PlannerState {
  return {
    ...state,
    racks: state.racks.map((r) => {
      if (r.id !== rackId) return r;
      const next: PlannerRack = { ...r, rot: r.rot === 0 ? 90 : 0 };
      const c = clampRackCenter(next, next.cx, next.cz);
      return { ...next, cx: c.cx, cz: c.cz };
    }),
  };
}

/** Remove a rack; bins on it are re-homed to open slots elsewhere, otherwise kept unplaced. */
export function removeRack(state: PlannerState, rackId: string): PlannerState {
  const racks = state.racks.filter((r) => r.id !== rackId);
  const occupied = new Set(state.bins.map((b) => b.slot).filter((s): s is string => Boolean(s)));
  const open: string[] = [];
  for (const r of racks) for (const s of rackSlots(r.id)) if (!occupied.has(s)) open.push(s);
  const bins = state.bins.map((b) => {
    const p = b.slot ? parseSlotId(b.slot) : null;
    if (!p || p.rackId !== rackId) return b;
    const dest = open.shift() ?? null;
    return { ...b, slot: dest };
  });
  return { ...state, racks, bins };
}

export function openSlots(state: PlannerState, preferRackId?: string | null): string[] {
  const occupied = new Set(state.bins.map((b) => b.slot).filter((s): s is string => Boolean(s)));
  const ordered = [...state.racks].sort((a, b) => {
    if (preferRackId) {
      if (a.id === preferRackId) return -1;
      if (b.id === preferRackId) return 1;
    }
    return a.num - b.num;
  });
  const out: string[] = [];
  for (const r of ordered) for (const s of rackSlots(r.id)) if (!occupied.has(s)) out.push(s);
  return out;
}

const NEW_BIN_COLORS: BinColor[] = ["amber", "blue", "slate", "red"];

export function addBin(
  state: PlannerState,
  preferRackId?: string | null
): { state: PlannerState; bin: PlannerBin } {
  const num = state.nextBinNum;
  const open = openSlots(state, preferRackId);
  const bin: PlannerBin = {
    code: "BIN-" + String(num).padStart(3, "0"),
    slot: open[0] ?? null,
    color: NEW_BIN_COLORS[num % NEW_BIN_COLORS.length],
    title: "New Storage Bin",
  };
  return { state: { ...state, bins: [...state.bins, bin], nextBinNum: num + 1 }, bin };
}

export function removeBin(state: PlannerState, code: string): PlannerState {
  return { ...state, bins: state.bins.filter((b) => b.code !== code) };
}

/** Move a bin to an open slot (no-op if the slot is taken by another bin or unknown). */
export function moveBinToSlot(state: PlannerState, code: string, slot: string): PlannerState {
  const p = parseSlotId(slot);
  if (!p || !state.racks.some((r) => r.id === p.rackId)) return state;
  if (state.bins.some((b) => b.slot === slot && b.code !== code)) return state;
  return { ...state, bins: state.bins.map((b) => (b.code === code ? { ...b, slot } : b)) };
}

export function binAtSlot(state: PlannerState, slot: string): PlannerBin | null {
  return state.bins.find((b) => b.slot === slot) ?? null;
}


/* ------------------------------------------------------------------ */
/* Furniture & Gear Test-Fit Helpers (Deck 7 Overhaul)                */
/* ------------------------------------------------------------------ */

export function furnitureHalfExtents(f: PlannerFurniture): { hx: number; hz: number } {
  const rad = (f.rotDeg * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  return {
    hx: (f.widthIn * c + f.depthIn * s) / 2,
    hz: (f.widthIn * s + f.depthIn * c) / 2,
  };
}

export function clampFurnitureCenter(f: PlannerFurniture, cx: number, cz: number): { cx: number; cz: number } {
  const { hx, hz } = furnitureHalfExtents(f);
  return {
    cx: Math.max(FLOOR_X_MIN + hx + 1, Math.min(FLOOR_X_MAX - hx - 1, cx)),
    cz: Math.max(FLOOR_Z_MIN + hz + 1, Math.min(FLOOR_Z_MAX - hz - 1, cz)),
  };
}

export function addFurnitureItem(
  state: PlannerState,
  spec: {
    label: string;
    category: FurniturePresetKey;
    widthIn: number;
    depthIn: number;
    heightIn: number;
    colorHex: string;
  }
): { state: PlannerState; item: PlannerFurniture } {
  const num = state.nextFurnitureNum;
  const widthIn = Math.max(6, Math.min(180, Math.round(spec.widthIn)));
  const depthIn = Math.max(6, Math.min(180, Math.round(spec.depthIn)));
  const heightIn = Math.max(4, Math.min(90, Math.round(spec.heightIn)));
  const baseIdx = (num - 1) % SPAWN_SPOTS.length;
  const spot = SPAWN_SPOTS[baseIdx] ?? { cx: 110, cz: 110 };
  const item: PlannerFurniture = {
    id: "F" + num,
    num,
    label: spec.label.trim().slice(0, 28) || "Custom Gear",
    category: spec.category,
    widthIn,
    depthIn,
    heightIn,
    colorHex: /^#[0-9a-fA-F]{6}$/.test(spec.colorHex) ? spec.colorHex : "#38bdf8",
    cx: spot.cx,
    cz: spot.cz,
    rotDeg: 0,
  };
  const c = clampFurnitureCenter(item, item.cx, item.cz);
  item.cx = c.cx;
  item.cz = c.cz;
  return {
    state: {
      ...state,
      furniture: [...state.furniture, item],
      nextFurnitureNum: num + 1,
    },
    item,
  };
}

export function addFurniturePreset(
  state: PlannerState,
  presetKey: Exclude<FurniturePresetKey, "custom">
): { state: PlannerState; item: PlannerFurniture } {
  const def = FURNITURE_PRESETS.find((p) => p.key === presetKey) ?? FURNITURE_PRESETS[0];
  return addFurnitureItem(state, {
    label: def.label,
    category: def.key,
    widthIn: def.widthIn,
    depthIn: def.depthIn,
    heightIn: def.heightIn,
    colorHex: def.colorHex,
  });
}

export function moveFurniture(state: PlannerState, id: string, cx: number, cz: number): PlannerState {
  return {
    ...state,
    furniture: state.furniture.map((f) => {
      if (f.id !== id) return f;
      const c = clampFurnitureCenter(f, cx, cz);
      return { ...f, cx: c.cx, cz: c.cz };
    }),
  };
}

export function rotateFurniture(state: PlannerState, id: string): PlannerState {
  return {
    ...state,
    furniture: state.furniture.map((f) => {
      if (f.id !== id) return f;
      const next: PlannerFurniture = { ...f, rotDeg: (f.rotDeg + 90) % 360 };
      const c = clampFurnitureCenter(next, next.cx, next.cz);
      return { ...next, cx: c.cx, cz: c.cz };
    }),
  };
}

export function duplicateRack(
  state: PlannerState,
  rackId: string
): { state: PlannerState; rack: PlannerRack } | null {
  const src = state.racks.find((r) => r.id === rackId);
  if (!src) return null;
  const num = state.nextRackNum;
  const base: PlannerRack = { id: "R" + num, num, cx: src.cx, cz: src.cz, rot: src.rot };
  const { hx, hz } = rackHalfExtents(base);
  const stepX = Math.max(26, hx * 2 + 8);
  const stepZ = Math.max(26, hz * 2 + 8);
  const offsets: [number, number][] = [
    [stepX, 0],
    [-stepX, 0],
    [0, stepZ],
    [0, -stepZ],
    [stepX, stepZ],
    [-stepX, -stepZ],
  ];
  let chosen = clampRackCenter(base, src.cx + 28, src.cz + 28);
  for (const [dx, dz] of offsets) {
    const c = clampRackCenter(base, src.cx + dx, src.cz + dz);
    if (Math.hypot(c.cx - src.cx, c.cz - src.cz) >= 14) {
      const cand = { ...base, cx: c.cx, cz: c.cz };
      if (!state.racks.some((r) => overlaps(cand, r))) {
        chosen = c;
        break;
      }
      chosen = c;
    }
  }
  const rack: PlannerRack = { ...base, cx: chosen.cx, cz: chosen.cz };
  return {
    state: { ...state, racks: [...state.racks, rack], nextRackNum: num + 1 },
    rack,
  };
}

export function duplicateFurniture(
  state: PlannerState,
  id: string
): { state: PlannerState; item: PlannerFurniture } | null {
  const src = state.furniture.find((f) => f.id === id);
  if (!src) return null;
  const num = state.nextFurnitureNum;
  const { hx, hz } = furnitureHalfExtents(src);
  const stepX = Math.min(48, Math.max(20, hx * 1.4 + 10));
  const stepZ = Math.min(48, Math.max(20, hz * 1.4 + 10));
  const offsets: [number, number][] = [
    [0, stepZ],
    [0, -stepZ],
    [stepX, 0],
    [-stepX, 0],
    [stepX, stepZ],
    [-stepX, -stepZ],
  ];
  let chosen = clampFurnitureCenter(src, src.cx + 24, src.cz + 24);
  for (const [dx, dz] of offsets) {
    const c = clampFurnitureCenter(src, src.cx + dx, src.cz + dz);
    if (Math.hypot(c.cx - src.cx, c.cz - src.cz) >= 14) {
      chosen = c;
      break;
    }
  }
  const item: PlannerFurniture = {
    ...src,
    id: "F" + num,
    num,
    cx: chosen.cx,
    cz: chosen.cz,
  };
  return {
    state: {
      ...state,
      furniture: [...state.furniture, item],
      nextFurnitureNum: num + 1,
    },
    item,
  };
}

export function duplicateBin(
  state: PlannerState,
  code: string
): { state: PlannerState; bin: PlannerBin } | null {
  const src = state.bins.find((b) => b.code === code);
  if (!src) return null;
  const num = state.nextBinNum;
  const preferRack = src.slot ? parseSlotId(src.slot)?.rackId ?? null : null;
  const open = openSlots(state, preferRack);
  const bin: PlannerBin = {
    code: "BIN-" + String(num).padStart(3, "0"),
    slot: open[0] ?? null,
    color: src.color,
    title: src.title,
  };
  return {
    state: { ...state, bins: [...state.bins, bin], nextBinNum: num + 1 },
    bin,
  };
}

export function removeFurniture(state: PlannerState, id: string): PlannerState {
  return {
    ...state,
    furniture: state.furniture.filter((f) => f.id !== id),
  };
}
