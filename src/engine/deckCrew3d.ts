import * as THREE from "three";
import type { DeckId } from "@/contracts/loop1";
import type { BridgeCrewMember } from "@/contracts/loop2";
import {
  buildStarfleetCrewFigure,
  resolveStarfleetCrewStyle,
  type SignatureArchetype,
} from "./starfleetCrew3d";

/**
 * Privacy-Wall-clean deck crew assignments:
 * Maps each non-Bridge deck to its 2-3 owner archetypes (resolved via FNV-1a hashes in starfleetCrew3d.ts).
 * Zero personal names are hardcoded anywhere in src/ or public/.
 * In mock mode (look.kind === "generic"), neutral regulation Starfleet crew fill these slots.
 */
const DECK_OWNER_ARCHETYPES: Partial<Record<DeckId, readonly SignatureArchetype[]>> = {
  "ready-room": ["chrome-visor-commander", "android-gold-eyes", "rimless-shades-coat"],
  engineering: ["gold-visor-engineer", "spiky-orange-goggles"],
  "crew-computer": ["binocular-optic-bot", "casual-glasses-indigo", "medical-side-part"],
  tactical: ["cyber-shades-red-glint", "broad-ears-vest"],
  "env-comms": ["white-einstein-goggles", "cyan-circuit-disc"],
  "specialty-bays": ["swept-hair-mustache", "mechanic-straps-buns", "hooded-yellow-eyes"],
  holodeck: ["afro-beard-artist", "cyan-circuit-disc"],
};

interface SidePocketSlot {
  a: [number, number];
  b: [number, number];
  face: [number, number];
}

/**
 * Carefully vetted side-pocket milling paths for Decks 2-8 so crew stay off to the side,
 * completely clear of center holograms, consoles, Warp Core, globes, basement model, and Holodeck arch.
 */
const DECK_SIDE_POCKETS: Partial<Record<DeckId, readonly SidePocketSlot[]>> = {
  "ready-room": [
    { a: [-3.9, -1.6], b: [-3.5, 0.2], face: [0, -0.8] },
    { a: [3.9, -1.5], b: [3.5, 0.3], face: [0, -0.8] },
    { a: [-3.1, 1.5], b: [-2.3, 1.9], face: [0, -0.8] },
  ],
  engineering: [
    { a: [-4.55, 0.45], b: [-4.15, 1.85], face: [0, -1.2] },
    { a: [4.55, 0.55], b: [4.15, 1.9], face: [0, -1.2] },
  ],
  "crew-computer": [
    { a: [-4.1, -1.2], b: [-3.7, 0.5], face: [0, -0.8] },
    { a: [4.1, -1.1], b: [3.7, 0.6], face: [0, -0.8] },
    { a: [-3.2, 1.65], b: [-2.4, 2.0], face: [0, -0.8] },
  ],
  tactical: [
    { a: [-4.15, -1.1], b: [-3.75, 0.65], face: [0, -0.95] },
    { a: [4.15, -1.05], b: [3.75, 0.7], face: [0, -0.95] },
  ],
  "env-comms": [
    { a: [-4.35, -0.9], b: [-3.95, 0.85], face: [0, -1.35] },
    { a: [4.35, -0.85], b: [3.95, 0.9], face: [0, -1.35] },
  ],
  "specialty-bays": [
    { a: [-4.6, -0.8], b: [-4.3, 0.9], face: [0, -0.5] },
    { a: [4.6, -0.7], b: [4.3, 0.95], face: [0, -0.5] },
    { a: [-3.8, 2.2], b: [-2.9, 2.6], face: [0, -0.5] },
  ],
  holodeck: [
    { a: [-4.2, -1.4], b: [-3.75, 0.35], face: [0, -0.9] },
    { a: [-3.4, 1.45], b: [-2.55, 1.95], face: [0, -0.9] },
  ],
};

const DECK_MOCK_OFFSET: Partial<Record<DeckId, number>> = {
  "ready-room": 0,
  engineering: 3,
  "crew-computer": 5,
  tactical: 8,
  "env-comms": 10,
  "specialty-bays": 1,
  holodeck: 6,
};

interface MillingCrewRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  posA: THREE.Vector3;
  posB: THREE.Vector3;
  faceTarget: THREE.Vector3;
  phase: number;
  speed: number;
}

export interface DeckCrewPresenceRuntime {
  group: THREE.Group;
  count: number;
  update: (dt: number, elapsed: number, reducedMotion: boolean) => void;
  dispose: () => void;
}

