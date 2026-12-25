import * as THREE from "three";
import {
  RACK_D_IN,
  RACK_H_IN,
  RACK_SHELVES,
  RACK_W_IN,
  binAtSlot,
  parseSlotId,
  rackSlots,
  type BinColor,
  type PlannerFurniture,
  type PlannerRack,
  type PlannerSelection,
  type PlannerState,
} from "./fabLabPlanner";

/**
 * Deck 7 Fab Lab — 3D view of the interactive racks & bins planner.
 * Parented to the basement modelRoot; positions use basement CAD inches
 * (X = north, Z = east) mapped exactly like fabLabBasement3d.ts.
 */

const INCH = 1 / 78;

function toWorldX(zIn: number): number {
  return (zIn - 158) * INCH;
}
function toWorldZ(xIn: number): number {
  return -(xIn - 168) * INCH;
}

const BIN_HEX: Record<BinColor, number> = {
  blue: 0x38bdf8,
  red: 0xf43f5e,
  amber: 0xfbbf24,
  slate: 0x94a3b8,
};

export type PlannerPick =
  | { kind: "bin"; code: string; slot: string | null }
  | { kind: "slot"; slot: string }
  | { kind: "rack"; rackId: string }
  | { kind: "furniture"; furnitureId: string };

interface FurnitureView {
  id: string;
  group: THREE.Group;
  targetRotY: number;
  heightWorld: number;
  bodyMat: THREE.MeshStandardMaterial;
  frameMat: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
  haloBox: THREE.Mesh;
  haloBoxMat: THREE.MeshBasicMaterial;
  haloWire: THREE.LineSegments;
  haloWireMat: THREE.LineBasicMaterial;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  label: THREE.Sprite;
}

interface RackView {
  rackId: string;
  group: THREE.Group;
  targetRotY: number;
  frameMat: THREE.MeshStandardMaterial;
  shelfMat: THREE.MeshStandardMaterial;
  haloBox: THREE.Mesh;
  haloBoxMat: THREE.MeshBasicMaterial;
  haloWire: THREE.LineSegments;
  haloWireMat: THREE.LineBasicMaterial;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  label: THREE.Sprite;
}

interface SlotView {
  slot: string;
  rackId: string;
  marker: THREE.Mesh;
  markerMat: THREE.MeshBasicMaterial;
  hit: THREE.Mesh;
}

interface BinView {
  code: string;
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  edges: THREE.LineSegments;
  edgeMat: THREE.LineBasicMaterial;
  label: THREE.Sprite;
  slot: string | null;
}

export interface FabLabPlannerRuntime {
  root: THREE.Group;
  racks: Map<string, RackView>;
  slots: Map<string, SlotView>;
  bins: Map<string, BinView>;
  furniture: Map<string, FurnitureView>;
  pickables: THREE.Object3D[];
  state: PlannerState;
  selection: PlannerSelection | null;
  movingBin: string | null;
  moveMode: boolean;
  textures: THREE.Texture[];
  signature: string;
}

function makeLabelTexture(text: string, fg: string, bg: string, border: string, w = 192, h = 72): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, w, h);
    ctx.beginPath();
    ctx.roundRect(4, 4, w - 8, h - 8, 14);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = border;
    ctx.stroke();
    ctx.fillStyle = fg;
    ctx.font = "800 " + Math.round(h * 0.5) + "px ui-monospace, SFMono-Regular, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, w / 2, h / 2 + 1, w - 24);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeSprite(tex: THREE.Texture, wIn: number, hIn: number): THREE.Sprite {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(wIn * INCH, hIn * INCH, 1);
  return s;
}

/** Local position (rack frame, rot 0) for a point given CAD offsets from rack center. */
function localFromCad(dxNorth: number, dzEast: number, yIn: number): THREE.Vector3 {
  return new THREE.Vector3(dzEast * INCH, yIn * INCH, -dxNorth * INCH);
}

function addLocalBox(
  parent: THREE.Object3D,
  dx0: number,
  dx1: number,
  y0: number,
  y1: number,
  dz0: number,
  dz1: number,
  mat: THREE.Material
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(
    Math.max(0.003, Math.abs(dz1 - dz0) * INCH),
    Math.max(0.003, Math.abs(y1 - y0) * INCH),
    Math.max(0.003, Math.abs(dx1 - dx0) * INCH)
  );
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(localFromCad((dx0 + dx1) / 2, (dz0 + dz1) / 2, (y0 + y1) / 2));
  parent.add(m);
  return m;
}

