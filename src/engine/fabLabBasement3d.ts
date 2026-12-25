import * as THREE from "three";
import { FAB_LAB_ZONES } from "./fabLabData";

/**
 * Deck 7 — Fab Lab Interactive 3D Apartment / Basement Hologram
 * 3D workshop floorplan geometry:
 *   28'0" N-S (X: 0..336 in) x 26'4" E-W (Z: 0..316 in) x 7'7" ceiling (Y: 0..91 in)
 * Open-top architectural cutaway with clickable/hoverable rooms & shelving bays.
 */

const HB = 91; // basement ceiling height (inches)
const MAIN_BASE = HB + 10; // stair rise target
const INCH = 1 / 78; // 336 in -> 4.31 world units, 316 in -> 4.05 world units

// Model center in SharedRoomEngine world coordinates
export const FAB_LAB_CENTER_X = 0;
export const FAB_LAB_BASE_Y = 0.54;
export const FAB_LAB_CENTER_Z = -1.15;

interface WallOpening {
  a: number;
  b: number;
  lo: number;
  hi: number;
  glass?: boolean;
}

interface InteractiveZoneRuntime {
  id: string;
  priority: number; // higher = checked first on raycast (shelving bays over rooms)
  hitbox: THREE.Mesh;
  padMat: THREE.MeshStandardMaterial;
  borderMat: THREE.LineBasicMaterial;
  basePadOpacity: number;
  baseEmissive: number;
  accentColor: THREE.Color;
  labelSprite: THREE.Sprite;
  labelBaseY: number;
  extraGlowMats: THREE.MeshStandardMaterial[];
}

export interface FabLabBasementRuntime {
  group: THREE.Group;
  modelRoot: THREE.Group;
  zones: Map<string, InteractiveZoneRuntime>;
  /** Ordered hitboxes (shelving bays first, then rooms) for deterministic raycasting */
  hitboxes: THREE.Mesh[];
  hoveredId: string | null;
  selectedId: string | null;
  scanRing: THREE.Mesh;
  scanRingMat: THREE.MeshBasicMaterial;
  plinthRingMat: THREE.MeshBasicMaterial;
  textures: THREE.Texture[];
}

function toWorldX(zIn: number): number {
  return (zIn - 158) * INCH;
}

function toWorldY(yIn: number): number {
  return yIn * INCH;
}

function toWorldZ(xIn: number): number {
  return -(xIn - 168) * INCH;
}

function makeFloorGridTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#08121d";
    ctx.fillRect(0, 0, 512, 512);
    // Fine 1-ft architectural grid
    ctx.strokeStyle = "rgba(56, 189, 248, 0.14)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 32; i++) {
      const p = (i / 32) * 512;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(512, p);
      ctx.stroke();
    }
    // Major 4-ft lines
    ctx.strokeStyle = "rgba(56, 189, 248, 0.30)";
    ctx.lineWidth = 1.6;
    for (let i = 0; i <= 8; i++) {
      const p = (i / 8) * 512;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(512, p);
      ctx.stroke();
    }
    // Outer architectural border
    ctx.strokeStyle = "rgba(251, 191, 36, 0.55)";
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 504, 504);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeZoneBadgeTexture(title: string, subtitle: string, accentHex: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 384;
  c.height = 112;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, c.width, c.height);
    // Pill background
    const r = 16;
    ctx.beginPath();
    ctx.roundRect(6, 10, c.width - 12, c.height - 20, r);
    ctx.fillStyle = "rgba(7, 15, 28, 0.86)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = accentHex;
    ctx.stroke();

    // Accent bar
    ctx.fillStyle = accentHex;
    ctx.fillRect(20, 26, 6, c.height - 52);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "700 25px system-ui, -apple-system, sans-serif";
    ctx.textBaseline = "top";
    ctx.fillText(title, 36, 26);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 18px ui-monospace, SFMono-Regular, monospace";
    ctx.fillText(subtitle, 36, 60);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeDimLabelTexture(text: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 56;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.fillStyle = "rgba(8, 17, 30, 0.78)";
    ctx.beginPath();
    ctx.roundRect(8, 6, 240, 44, 10);
    ctx.fill();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#7dd3fc";
    ctx.font = "700 20px ui-monospace, SFMono-Regular, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 128, 28);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function addInchBox(
  parent: THREE.Object3D,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  mat: THREE.Material,
  edgeMat?: THREE.LineBasicMaterial
): THREE.Mesh {
  const w = Math.max(0.004, Math.abs(z1 - z0) * INCH);
  const h = Math.max(0.004, Math.abs(y1 - y0) * INCH);
  const d = Math.max(0.004, Math.abs(x1 - x0) * INCH);
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(
    toWorldX((z0 + z1) / 2),
    toWorldY((y0 + y1) / 2),
    toWorldZ((x0 + x1) / 2)
  );
  if (edgeMat) {
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat);
    mesh.add(edges);
  }
  parent.add(mesh);
  return mesh;
}

