// Client-side reader for the optional live `sprites` field on the NetDiver companion
// routes. Types live here (not in the frozen contracts) so the overlay can render
// whatever the personal live API returns. Nothing personal is hardcoded: every
// label, image URL and action arrives dynamically in the payload.

export type NetDiverSpriteAction =
  | "patrolling"
  | "working"
  | "researching"
  | "celebrating"
  | "idle";

export interface NetDiverSprite {
  id: string;
  label: string;
  spriteUrl: string;
  action: NetDiverSpriteAction;
  updatedAt: string;
}

const ACTIONS: ReadonlySet<string> = new Set<NetDiverSpriteAction>([
  "patrolling",
  "working",
  "researching",
  "celebrating",
  "idle",
]);

/** Only allow same-origin paths, http(s) URLs, or inline image data URIs. */
function isSafeSpriteUrl(url: string): boolean {
  if (url.startsWith("/") && !url.startsWith("//")) return true;
  return /^(https?:\/\/|data:image\/|blob:)/i.test(url);
}

function cleanId(value: unknown): string {
  if (typeof value !== "string" && typeof value !== "number") return "";
  return String(value).trim().slice(0, 80);
}

/**
 * Reads `sprites` from a companion JSON or SSE payload.
 * - returns `undefined` when the field is absent (caller keeps its current list)
 * - returns a sanitized array (possibly empty) when the field is present
 */
export function readNetDiverSprites(payload: unknown): NetDiverSprite[] | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const raw = (payload as { sprites?: unknown }).sprites;
  if (!Array.isArray(raw)) return undefined;

  const out: NetDiverSprite[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const s = item as Record<string, unknown>;
    const id = cleanId(s.id);
    const spriteUrl = typeof s.spriteUrl === "string" ? s.spriteUrl.trim() : "";
    if (!id || !spriteUrl || !isSafeSpriteUrl(spriteUrl) || seen.has(id)) continue;
    seen.add(id);
    const action =
      typeof s.action === "string" && ACTIONS.has(s.action)
        ? (s.action as NetDiverSpriteAction)
        : "idle";
    out.push({
      id,
      label: typeof s.label === "string" ? s.label.trim().slice(0, 40) : "",
      spriteUrl,
      action,
      updatedAt: typeof s.updatedAt === "string" ? s.updatedAt : "",
    });
  }
  return out;
}

/** Parses one SSE frame's data lines; tolerates non-JSON keep-alives. */
export function readSpritesFromSseData(data: string): NetDiverSprite[] | undefined {
  try {
    return readNetDiverSprites(JSON.parse(data));
  } catch {
    return undefined;
  }
}

export const NETDIVER_COMPANION_EVENTS_SSE =
  "/api/v5/netdiver/companion/events?transport=sse";