export function shelfDeckY(shelf: number): number {
  // shelf 1..4 -> deck top
  const i = shelf - 1;
  return 6 + (i / Math.max(1, RACK_SHELVES - 1)) * (RACK_H_IN - 12) + 1.8;
}

/** CAD offset from rack center of a slot (rot 0 frame): slots run along rack width (N–S). */
export function slotLocalOffset(shelf: number, slot: number): { dx: number; dz: number; y: number } {
  const span = (RACK_W_IN - 6) / 2;
  const dx = -RACK_W_IN / 2 + 2.5 + (slot - 1) * (span + 1) + (span - 1) / 2;
  return { dx, dz: 0, y: shelfDeckY(shelf) };
}

export function slotWorldPosition(rack: PlannerRack, slot: string): THREE.Vector3 {
  const p = parseSlotId(slot);
  const off = p ? slotLocalOffset(p.shelf, p.slot) : { dx: 0, dz: 0, y: 0 };
  const dx = off.dx;
  const dz = off.dz;
  if (rack.rot === 90) {
    // rotate -90° about Y in world == CAD (dx, dz) -> (dz', dx')? compute via world rotation below
    const v = localFromCad(dx, dz, off.y);
    v.applyAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
    return new THREE.Vector3(toWorldX(rack.cz) + v.x, v.y, toWorldZ(rack.cx) + v.z);
  }
  const v = localFromCad(dx, dz, off.y);
  return new THREE.Vector3(toWorldX(rack.cz) + v.x, v.y, toWorldZ(rack.cx) + v.z);
}

export function createFabLabPlannerRuntime(parent: THREE.Object3D, state: PlannerState): FabLabPlannerRuntime {
  const root = new THREE.Group();
  root.name = "fab-lab-racks-bins-planner";
  parent.add(root);
  return {
    root,
    racks: new Map(),
    slots: new Map(),
    bins: new Map(),
    furniture: new Map(),
    pickables: [],
    state,
    selection: null,
    movingBin: null,
    moveMode: false,
    textures: [],
    signature: "",
  };
}

function disposeObj(obj: THREE.Object3D): void {
  obj.traverse((o) => {
    if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) {
      o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) m.dispose();
    } else if (o instanceof THREE.Sprite) {
      o.material.dispose();
    }
  });
  obj.removeFromParent();
}