function addSegmentedWall(
  parent: THREE.Object3D,
  axis: "x" | "z",
  c: number,
  s0: number,
  s1: number,
  thickness: number,
  openings: WallOpening[],
  wallMat: THREE.Material,
  edgeMat: THREE.LineBasicMaterial,
  glassMat: THREE.Material
): void {
  const piece = (a: number, b: number, lo: number, hi: number, isGlass?: boolean) => {
    if (b <= a || hi <= lo) return;
    const t = isGlass ? 1.5 : thickness;
    const mat = isGlass ? glassMat : wallMat;
    const em = isGlass ? undefined : edgeMat;
    if (axis === "x") {
      addInchBox(parent, c - t / 2, c + t / 2, lo, hi, a, b, mat, em);
    } else {
      addInchBox(parent, a, b, lo, hi, c - t / 2, c + t / 2, mat, em);
    }
  };

  let cur = s0;
  const sorted = [...openings].sort((p, q) => p.a - q.a);
  for (const op of sorted) {
    if (op.a > cur) piece(cur, op.a, 0, HB);
    if (op.lo > 0) piece(op.a, op.b, 0, op.lo);
    if (op.hi < HB) piece(op.a, op.b, op.hi, HB);
    if (op.glass) piece(op.a, op.b, op.lo, op.hi, true);
    cur = Math.max(cur, op.b);
  }
  if (cur < s1) piece(cur, s1, 0, HB);
}

/** Build a 4-tier holographic shelving rack with glowing storage bins */
function addShelvingRack(
  parent: THREE.Object3D,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  heightIn: number,
  shelfCount: number,
  frameMat: THREE.MeshStandardMaterial,
  binSpecs: { tier: number; slot: number; colorHex: number }[]
): THREE.MeshStandardMaterial[] {
  const glowMats: THREE.MeshStandardMaterial[] = [];
  const shelfMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: 0x0f172a,
    emissiveIntensity: 0.45,
    metalness: 0.5,
    roughness: 0.4,
  });
  const frameEdge = new THREE.LineBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.65,
  });

  // 4 vertical corner posts
  const postW = 2.2;
  const corners: [number, number][] = [
    [x0, z0],
    [x1 - postW, z0],
    [x0, z1 - postW],
    [x1 - postW, z1 - postW],
  ];
  for (const [cx, cz] of corners) {
    addInchBox(parent, cx, cx + postW, 0, heightIn, cz, cz + postW, frameMat);
  }

  // Horizontal shelf decks
  for (let i = 0; i < shelfCount; i++) {
    const y = 6 + (i / Math.max(1, shelfCount - 1)) * (heightIn - 12);
    addInchBox(parent, x0, x1, y, y + 1.8, z0, z1, shelfMat, frameEdge);
  }

  // Storage bins placed cleanly on shelves
  const spanX = x1 - x0;
  const spanZ = z1 - z0;
  const alongX = spanX >= spanZ;
  for (const b of binSpecs) {
    const tierY = 7.8 + (b.tier / Math.max(1, shelfCount - 1)) * (heightIn - 12);
    const binH = Math.min(12.5, (heightIn - 16) / shelfCount - 2);
    const bMat = new THREE.MeshStandardMaterial({
      color: b.colorHex,
      emissive: b.colorHex,
      emissiveIntensity: 0.55,
      roughness: 0.3,
      metalness: 0.2,
    });
    glowMats.push(bMat);

    if (alongX) {
      const slotSpan = (spanX - 6) / 2;
      const bx0 = x0 + 2.5 + b.slot * (slotSpan + 1);
      addInchBox(parent, bx0, bx0 + slotSpan - 1, tierY, tierY + binH, z0 + 2, z1 - 2, bMat);
    } else {
      const slotSpan = (spanZ - 6) / 2;
      const bz0 = z0 + 2.5 + b.slot * (slotSpan + 1);
      addInchBox(parent, x0 + 2, x1 - 2, tierY, tierY + binH, bz0, bz0 + slotSpan - 1, bMat);
    }
  }
  return glowMats;
}

