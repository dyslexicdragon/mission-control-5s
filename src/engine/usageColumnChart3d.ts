import * as THREE from "three";
import type { UsageGraph3DResponse } from "@/contracts/loop3";

/**
 * 3D Holographic Particle Column Chart for per-bot usage.
 * One glowing particle column per bot from /api/v5/engineering/usage-graph,
 * plus one dedicated TOTAL column. Labels/ids always come from the API payload.
 */

export const TOTAL_COLUMN_ID = "__total__";

export interface UsageColumnDatum {
  id: string;
  botId: string;
  label: string;
  sharePct: number;
  particles: number;
  colorHex: string;
  isTotal: boolean;
  breakdown: { label: string; sharePct: number; particles: number }[];
}

export interface UsageColumnChartOptions {
  /** Tallest column height in world units. */
  maxHeight?: number;
  /** Horizontal spacing between column centers. */
  spacing?: number;
  /** Show the frameless holographic readout sprite on hover/select. */
  readout?: boolean;
  /** Base uniform scale of the whole chart. */
  scale?: number;
  /** Mount the chart atop a Starfleet Engineering holographic emitter console / generator table. */
  emitterConsole?: boolean;
}

export interface UsageColumnChartRuntime {
  group: THREE.Group;
  hitboxes: THREE.Mesh[];
  columns: UsageColumnDatum[];
  offline: boolean;
  setData: (data: UsageGraph3DResponse | null) => void;
  update: (dt: number, elapsed: number, reducedMotion: boolean) => void;
  pick: (raycaster: THREE.Raycaster) => string | null;
  setHover: (id: string | null) => void;
  setSelected: (id: string | null, pulse?: boolean) => void;
  getSelected: () => string | null;
  getHover: () => string | null;
  pulse: (id: string) => void;
  setCompact: (compact: boolean) => void;
  dispose: () => void;
}

const BOT_PALETTE = ["#38BDF8", "#28F5A0", "#F59E0B", "#A78BFA", "#FB7185", "#FDE047", "#2DD4BF", "#F472B6"];

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Aggregate the API payload into per-bot columns + one TOTAL column. Returns [] when no data. */
export function buildUsageColumns(data: UsageGraph3DResponse | null | undefined): UsageColumnDatum[] {
  if (!data) return [];
  const clusters = Array.isArray(data.clusters) ? data.clusters : [];
  const byBot = Array.isArray(data.summary?.byBot) ? data.summary.byBot : [];
  if (clusters.length === 0 && byBot.length === 0) return [];

  const order: string[] = [];
  const map = new Map<string, UsageColumnDatum>();
  const ensure = (botId: string): UsageColumnDatum => {
    let d = map.get(botId);
    if (!d) {
      d = {
        id: "bot:" + botId,
        botId,
        label: botId,
        sharePct: 0,
        particles: 0,
        colorHex: BOT_PALETTE[order.length % BOT_PALETTE.length],
        isTotal: false,
        breakdown: [],
      };
      map.set(botId, d);
      order.push(botId);
    }
    return d;
  };

  for (const c of clusters) {
    const d = ensure(c.botId);
    if (c.label) d.label = c.label;
    if (c.colorHex) d.colorHex = c.colorHex;
    d.breakdown.push({ label: c.label || c.botId, sharePct: c.sharePct, particles: c.particleCount });
    if (byBot.length === 0) {
      d.sharePct += Number.isFinite(c.sharePct) ? c.sharePct : 0;
      d.particles += Number.isFinite(c.particleCount) ? c.particleCount : 0;
    }
  }
  for (const b of byBot) {
    const d = ensure(b.botId);
    d.sharePct = Number.isFinite(b.share) ? b.share : 0;
    d.particles = Number.isFinite(b.particles) ? b.particles : 0;
  }
  // Particle fallback: count raw particles per bot when neither source gave counts
  if (Array.isArray(data.particles)) {
    for (const id of order) {
      const d = map.get(id)!;
      if (d.particles === 0) {
        d.particles = data.particles.filter((p) => p.botId === id).length;
      }
    }
  }

  const bots = order.map((id) => map.get(id)!);
  if (bots.length === 0) return [];
  const totalParticles = bots.reduce((s, b) => s + b.particles, 0);
  const totalShare = bots.reduce((s, b) => s + b.sharePct, 0);
  const total: UsageColumnDatum = {
    id: TOTAL_COLUMN_ID,
    botId: TOTAL_COLUMN_ID,
    label: "TOTAL",
    sharePct: round1(totalShare),
    particles: totalParticles,
    colorHex: "#FDE68A",
    isTotal: true,
    breakdown: bots.map((b) => ({ label: b.label, sharePct: b.sharePct, particles: b.particles })),
  };
  return [...bots, total];
}

function makeSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.28, "rgba(255,255,255,0.9)");
    g.addColorStop(0.65, "rgba(255,255,255,0.25)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface TextSprite {
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
  aspect: number;
}

function makeTextSprite(
  lines: { text: string; color: string; size: number; weight?: string }[],
  opts: { glow?: string; width?: number } = {}
): TextSprite {
  const W = opts.width ?? 512;
  const pad = 18;
  const lineH = lines.map((l) => l.size * 1.22);
  const H = Math.ceil(lineH.reduce((a, b) => a + b, 0) + pad * 2);
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let y = pad;
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      ctx.font = (l.weight ?? "700") + " " + String(l.size) + "px system-ui, -apple-system, Segoe UI, sans-serif";
      ctx.shadowColor = opts.glow ?? l.color;
      ctx.shadowBlur = 18;
      ctx.fillStyle = l.color;
      ctx.fillText(l.text, W / 2, y + lineH[i] / 2, W - pad * 2);
      ctx.shadowBlur = 8;
      ctx.fillText(l.text, W / 2, y + lineH[i] / 2, W - pad * 2);
      y += lineH[i];
    }
  }
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.renderOrder = 20;
  return { sprite, texture, aspect: W / H };
}

function disposeTextSprite(t: TextSprite | null): void {
  if (!t) return;
  t.texture.dispose();
  (t.sprite.material as THREE.Material).dispose();
  t.sprite.parent?.remove(t.sprite);
}

interface ColumnRuntime {
  datum: UsageColumnDatum;
  root: THREE.Group;
  height: number;
  radius: number;
  points: THREE.Points;
  positions: Float32Array;
  seeds: Float32Array; // angle, radial, phase, speed
  count: number;
  aura: THREE.Mesh;
  auraMat: THREE.MeshBasicMaterial;
  grid: THREE.LineSegments;
  gridMat: THREE.LineBasicMaterial;
  padMat: THREE.MeshBasicMaterial;
  ringMat: THREE.MeshBasicMaterial;
  haloMats: THREE.MeshBasicMaterial[];
  pointsMat: THREE.PointsMaterial;
  wave: THREE.Mesh;
  waveMat: THREE.MeshBasicMaterial;
  waveT: number;
  label: TextSprite | null;
  highlight: number;
}

function fmtPct(n: number): string {
  return (Math.round(n * 10) / 10).toFixed(n % 1 === 0 ? 0 : 1) + "%";
}