function buildRackView(rt: FabLabPlannerRuntime, rack: PlannerRack): RackView {
  const group = new THREE.Group();
  group.name = "planner-rack-" + rack.id;
  rt.root.add(group);

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.3,
    metalness: 0.65,
    roughness: 0.35,
  });
  const shelfMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: 0x0f172a,
    emissiveIntensity: 0.45,
    metalness: 0.5,
    roughness: 0.4,
  });
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.7 });

  const hw = RACK_W_IN / 2;
  const hd = RACK_D_IN / 2;
  const post = 2.2;
  const corners: [number, number][] = [
    [-hw, -hd],
    [hw - post, -hd],
    [-hw, hd - post],
    [hw - post, hd - post],
  ];
  for (const [cx, cz] of corners) {
    addLocalBox(group, cx, cx + post, 0, RACK_H_IN, cz, cz + post, frameMat);
  }
  for (let i = 0; i < RACK_SHELVES; i++) {
    const y = 6 + (i / Math.max(1, RACK_SHELVES - 1)) * (RACK_H_IN - 12);
    const deck = addLocalBox(group, -hw, hw, y, y + 1.8, -hd, hd, shelfMat);
    deck.add(new THREE.LineSegments(new THREE.EdgesGeometry(deck.geometry), edgeMat));
  }

  // Invisible generous hit volume for grabbing the rack (mesh stays visible so the
  // raycaster still tests it; only the material is hidden).
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hit = addLocalBox(group, -hw - 2, hw + 2, 0, RACK_H_IN + 3, -hd - 2, hd + 2, hitMat);
  hit.visible = true;
  hit.userData.plannerPick = { kind: "rack", rackId: rack.id } satisfies PlannerPick;
  rt.pickables.push(hit);

  // Floor grab pad: a larger footprint ring on the floor around the rack so the rack can be
  // grabbed and dragged even when its shelves are full of bins. Only the border outside the
  // rack body is pickable, so it never steals clicks from the bins on the shelves.
  const pad = 7;
  const padStrips: [number, number, number, number][] = [
    [-hw - pad, hw + pad, -hd - pad, -hd - 2],
    [-hw - pad, hw + pad, hd + 2, hd + pad],
    [-hw - pad, -hw - 2, -hd - 2, hd + 2],
    [hw + 2, hw + pad, -hd - 2, hd + 2],
  ];
  for (const [px0, px1, pz0, pz1] of padStrips) {
    const padHit = addLocalBox(group, px0, px1, 0.05, 1.2, pz0, pz1, hitMat);
    padHit.visible = true;
    padHit.userData.plannerPick = { kind: "rack", rackId: rack.id } satisfies PlannerPick;
    rt.pickables.push(padHit);
  }

  // Selection ring on the floor
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.335, 48), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  ring.visible = false;
  group.add(ring);

  const labelTex = makeLabelTexture(rack.id, "#fde68a", "rgba(7,15,28,0.88)", "#fbbf24", 128, 72);
  rt.textures.push(labelTex);
  const label = makeSprite(labelTex, 16, 9);
  label.position.set(0, (RACK_H_IN + 9) * INCH, 0);
  group.add(label);
  label.userData.plannerPick = { kind: "rack", rackId: rack.id } satisfies PlannerPick;
  rt.pickables.push(label);

  // Full-item glowing selection & Move-mode bounding halo
  const haloGeo = new THREE.BoxGeometry((RACK_D_IN + 3) * INCH, (RACK_H_IN + 3) * INCH, (RACK_W_IN + 3) * INCH);
  const haloBoxMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const haloBox = new THREE.Mesh(haloGeo, haloBoxMat);
  haloBox.position.y = (RACK_H_IN * INCH) / 2;
  haloBox.visible = false;
  group.add(haloBox);

  const haloWireMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.95,
  });
  const haloWire = new THREE.LineSegments(new THREE.EdgesGeometry(haloGeo), haloWireMat);
  haloWire.position.y = (RACK_H_IN * INCH) / 2;
  haloWire.visible = false;
  group.add(haloWire);

  const view: RackView = {
    rackId: rack.id,
    group,
    targetRotY: rack.rot === 90 ? -Math.PI / 2 : 0,
    frameMat,
    shelfMat,
    haloBox,
    haloBoxMat,
    haloWire,
    haloWireMat,
    ring,
    ringMat,
    label,
  };
  group.rotation.y = view.targetRotY;
  return view;
}

function buildSlotViews(rt: FabLabPlannerRuntime, rack: PlannerRack, rackView: RackView): void {
  for (const slot of rackSlots(rack.id)) {
    const p = parseSlotId(slot);
    if (!p) continue;
    const off = slotLocalOffset(p.shelf, p.slot);
    const span = (RACK_W_IN - 6) / 2 - 1;
    const markerMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const marker = addLocalBox(
      rackView.group,
      off.dx - span / 2,
      off.dx + span / 2,
      off.y + 0.2,
      off.y + 1.0,
      -RACK_D_IN / 2 + 2,
      RACK_D_IN / 2 - 2,
      markerMat
    );
    marker.visible = false;
    marker.add(
      new THREE.LineSegments(
        new THREE.EdgesGeometry(marker.geometry),
        new THREE.LineBasicMaterial({ color: 0x6ee7b7, transparent: true, opacity: 0.95 })
      )
    );

    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hit = addLocalBox(
      rackView.group,
      off.dx - span / 2 - 0.5,
      off.dx + span / 2 + 0.5,
      off.y,
      off.y + 13,
      -RACK_D_IN / 2,
      RACK_D_IN / 2,
      hitMat
    );
    hit.userData.plannerPick = { kind: "slot", slot } satisfies PlannerPick;
    rt.pickables.push(hit);
    rt.slots.set(slot, { slot, rackId: rack.id, marker, markerMat, hit });
  }
}