/** Storage closet door opening, close to the north wall (north wall at x=336). */
export const CLOSET_DOOR_X0 = 302;
export const CLOSET_DOOR_X1 = 332;

/**
 * Closet door on the closet's EAST wall: the central partition (z=156, wall spans z 154..158),
 * opening into the front room / electronics bay that the closet belongs to.
 * Door faces north into the main room rather than the west utility bay.
 */
function addClosetDoorMarker(parent: THREE.Object3D): void {
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.75,
    roughness: 0.35,
    metalness: 0.4,
  });
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.55,
    roughness: 0.4,
    depthWrite: false,
  });
  // Door jambs + header on the east face of the partition (front-room side, z 158..160)
  addInchBox(parent, CLOSET_DOOR_X0 - 1.5, CLOSET_DOOR_X0, 0, 81.5, 158, 160, frameMat);
  addInchBox(parent, CLOSET_DOOR_X1, CLOSET_DOOR_X1 + 1.5, 0, 81.5, 158, 160, frameMat);
  addInchBox(parent, CLOSET_DOOR_X0 - 1.5, CLOSET_DOOR_X1 + 1.5, 80, 82.5, 158, 160, frameMat);
  // Door leaf swung open ~70° eastward into the front room, hinged on the south jamb.
  // The hinge pivot group sits exactly on the south jamb edge; the leaf is offset inside it by
  // -leafW/2 along local -Z (north) so its hinge edge stays flush on the jamb at every angle.
  const leafW = (CLOSET_DOOR_X1 - CLOSET_DOOR_X0) * INCH;
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.2 * INCH, 78 * INCH, leafW), leafMat);
  const hinge = new THREE.Group();
  hinge.name = "closet-door-hinge";
  hinge.position.set(toWorldX(159), toWorldY(39), toWorldZ(CLOSET_DOOR_X0));
  leaf.position.set(0, 0, -leafW / 2);
  hinge.add(leaf);
  // Negative rotation about Y swings the free (north) edge toward east (+X) into the front room.
  hinge.rotation.y = -1.22;
  parent.add(hinge);

  // Floor swing arc (quarter arc) on the front-room side, from north (closed) to east (open)
  const arcMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const arc = new THREE.Mesh(new THREE.RingGeometry(leafW - 0.006, leafW, 24, 1, 0, Math.PI / 2), arcMat);
  arc.rotation.x = -Math.PI / 2;
  arc.position.set(toWorldX(159), 0.006, toWorldZ(CLOSET_DOOR_X0));
  parent.add(arc);
}

