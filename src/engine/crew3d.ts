import * as THREE from "three";
import { buildStarfleetCrewFigure } from "./starfleetCrew3d";
import {
  BRIDGE_STATIONS,
  type BridgeCrewMember,
  type BridgeStationId,
} from "@/contracts/loop2";

const STATION_MAP = new Map(BRIDGE_STATIONS.map((s) => [s.id, s]));

export interface ArticulatedCrewRig {
  botId: string;
  member: BridgeCrewMember;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  selectionRing: THREE.Mesh;
  hitbox: THREE.Mesh;
  waypoints: THREE.Vector3[];
  segmentIndex: number;
  segmentT: number;
  walkDir: 1 | -1;
  phaseOffset: number;
  dutyIndex: number;
  stationPos: THREE.Vector3;
  stationYaw: number;
  stationFacing: THREE.Vector3;
  dancePos: THREE.Vector3;
  danceBlend: number;
  returning: boolean;
  consoleGlow: THREE.MeshBasicMaterial | null;
}

export interface CrewLayerRuntime {
  group: THREE.Group;
  stationsGroup: THREE.Group;
  danceFloor: THREE.Mesh;
  discoActive: boolean;
  rigs: ArticulatedCrewRig[];
  hitboxes: THREE.Object3D[];
  textures: THREE.Texture[];
  /** botId -> elapsed seconds when its click emote started. */
  emotes: Map<string, number>;
  emoteRings: Map<string, THREE.Mesh>;
}

function stationVec(id: BridgeStationId): THREE.Vector3 {
  const st = STATION_MAP.get(id) ?? BRIDGE_STATIONS[0];
  const clampedZ = Math.min(0.25, st.z - 0.45);
  return new THREE.Vector3(st.x * 0.92, 0, clampedZ);
}

const DISCO_BEAT_SEC = 60 / 118;
const DANCE_CENTER = new THREE.Vector3(0, 0, -1.75);
const TRANSITION_RATE = 1 / 1.1;
const CREW_EMOTE_SEC = 1.1;

/**
 * 16 distinct, well-spaced duty stations spread around the Bridge workstations.
 * Mock mode uses 12 slots (indices 0..11); live mode can display all 16 active crew simultaneously.
 */
export const BRIDGE_DUTY_STATIONS: readonly { label: string; x: number; z: number; cx: number; cz: number }[] = [
  // Every station & console faces forward (-Z) toward the unified 90° curved main viewscreen
  { label: "Command", x: 0.0, z: -0.25, cx: 0.0, cz: -0.92 },
  { label: "Helm", x: -1.15, z: -2.85, cx: -1.22, cz: -3.52 },
  { label: "Ops", x: 1.15, z: -2.85, cx: 1.22, cz: -3.52 },
  { label: "Navigation", x: 0.0, z: -2.95, cx: 0.0, cz: -3.62 },
  { label: "Science", x: -2.25, z: -1.95, cx: -2.48, cz: -2.58 },
  { label: "Comms", x: 2.25, z: -1.95, cx: 2.48, cz: -2.58 },
  { label: "Sensors", x: -1.05, z: -1.65, cx: -1.1, cz: -2.3 },
  { label: "Env Control", x: 1.05, z: -1.65, cx: 1.1, cz: -2.3 },
  { label: "Port Systems", x: -2.65, z: -0.65, cx: -2.82, cz: -1.3 },
  { label: "Starboard Systems", x: 2.65, z: -0.65, cx: 2.82, cz: -1.3 },
  { label: "Engineering", x: -1.85, z: 0.48, cx: -1.94, cz: -0.18 },
  { label: "Tactical", x: 1.85, z: 0.48, cx: 1.94, cz: -0.18 },
  { label: "Aft Port", x: -0.95, z: 0.78, cx: -1.0, cz: 0.12 },
  { label: "Aft Starboard", x: 0.95, z: 0.78, cx: 1.0, cz: 0.12 },
  { label: "Outer Port", x: -3.15, z: -1.55, cx: -3.38, cz: -2.18 },
  { label: "Outer Starboard", x: 3.15, z: -1.55, cx: 3.38, cz: -2.18 },
];

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function lerpAngle(a: number, b: number, t: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function buildStationConsole(cx: number, cz: number, faceX: number, faceZ: number, hue: number) {
  const g = new THREE.Group();
  g.position.set(cx, 0, cz);
  g.rotation.y = Math.atan2(faceX - cx, faceZ - cz);
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 0.74, 0.4),
    new THREE.MeshStandardMaterial({ color: 0x1e2a44, roughness: 0.55, metalness: 0.55 })
  );
  body.position.y = 0.39;
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 0.08, 0.48),
    new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.7, metalness: 0.4 })
  );
  base.position.y = 0.04;
  const trim = new THREE.Color().setHSL(hue / 360, 0.85, 0.6);
  const screenMat = new THREE.MeshBasicMaterial({ color: trim });
  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.05, 0.28), screenMat);
  screen.position.set(0, 0.8, 0);
  screen.rotation.x = -0.18;
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 0.05, 0.02),
    new THREE.MeshBasicMaterial({ color: trim })
  );
  strip.position.set(0, 0.62, 0.235);
  g.add(body, base, screen, strip);
  return { group: g, screenMat };
}