function buildBinView(rt: FabLabPlannerRuntime, code: string, color: BinColor): BinView {
  const hex = BIN_HEX[color];
  const mat = new THREE.MeshStandardMaterial({
    color: hex,
    emissive: hex,
    emissiveIntensity: 0.55,
    roughness: 0.3,
    metalness: 0.2,
  });
  const span = (RACK_W_IN - 6) / 2 - 1;
  const binH = Math.min(12.5, (RACK_H_IN - 16) / RACK_SHELVES - 2);
  const geo = new THREE.BoxGeometry((RACK_D_IN - 4) * INCH, binH * INCH, span * INCH);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.plannerPick = { kind: "bin", code, slot: null } satisfies PlannerPick;
  mesh.userData.binHeight = binH;
  rt.root.add(mesh);
  rt.pickables.push(mesh);
  // Generous invisible hit box around the bin (mesh visible, material hidden) so a bin is
  // easy to grab from zoomed-out angles on mouse or touch.
  const binHit = new THREE.Mesh(
    new THREE.BoxGeometry((RACK_D_IN - 1) * INCH, (binH + 3) * INCH, (span + 2.5) * INCH),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  binHit.visible = true;
  binHit.name = "planner-bin-hit-" + code;
  mesh.add(binHit);
  binHit.userData.plannerPick = mesh.userData.plannerPick;
  rt.pickables.push(binHit);
  const edgeMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.0 });
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat);
  mesh.add(edges);

  const labelTex = makeLabelTexture(code, "#f8fafc", "rgba(7,15,28,0.82)", "#" + hex.toString(16).padStart(6, "0"), 128, 64);
  rt.textures.push(labelTex);
  const label = makeSprite(labelTex, 15, 6.5);
  rt.root.add(label);
  return { code, mesh, mat, edges, edgeMat, label, slot: null };
}

