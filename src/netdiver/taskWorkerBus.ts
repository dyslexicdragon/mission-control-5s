"use client";

/**
 * Privacy-Wall-safe event bus for the 6 flying worker bot task animations.
 * Drives both automatic in-app UI triggers and live out-of-app NetDiver activity bursts.
 */

export type TaskWorkerKind =
  | "password-overlay"
  | "search-omnibar"
  | "button-click"
  | "dropdown-select"
  | "toggles-sliders"
  | "file-dropzone";

export type TaskWorkerSource = "in-app" | "out-of-app";

export interface TaskWorkerBurst {
  id: string;
  kind: TaskWorkerKind;
  x: number;
  y: number;
  label?: string;
  source: TaskWorkerSource;
  createdAt: number;
}

export interface EmitTaskWorkerInput {
  kind: TaskWorkerKind;
  x?: number;
  y?: number;
  label?: string;
  source?: TaskWorkerSource;
}

type Listener = (bursts: readonly TaskWorkerBurst[]) => void;

const MAX_CONCURRENT = 3;
const BURST_LIFETIME_MS = 1900;
const THROTTLE_MS = 180;

let activeBursts: TaskWorkerBurst[] = [];
const listeners = new Set<Listener>();
const lastEmitByKind = new Map<TaskWorkerKind, number>();
let seq = 0;

function notify() {
  const snapshot = [...activeBursts];
  listeners.forEach((fn) => fn(snapshot));
}

function defaultCoords(kind: TaskWorkerKind): { x: number; y: number } {
  if (typeof window === "undefined") return { x: 240, y: 180 };
  const w = window.innerWidth;
  const h = window.innerHeight;
  const slots: Record<TaskWorkerKind, [number, number]> = {
    "password-overlay": [0.5, 0.34],
    "search-omnibar": [0.5, 0.28],
    "button-click": [0.68, 0.56],
    "dropdown-select": [0.5, 0.64],
    "toggles-sliders": [0.72, 0.32],
    "file-dropzone": [0.34, 0.56],
  };
  const [fx, fy] = slots[kind];
  return { x: Math.round(w * fx), y: Math.round(h * fy) };
}

function clampCoords(x: number, y: number): { x: number; y: number } {
  if (typeof window === "undefined") return { x, y };
  const padX = Math.min(136, Math.round(window.innerWidth * 0.38));
  const padY = 82;
  return {
    x: Math.max(padX, Math.min(window.innerWidth - padX, Math.round(x))),
    y: Math.max(padY, Math.min(window.innerHeight - padY, Math.round(y))),
  };
}

export function emitTaskWorkerBot(input: EmitTaskWorkerInput): TaskWorkerBurst | null {
  const now = Date.now();
  const prev = lastEmitByKind.get(input.kind) ?? 0;
  if (now - prev < THROTTLE_MS) return null;
  lastEmitByKind.set(input.kind, now);

  const fallback = defaultCoords(input.kind);
  const pos = clampCoords(
    typeof input.x === "number" && Number.isFinite(input.x) ? input.x : fallback.x,
    typeof input.y === "number" && Number.isFinite(input.y) ? input.y : fallback.y
  );

  const burst: TaskWorkerBurst = {
    id: "twb-" + String(++seq) + "-" + String(now),
    kind: input.kind,
    x: pos.x,
    y: pos.y,
    label: input.label?.trim().slice(0, 36),
    source: input.source ?? "in-app",
    createdAt: now,
  };

  activeBursts = [...activeBursts.slice(-(MAX_CONCURRENT - 1)), burst];
  notify();

  if (typeof window !== "undefined") {
    window.setTimeout(() => {
      const before = activeBursts.length;
      activeBursts = activeBursts.filter((b) => b.id !== burst.id);
      if (activeBursts.length !== before) notify();
    }, BURST_LIFETIME_MS);
  }

  return burst;
}

export function subscribeTaskWorkerBots(listener: Listener): () => void {
  listeners.add(listener);
  listener([...activeBursts]);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Maps out-of-app NetDiver / bot-office event kinds or actions to one of the 6
 * flying worker bot task animations.
 */
export function mapExternalEventToWorkerKind(raw: string | null | undefined): TaskWorkerKind | null {
  if (!raw || typeof raw !== "string") return null;
  const s = raw.trim().toLowerCase();
  if (!s) return null;

  if (/(password|passwd|auth|secret|lock|deploy|token|cipher|key|login)/.test(s)) {
    return "password-overlay";
  }
  if (/(upload|file|drop|dropzone|sync|attach|transfer|export|import|backup)/.test(s)) {
    return "file-dropzone";
  }
  if (/(dropdown|select|route|switch|deck|globe|picker|menu|choose)/.test(s)) {
    return "dropdown-select";
  }
  if (/(config|setting|toggle|slider|pref|tune|volume|zoom|audio|working)/.test(s)) {
    return "toggles-sliders";
  }
  if (/(search|research|query|edit|write|code|type|chat|prompt|omnibar|read|scan)/.test(s)) {
    return "search-omnibar";
  }
  if (/(click|action|run|exec|submit|vote|slew|approve|confirm|celebrat|trigger|button)/.test(s)) {
    return "button-click";
  }
  return null;
}

/**
 * Extracts any out-of-app task events from a NetDiver JSON/SSE payload
 * (supports single event objects, `events: []`, or `activity: []`).
 */
export function extractExternalTaskEvents(
  payload: unknown
): Array<{ kind: TaskWorkerKind; label?: string }> {
  if (!payload || typeof payload !== "object") return [];
  const obj = payload as Record<string, unknown>;
  const candidates: unknown[] = [];

  if (Array.isArray(obj.events)) candidates.push(...obj.events);
  if (Array.isArray(obj.activity)) candidates.push(...obj.activity);
  if (obj.event && typeof obj.event === "object") candidates.push(obj.event);
  if (typeof obj.kind === "string" || typeof obj.action === "string" || typeof obj.eventType === "string") {
    candidates.push(obj);
  }

  const out: Array<{ kind: TaskWorkerKind; label?: string }> = [];
  for (const item of candidates.slice(0, 3)) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const rawKind =
      (typeof rec.kind === "string" && rec.kind) ||
      (typeof rec.eventType === "string" && rec.eventType) ||
      (typeof rec.action === "string" && rec.action) ||
      (typeof rec.type === "string" && rec.type) ||
      "";
    const mapped = mapExternalEventToWorkerKind(rawKind);
    if (!mapped) continue;
    const label =
      (typeof rec.label === "string" && rec.label) ||
      (typeof rec.task === "string" && rec.task) ||
      (typeof rec.summary === "string" && rec.summary) ||
      undefined;
    out.push({ kind: mapped, label });
  }
  return out;
}