function selectDeckCrewMembers(
  deckId: DeckId,
  allCrew: readonly BridgeCrewMember[]
): BridgeCrewMember[] {
  const wanted = DECK_OWNER_ARCHETYPES[deckId];
  if (!wanted || wanted.length === 0 || allCrew.length === 0) return [];

  const picked: BridgeCrewMember[] = [];
  const usedIds = new Set<string>();

  // 1. Live mode: match each deck owner archetype via Privacy-Wall-clean FNV-1a hash resolver
  for (const targetArch of wanted) {
    const match = allCrew.find((m, idx) => {
      if (usedIds.has(m.botId)) return false;
      return resolveStarfleetCrewStyle(m, idx).archetype === targetArch;
    });
    if (match) {
      picked.push(match);
      usedIds.add(match.botId);
    }
  }

  // 2. Mock mode (or fallback if a member is offline): fill remaining slots with neutral Starfleet crew
  if (picked.length < wanted.length) {
    const offset = DECK_MOCK_OFFSET[deckId] ?? 0;
    for (let i = 0; i < allCrew.length && picked.length < wanted.length; i++) {
      const candidate = allCrew[(offset + i) % allCrew.length];
      if (!usedIds.has(candidate.botId)) {
        picked.push(candidate);
        usedIds.add(candidate.botId);
      }
    }
  }

  return picked;
}

function lerpAngle(a: number, b: number, t: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

/**
 * Builds 1-3 active deck-owner crew figures gently milling off to the side on Decks 2-8.
 * Zero floating overhead indicators/badges; never blocks center holograms or consoles.
 */
export function buildDeckCrewPresence(
  deckId: DeckId,
  allCrew: readonly BridgeCrewMember[]
): DeckCrewPresenceRuntime {
  const group = new THREE.Group();
  group.name = `deck-crew-presence-${deckId}`;

  const pockets = DECK_SIDE_POCKETS[deckId] ?? [];
  const selected = selectDeckCrewMembers(deckId, allCrew);
  const rigs: MillingCrewRig[] = [];

  selected.forEach((member, idx) => {
    const slot = pockets[idx % pockets.length];
    if (!slot) return;
    const slotIndex = idx + (DECK_MOCK_OFFSET[deckId] ?? 0);
    const figure = buildStarfleetCrewFigure(member, slotIndex);
    const root = new THREE.Group();
    root.name = `deck-crew-figure-${idx}`;
    root.add(figure.bodyGroup);

    const posA = new THREE.Vector3(slot.a[0], 0, slot.a[1]);
    const posB = new THREE.Vector3(slot.b[0], 0, slot.b[1]);
    const faceTarget = new THREE.Vector3(slot.face[0], 0, slot.face[1]);

    root.position.copy(posA);
    root.rotation.y = Math.atan2(faceTarget.x - posA.x, faceTarget.z - posA.z);
    group.add(root);

    rigs.push({
      root,
      bodyGroup: figure.bodyGroup,
      leftLegPivot: figure.leftLegPivot,
      rightLegPivot: figure.rightLegPivot,
      leftArmPivot: figure.leftArmPivot,
      rightArmPivot: figure.rightArmPivot,
      posA,
      posB,
      faceTarget,
      phase: idx * 2.15 + 0.4,
      speed: 0.14 + (idx % 3) * 0.025,
    });
  });

  const tmpPos = new THREE.Vector3();

  const update = (dt: number, elapsed: number, reducedMotion: boolean) => {
    if (reducedMotion || rigs.length === 0) return;

    for (const rig of rigs) {
      // Gentle ping-pong patrol with calm pauses at each end (milling about off to the side)
      const cycle = (elapsed * rig.speed + rig.phase) % 2;
      const raw = cycle < 1 ? cycle : 2 - cycle;
      // Pause for 25% at each end, walk smoothly across middle 50%
      const clamped = Math.max(0, Math.min(1, (raw - 0.25) / 0.5));
      const smooth = clamped * clamped * (3 - 2 * clamped);
      const isWalking = raw > 0.26 && raw < 0.74;

      tmpPos.lerpVectors(rig.posA, rig.posB, smooth);
      const dx = tmpPos.x - rig.root.position.x;
      const dz = tmpPos.z - rig.root.position.z;
      rig.root.position.copy(tmpPos);

      const targetYaw = isWalking && Math.hypot(dx, dz) > 0.0005
        ? Math.atan2(dx, dz)
        : Math.atan2(rig.faceTarget.x - tmpPos.x, rig.faceTarget.z - tmpPos.z);
      rig.root.rotation.y = lerpAngle(rig.root.rotation.y, targetYaw, Math.min(1, dt * 4.5));

      if (isWalking) {
        const stride = Math.sin(elapsed * 5.2 + rig.phase) * 0.34;
        rig.leftLegPivot.rotation.x = stride;
        rig.rightLegPivot.rotation.x = -stride;
        rig.leftArmPivot.rotation.x = -stride * 0.65;
        rig.rightArmPivot.rotation.x = stride * 0.65;
        rig.bodyGroup.position.y = Math.abs(Math.cos(elapsed * 5.2 + rig.phase)) * 0.02;
      } else {
        rig.leftLegPivot.rotation.x *= 0.85;
        rig.rightLegPivot.rotation.x *= 0.85;
        rig.leftArmPivot.rotation.x *= 0.85;
        rig.rightArmPivot.rotation.x *= 0.85;
        rig.bodyGroup.position.y = Math.sin(elapsed * 1.8 + rig.phase) * 0.008;
      }
    }
  };

  return {
    group,
    count: rigs.length,
    update,
    dispose: () => {},
  };
}