function buildFurnitureView(rt: FabLabPlannerRuntime, item: PlannerFurniture): FurnitureView {
  const group = new THREE.Group();
  group.name = "planner-furniture-" + item.id;
  rt.root.add(group);

  const w = item.widthIn * INCH; // Z axis in local CAD mapping (N-S)
  const d = item.depthIn * INCH; // X axis in local CAD mapping (E-W)
  const h = item.heightIn * INCH;
  const col = new THREE.Color(item.colorHex);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: col,
    emissive: col,
    emissiveIntensity: 0.25,
    roughness: 0.38,
    metalness: 0.42,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.45,
    metalness: 0.72,
  });

  if (item.category === "workbench" || item.category === "shop-table" || item.category === "equip-stand") {
    const topThick = Math.max(2 * INCH, h * 0.08);
    const top = new THREE.Mesh(new THREE.BoxGeometry(d, topThick, w), bodyMat);
    top.position.y = h - topThick / 2;
    group.add(top);

    const legH = h - topThick;
    const legT = Math.max(1.8 * INCH, Math.min(d, w) * 0.08);
    for (const sx of [-d / 2 + legT, d / 2 - legT]) {
      for (const sz of [-w / 2 + legT, w / 2 - legT]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(legT, legH, legT), frameMat);
        leg.position.set(sx, legH / 2, sz);
        group.add(leg);
      }
    }
    // Lower bracing shelf for workbenches & stands
    if (item.category !== "shop-table") {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(d - legT, 1.2 * INCH, w - legT), frameMat);
      shelf.position.y = h * 0.25;
      group.add(shelf);
    }
  } else if (item.category === "storage-rack") {
    const postT = 1.6 * INCH;
    for (const sx of [-d / 2 + postT, d / 2 - postT]) {
      for (const sz of [-w / 2 + postT, w / 2 - postT]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(postT, h, postT), frameMat);
        post.position.set(sx, h / 2, sz);
        group.add(post);
      }
    }
    for (let s = 0; s < 4; s++) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(d, 1.4 * INCH, w), bodyMat);
      shelf.position.y = (s + 0.35) * (h / 4);
      group.add(shelf);
    }
  } else {
    // Rolling tool chest, storage tote, or custom dimensioned block
    const box = new THREE.Mesh(new THREE.BoxGeometry(d, h, w), bodyMat);
    box.position.y = h / 2;
    group.add(box);
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(d, h, w)),
      new THREE.LineBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.45 })
    );
    edges.position.y = h / 2;
    group.add(edges);
  }

  // Generous invisible hitbox for effortless mouse/touch drag
  const hit = new THREE.Mesh(
    new THREE.BoxGeometry(d + 8 * INCH, Math.max(h + 6 * INCH, 24 * INCH), w + 8 * INCH),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hit.position.y = Math.max(h, 24 * INCH) / 2;
  hit.userData.plannerPick = { kind: "furniture", furnitureId: item.id } satisfies PlannerPick;
  group.add(hit);
  rt.pickables.push(hit);

  // Selection footprint outline ring on the floor
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(
    new THREE.PlaneGeometry(d + 6 * INCH, w + 6 * INCH),
    ringMat
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.012;
  ring.visible = false;
  group.add(ring);

  // Floating dimension + label sprite
  const dimText = item.label.slice(0, 14) + " " + item.widthIn + "×" + item.depthIn + '"';
  const labelTex = makeLabelTexture(dimText, "#f8fafc", "rgba(7,15,28,0.88)", item.colorHex, 256, 72);
  rt.textures.push(labelTex);
  const label = makeSprite(labelTex, 26, 7.5);
  label.position.set(0, h + 11 * INCH, 0);
  label.userData.plannerPick = { kind: "furniture", furnitureId: item.id } satisfies PlannerPick;
  group.add(label);
  rt.pickables.push(label);

  // Full-item glowing selection & Move-mode bounding halo
  const haloGeo = new THREE.BoxGeometry(d + 3.5 * INCH, h + 3.5 * INCH, w + 3.5 * INCH);
  const haloBoxMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const haloBox = new THREE.Mesh(haloGeo, haloBoxMat);
  haloBox.position.y = h / 2;
  haloBox.visible = false;
  group.add(haloBox);

  const haloWireMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.95,
  });
  const haloWire = new THREE.LineSegments(new THREE.EdgesGeometry(haloGeo), haloWireMat);
  haloWire.position.y = h / 2;
  haloWire.visible = false;
  group.add(haloWire);

  return {
    id: item.id,
    group,
    targetRotY: -(item.rotDeg * Math.PI) / 180,
    heightWorld: h,
    bodyMat,
    frameMat,
    baseColor: col.clone(),
    haloBox,
    haloBoxMat,
    haloWire,
    haloWireMat,
    ring,
    ringMat,
    label,
  };
}

function layoutSignature(state: PlannerState): string {
  return JSON.stringify([
    state.racks.map((r) => r.id),
    state.bins.map((b) => b.code + ":" + b.color),
    (state.furniture ?? []).map((f) => f.id + ":" + f.label + ":" + f.widthIn + "x" + f.depthIn + "x" + f.heightIn + ":" + f.colorHex),
  ]);
}