export function buildFabLabBasementLayer(): FabLabBasementRuntime {
  const group = new THREE.Group();
  group.name = "fab-lab-basement-hologram";
  group.position.set(FAB_LAB_CENTER_X, 0, FAB_LAB_CENTER_Z);

  const textures: THREE.Texture[] = [];

  // 1. Sleek Architectural Hologram Table Plinth
  const plinthW = 4.65;
  const plinthD = 4.9;
  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0x0b1322,
    roughness: 0.42,
    metalness: 0.65,
  });
  const plinthSlab = new THREE.Mesh(new THREE.BoxGeometry(plinthW, 0.14, plinthD), plinthMat);
  plinthSlab.position.set(0, FAB_LAB_BASE_Y - 0.08, 0);
  group.add(plinthSlab);

  // 4 corner structural supports down to room floor
  const legMat = new THREE.MeshStandardMaterial({
    color: 0x162236,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.16,
    metalness: 0.6,
    roughness: 0.35,
  });
  const legOffsets: [number, number][] = [
    [-plinthW / 2 + 0.25, -plinthD / 2 + 0.25],
    [plinthW / 2 - 0.25, -plinthD / 2 + 0.25],
    [-plinthW / 2 + 0.25, plinthD / 2 - 0.25],
    [plinthW / 2 - 0.25, plinthD / 2 - 0.25],
  ];
  for (const [lx, lz] of legOffsets) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, FAB_LAB_BASE_Y - 0.12, 0.16), legMat);
    leg.position.set(lx, (FAB_LAB_BASE_Y - 0.12) / 2, lz);
    group.add(leg);
  }

  // Luminous perimeter hologram rim on plinth
  const plinthRingMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.72,
  });
  const rimBarFront = new THREE.Mesh(new THREE.BoxGeometry(plinthW + 0.06, 0.025, 0.03), plinthRingMat);
  rimBarFront.position.set(0, FAB_LAB_BASE_Y - 0.01, plinthD / 2 + 0.01);
  const rimBarBack = rimBarFront.clone();
  rimBarBack.position.z = -plinthD / 2 - 0.01;
  const rimBarLeft = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.025, plinthD + 0.06), plinthRingMat);
  rimBarLeft.position.set(-plinthW / 2 - 0.01, FAB_LAB_BASE_Y - 0.01, 0);
  const rimBarRight = rimBarLeft.clone();
  rimBarRight.position.x = plinthW / 2 + 0.01;
  group.add(rimBarFront, rimBarBack, rimBarLeft, rimBarRight);

  // Subtle floor emitter under-glow
  const underGlowMat = new THREE.MeshBasicMaterial({
    color: 0x0ea5e9,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const underGlow = new THREE.Mesh(new THREE.PlaneGeometry(plinthW + 0.8, plinthD + 0.8), underGlowMat);
  underGlow.rotation.x = -Math.PI / 2;
  underGlow.position.set(0, 0.02, 0);
  group.add(underGlow);

  // 2. Architectural Basement Model Root (resting cleanly on top of plinth)
  const modelRoot = new THREE.Group();
  modelRoot.position.set(0, FAB_LAB_BASE_Y, 0);
  group.add(modelRoot);

  // Architectural floor grid slab (exact 26'4" x 28'0")
  const floorGridTex = makeFloorGridTexture();
  textures.push(floorGridTex);
  const slabW = 332 * INCH;
  const slabD = 352 * INCH;
  const slabMat = new THREE.MeshStandardMaterial({
    map: floorGridTex,
    emissive: 0x082f49,
    emissiveIntensity: 0.45,
    roughness: 0.65,
    metalness: 0.25,
  });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(slabW, 0.04, slabD), slabMat);
  slab.position.set(0, -0.02, 0);
  modelRoot.add(slab);

  // Architectural dimension badges on plinth border
  const dimN = makeDimLabelTexture("26'4\" E–W · BASEMENT");
  const dimE = makeDimLabelTexture("28'0\" N–S · 7'7\" CLG");
  textures.push(dimN, dimE);
  const dimSpriteS = new THREE.Sprite(new THREE.SpriteMaterial({ map: dimN, transparent: true, depthWrite: false }));
  dimSpriteS.scale.set(1.32, 0.29, 1);
  dimSpriteS.position.set(0, 0.12, plinthD / 2 + 0.14);
  modelRoot.add(dimSpriteS);

  const dimSpriteE = new THREE.Sprite(new THREE.SpriteMaterial({ map: dimE, transparent: true, depthWrite: false }));
  dimSpriteE.scale.set(1.32, 0.29, 1);
  dimSpriteE.position.set(plinthW / 2 + 0.16, 0.12, 0);
  modelRoot.add(dimSpriteE);

  // 3. Translucent Holographic Walls & Wireframe Edges (exact canvas_src.txt coordinates)
  const extWallMat = new THREE.MeshStandardMaterial({
    color: 0x164e63,
    emissive: 0x0891b2,
    emissiveIntensity: 0.28,
    transparent: true,
    opacity: 0.28,
    roughness: 0.25,
    metalness: 0.15,
    depthWrite: false,
  });
  const extEdgeMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
  });

  const intWallMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a5f,
    emissive: 0x0284c7,
    emissiveIntensity: 0.24,
    transparent: true,
    opacity: 0.24,
    roughness: 0.3,
    metalness: 0.1,
    depthWrite: false,
  });
  const intEdgeMat = new THREE.LineBasicMaterial({
    color: 0x67e8f9,
    transparent: true,
    opacity: 0.72,
  });

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.65,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });

  // Exterior 8" concrete walls with exact window openings
  addSegmentedWall(modelRoot, "z", -4, -8, 344, 8, [{ a: 24, b: 60, lo: 56, hi: 80, glass: true }], extWallMat, extEdgeMat, glassMat); // west
  addSegmentedWall(modelRoot, "z", 320, -8, 344, 8, [{ a: 40, b: 76, lo: 56, hi: 80, glass: true }], extWallMat, extEdgeMat, glassMat); // east
  addSegmentedWall(modelRoot, "x", -4, 0, 316, 8, [], extWallMat, extEdgeMat, glassMat); // south
  addSegmentedWall(modelRoot, "x", 340, 0, 316, 8, [], extWallMat, extEdgeMat, glassMat); // north

  // 16" thick wet wall off west exterior wall
  const wetWallMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.22,
    transparent: true,
    opacity: 0.48,
  });
  addInchBox(modelRoot, 204, 220, 0, HB, 0, 72, wetWallMat, intEdgeMat);

  // Central partition (z=156) with exact 3 doorways/openings
  addSegmentedWall(
    modelRoot,
    "z",
    156,
    0,
    336,
    4,
    [
      { a: 105, b: 135, lo: 0, hi: 80 },
      { a: 137, b: 174, lo: 0, hi: HB },
      { a: 190, b: 222, lo: 0, hi: 80 },
      // Storage closet door: on the closet's EAST wall (the partition, z=156), close to the
      // north wall, opening into the front room the closet is part of.
      { a: CLOSET_DOOR_X0, b: CLOSET_DOOR_X1, lo: 0, hi: 80 },
    ],
    intWallMat,
    intEdgeMat,
    glassMat
  );
  // Stairwell walls
  addSegmentedWall(modelRoot, "x", 137, 158, 316, 4, [], intWallMat, intEdgeMat, glassMat);
  addSegmentedWall(modelRoot, "x", 174, 158, 316, 4, [], intWallMat, intEdgeMat, glassMat);
  // Closet projecting west into right bay
  addSegmentedWall(modelRoot, "x", 244, 106, 154, 4, [], intWallMat, intEdgeMat, glassMat);
  // Closet west wall (z=106): solid, closed cleanly — the door no longer faces the laundry bay.
  addSegmentedWall(modelRoot, "z", 106, 244, 336, 4, [], intWallMat, intEdgeMat, glassMat);
  addClosetDoorMarker(modelRoot);

  // 4. Authentic Fixtures (Stairs, Panel, Appliances, Mechanical, Duct, Workbenches)
  const stairMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.28,
    roughness: 0.4,
    metalness: 0.35,
  });
  const stairEdge = new THREE.LineBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.65 });
  const stepCount = 14;
  const stepD = 115 / stepCount;
  const stepR = MAIN_BASE / stepCount;
  for (let i = 0; i < stepCount; i++) {
    addInchBox(
      modelRoot,
      139,
      172,
      0,
      Math.min(HB, (i + 1) * stepR),
      161 + i * stepD,
      161 + (i + 1) * stepD,
      stairMat,
      stairEdge
    );
  }

  // Electrical panel & red keep-clear zone
  const panelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    emissive: 0xef4444,
    emissiveIntensity: 0.45,
    metalness: 0.6,
    roughness: 0.3,
  });
  addInchBox(modelRoot, 205, 219, 48, 78, 72, 76, panelMat);

  const keepClearMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const keepClearEdge = new THREE.LineBasicMaterial({ color: 0xf87171, transparent: true, opacity: 0.7 });
  addInchBox(modelRoot, 197, 227, 0, 14, 76, 112, keepClearMat, keepClearEdge);

  // Washer, Dryer, Air Compressor, Sewer Stub
  const applianceMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.2,
    roughness: 0.35,
    metalness: 0.4,
  });
  addInchBox(modelRoot, 228, 255, 0, 38, 2, 30, applianceMat, intEdgeMat); // washer
  addInchBox(modelRoot, 260, 287, 0, 38, 2, 30, applianceMat, intEdgeMat); // dryer
  addInchBox(modelRoot, 290, 320, 0, 60, 40, 70, applianceMat, intEdgeMat); // air compressor

  // Furnace, Water Heater & Amber 30" Clearance Zones
  const mechMat = new THREE.MeshStandardMaterial({
    color: 0x78350f,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.32,
    roughness: 0.45,
    metalness: 0.45,
  });
  addInchBox(modelRoot, 2, 30, 0, 60, 160, 190, mechMat, stairEdge); // furnace
  addInchBox(modelRoot, 2, 26, 0, 60, 196, 220, mechMat, stairEdge); // water heater

  const amberClrMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  const amberClrEdge = new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.55 });
  addInchBox(modelRoot, 30, 60, 0, 10, 160, 190, amberClrMat, amberClrEdge);
  addInchBox(modelRoot, 26, 56, 0, 10, 196, 220, amberClrMat, amberClrEdge);

  // Overhead HVAC duct band (subtle wireframe outline at y=82..91 so sightlines stay clean)
  const ductWireMat = new THREE.LineBasicMaterial({
    color: 0x2dd4bf,
    transparent: true,
    opacity: 0.28,
  });
  const ductGeo = new THREE.BoxGeometry(43 * INCH, 9 * INCH, 244 * INCH);
  const ductWire = new THREE.LineSegments(new THREE.EdgesGeometry(ductGeo), ductWireMat);
  ductWire.position.set(toWorldX(134.5), toWorldY(86.5), toWorldZ(122));
  modelRoot.add(ductWire);

  // 5. Movable Shop Workbenches & Shelving Bays
  // Rack 1, the Main Shop & ESD Workbenches, the Under-Duct Storage Wall racks, and the
  // Electronics Parts Rack are all drawn by the interactive planner (fabLabPlanner3d.ts)
  // so every bench, shelf, rack, and bin can be double-clicked, moved, rotated, duplicated, and deleted.
  const rack1GlowMats: THREE.MeshStandardMaterial[] = [];
  const storageWallGlowMats: THREE.MeshStandardMaterial[] = [];

  // 6. Interactive Clickable & Hoverable Zones (Rooms + Shelving Bays)
  const zoneGeometrySpecs: {
    id: string;
    priority: number;
    x0: number;
    x1: number;
    z0: number;
    z1: number;
    hitY1: number;
    labelX: number;
    labelZ: number;
    labelY: number;
    extraGlowMats?: THREE.MeshStandardMaterial[];
  }[] = [
    // Shelving bays (priority 2 — picked first over room floor)
    {
      id: "rack-1",
      priority: 2,
      x0: 4,
      x1: 44,
      z0: 128,
      z1: 154,
      hitY1: 78,
      labelX: 24,
      labelZ: 141,
      labelY: 96,
      extraGlowMats: rack1GlowMats,
    },
    {
      id: "storage-wall",
      priority: 2,
      x0: 46,
      x1: 150,
      z0: 130,
      z1: 154,
      hitY1: 76,
      labelX: 98,
      labelZ: 142,
      labelY: 94,
      extraGlowMats: storageWallGlowMats,
    },
    // Rooms (priority 1)
    {
      id: "leftbay",
      priority: 1,
      x0: 2,
      x1: 202,
      z0: 2,
      z1: 128,
      hitY1: 38,
      labelX: 102,
      labelZ: 64,
      labelY: 56,
    },
    {
      id: "rightbay",
      priority: 1,
      x0: 220,
      x1: 334,
      z0: 2,
      z1: 104,
      hitY1: 48,
      labelX: 278,
      labelZ: 52,
      labelY: 68,
    },
    {
      id: "closetB",
      priority: 1,
      x0: 246,
      x1: 334,
      z0: 108,
      z1: 154,
      hitY1: 58,
      labelX: 290,
      labelZ: 131,
      labelY: 74,
    },
    {
      id: "furnace",
      priority: 1,
      x0: 2,
      x1: 135,
      z0: 160,
      z1: 314,
      hitY1: 52,
      labelX: 74,
      labelZ: 248,
      labelY: 64,
    },
    {
      id: "stairsBroom",
      priority: 1,
      x0: 139,
      x1: 172,
      z0: 160,
      z1: 314,
      hitY1: 72,
      labelX: 156,
      labelZ: 250,
      labelY: 98,
    },
    {
      id: "front",
      priority: 1,
      x0: 176,
      x1: 334,
      z0: 160,
      z1: 314,
      hitY1: 50,
      labelX: 256,
      labelZ: 236,
      labelY: 64,
    },
  ];

  const zones = new Map<string, InteractiveZoneRuntime>();
  const hitboxes: THREE.Mesh[] = [];

  for (const zg of zoneGeometrySpecs) {
    const spec = FAB_LAB_ZONES.find((z) => z.id === zg.id);
    if (!spec) continue;
    const accentColor = new THREE.Color(spec.accentHex);
    const w = (zg.z1 - zg.z0) * INCH;
    const d = (zg.x1 - zg.x0) * INCH;
    const cx = toWorldX((zg.z0 + zg.z1) / 2);
    const cz = toWorldZ((zg.x0 + zg.x1) / 2);

    // Translucent luminous floor zone pad
    const basePadOpacity = zg.priority === 2 ? 0.34 : 0.16;
    const baseEmissive = zg.priority === 2 ? 0.55 : 0.25;
    const padMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: baseEmissive,
      transparent: true,
      opacity: basePadOpacity,
      roughness: 0.4,
      depthWrite: false,
    });
    const padGeo = new THREE.BoxGeometry(w, 0.018, d);
    const padMesh = new THREE.Mesh(padGeo, padMat);
    padMesh.position.set(cx, 0.012, cz);
    modelRoot.add(padMesh);

    const borderMat = new THREE.LineBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: zg.priority === 2 ? 0.92 : 0.52,
    });
    const padBorder = new THREE.LineSegments(new THREE.EdgesGeometry(padGeo), borderMat);
    padMesh.add(padBorder);

    // Invisible raycast hitbox
    const hitH = zg.hitY1 * INCH;
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitbox = new THREE.Mesh(new THREE.BoxGeometry(w, hitH, d), hitMat);
    hitbox.position.set(cx, hitH / 2, cz);
    hitbox.userData.fabLabZoneId = spec.id;
    modelRoot.add(hitbox);
    hitboxes.push(hitbox);

    // Crisp floating room/bay label sprite
    const badgeTex = makeZoneBadgeTexture(
      spec.shortName,
      zg.priority === 2 ? "SHELVING BAY" : spec.dimensions.split("·")[0].trim(),
      spec.accentHex
    );
    textures.push(badgeTex);
    const spriteMat = new THREE.SpriteMaterial({
      map: badgeTex,
      transparent: true,
      depthWrite: false,
      opacity: zg.priority === 2 ? 0.95 : 0.84,
    });
    const labelSprite = new THREE.Sprite(spriteMat);
    const labelBaseY = toWorldY(zg.labelY);
    labelSprite.position.set(toWorldX(zg.labelZ), labelBaseY, toWorldZ(zg.labelX));
    labelSprite.scale.set(zg.priority === 2 ? 0.82 : 0.92, zg.priority === 2 ? 0.24 : 0.27, 1);
    modelRoot.add(labelSprite);

    zones.set(spec.id, {
      id: spec.id,
      priority: zg.priority,
      hitbox,
      padMat,
      borderMat,
      basePadOpacity,
      baseEmissive,
      accentColor,
      labelSprite,
      labelBaseY,
      extraGlowMats: zg.extraGlowMats ?? [],
    });
  }

  // 7. Selection Holographic Scan Ring (follows selected zone)
  const scanRingMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const scanRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.49, 40), scanRingMat);
  scanRing.rotation.x = -Math.PI / 2;
  scanRing.position.set(0, 0.04, 0);
  scanRing.visible = false;
  modelRoot.add(scanRing);

  // 8. Dedicated Architectural Accent Lighting
  const cyanTopLight = new THREE.PointLight(0x38bdf8, 1.5, 9, 1.4);
  cyanTopLight.position.set(-1.1, 3.2, 0.6);
  group.add(cyanTopLight);

  const amberAccentLight = new THREE.PointLight(0xfbbf24, 1.15, 8, 1.5);
  amberAccentLight.position.set(1.4, 2.7, -0.5);
  group.add(amberAccentLight);

  return {
    group,
    modelRoot,
    zones,
    hitboxes,
    hoveredId: null,
    selectedId: null,
    scanRing,
    scanRingMat,
    plinthRingMat,
    textures,
  };
}