export function buildUsageColumnChart(options: UsageColumnChartOptions = {}): UsageColumnChartRuntime {
  const maxHeight = options.maxHeight ?? 2.1;
  const spacing = options.spacing ?? 0.78;
  const showReadout = options.readout ?? true;

  const group = new THREE.Group();
  group.name = "usage-particle-column-chart";

  const spriteTex = makeSpriteTexture();
  const hitboxes: THREE.Mesh[] = [];
  let cols: ColumnRuntime[] = [];
  let columns: UsageColumnDatum[] = [];
  let offline = true;
  let hoverId: string | null = null;
  let selectedId: string | null = null;
  let readout: TextSprite | null = null;
  let offlineLabel: TextSprite | null = null;
  let dataKey = "";
  let compact = false;
  const baseScale = options.scale ?? 1;
  const useEmitterConsole = options.emitterConsole === true;
  const emitterTopY = useEmitterConsole ? 0.78 : 0;
  group.scale.setScalar(baseScale);
  const disposables: { dispose: () => void }[] = [];

  const clearColumns = () => {
    for (const c of cols) {
      group.remove(c.root);
      c.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else if (mat) mat.dispose();
      });
      disposeTextSprite(c.label);
    }
    cols = [];
    hitboxes.length = 0;
    disposeTextSprite(readout);
    readout = null;
    disposeTextSprite(offlineLabel);
    offlineLabel = null;
    // Remove leftover offline-state pads or emitter console table
    for (const child of [...group.children]) {
      group.remove(child);
      child.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else if (mat) mat.dispose();
      });
    }
  };


  const buildEmitterConsoleTable = (colSpecs: { x: number; isTotal: boolean; colorHex: string }[]) => {
    const cg = new THREE.Group();
    cg.name = "engineering-usage-emitter-console";

    const xs = colSpecs.map((s) => s.x);
    const minX = xs.length > 0 ? Math.min(...xs) : -1.0;
    const maxX = xs.length > 0 ? Math.max(...xs) : 1.0;
    const tableW = Math.max(2.4, maxX - minX + 1.35);
    const tableD = 1.28;
    const centerX = (minX + maxX) / 2;

    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x262321,
      roughness: 0.42,
      metalness: 0.68,
    });
    const copperMat = new THREE.MeshStandardMaterial({
      color: 0x8a5630,
      roughness: 0.34,
      metalness: 0.74,
    });
    const ventMat = new THREE.MeshStandardMaterial({
      color: 0x0c0f14,
      roughness: 0.72,
      metalness: 0.4,
    });
    const amberMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.92,
    });
    const copperGlowMat = new THREE.MeshBasicMaterial({
      color: 0xd97706,
      transparent: true,
      opacity: 0.78,
    });
    const conduitMat = new THREE.MeshStandardMaterial({
      color: 0x3b3532,
      roughness: 0.48,
      metalness: 0.62,
    });

    // Main beveled tabletop emitter deck
    const deck = new THREE.Mesh(new THREE.BoxGeometry(tableW, 0.14, tableD), hullMat);
    deck.position.set(centerX, emitterTopY - 0.07, 0);
    cg.add(deck);

    // Copper/bronze perimeter trim frame around tabletop
    const frontRail = new THREE.Mesh(new THREE.BoxGeometry(tableW + 0.08, 0.055, 0.06), copperMat);
    frontRail.position.set(centerX, emitterTopY - 0.03, tableD / 2 + 0.01);
    cg.add(frontRail);
    const backRail = frontRail.clone();
    backRail.position.z = -(tableD / 2 + 0.01);
    cg.add(backRail);

    // Angled front Engineering-amber LCARS readout apron
    const apron = new THREE.Mesh(new THREE.BoxGeometry(tableW - 0.18, 0.16, 0.08), hullMat);
    apron.position.set(centerX, emitterTopY - 0.17, tableD / 2 - 0.04);
    apron.rotation.x = -0.45;
    cg.add(apron);

    const lcarsBar = new THREE.Mesh(new THREE.BoxGeometry(tableW * 0.56, 0.036, 0.025), amberMat);
    lcarsBar.position.set(centerX - tableW * 0.14, emitterTopY - 0.155, tableD / 2 + 0.008);
    lcarsBar.rotation.x = -0.45;
    cg.add(lcarsBar);

    const lcarsSub = new THREE.Mesh(new THREE.BoxGeometry(tableW * 0.24, 0.036, 0.025), copperGlowMat);
    lcarsSub.position.set(centerX + tableW * 0.3, emitterTopY - 0.155, tableD / 2 + 0.008);
    lcarsSub.rotation.x = -0.45;
    cg.add(lcarsSub);

    // Central generator core housing + angled Starfleet pedestal legs
    const coreH = emitterTopY - 0.14;
    const coreBox = new THREE.Mesh(new THREE.BoxGeometry(tableW * 0.72, coreH, tableD * 0.62), hullMat);
    coreBox.position.set(centerX, coreH / 2, -0.04);
    cg.add(coreBox);

    // Recessed cooling vent slats along the front of the generator core
    const ventFrame = new THREE.Mesh(new THREE.BoxGeometry(tableW * 0.58, coreH * 0.58, 0.04), ventMat);
    ventFrame.position.set(centerX, coreH * 0.48, tableD * 0.31 - 0.03);
    cg.add(ventFrame);
    for (let v = 0; v < 4; v++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(tableW * 0.54, 0.022, 0.055), copperMat);
      slat.position.set(centerX, coreH * (0.28 + v * 0.13), tableD * 0.31 - 0.02);
      cg.add(slat);
    }

    // Left & right angled support stanchions + floor feet
    for (const side of [-1, 1]) {
      const legX = centerX + side * (tableW * 0.42);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, coreH, 0.88), copperMat);
      leg.position.set(legX, coreH / 2, 0);
      cg.add(leg);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 1.08), hullMat);
      foot.position.set(legX, 0.04, 0);
      cg.add(foot);
      const footGlow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 0.96), amberMat);
      footGlow.position.set(legX, 0.085, 0);
      cg.add(footGlow);
    }

    // Recessed glowing emitter pads/rings on the tabletop under every column (larger gold pad under TOTAL)
    for (const spec of colSpecs) {
      const padR = spec.isTotal ? 0.44 : 0.31;
      const recess = new THREE.Mesh(
        new THREE.CylinderGeometry(padR, padR * 1.08, 0.032, 28),
        ventMat
      );
      recess.position.set(spec.x, emitterTopY + 0.008, 0);
      cg.add(recess);

      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(padR * 1.02, spec.isTotal ? 0.026 : 0.018, 8, 32),
        spec.isTotal ? amberMat : copperMat
      );
      collar.rotation.x = Math.PI / 2;
      collar.position.set(spec.x, emitterTopY + 0.022, 0);
      cg.add(collar);

      const emitterGlow = new THREE.Mesh(
        new THREE.RingGeometry(padR * 0.48, padR * 0.86, 28),
        new THREE.MeshBasicMaterial({
          color: spec.isTotal ? 0xfbbf24 : new THREE.Color(spec.colorHex),
          transparent: true,
          opacity: spec.isTotal ? 0.72 : 0.52,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      emitterGlow.rotation.x = -Math.PI / 2;
      emitterGlow.position.set(spec.x, emitterTopY + 0.026, 0);
      cg.add(emitterGlow);
    }

    // Twin heavy ribbed floor power conduits snaking behind the console toward the bulkhead power bus
    for (const side of [-1, 1]) {
      const cx = centerX + side * (tableW * 0.22);
      const conduit = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.065, 1.35, 12),
        conduitMat
      );
      conduit.rotation.x = Math.PI / 2;
      conduit.position.set(cx, 0.065, -(tableD / 2 + 0.45));
      cg.add(conduit);

      for (let r = 0; r < 4; r++) {
        const rib = new THREE.Mesh(
          new THREE.TorusGeometry(0.072, 0.014, 6, 16),
          r % 2 === 0 ? copperMat : amberMat
        );
        rib.position.set(cx, 0.065, -(tableD / 2 + 0.1 + r * 0.32));
        cg.add(rib);
      }
    }

    group.add(cg);
  };

  const valueOf = (d: UsageColumnDatum) => (d.particles > 0 ? d.particles : d.sharePct);

  const buildColumn = (d: UsageColumnDatum, x: number, topValue: number): ColumnRuntime => {
    const root = new THREE.Group();
    root.position.set(x, emitterTopY, 0);
    root.name = d.isTotal ? "usage-column-total" : "usage-column-" + d.botId;
    group.add(root);

    const radius = d.isTotal ? 0.3 : 0.21;
    const frac = topValue > 0 ? Math.max(0, valueOf(d)) / topValue : 0;
    const height = Math.max(0.12, frac * maxHeight);
    const color = new THREE.Color(d.colorHex);
    const lum = 0.55 + 0.45 * frac; // height-scaled luminescence

    // Glowing base pad
    const padMat = new THREE.MeshBasicMaterial({
      color: d.isTotal ? 0xfde68a : color,
      transparent: true,
      opacity: 0.32 * lum,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.55, radius * 1.75, 0.05, 32), padMat);
    pad.position.y = 0.025;
    root.add(pad);
    const ringMat = new THREE.MeshBasicMaterial({
      color: d.isTotal ? 0xfff7d6 : color,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.6, d.isTotal ? 0.022 : 0.014, 8, 48), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.055;
    root.add(ring);

    const haloMats: THREE.MeshBasicMaterial[] = [];
    if (d.isTotal) {
      // Wider plinth + gold / white-cyan halo rings
      const plinth = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 1.95, radius * 2.15, 0.035, 40),
        new THREE.MeshBasicMaterial({ color: 0x1b2a3a, transparent: true, opacity: 0.85 })
      );
      plinth.position.y = 0.012;
      root.add(plinth);
      const gold = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const cyan = new THREE.MeshBasicMaterial({
        color: 0xcffafe,
        transparent: true,
        opacity: 0.7,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      haloMats.push(gold, cyan);
      const haloA = new THREE.Mesh(new THREE.TorusGeometry(radius * 2.15, 0.018, 8, 56), gold);
      haloA.rotation.x = Math.PI / 2;
      haloA.position.y = 0.04;
      root.add(haloA);
      const haloB = new THREE.Mesh(new THREE.TorusGeometry(radius * 2.45, 0.01, 8, 56), cyan);
      haloB.rotation.x = Math.PI / 2;
      haloB.position.y = 0.035;
      root.add(haloB);
    }

    // Translucent holographic cylinder aura
    const auraMat = new THREE.MeshBasicMaterial({
      color: d.isTotal ? 0xfef3c7 : color,
      transparent: true,
      opacity: 0.1 + 0.06 * frac,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const aura = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 28, 1, true), auraMat);
    aura.position.y = height / 2 + 0.05;
    root.add(aura);

    // Holographic grid lines on the aura (verticals + rings)
    const gridPts: number[] = [];
    const segs = 10;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const gx = Math.cos(a) * radius * 1.005;
      const gz = Math.sin(a) * radius * 1.005;
      gridPts.push(gx, 0.05, gz, gx, height + 0.05, gz);
    }
    const rings = Math.max(2, Math.round(height / 0.28));
    for (let r = 1; r <= rings; r++) {
      const y = 0.05 + (height * r) / rings;
      for (let i = 0; i < 32; i++) {
        const a0 = (i / 32) * Math.PI * 2;
        const a1 = ((i + 1) / 32) * Math.PI * 2;
        gridPts.push(Math.cos(a0) * radius * 1.005, y, Math.sin(a0) * radius * 1.005);
        gridPts.push(Math.cos(a1) * radius * 1.005, y, Math.sin(a1) * radius * 1.005);
      }
    }
    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute("position", new THREE.Float32BufferAttribute(gridPts, 3));
    const gridMat = new THREE.LineBasicMaterial({
      color: d.isTotal ? 0xfde68a : color,
      transparent: true,
      opacity: 0.28 + 0.15 * frac,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const grid = new THREE.LineSegments(gridGeo, gridMat);
    root.add(grid);

    // Rising holographic particles
    const count = Math.max(18, Math.min(d.isTotal ? 150 : 90, Math.round(valueOf(d) * (d.isTotal ? 1.1 : 2.2)) + 14));
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      seeds[i * 4] = Math.random() * Math.PI * 2;
      seeds[i * 4 + 1] = Math.sqrt(Math.random()) * radius * 0.86;
      seeds[i * 4 + 2] = Math.random();
      seeds[i * 4 + 3] = 0.12 + Math.random() * 0.16;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const pointsMat = new THREE.PointsMaterial({
      color: d.isTotal ? 0xfff4cc : color,
      size: d.isTotal ? 0.11 : 0.085,
      map: spriteTex,
      transparent: true,
      opacity: 0.75 + 0.25 * frac,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const points = new THREE.Points(pGeo, pointsMat);
    root.add(points);

    // Click easter egg: pulse wave ring that shoots up the column
    const waveMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const wave = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.25, 0.02, 8, 40), waveMat);
    wave.rotation.x = Math.PI / 2;
    wave.visible = false;
    root.add(wave);

    // Invisible hitbox
    const hit = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.7, radius * 1.9, Math.max(height, 0.4) + 0.3, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.position.y = (Math.max(height, 0.4) + 0.3) / 2;
    hit.userData.usageColumnId = d.id;
    root.add(hit);
    hitboxes.push(hit);

    // Floating label
    const labelLines = d.isTotal
      ? [
          { text: "TOTAL", color: "#fff7d6", size: 64, weight: "900" },
          { text: d.particles + " particles · " + fmtPct(d.sharePct), color: "#fde68a", size: 40 },
        ]
      : [
          { text: d.label, color: "#f1f5f9", size: 54, weight: "800" },
          { text: fmtPct(d.sharePct) + " · " + d.particles + " pts", color: d.colorHex, size: 40 },
        ];
    const label = makeTextSprite(labelLines, { glow: d.isTotal ? "#fbbf24" : d.colorHex });
    const labelW = d.isTotal ? 1.2 : 1.0;
    label.sprite.scale.set(labelW, labelW / label.aspect, 1);
    label.sprite.position.set(0, height + 0.05 + (labelW / label.aspect) / 2 + 0.08, 0);
    root.add(label.sprite);

    return {
      datum: d,
      root,
      height,
      radius,
      points,
      positions,
      seeds,
      count,
      aura,
      auraMat,
      grid,
      gridMat,
      padMat,
      ringMat,
      haloMats,
      pointsMat,
      wave,
      waveMat,
      waveT: -1,
      label,
      highlight: 0,
    };
  };

  const refreshReadout = () => {
    disposeTextSprite(readout);
    readout = null;
    if (!showReadout) return;
    const id = hoverId ?? selectedId;
    if (!id) return;
    const col = cols.find((c) => c.datum.id === id);
    if (!col) return;
    const d = col.datum;
    const lines: { text: string; color: string; size: number; weight?: string }[] = [];
    if (d.isTotal) {
      lines.push({ text: "TOTAL USAGE", color: "#fff7d6", size: 58, weight: "900" });
      lines.push({ text: d.particles + " particles · " + fmtPct(d.sharePct) + " combined share", color: "#fde68a", size: 38 });
    } else {
      lines.push({ text: d.label, color: "#ffffff", size: 58, weight: "900" });
      lines.push({ text: fmtPct(d.sharePct) + " share · " + d.particles + " usage particles", color: d.colorHex, size: 38 });
    }
    const top = [...d.breakdown].sort((a, b) => b.particles - a.particles).slice(0, 3);
    if (top.length > 0 && (d.isTotal || d.breakdown.length > 1)) {
      lines.push({
        text: (d.isTotal ? "By bot: " : "Clusters: ") + top.map((t) => t.label + " " + fmtPct(t.sharePct)).join(" · "),
        color: "#bae6fd",
        size: 32,
        weight: "600",
      });
    }
    if (!d.isTotal) lines.push({ text: "id: " + d.botId, color: "#94a3b8", size: 28, weight: "600" });
    readout = makeTextSprite(lines, { glow: d.isTotal ? "#fbbf24" : d.colorHex, width: 760 });
    const w = 2.9;
    readout.sprite.scale.set(w, w / readout.aspect, 1);
    readout.sprite.position.set(col.root.position.x, emitterTopY + col.height + 0.95, 0.2);
    group.add(readout.sprite);
    // Hide the column's own label while the readout floats above it (avoid overlap)
    if (col.label) col.label.sprite.visible = false;
  };

  const restoreLabels = () => {
    for (const c of cols) if (c.label) c.label.sprite.visible = true;
  };

  const setData = (data: UsageGraph3DResponse | null) => {
    const next = buildUsageColumns(data);
    const key = JSON.stringify(next.map((c) => [c.id, c.label, c.sharePct, c.particles, c.colorHex, c.breakdown]));
    if (key === dataKey) return;
    dataKey = key;
    clearColumns();
    columns = next;
    offline = next.length === 0;
    if (offline) {
      hoverId = null;
      selectedId = null;
      offlineLabel = makeTextSprite(
        [
          { text: "USAGE OFFLINE", color: "#e2e8f0", size: 56, weight: "800" },
          { text: "No bot usage reported", color: "#94a3b8", size: 38, weight: "600" },
        ],
        { glow: "#38bdf8" }
      );
      offlineLabel.sprite.scale.set(1.8, 1.8 / offlineLabel.aspect, 1);
      offlineLabel.sprite.position.set(0, emitterTopY + 0.9, 0);
      group.add(offlineLabel.sprite);
      // Honest empty state: faint empty base pads only, no invented values
      const padMat = new THREE.MeshBasicMaterial({
        color: 0x334155,
        transparent: true,
        opacity: 0.5,
      });
      disposables.push(padMat);
      if (useEmitterConsole) {
        buildEmitterConsoleTable([
          { x: -spacing, isTotal: false, colorHex: "#38bdf8" },
          { x: 0, isTotal: false, colorHex: "#f59e0b" },
          { x: spacing, isTotal: true, colorHex: "#fde68a" },
        ]);
      } else {
        for (let i = 0; i < 3; i++) {
          const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.04, 28), padMat);
          pad.position.set((i - 1) * spacing, 0.02, 0);
          group.add(pad);
        }
      }
      return;
    }
    const topValue = Math.max(...next.map(valueOf), 0.0001);
    const n = next.length;
    const totalGap = spacing * 0.45;
    const span = (n - 1) * spacing + totalGap;
    const colSpecs: { x: number; isTotal: boolean; colorHex: string }[] = [];
    next.forEach((d, i) => {
      const x = -span / 2 + i * spacing + (d.isTotal ? totalGap : 0);
      colSpecs.push({ x, isTotal: d.isTotal, colorHex: d.colorHex });
      cols.push(buildColumn(d, x, topValue));
    });
    if (useEmitterConsole) {
      buildEmitterConsoleTable(colSpecs);
    }
    if (selectedId && !cols.some((c) => c.datum.id === selectedId)) selectedId = null;
    if (hoverId && !cols.some((c) => c.datum.id === hoverId)) hoverId = null;
    refreshReadout();
  };

  const update = (dt: number, elapsed: number, reducedMotion: boolean) => {
    const activeId = hoverId ?? selectedId;
    for (const c of cols) {
      const target = activeId === c.datum.id ? 1 : activeId ? -0.45 : 0;
      c.highlight += (target - c.highlight) * Math.min(1, dt * 8);
      const h = c.highlight;
      const pulse = reducedMotion ? 0 : Math.sin(elapsed * 2.2 + c.root.position.x) * 0.06;
      c.auraMat.opacity = Math.max(0.03, c.auraMat.opacity * 0 + 0.1 + 0.08 * (c.height / maxHeight) + pulse + h * 0.16);
      c.gridMat.opacity = Math.max(0.06, 0.3 + pulse + h * 0.35);
      c.pointsMat.opacity = Math.max(0.25, 0.9 + pulse + h * 0.1 - (h < 0 ? 0.35 : 0));
      c.ringMat.opacity = Math.max(0.3, 0.85 + h * 0.15);
      for (const m of c.haloMats) m.opacity = 0.7 + (reducedMotion ? 0 : Math.sin(elapsed * 1.6) * 0.15) + h * 0.15;
      const s = 1 + Math.max(0, h) * 0.08;
      c.root.scale.set(s, 1, s);

      const drift = reducedMotion ? 0 : elapsed;
      for (let i = 0; i < c.count; i++) {
        const a = c.seeds[i * 4] + drift * 0.35;
        const r = c.seeds[i * 4 + 1];
        const ph = (c.seeds[i * 4 + 2] + drift * c.seeds[i * 4 + 3]) % 1;
        c.positions[i * 3] = Math.cos(a) * r;
        c.positions[i * 3 + 1] = 0.06 + ph * c.height;
        c.positions[i * 3 + 2] = Math.sin(a) * r;
      }
      (c.points.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;

      if (c.waveT >= 0) {
        c.waveT += dt / 0.9;
        if (c.waveT >= 1) {
          c.waveT = -1;
          c.wave.visible = false;
        } else {
          c.wave.visible = true;
          c.wave.position.y = 0.06 + c.waveT * c.height;
          const ws = 1 + c.waveT * 0.35;
          c.wave.scale.set(ws, ws, 1);
          c.waveMat.opacity = 0.95 * (1 - c.waveT);
        }
      }
    }
  };

  const pick = (raycaster: THREE.Raycaster): string | null => {
    if (hitboxes.length === 0) return null;
    group.updateMatrixWorld(true);
    const hits = raycaster.intersectObjects(hitboxes, false);
    for (const h of hits) {
      const id = h.object.userData.usageColumnId as string | undefined;
      if (id) return id;
    }
    return null;
  };

  const setHover = (id: string | null) => {
    if (hoverId === id) return;
    hoverId = id;
    restoreLabels();
    refreshReadout();
  };

  const pulse = (id: string) => {
    const c = cols.find((x) => x.datum.id === id);
    if (c) c.waveT = 0;
  };

  const setSelected = (id: string | null, doPulse = false) => {
    selectedId = id;
    restoreLabels();
    refreshReadout();
    if (id && doPulse) pulse(id);
  };

  const setCompact = (next: boolean) => {
    if (compact === next) return;
    compact = next;
    group.scale.setScalar(baseScale * (compact ? 0.78 : 1));
  };

  const dispose = () => {
    clearColumns();
    for (const d of disposables) d.dispose();
    disposables.length = 0;
    group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else if (mat) mat.dispose();
    });
    spriteTex.dispose();
    group.parent?.remove(group);
    group.clear();
  };

  return {
    group,
    hitboxes,
    get columns() {
      return columns;
    },
    get offline() {
      return offline;
    },
    setData,
    update,
    pick,
    setHover,
    setSelected,
    getSelected: () => selectedId,
    getHover: () => hoverId,
    pulse,
    setCompact,
    dispose,
  };
}