/** Rebuild rack/bin objects when the set of racks or bins changes; otherwise just reposition. */
export function syncFabLabPlanner(rt: FabLabPlannerRuntime, state: PlannerState): void {
  rt.state = state;
  const sig = layoutSignature(state);
  if (sig !== rt.signature) {
    rt.signature = sig;
    for (const rv of rt.racks.values()) disposeObj(rv.group);
    for (const bv of rt.bins.values()) {
      disposeObj(bv.mesh);
      disposeObj(bv.label);
    }
    for (const fv of rt.furniture.values()) disposeObj(fv.group);
    rt.racks.clear();
    rt.slots.clear();
    rt.bins.clear();
    rt.furniture.clear();
    rt.pickables.length = 0;
    for (const rack of state.racks) {
      const rv = buildRackView(rt, rack);
      rt.racks.set(rack.id, rv);
      buildSlotViews(rt, rack, rv);
    }
    for (const bin of state.bins) {
      rt.bins.set(bin.code, buildBinView(rt, bin.code, bin.color));
    }
    for (const item of state.furniture ?? []) {
      rt.furniture.set(item.id, buildFurnitureView(rt, item));
    }
  }

  // Rack transforms
  for (const rack of state.racks) {
    const rv = rt.racks.get(rack.id);
    if (!rv) continue;
    rv.group.position.set(toWorldX(rack.cz), 0, toWorldZ(rack.cx));
    rv.targetRotY = rack.rot === 90 ? -Math.PI / 2 : 0;
  }

  // Furniture transforms
  for (const item of state.furniture ?? []) {
    const fv = rt.furniture.get(item.id);
    if (!fv) continue;
    fv.group.position.set(toWorldX(item.cz), 0, toWorldZ(item.cx));
    fv.targetRotY = -(item.rotDeg * Math.PI) / 180;
  }

  // Bin transforms
  const unplaced = state.bins.filter((b) => !b.slot);
  unplaced.forEach((b, i) => {
    const bv = rt.bins.get(b.code);
    if (!bv) return;
    bv.slot = null;
    bv.mesh.userData.plannerPick = { kind: "bin", code: b.code, slot: null } satisfies PlannerPick;
    // Floor staging row along the west side of the main shop floor
    const x = 20 + i * 16;
    bv.mesh.position.set(toWorldX(8), (6 * INCH), toWorldZ(x));
    bv.mesh.rotation.y = 0;
    bv.label.position.copy(bv.mesh.position).add(new THREE.Vector3(0, 0.13, 0));
    bv.label.visible = rt.selection?.kind === "bin" && rt.selection.id === b.code;
  });
  for (const bin of state.bins) {
    if (!bin.slot) continue;
    const bv = rt.bins.get(bin.code);
    const p = parseSlotId(bin.slot);
    const rack = p ? state.racks.find((r) => r.id === p.rackId) : undefined;
    if (!bv || !rack) continue;
    bv.slot = bin.slot;
    bv.mesh.userData.plannerPick = { kind: "bin", code: bin.code, slot: bin.slot } satisfies PlannerPick;
    const pos = slotWorldPosition(rack, bin.slot);
    const binH = (bv.mesh.userData.binHeight as number) ?? 12;
    bv.mesh.position.set(pos.x, pos.y + (binH / 2) * INCH, pos.z);
    bv.mesh.rotation.y = rack.rot === 90 ? -Math.PI / 2 : 0;
    bv.label.position.set(pos.x, pos.y + (binH + 3.2) * INCH, pos.z);
    bv.label.visible = rt.selection?.kind === "bin" && rt.selection.id === bin.code;
  }
  refreshPlannerHighlights(rt);
}

export function setFabLabPlannerSelection(
  rt: FabLabPlannerRuntime,
  selection: PlannerSelection | null,
  movingBin: string | null,
  moveMode = false
): void {
  rt.selection = selection;
  rt.movingBin = movingBin;
  rt.moveMode = moveMode;
  refreshPlannerHighlights(rt);
}

function refreshPlannerHighlights(rt: FabLabPlannerRuntime): void {
  const sel = rt.selection;
  const moveMode = rt.moveMode;
  rt.racks.forEach((rv) => {
    const isSel = sel?.kind === "rack" && sel.id === rv.rackId;
    const isMoving = isSel && moveMode;
    rv.ring.visible = isSel;
    rv.ringMat.color.set(isMoving ? 0xfbbf24 : 0x38bdf8);
    rv.ringMat.opacity = isMoving ? 0.95 : 0.72;
    rv.haloWire.visible = isSel;
    rv.haloWireMat.color.set(isMoving ? 0xfef08a : 0x38bdf8);
    rv.haloBox.visible = isMoving;
    rv.frameMat.emissive.set(isMoving ? 0xfbbf24 : 0x38bdf8);
    rv.frameMat.emissiveIntensity = isMoving ? 1.25 : isSel ? 0.65 : 0.3;
    rv.shelfMat.emissive.set(isMoving ? 0xf59e0b : 0x0f172a);
    rv.shelfMat.emissiveIntensity = isMoving ? 0.85 : isSel ? 0.55 : 0.45;
  });
  rt.furniture.forEach((fv) => {
    const isSel = sel?.kind === "furniture" && sel.id === fv.id;
    const isMoving = isSel && moveMode;
    fv.ring.visible = isSel;
    fv.ringMat.color.set(isMoving ? 0xfbbf24 : 0x38bdf8);
    fv.ringMat.opacity = isMoving ? 0.58 : 0.35;
    fv.haloWire.visible = isSel;
    fv.haloWireMat.color.set(isMoving ? 0xfef08a : 0x38bdf8);
    fv.haloBox.visible = isMoving;
    fv.bodyMat.emissive.copy(isMoving ? new THREE.Color(0xfbbf24) : fv.baseColor);
    fv.bodyMat.emissiveIntensity = isMoving ? 1.15 : isSel ? 0.62 : 0.25;
    fv.frameMat.emissive.set(isMoving ? 0xf59e0b : isSel ? 0x38bdf8 : 0x000000);
    fv.frameMat.emissiveIntensity = isMoving ? 0.85 : isSel ? 0.35 : 0;
  });
  const moving = rt.movingBin;
  rt.slots.forEach((sv) => {
    const open = !binAtSlot(rt.state, sv.slot);
    sv.marker.visible = Boolean(moving) && open;
  });
  rt.bins.forEach((bv) => {
    const isSel = sel?.kind === "bin" && sel.id === bv.code;
    const isMoving = isSel && (moveMode || moving === bv.code);
    bv.edgeMat.opacity = isSel ? 1.0 : 0;
    bv.edgeMat.color.set(isMoving ? 0xfef08a : isSel ? 0x38bdf8 : 0xffffff);
    bv.mat.emissiveIntensity = isMoving ? 1.55 : isSel ? 1.1 : 0.55;
    bv.mesh.scale.setScalar(isMoving ? 1.12 : isSel ? 1.06 : 1);
    bv.label.visible = isSel;
  });
}