export function setFabLabHover(runtime: FabLabBasementRuntime, zoneId: string | null): void {
  if (runtime.hoveredId === zoneId) return;
  runtime.hoveredId = zoneId;
  refreshZoneMaterials(runtime);
}

export function setFabLabSelection(runtime: FabLabBasementRuntime, zoneId: string | null): void {
  runtime.selectedId = zoneId;
  if (zoneId) {
    const z = runtime.zones.get(zoneId);
    if (z) {
      runtime.scanRing.position.set(z.hitbox.position.x, 0.04, z.hitbox.position.z);
      runtime.scanRingMat.color.copy(z.accentColor);
      runtime.scanRing.visible = true;
    }
  } else {
    runtime.scanRing.visible = false;
    runtime.scanRingMat.opacity = 0;
  }
  refreshZoneMaterials(runtime);
}

function refreshZoneMaterials(runtime: FabLabBasementRuntime): void {
  runtime.zones.forEach((z) => {
    const isSel = runtime.selectedId === z.id;
    const isHov = runtime.hoveredId === z.id;
    if (isSel) {
      z.padMat.opacity = 0.56;
      z.padMat.emissiveIntensity = 1.15;
      z.borderMat.opacity = 1.0;
      (z.labelSprite.material as THREE.SpriteMaterial).opacity = 1.0;
      for (const m of z.extraGlowMats) m.emissiveIntensity = 1.05;
    } else if (isHov) {
      z.padMat.opacity = Math.min(0.45, z.basePadOpacity + 0.22);
      z.padMat.emissiveIntensity = z.baseEmissive + 0.55;
      z.borderMat.opacity = 1.0;
      (z.labelSprite.material as THREE.SpriteMaterial).opacity = 1.0;
      for (const m of z.extraGlowMats) m.emissiveIntensity = 0.85;
    } else {
      z.padMat.opacity = z.basePadOpacity;
      z.padMat.emissiveIntensity = z.baseEmissive;
      z.borderMat.opacity = z.priority === 2 ? 0.92 : 0.52;
      (z.labelSprite.material as THREE.SpriteMaterial).opacity = z.priority === 2 ? 0.92 : 0.78;
      for (const m of z.extraGlowMats) m.emissiveIntensity = 0.55;
    }
  });
}