export function buildCrewLayer(
  crew: BridgeCrewMember[],
  selectedBotId: string | null
): CrewLayerRuntime {
  const group = new THREE.Group();
  const rigs: ArticulatedCrewRig[] = [];
  const hitboxes: THREE.Object3D[] = [];
  const textures: THREE.Texture[] = [];
  const stationsGroup = new THREE.Group();
  stationsGroup.name = "bridge-duty-stations";
  group.add(stationsGroup);

  const danceFloor = new THREE.Mesh(
    new THREE.RingGeometry(0.35, 1.75, 48),
    new THREE.MeshBasicMaterial({
      color: 0xf472b6,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  danceFloor.rotation.x = -Math.PI / 2;
  danceFloor.position.set(DANCE_CENTER.x, 0.028, DANCE_CENTER.z);
  group.add(danceFloor);

  const visibleCrew = crew.slice(0, BRIDGE_DUTY_STATIONS.length);
  const ringCount = Math.max(1, visibleCrew.length);

  visibleCrew.forEach((member, idx) => {
    const root = new THREE.Group();
    const dutyIndex = idx % BRIDGE_DUTY_STATIONS.length;
    const duty = BRIDGE_DUTY_STATIONS[dutyIndex];
    const startPos = new THREE.Vector3(duty.x, 0, duty.z);
    root.position.copy(startPos);
    const stationYaw = Math.atan2(duty.cx - duty.x, duty.cz - duty.z);
    root.rotation.y = stationYaw;
    const hueForStation = member.look.kind === "generic" ? member.look.hue : (idx * 22) % 360;
    const consoleObj = buildStationConsole(duty.cx, duty.cz, duty.x, duty.z, hueForStation);
    stationsGroup.add(consoleObj.group);

    // Pure 5S: NO floating overhead indicators, orbs, halos, or badges above crew heads.
    const built = buildStarfleetCrewFigure(member, idx);
    const { bodyGroup, leftLegPivot, rightLegPivot, leftArmPivot, rightArmPivot } = built;
    root.add(bodyGroup);

    // Selection halo on floor
    const selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.42, 24),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: selectedBotId === member.botId ? 0.9 : 0.0,
      })
    );
    selectionRing.rotation.x = -Math.PI / 2;
    selectionRing.position.y = 0.03;
    root.add(selectionRing);

    // Generous raycast hitbox cylinder around the 3D crew body so clicking selects cleanly
    const hitboxRadius = Math.max(0.34, member.hitbox.radiusUnits);
    const hitboxHeight = Math.max(1.75, member.hitbox.heightUnits);
    const hitbox = new THREE.Mesh(
      new THREE.CylinderGeometry(hitboxRadius, hitboxRadius, hitboxHeight, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitbox.position.y = hitboxHeight / 2;
    hitbox.userData.botId = member.botId;
    root.add(hitbox);
    hitboxes.push(hitbox);

    const pathIds: BridgeStationId[] =
      member.path.length >= 2
        ? member.path
        : member.anim === "walk"
        ? [member.station, (STATION_MAP.get(member.station)?.links[0] ?? "center-aisle-mid")]
        : [member.station];

    const waypoints = pathIds.map(stationVec);

    group.add(root);
    rigs.push({
      botId: member.botId,
      member,
      root,
      bodyGroup,
      leftLegPivot,
      rightLegPivot,
      leftArmPivot,
      rightArmPivot,
      selectionRing,
      hitbox,
      waypoints,
      segmentIndex: 0,
      segmentT: (idx * 0.17) % 1,
      walkDir: 1,
      phaseOffset: idx * 0.7,
      dutyIndex,
      stationPos: startPos.clone(),
      stationYaw,
      stationFacing: new THREE.Vector3(duty.cx, 0, duty.cz),
      dancePos: new THREE.Vector3(
        DANCE_CENTER.x + Math.sin((idx / ringCount) * Math.PI * 2 + Math.PI / ringCount) * 1.15,
        0,
        DANCE_CENTER.z + Math.cos((idx / ringCount) * Math.PI * 2 + Math.PI / ringCount) * 0.98
      ),
      danceBlend: 0,
      returning: false,
      consoleGlow: consoleObj.screenMat,
    });
  });

  return { group, stationsGroup, danceFloor, discoActive: false, rigs, hitboxes, textures, emotes: new Map(), emoteRings: new Map() };
}

export function updateCrewLayer(
  runtime: CrewLayerRuntime,
  dt: number,
  elapsed: number,
  reducedMotion: boolean,
  selectedBotId: string | null,
  discoActive = false
) {
  runtime.discoActive = discoActive;
  const n = Math.max(1, runtime.rigs.length);

  let avgBlend = 0;

  for (const rig of runtime.rigs) {
    const selMat = rig.selectionRing.material as THREE.MeshBasicMaterial;
    selMat.opacity = selectedBotId === rig.botId ? 0.9 : 0;

    // Blend between station (0) and dance floor (1)
    const target = discoActive ? 1 : 0;
    if (rig.danceBlend !== target) {
      const dir = target > rig.danceBlend ? 1 : -1;
      rig.returning = dir < 0;
      const rate = reducedMotion ? 1 / 0.5 : TRANSITION_RATE;
      rig.danceBlend = dir > 0 ? Math.min(1, rig.danceBlend + dt * rate) : Math.max(0, rig.danceBlend - dt * rate);
    }
    const b = rig.danceBlend;
    avgBlend += b;
    const e = easeInOut(b);

    rig.root.position.lerpVectors(rig.stationPos, rig.dancePos, e);
    const moving = b > 0.001 && b < 0.999;

    const faceCenterYaw = Math.atan2(
      DANCE_CENTER.x - rig.dancePos.x,
      DANCE_CENTER.z - rig.dancePos.z
    );
    const travelYaw = discoActive || !rig.returning
      ? Math.atan2(rig.dancePos.x - rig.stationPos.x, rig.dancePos.z - rig.stationPos.z)
      : Math.atan2(rig.stationPos.x - rig.dancePos.x, rig.stationPos.z - rig.dancePos.z);

    if (rig.consoleGlow) {
      const work = 1 - e;
      const flicker = reducedMotion ? 0.8 : 0.7 + 0.3 * Math.sin(elapsed * 3.3 + rig.phaseOffset * 2);
      rig.consoleGlow.opacity = 1;
      rig.consoleGlow.color.setHSL(((rig.dutyIndex * 22) % 360) / 360, 0.85, 0.35 + 0.3 * work * flicker);
    }

    if (moving) {
      rig.root.rotation.y = lerpAngle(rig.root.rotation.y, travelYaw, Math.min(1, dt * 8));
      if (reducedMotion) {
        rig.leftLegPivot.rotation.x = 0;
        rig.rightLegPivot.rotation.x = 0;
        rig.leftArmPivot.rotation.x = 0;
        rig.rightArmPivot.rotation.x = 0;
        rig.bodyGroup.position.y = 0;
      } else {
        const stride = Math.sin(elapsed * 7.5 + rig.phaseOffset);
        rig.leftLegPivot.rotation.x = stride * 0.5;
        rig.rightLegPivot.rotation.x = -stride * 0.5;
        rig.leftArmPivot.rotation.x = -stride * 0.4;
        rig.leftArmPivot.rotation.z = 0;
        rig.rightArmPivot.rotation.x = stride * 0.4;
        rig.rightArmPivot.rotation.z = 0;
        rig.bodyGroup.position.y = Math.abs(stride) * 0.04;
        rig.bodyGroup.rotation.z = 0;
        rig.bodyGroup.rotation.x = 0;
      }
      continue;
    }

    if (b >= 0.999) {
      const beat = elapsed / DISCO_BEAT_SEC;
      if (reducedMotion) {
        rig.root.rotation.y = faceCenterYaw;
        rig.leftLegPivot.rotation.x = 0;
        rig.rightLegPivot.rotation.x = 0;
        rig.leftArmPivot.rotation.x = -0.9;
        rig.rightArmPivot.rotation.x = -2.2;
        rig.leftArmPivot.rotation.z = 0.3;
        rig.rightArmPivot.rotation.z = -0.3;
        rig.bodyGroup.position.y = 0;
        rig.bodyGroup.rotation.z = 0;
        continue;
      }
      const p = beat * Math.PI * 2 + rig.phaseOffset;
      const bounce = Math.abs(Math.sin(p)) * 0.14;
      const sway = Math.sin(p * 0.5) * 0.18;
      const style = rig.dutyIndex % 4;
      rig.root.rotation.y = faceCenterYaw + Math.sin(p * 0.25) * 0.45;
      rig.bodyGroup.position.y = bounce;
      rig.bodyGroup.rotation.z = sway * 0.5;
      rig.bodyGroup.rotation.x = 0;
      rig.leftLegPivot.rotation.x = Math.sin(p) * 0.32;
      rig.rightLegPivot.rotation.x = -Math.sin(p) * 0.32;
      if (style === 0) {
        const up = Math.sin(p * 0.5) > 0;
        rig.leftArmPivot.rotation.x = up ? -2.6 + Math.sin(p) * 0.3 : -0.7;
        rig.rightArmPivot.rotation.x = up ? -0.7 : -2.6 - Math.sin(p) * 0.3;
        rig.leftArmPivot.rotation.z = up ? 0.45 : 0.15;
        rig.rightArmPivot.rotation.z = up ? -0.15 : -0.45;
      } else if (style === 1) {
        rig.leftArmPivot.rotation.x = -2.35 + Math.sin(p) * 0.45;
        rig.rightArmPivot.rotation.x = -2.35 - Math.sin(p) * 0.45;
        rig.leftArmPivot.rotation.z = 0.35 + Math.cos(p) * 0.2;
        rig.rightArmPivot.rotation.z = -0.35 - Math.cos(p) * 0.2;
      } else if (style === 2) {
        rig.leftArmPivot.rotation.x = -1.2 + Math.sin(p * 2) * 0.65;
        rig.rightArmPivot.rotation.x = -1.2 - Math.sin(p * 2) * 0.65;
        rig.leftArmPivot.rotation.z = 0.5;
        rig.rightArmPivot.rotation.z = -0.5;
      } else {
        rig.root.rotation.y = faceCenterYaw + Math.sin(p * 0.5) * 1.1;
        rig.leftArmPivot.rotation.x = -1.8 + Math.cos(p) * 0.5;
        rig.rightArmPivot.rotation.x = -1.8 - Math.cos(p) * 0.5;
        rig.leftArmPivot.rotation.z = 0.4;
        rig.rightArmPivot.rotation.z = -0.4;
      }
      continue;
    }

    // Normal Bridge mode: standing at duty station working the console
    rig.root.rotation.y = lerpAngle(rig.root.rotation.y, rig.stationYaw, Math.min(1, dt * 8));
    rig.leftLegPivot.rotation.x = 0;
    rig.rightLegPivot.rotation.x = 0;
    rig.leftArmPivot.rotation.z = 0.08;
    rig.rightArmPivot.rotation.z = -0.08;
    if (reducedMotion) {
      rig.leftArmPivot.rotation.x = -0.75;
      rig.rightArmPivot.rotation.x = -0.75;
      rig.bodyGroup.position.y = 0;
      rig.bodyGroup.rotation.z = 0;
      rig.bodyGroup.rotation.x = 0.05;
    } else if (rig.member.anim === "alert") {
      rig.leftArmPivot.rotation.x = -1.1 - Math.abs(Math.sin(elapsed * 4.5 + rig.phaseOffset)) * 0.4;
      rig.rightArmPivot.rotation.x = -0.8;
      rig.bodyGroup.position.y = Math.abs(Math.sin(elapsed * 3.5 + rig.phaseOffset)) * 0.03;
      rig.bodyGroup.rotation.z = Math.sin(elapsed * 2.4 + rig.phaseOffset) * 0.06;
      rig.bodyGroup.rotation.x = 0.04;
    } else if (rig.member.anim === "blocked") {
      rig.leftArmPivot.rotation.x = -0.45;
      rig.rightArmPivot.rotation.x = -0.45;
      rig.bodyGroup.position.y = 0;
      rig.bodyGroup.rotation.z = Math.sin(elapsed * 2.5 + rig.phaseOffset) * 0.07;
      rig.bodyGroup.rotation.x = 0.06;
    } else {
      const typing = Math.sin(elapsed * 6.5 + rig.phaseOffset * 2.3) * 0.14;
      const idleBreath = Math.sin(elapsed * 1.9 + rig.phaseOffset) * 0.014;
      rig.leftArmPivot.rotation.x = -0.82 + typing;
      rig.rightArmPivot.rotation.x = -0.82 - typing * 0.9;
      rig.bodyGroup.position.y = idleBreath;
      rig.bodyGroup.rotation.z = Math.sin(elapsed * 1.2 + rig.phaseOffset) * 0.025;
      rig.bodyGroup.rotation.x = 0.06;
    }

    // Active click emote overlay (spin-hop + expanding cyan floor ring)
    const emoteStart = runtime.emotes.get(rig.botId);
    const ring = runtime.emoteRings.get(rig.botId);
    if (emoteStart === undefined) {
      if (ring) ring.visible = false;
      continue;
    }
    const age = elapsed - emoteStart;
    if (age >= CREW_EMOTE_SEC || age < 0) {
      runtime.emotes.delete(rig.botId);
      if (ring) ring.visible = false;
      continue;
    }
    const t = age / CREW_EMOTE_SEC;
    const hop = Math.sin(t * Math.PI);
    if (!reducedMotion) {
      rig.bodyGroup.position.y += hop * 0.24;
      rig.root.rotation.y += t * Math.PI * 2;
      rig.leftArmPivot.rotation.x = -2.45 * hop - 0.5 * (1 - hop);
      rig.rightArmPivot.rotation.x = -2.45 * hop - 0.5 * (1 - hop);
      rig.leftArmPivot.rotation.z = 0.55 * hop;
      rig.rightArmPivot.rotation.z = -0.55 * hop;
      rig.bodyGroup.rotation.z = Math.sin(t * Math.PI * 2) * 0.12;
    }
    if (ring) {
      ring.visible = true;
      ring.position.set(rig.root.position.x, 0.06, rig.root.position.z);
      const k = reducedMotion ? 1 : 0.6 + t * 1.8;
      ring.scale.setScalar(k);
      (ring.material as THREE.MeshBasicMaterial).opacity = reducedMotion ? 0.8 * (1 - t) : 0.95 * (1 - t);
    }
  }

  avgBlend /= n;
  runtime.stationsGroup.visible = avgBlend < 0.5;
  const floorMat = runtime.danceFloor.material as THREE.MeshBasicMaterial;
  floorMat.opacity = avgBlend * (reducedMotion ? 0.22 : 0.18 + 0.1 * Math.sin(elapsed * 4));
}

/** Trigger the click emote for one crew member (re-triggerable). */
export function triggerCrewEmote(runtime: CrewLayerRuntime, botId: string, elapsed: number) {
  const rig = runtime.rigs.find((r) => r.botId === botId);
  if (!rig) return;
  runtime.emotes.set(botId, elapsed);
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("data-crew-emote", botId);
    document.documentElement.setAttribute(
      "data-crew-emote-seq",
      String(Number(document.documentElement.getAttribute("data-crew-emote-seq") ?? "0") + 1)
    );
  }
  if (!runtime.emoteRings.has(botId)) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.035, 8, 40),
      new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.95, depthWrite: false })
    );
    ring.rotation.x = Math.PI / 2;
    ring.visible = false;
    runtime.group.add(ring);
    runtime.emoteRings.set(botId, ring);
  }
}

export function disposeCrewLayer(runtime: CrewLayerRuntime) {
  runtime.textures.forEach((t) => t.dispose());
  runtime.group.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}