export function updateFabLabPlanner(rt: FabLabPlannerRuntime, dt: number, elapsed: number, reducedMotion: boolean): void {
  rt.racks.forEach((rv) => {
    const diff = rv.targetRotY - rv.group.rotation.y;
    if (Math.abs(diff) > 0.001) {
      if (reducedMotion) rv.group.rotation.y = rv.targetRotY;
      else rv.group.rotation.y += diff * Math.min(1, dt * 9);
    } else {
      rv.group.rotation.y = rv.targetRotY;
    }
    if (rv.ring.visible && !reducedMotion) {
      rv.ringMat.opacity = 0.74 + Math.sin(elapsed * 4.5) * 0.2;
    }
    if (rv.haloBox.visible && !reducedMotion) {
      rv.haloBoxMat.opacity = 0.22 + Math.sin(elapsed * 5.0) * 0.1;
    }
  });
  rt.furniture.forEach((fv) => {
    const diff = fv.targetRotY - fv.group.rotation.y;
    if (Math.abs(diff) > 0.001) {
      if (reducedMotion) fv.group.rotation.y = fv.targetRotY;
      else fv.group.rotation.y += diff * Math.min(1, dt * 10);
    } else {
      fv.group.rotation.y = fv.targetRotY;
    }
    if (fv.ring.visible && !reducedMotion) {
      const moving = rt.moveMode && rt.selection?.kind === "furniture" && rt.selection.id === fv.id;
      fv.ringMat.opacity = (moving ? 0.52 : 0.32) + Math.sin(elapsed * 4.5) * 0.14;
    }
    if (fv.haloBox.visible && !reducedMotion) {
      fv.haloBoxMat.opacity = 0.22 + Math.sin(elapsed * 5.0) * 0.1;
    }
  });
  if (rt.movingBin && !reducedMotion) {
    rt.slots.forEach((sv) => {
      if (sv.marker.visible) sv.markerMat.opacity = 0.42 + Math.sin(elapsed * 4) * 0.22;
    });
  }
}

/** Pick planner object under ray. Bins win over slots, slots over rack frames. */
export function pickFabLabPlanner(rt: FabLabPlannerRuntime, raycaster: THREE.Raycaster): PlannerPick | null {
  const hits = raycaster.intersectObjects(rt.pickables, false);
  let slotHit: PlannerPick | null = null;
  let rackHit: PlannerPick | null = null;
  for (const h of hits) {
    const p = h.object.userData.plannerPick as PlannerPick | undefined;
    if (!p) continue;
    if (p.kind === "furniture") return p;
    if (p.kind === "bin") return p;
    if (p.kind === "slot" && !slotHit) {
      // Only treat open slots as slot targets while moving a bin; occupied slots fall through to rack
      if (rt.movingBin && !binAtSlot(rt.state, p.slot)) slotHit = p;
      else if (!rackHit) rackHit = { kind: "rack", rackId: parseSlotId(p.slot)?.rackId ?? "" };
    }
    if (p.kind === "rack" && !rackHit) rackHit = p;
  }
  if (slotHit) return slotHit;
  if (rackHit && rackHit.kind === "rack" && rackHit.rackId) return rackHit;
  return null;
}