export function updateFabLabBasementLayer(
  runtime: FabLabBasementRuntime,
  _dt: number,
  elapsed: number,
  reducedMotion: boolean
): void {
  if (reducedMotion) {
    runtime.plinthRingMat.opacity = 0.72;
    if (runtime.selectedId) runtime.scanRingMat.opacity = 0.65;
    return;
  }

  // Gentle architectural rim pulse
  runtime.plinthRingMat.opacity = 0.62 + Math.sin(elapsed * 1.4) * 0.14;

  // Subtle breathing bob on hovered/selected label badge
  let idx = 0;
  runtime.zones.forEach((z) => {
    const active = runtime.selectedId === z.id || runtime.hoveredId === z.id;
    const amp = active ? 0.032 : 0.012;
    z.labelSprite.position.y = z.labelBaseY + Math.sin(elapsed * 2.0 + idx * 0.85) * amp;
    idx++;
  });

  // Expanding holographic pulse ring under selected zone
  if (runtime.selectedId && runtime.scanRing.visible) {
    const pulse = (elapsed * 0.7) % 1;
    const sc = 0.75 + pulse * 0.85;
    runtime.scanRing.scale.set(sc, sc, 1);
    runtime.scanRingMat.opacity = (1 - pulse) * 0.78;
  }
}

export function disposeFabLabBasementLayer(runtime: FabLabBasementRuntime): void {
  runtime.group.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material.dispose();
      }
    } else if (obj instanceof THREE.Sprite) {
      obj.material.dispose();
    }
  });
  for (const tex of runtime.textures) {
    tex.dispose();
  }
  runtime.group.removeFromParent();
}