export function disposeFabLabPlanner(rt: FabLabPlannerRuntime): void {
  for (const rv of rt.racks.values()) disposeObj(rv.group);
  for (const bv of rt.bins.values()) {
    disposeObj(bv.mesh);
    disposeObj(bv.label);
  }
  for (const fv of rt.furniture.values()) disposeObj(fv.group);
  for (const t of rt.textures) t.dispose();
  rt.root.removeFromParent();
}

/** Convert a world-space point on the basement floor into CAD inches. */
export function worldToCad(modelRoot: THREE.Object3D, world: THREE.Vector3): { x: number; z: number } {
  const local = modelRoot.worldToLocal(world.clone());
  return { x: 168 - local.z / INCH, z: local.x / INCH + 158 };
}

export function cadRackCenterWorld(modelRoot: THREE.Object3D, rack: PlannerRack): THREE.Vector3 {
  return modelRoot.localToWorld(new THREE.Vector3(toWorldX(rack.cz), 0, toWorldZ(rack.cx)));
}

/** Drop target under ray: nearest open slot, ignoring bins (used when releasing a dragged bin). */
export function pickFabLabPlannerOpenSlot(rt: FabLabPlannerRuntime, raycaster: THREE.Raycaster): string | null {
  const hits = raycaster.intersectObjects(rt.pickables, false);
  for (const h of hits) {
    const p = h.object.userData.plannerPick as PlannerPick | undefined;
    if (!p) continue;
    if (p.kind === "bin") continue;
    if (p.kind === "slot") return binAtSlot(rt.state, p.slot) ? null : p.slot;
    if (p.kind === "rack") return null;
  }
  return null;
}

/** Screen-space helper data for tests: world position of a slot marker. */
export function slotMarkerWorld(rt: FabLabPlannerRuntime, slot: string): THREE.Vector3 | null {
  const sv = rt.slots.get(slot);
  if (!sv) return null;
  const v = new THREE.Vector3();
  sv.hit.getWorldPosition(v);
  return v;
}

export function rackWorld(rt: FabLabPlannerRuntime, rackId: string): THREE.Vector3 | null {
  const rv = rt.racks.get(rackId);
  if (!rv) return null;
  const v = new THREE.Vector3();
  rv.group.getWorldPosition(v);
  return v;
}

export function binWorld(rt: FabLabPlannerRuntime, code: string): THREE.Vector3 | null {
  const bv = rt.bins.get(code);
  if (!bv) return null;
  const v = new THREE.Vector3();
  bv.mesh.getWorldPosition(v);
  return v;
}


export function furnitureWorld(rt: FabLabPlannerRuntime, id: string): THREE.Vector3 | null {
  const fv = rt.furniture.get(id);
  if (!fv) return null;
  const v = new THREE.Vector3();
  fv.group.getWorldPosition(v);
  return v;
}


/** World-space top-center position of the selected planner object for anchoring the action menu. */
export function selectedObjectWorldTop(rt: FabLabPlannerRuntime, sel: PlannerSelection | null): THREE.Vector3 | null {
  if (!sel) return null;
  const v = new THREE.Vector3();
  if (sel.kind === "furniture") {
    const fv = rt.furniture.get(sel.id);
    if (!fv) return null;
    fv.group.getWorldPosition(v);
    v.y += fv.heightWorld + 0.14;
    return v;
  }
  if (sel.kind === "rack") {
    const rv = rt.racks.get(sel.id);
    if (!rv) return null;
    rv.group.getWorldPosition(v);
    v.y += RACK_H_IN * INCH + 0.14;
    return v;
  }
  if (sel.kind === "bin") {
    const bv = rt.bins.get(sel.id);
    if (!bv) return null;
    bv.mesh.getWorldPosition(v);
    v.y += 0.18;
    return v;
  }
  return null;
}
