import * as THREE from "three";
import type { DeckId, RoomPresetKey } from "@/contracts/loop1";
import type { PresetPalette } from "./roomPresets";

export interface StarfleetBulkheadRuntime {
  group: THREE.Group;
  wallTex: THREE.CanvasTexture;
  floorTex: THREE.CanvasTexture;
  viewscreenMesh?: THREE.Mesh;
  disposables: {
    textures: THREE.Texture[];
  };
  /** Bridge-only dynamic mood updater: p = 0 (Bright Starfleet Bridge) -> 1 (Dark Neon Disco Club). */
  setBridgeDiscoProgress: (
    p: number,
    scene: THREE.Scene,
    lights: { ambient: THREE.AmbientLight; keyLight: THREE.PointLight; rimLight: THREE.PointLight },
    shellMats: {
      wallMat: THREE.MeshStandardMaterial;
      floorMat: THREE.MeshStandardMaterial;
      ceilingMat: THREE.MeshStandardMaterial;
    }
  ) => void;
  /** Subtle per-frame update for strobe floor tiles when Disco is active. */
  update: (elapsed: number, discoProgress: number, reducedMotion: boolean) => void;
}

/** Procedural Starfleet hull bulkhead plating texture with subtle beveled seams and brushed grain. */
function makeBulkheadWallTexture(baseHex: number, seamHex: number, accentHex: number): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");
  if (ctx) {
    const base = new THREE.Color(baseHex);
    const seam = new THREE.Color(seamHex);
    const accent = new THREE.Color(accentHex);

    // Vertical architectural gradient (slightly brighter upper bulkhead, grounded lower kickplate)
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    const topC = base.clone().multiplyScalar(1.12);
    const midC = base.clone();
    const botC = base.clone().multiplyScalar(0.76);
    grad.addColorStop(0, "#" + topC.getHexString());
    grad.addColorStop(0.55, "#" + midC.getHexString());
    grad.addColorStop(1, "#" + botC.getHexString());
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Recessed horizontal bulkhead bands
    ctx.fillStyle = "#" + base.clone().multiplyScalar(0.88).getHexString();
    ctx.fillRect(0, 68, 512, 22);
    ctx.fillRect(0, 396, 512, 34);

    // Beveled hull panel seam lines
    ctx.strokeStyle = "#" + seam.getHexString();
    ctx.lineWidth = 3;
    const hLines = [68, 90, 210, 330, 396, 430];
    for (const y of hLines) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    const vLines = [0, 128, 256, 384];
    for (const x of vLines) {
      ctx.beginPath();
      ctx.moveTo(x + 1.5, 0);
      ctx.lineTo(x + 1.5, 512);
      ctx.stroke();
    }

    // Subtle specular bevel highlight beside each seam
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.lineWidth = 1.5;
    for (const y of [92, 212, 332]) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    // Crisp recessed horizontal deck trim hairline
    ctx.fillStyle = "#" + accent.getHexString();
    ctx.globalAlpha = 0.55;
    ctx.fillRect(0, 206, 512, 4);
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(6, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural Starfleet deck plating / clean bridge carpet radial texture. */
function makeDeckFloorTexture(floorHex: number, trimHex: number, isBridge: boolean): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");
  if (ctx) {
    const base = new THREE.Color(floorHex);
    const trim = new THREE.Color(trimHex);
    const grad = ctx.createRadialGradient(256, 256, 28, 256, 256, 256);
    grad.addColorStop(0, "#" + base.clone().multiplyScalar(isBridge ? 1.18 : 1.08).getHexString());
    grad.addColorStop(0.65, "#" + base.getHexString());
    grad.addColorStop(1, "#" + base.clone().multiplyScalar(0.8).getHexString());
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Concentric Starfleet deck rings
    ctx.strokeStyle = "#" + trim.getHexString();
    ctx.globalAlpha = isBridge ? 0.45 : 0.35;
    ctx.lineWidth = 2.5;
    for (const r of [78, 138, 198, 240]) {
      ctx.beginPath();
      ctx.arc(256, 256, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Radial deck plate seams
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = isBridge ? 0.25 : 0.22;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(256 + Math.cos(a) * 78, 256 + Math.sin(a) * 78);
      ctx.lineTo(256 + Math.cos(a) * 252, 256 + Math.sin(a) * 252);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural LCARS console screen texture for Bridge Helm/Ops consoles. */
function makeLcarsConsoleTexture(primaryHex: string, secondaryHex: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#080e1a";
    ctx.fillRect(0, 0, 512, 256);

    // Classic LCARS elbow frame
    ctx.fillStyle = primaryHex;
    ctx.fillRect(14, 14, 90, 228);
    ctx.fillRect(14, 14, 484, 34);
    ctx.fillStyle = "#080e1a";
    ctx.beginPath();
    ctx.arc(124, 68, 20, 0, Math.PI * 2);
    ctx.fill();

    // Accent pill buttons down left rail
    const pills = ["#f59e0b", secondaryHex, "#fb923c", "#a78bfa", "#38bdf8"];
    pills.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(18, 62 + i * 35, 82, 26);
    });

    // Data bars & status blocks
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 5; col++) {
        const active = (row * 5 + col) % 3 !== 0;
        ctx.fillStyle = active ? (col % 2 === 0 ? primaryHex : secondaryHex) : "#1e293b";
        ctx.globalAlpha = active ? 0.85 : 0.65;
        ctx.fillRect(126 + col * 74, 68 + row * 42, 62, 28);
      }
    }
    ctx.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Bridge-only warp drive state (cosmetic). 0 = impulse starfield, 1 = warp engaged. */
let bridgeWarpTarget = 0;
export function setBridgeWarpEngaged(engaged: boolean): void {
  bridgeWarpTarget = engaged ? 1 : 0;
}

interface BridgeViewscreenRuntime {
  tex: THREE.CanvasTexture;
  /** Redraws the animated starfield. warp: 0 impulse .. 1 full warp. */
  draw: (time: number, warp: number, animate: boolean) => void;
}

interface WarpStar {
  ang: number;
  rad: number;
  layer: number;
  tint: string;
  size: number;
  driftDir: number;
  twinkle: number;
}

/** Procedural high-res 2048x640 90-degree wraparound panoramic Bridge viewscreen texture.
 *  Impulse: calm drifting star dots. Warp: radial streaks rushing out from the center vanishing point. */
function makeViewscreenTexture(): BridgeViewscreenRuntime {
  const W = 2048;
  const H = 640;
  const CX = 1024;
  const CY = 320;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");

  const base = document.createElement("canvas");
  base.width = W;
  base.height = H;
  const bctx = base.getContext("2d");
  if (bctx) {
    const ctx = bctx;
    // Deep cosmic gradient across panoramic arc
    const bg = ctx.createRadialGradient(1024, 310, 40, 1024, 310, 1120);
    bg.addColorStop(0, "#0d2140");
    bg.addColorStop(0.5, "#050d1d");
    bg.addColorStop(1, "#02050c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 2048, 640);

    // Sweeping panoramic nebula clouds
    const neb1 = ctx.createRadialGradient(540, 250, 20, 540, 250, 460);
    neb1.addColorStop(0, "rgba(56, 189, 248, 0.28)");
    neb1.addColorStop(0.5, "rgba(99, 102, 241, 0.14)");
    neb1.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = neb1;
    ctx.fillRect(0, 0, 2048, 640);

    const neb2 = ctx.createRadialGradient(1480, 360, 20, 1480, 360, 420);
    neb2.addColorStop(0, "rgba(245, 158, 11, 0.22)");
    neb2.addColorStop(0.55, "rgba(234, 88, 12, 0.08)");
    neb2.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = neb2;
    ctx.fillRect(0, 0, 2048, 640);

    const neb3 = ctx.createRadialGradient(1040, 290, 10, 1040, 290, 310);
    neb3.addColorStop(0, "rgba(186, 230, 253, 0.16)");
    neb3.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = neb3;
    ctx.fillRect(0, 0, 2048, 640);


  }

  const hud = document.createElement("canvas");
  hud.width = W;
  hud.height = H;
  const hctx = hud.getContext("2d");
  if (hctx) {
    const ctx = hctx;
    // Subtle Starfleet panoramic tactical reticle & heading ticks
    ctx.strokeStyle = "rgba(56, 189, 248, 0.28)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(72, 320);
    ctx.lineTo(240, 320);
    ctx.moveTo(1808, 320);
    ctx.lineTo(1976, 320);
    ctx.stroke();

    // Center bearing reticle
    ctx.strokeStyle = "rgba(245, 158, 11, 0.32)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(1024, 320, 62, -0.45, 0.45);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(1024, 320, 62, Math.PI - 0.45, Math.PI + 0.45);
    ctx.stroke();

    // Top LCARS panoramic telemetry header strip
    ctx.fillStyle = "rgba(245, 158, 11, 0.85)";
    ctx.fillRect(42, 24, 240, 10);
    ctx.fillStyle = "rgba(56, 189, 248, 0.8)";
    ctx.fillRect(298, 24, 150, 10);
    ctx.fillStyle = "rgba(245, 158, 11, 0.72)";
    ctx.fillRect(1748, 24, 258, 10);

    // Crisp Starfleet status telemetry readouts along top & bottom edges
    ctx.font = "700 22px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "rgba(254, 243, 199, 0.92)";
    ctx.textAlign = "left";
    ctx.fillText("MAIN VIEWER  ·  90° PANORAMIC ARC", 48, 64);

    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(186, 230, 253, 0.85)";
    ctx.fillText("HEADING 000 MARK 0  ·  SECTOR 001  ·  ALL DECKS NOMINAL", 1024, 62);

    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(253, 230, 138, 0.9)";
    ctx.fillText("WARP CORE ONLINE  ·  SHIELDS STANDBY", 2000, 64);

    // Bottom telemetry scale bar
    ctx.fillStyle = "rgba(56, 189, 248, 0.65)";
    ctx.fillRect(42, 608, 380, 7);
    ctx.fillStyle = "rgba(245, 158, 11, 0.78)";
    ctx.fillRect(1560, 608, 446, 7);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
    ctx.lineWidth = 1.5;
    for (let deg = -45; deg <= 45; deg += 5) {
      const tx = 1024 + (deg / 45) * 860;
      const th = deg % 15 === 0 ? 16 : 8;
      ctx.beginPath();
      ctx.moveTo(tx, 598 - th);
      ctx.lineTo(tx, 598);
      ctx.stroke();
    }
  }


  // Subtle distant ringed planet / horizon limb on right panoramic wing.
  // Drawn on a separate layer: visible at impulse, streaks + fades out under warp.
  const planetX = 1520;
  const planetY = 305;
  const planetLayer = document.createElement("canvas");
  planetLayer.width = W;
  planetLayer.height = H;
  const planetCtx = planetLayer.getContext("2d");
  if (planetCtx) {
    const ctx = planetCtx;
    const pGrad = ctx.createRadialGradient(planetX - 28, planetY - 24, 12, planetX, planetY, 92);
    pGrad.addColorStop(0, "#7dd3fc");
    pGrad.addColorStop(0.55, "#1d4ed8");
    pGrad.addColorStop(1, "#050b18");
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.arc(planetX, planetY, 82, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(253, 230, 138, 0.35)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(planetX, planetY, 152, 26, -0.22, 0, Math.PI * 2);
    ctx.stroke();
  }
  const planetAngle = Math.atan2(planetY - CY, planetX - CX);

  // Deterministic layered star population: distant fine starlight, mid streaks, fast foreground streaks
  let seed = 1701;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const stars: WarpStar[] = [];
  const counts = [380, 170, 64];
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < counts[layer]; i++) {
      const n = stars.length;
      stars.push({
        ang: rand() * Math.PI * 2,
        rad: 0.03 + Math.sqrt(rand()) * 1.05,
        layer,
        tint: n % 7 === 0 ? "186,230,253" : n % 11 === 0 ? "253,230,138" : n % 17 === 0 ? "196,181,253" : "255,255,255",
        size: 0.6 + Math.pow(rand(), 3) * (layer === 2 ? 2.6 : 2.0),
        driftDir: rand() < 0.5 ? -1 : 1,
        twinkle: rand() * Math.PI * 2,
      });
    }
  }

  const maxR = Math.hypot(CX, CY) + 40;
  let lastTime = -1;

  const draw = (time: number, warp: number, animate: boolean) => {
    if (!ctx) return;
    const dt = lastTime < 0 ? 0 : Math.min(0.1, Math.max(0, time - lastTime));
    lastTime = time;
    const w = Math.min(1, Math.max(0, warp));
    const ease = w * w * (3 - 2 * w);

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.drawImage(base, 0, 0);
    if (ease > 0.01) {
      ctx.fillStyle = "rgba(1, 3, 10, " + (0.32 * ease).toFixed(3) + ")";
      ctx.fillRect(0, 0, W, H);
    }

    // Planet: fully present at impulse; as warp ramps it streaks radially outward and fades,
    // and is skipped entirely (visible = false) once faded so nothing hangs frozen in the streaks.
    // Dropping back to impulse reverses the same curve, restoring it cleanly.
    const planetT = Math.min(1, Math.max(0, (ease - 0.04) / 0.56));
    const planetPresence = 1 - planetT * planetT * (3 - 2 * planetT);
    if (planetPresence > 0.004) {
      const streak = 1 - planetPresence;
      ctx.save();
      ctx.globalAlpha = planetPresence;
      if (streak > 0.001) {
        const push = streak * 260;
        ctx.translate(planetX + Math.cos(planetAngle) * push, planetY + Math.sin(planetAngle) * push);
        ctx.rotate(planetAngle);
        ctx.scale(1 + streak * 2.6, Math.max(0.2, 1 - streak * 0.6));
        ctx.rotate(-planetAngle);
        ctx.translate(-planetX, -planetY);
      }
      ctx.drawImage(planetLayer, 0, 0);
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    ctx.globalCompositeOperation = "lighter";
    const layerSpeed = [0.16, 0.3, 0.52];
    for (const st of stars) {
      if (animate && dt > 0) {
        // Impulse: gentle lateral drift. Warp: radial acceleration outward.
        st.ang += st.driftDir * 0.012 * (1 - ease) * dt * (1 + st.layer * 0.3);
        const radial = 0.004 * (1 - ease) + layerSpeed[st.layer] * ease * (0.25 + st.rad);
        st.rad += radial * dt;
        if (st.rad > 1.12) {
          st.rad = 0.02 + rand() * 0.05;
          st.ang = rand() * Math.PI * 2;
        }
      }
      const r = st.rad * maxR;
      const ca = Math.cos(st.ang);
      const sa = Math.sin(st.ang);
      const hx = CX + ca * r;
      const hy = CY + sa * r;
      if (hx < -60 || hx > W + 60 || hy < -60 || hy > H + 60) continue;

      const edgeFade = Math.min(1, (1.12 - st.rad) / 0.12);
      const born = Math.min(1, st.rad / 0.08);
      const tw = animate ? 0.85 + 0.15 * Math.sin(time * 2.2 + st.twinkle) : 1;

      if (ease < 0.98) {
        const a = (0.42 + 0.5 * Math.min(1, st.size / 2.4)) * (1 - ease) * edgeFade * tw;
        ctx.fillStyle = "rgba(" + st.tint + "," + a.toFixed(3) + ")";
        ctx.beginPath();
        ctx.arc(hx, hy, st.size * (st.layer === 2 ? 1.15 : 1), 0, Math.PI * 2);
        ctx.fill();
      }

      if (ease > 0.02) {
        const lenFactor = [0.16, 0.3, 0.5][st.layer];
        const len = Math.max(2, r * lenFactor * ease * (0.55 + 0.45 * ease));
        const tx = CX + ca * Math.max(0, r - len);
        const ty = CY + sa * Math.max(0, r - len);
        const headA = (st.layer === 0 ? 0.55 : st.layer === 1 ? 0.8 : 0.95) * ease * edgeFade * born;
        const grad = ctx.createLinearGradient(tx, ty, hx, hy);
        grad.addColorStop(0, "rgba(" + st.tint + ",0)");
        grad.addColorStop(0.55, "rgba(" + st.tint + "," + (headA * 0.35).toFixed(3) + ")");
        grad.addColorStop(1, "rgba(" + st.tint + "," + headA.toFixed(3) + ")");
        ctx.strokeStyle = grad;
        ctx.lineCap = "round";
        ctx.lineWidth =
          (st.layer === 0 ? 1.1 : st.layer === 1 ? 2.0 : 3.2) * (0.6 + 0.4 * ease) + st.size * 0.25;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(hx, hy);
        ctx.stroke();
        const hr = (st.layer === 0 ? 1.0 : st.layer === 1 ? 1.8 : 2.8) * ease;
        ctx.fillStyle = "rgba(255,255,255," + (headA * 0.9).toFixed(3) + ")";
        ctx.beginPath();
        ctx.arc(hx, hy, hr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.drawImage(hud, 0, 0);
  };

  draw(0, 0, false);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  // Flip horizontally so concave inner CylinderGeometry surface reads left-to-right cleanly
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.x = -1;
  tex.offset.x = 1;
  return { tex, draw };
}

/** Procedural glowing neon dancefloor tile grid for Bridge Disco Mode. */
function makeDiscoFloorTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 512, 512);
    const cols = ["#ec4899", "#38bdf8", "#a855f7", "#facc15", "#34d399"];
    const cell = 64;
    for (let gx = 0; gx < 8; gx++) {
      for (let gy = 0; gy < 8; gy++) {
        const dx = gx * cell + cell / 2 - 256;
        const dy = gy * cell + cell / 2 - 256;
        if (Math.hypot(dx, dy) > 235) continue;
        const col = cols[(gx * 3 + gy * 5) % cols.length];
        ctx.fillStyle = col;
        ctx.globalAlpha = 0.28;
        ctx.fillRect(gx * cell + 5, gy * cell + 5, cell - 10, cell - 10);
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(gx * cell + 5, gy * cell + 5, cell - 10, cell - 10);
      }
    }
    ctx.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds cohesive 60 FPS Starfleet starship interior bulkheads, vertical ribs,
 * overhead framing arches, recessed cove lighting, deck trim, and LCARS wall accents.
 *
 * STRICT EXEMPTION: Caller must NOT invoke this when preset.holodeckGrid === true
 * (Holodeck and Deck 7 Fab Lab remain 100% exempt with their untouched gold grid walls).
 *
 * On Deck 6 (env-comms), only the lower perimeter observatory ring wall is built
 * so the upper celestial dome & 8,920 BSC5 stars remain completely unobstructed.
 */
export interface StarfleetDetailColumnOptions {
  height?: number;
  radius?: number;
  hullHex: number;
  ribHex: number;
  accentHex: number;
  secondaryHex: number;
}

/**
 * Builds a rich Starfleet architectural structural column with vertical fluting ribs,
 * recessed conduit seams, stepped beveled base pedestal & ceiling cap, metallic collar rings,
 * and subtle division-colored LCARS status trims.
 */
export function buildStarfleetDetailColumn(opts: StarfleetDetailColumnOptions): THREE.Group {
  const height = opts.height ?? 4.65;
  const radius = opts.radius ?? 0.3;
  const col = new THREE.Group();
  col.name = "starfleet-detail-column";

  const hullMat = new THREE.MeshStandardMaterial({
    color: opts.hullHex,
    roughness: 0.44,
    metalness: 0.52,
  });
  const ribMat = new THREE.MeshStandardMaterial({
    color: opts.ribHex,
    roughness: 0.36,
    metalness: 0.68,
  });
  const seamMat = new THREE.MeshStandardMaterial({
    color: 0x101722,
    roughness: 0.6,
    metalness: 0.45,
  });
  const accentMat = new THREE.MeshBasicMaterial({
    color: opts.accentHex,
    transparent: true,
    opacity: 0.9,
  });
  const secondaryMat = new THREE.MeshBasicMaterial({
    color: opts.secondaryHex,
    transparent: true,
    opacity: 0.78,
  });

  // 1. Stepped octagonal beveled base pedestal
  const baseFoot = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.38, radius * 1.56, 0.2, 8),
    ribMat
  );
  baseFoot.position.y = 0.1;
  col.add(baseFoot);

  const baseStep = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.18, radius * 1.36, 0.18, 8),
    hullMat
  );
  baseStep.position.y = 0.29;
  col.add(baseStep);

  const baseGlow = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 1.24, 0.018, 8, 24),
    accentMat
  );
  baseGlow.rotation.x = Math.PI / 2;
  baseGlow.position.y = 0.38;
  col.add(baseGlow);

  // 2. Main structural column core shaft
  const shaftH = height - 0.74;
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.92, radius * 0.96, shaftH, 16),
    hullMat
  );
  shaft.position.y = 0.38 + shaftH / 2;
  col.add(shaft);

  // 3. 8 radial architectural vertical ribs/fluting + recessed conduit seams between them
  const ribCount = 8;
  const ribGeo = new THREE.BoxGeometry(radius * 0.22, shaftH - 0.08, radius * 0.24);
  const seamGeo = new THREE.BoxGeometry(radius * 0.08, shaftH - 0.16, radius * 0.1);
  for (let i = 0; i < ribCount; i++) {
    const a = (i / ribCount) * Math.PI * 2;
    const rib = new THREE.Mesh(ribGeo, ribMat);
    rib.position.set(
      Math.sin(a) * (radius * 0.96),
      0.38 + shaftH / 2,
      Math.cos(a) * (radius * 0.96)
    );
    rib.rotation.y = a;
    col.add(rib);

    const midA = ((i + 0.5) / ribCount) * Math.PI * 2;
    const seam = new THREE.Mesh(seamGeo, seamMat);
    seam.position.set(
      Math.sin(midA) * (radius * 0.92),
      0.38 + shaftH / 2,
      Math.cos(midA) * (radius * 0.92)
    );
    seam.rotation.y = midA;
    col.add(seam);
  }

  // 4. Metallic horizontal structural collar rings along shaft
  for (const frac of [0.24, 0.52, 0.8]) {
    const cy = 0.38 + shaftH * frac;
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.14, radius * 1.14, 0.11, 16),
      ribMat
    );
    collar.position.y = cy;
    col.add(collar);

    const trimRing = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 1.15, 0.014, 8, 24),
      frac === 0.52 ? accentMat : secondaryMat
    );
    trimRing.rotation.x = Math.PI / 2;
    trimRing.position.y = cy;
    col.add(trimRing);
  }

  // 5. Recessed vertical glowing LCARS status strips on 4 cardinal faces
  const stripGeo = new THREE.BoxGeometry(radius * 0.11, shaftH * 0.72, 0.025);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 8;
    const strip = new THREE.Mesh(stripGeo, i % 2 === 0 ? accentMat : secondaryMat);
    strip.position.set(
      Math.sin(a) * (radius * 0.98),
      0.38 + shaftH / 2,
      Math.cos(a) * (radius * 0.98)
    );
    strip.rotation.y = a;
    col.add(strip);
  }

  // 6. Stepped beveled ceiling capital & header collar
  const capStep = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.38, radius * 1.16, 0.18, 8),
    hullMat
  );
  capStep.position.y = height - 0.27;
  col.add(capStep);

  const capTop = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.56, radius * 1.38, 0.18, 8),
    ribMat
  );
  capTop.position.y = height - 0.09;
  col.add(capTop);

  const capGlow = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 1.24, 0.018, 8, 24),
    accentMat
  );
  capGlow.rotation.x = Math.PI / 2;
  capGlow.position.y = height - 0.36;
  col.add(capGlow);

  return col;
}

export function buildStarfleetBulkheadLayer(
  deckId: DeckId,
  presetKey: RoomPresetKey,
  palette: PresetPalette,
  roomRadius: number,
  roomHeight: number
): StarfleetBulkheadRuntime {
  const group = new THREE.Group();
  group.name = "starfleet-bulkhead-interior";
  const textures: THREE.Texture[] = [];

  const isBridge = deckId === "bridge" || presetKey === "bridge-command";
  const isEnvComms = deckId === "env-comms";
  const isEngineering = deckId === "engineering";
  const isCrewCore = deckId === "crew-computer" || presetKey === "crew-computer-core";

  // Starfleet department-keyed architectural colors per deck
  const panelColorHex = isBridge
    ? 0xd6cbbd // Command Gold: warm champagne/taupe Starfleet Bridge bulkhead
    : isCrewCore
      ? 0xd4e2eb // Operations/Medical Silver-Teal: bright architectural Starfleet room
      : isEngineering
        ? 0x2e251f // Engineering Amber/Copper: warm gunmetal-bronze hull
        : isEnvComms
          ? 0x132b40 // Science Blue/Cyan: deep observatory steel-blue
          : palette.wallHex;

  const ribColorHex = isBridge
    ? 0x8d7e6c // Brushed Command gold-bronze ribs
    : isCrewCore
      ? 0x8099ab // Brushed Starfleet silver-slate ribs
      : isEngineering
        ? 0x85532d // Brushed Engineering copper-bronze ribs
        : isEnvComms
          ? 0x25587c // Science steel-blue ribs
          : palette.ribHex;

  const coveColorHex = isBridge
    ? 0xfff3dc // Warm architectural Starfleet daylight cove
    : isCrewCore
      ? 0xccfbf1 // Bright crisp Medical/Ops silver-teal cove daylight
      : isEngineering
        ? 0xf59e0b // Engineering Amber/Copper cove strips
        : isEnvComms
          ? 0x38bdf8 // Science Blue/Cyan lower perimeter horizon strip
          : palette.accentHex;

  const lcarsPrimaryHex = isEngineering
    ? 0xf59e0b
    : isCrewCore
      ? 0x2dd4bf
      : isEnvComms
        ? 0x38bdf8
        : palette.accentHex;
  const lcarsSecondaryHex = isEngineering
    ? 0xd97706
    : isCrewCore
      ? 0x94a3b8
      : isEnvComms
        ? 0x22d3ee
        : palette.secondaryHex;

  const wallTex = makeBulkheadWallTexture(panelColorHex, ribColorHex, coveColorHex);
  const floorTex = makeDeckFloorTexture(palette.floorHex, ribColorHex, isBridge);
  textures.push(wallTex, floorTex);

  // Shared materials (low draw calls, crisp specular response)
  const panelMat = new THREE.MeshStandardMaterial({
    color: panelColorHex,
    roughness: isBridge || isCrewCore ? 0.54 : 0.48,
    metalness: isBridge || isCrewCore ? 0.22 : 0.45,
  });
  const ribMat = new THREE.MeshStandardMaterial({
    color: ribColorHex,
    roughness: 0.42,
    metalness: 0.62,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: isBridge ? 0xc2a16b : isCrewCore ? 0x94b4c4 : isEngineering ? 0xb4692e : isEnvComms ? 0x38bdf8 : palette.ribHex,
    roughness: 0.35,
    metalness: 0.72,
  });
  const upperCoveMat = new THREE.MeshBasicMaterial({
    color: coveColorHex,
    transparent: true,
    opacity: isBridge ? 0.92 : 0.75,
  });
  const lowerCoveMat = new THREE.MeshBasicMaterial({
    color: isEngineering ? 0xd97706 : isCrewCore ? 0x2dd4bf : coveColorHex,
    transparent: true,
    opacity: isBridge || isCrewCore ? 0.78 : 0.68,
  });
  const lcarsMatA = new THREE.MeshBasicMaterial({
    color: lcarsPrimaryHex,
    transparent: true,
    opacity: 0.88,
  });
  const lcarsMatB = new THREE.MeshBasicMaterial({
    color: lcarsSecondaryHex,
    transparent: true,
    opacity: 0.82,
  });

  // 1. Perimeter architectural ribs + layered beveled bulkhead panels
  const ribCount = 12;
  const wallTopY = isEnvComms ? 2.02 : roomHeight;
  const ribGeo = new THREE.BoxGeometry(0.24, wallTopY, 0.32);
  const ribCapGeo = new THREE.BoxGeometry(0.32, 0.16, 0.38);
  const panelWidth = (2 * Math.PI * (roomRadius - 0.14)) / ribCount - 0.28;
  const lowerPlateH = isEnvComms ? 1.55 : 1.7;
  const lowerPlateGeo = new THREE.BoxGeometry(panelWidth * 0.92, lowerPlateH, 0.08);
  const upperPlateGeo = new THREE.BoxGeometry(panelWidth * 0.92, 1.85, 0.07);
  const lcarsBarGeo = new THREE.BoxGeometry(panelWidth * 0.52, 0.075, 0.035);
  const lcarsPillGeo = new THREE.BoxGeometry(panelWidth * 0.22, 0.075, 0.035);

  for (let i = 0; i < ribCount; i++) {
    const angle = (i / ribCount) * Math.PI * 2;
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);

    // Structural vertical rib
    const rib = new THREE.Mesh(ribGeo, ribMat);
    rib.position.set(sinA * (roomRadius - 0.18), wallTopY / 2, cosA * (roomRadius - 0.18));
    rib.rotation.y = angle;
    group.add(rib);

    // Rib base & capital bracket
    const foot = new THREE.Mesh(ribCapGeo, trimMat);
    foot.position.set(sinA * (roomRadius - 0.2), 0.08, cosA * (roomRadius - 0.2));
    foot.rotation.y = angle;
    group.add(foot);

    const cap = new THREE.Mesh(ribCapGeo, trimMat);
    cap.position.set(sinA * (roomRadius - 0.2), wallTopY - 0.08, cosA * (roomRadius - 0.2));
    cap.rotation.y = angle;
    group.add(cap);

    // Mid-bay beveled hull plates & LCARS accents (between rib i and rib i+1)
    const midAngle = ((i + 0.5) / ribCount) * Math.PI * 2;
    const mSin = Math.sin(midAngle);
    const mCos = Math.cos(midAngle);

    // Skip the full 90-degree forward arc on Bridge so the unified curved viewscreen sits cleanly unobstructed
    const isForwardCenterBay = isBridge && mCos < -0.64;

    if (!isForwardCenterBay) {
      const lowerPlate = new THREE.Mesh(lowerPlateGeo, panelMat);
      lowerPlate.position.set(
        mSin * (roomRadius - 0.09),
        isEnvComms ? 0.92 : 1.15,
        mCos * (roomRadius - 0.09)
      );
      lowerPlate.rotation.y = midAngle;
      group.add(lowerPlate);

      if (!isEnvComms) {
        const upperPlate = new THREE.Mesh(upperPlateGeo, panelMat);
        upperPlate.position.set(mSin * (roomRadius - 0.09), 3.65, mCos * (roomRadius - 0.09));
        upperPlate.rotation.y = midAngle;
        group.add(upperPlate);
      }

      // LCARS-inspired horizontal accent bars along mid-wall
      const barY = isEnvComms ? 1.72 : 2.18;
      const barR = roomRadius - 0.16;
      const barMain = new THREE.Mesh(lcarsBarGeo, i % 2 === 0 ? lcarsMatA : lcarsMatB);
      barMain.position.set(mSin * barR, barY, mCos * barR);
      barMain.rotation.y = midAngle;
      group.add(barMain);

      const pillOffset = panelWidth * 0.35;
      const tangentX = mCos;
      const tangentZ = -mSin;
      const barPill = new THREE.Mesh(lcarsPillGeo, i % 2 === 0 ? lcarsMatB : lcarsMatA);
      barPill.position.set(
        mSin * barR + tangentX * pillOffset * 0.52,
        barY + 0.11,
        mCos * barR + tangentZ * pillOffset * 0.52
      );
      barPill.rotation.y = midAngle;
      group.add(barPill);
    }

    // Overhead curved framing arch sweeping from rib to central ceiling ring (full-height decks only)
    if (!isEnvComms) {
      const archLen = roomRadius - 2.95;
      const archBeam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, archLen), ribMat);
      const midR = 2.95 + archLen / 2;
      archBeam.position.set(sinA * midR, roomHeight - 0.12, cosA * midR);
      archBeam.rotation.y = angle;
      group.add(archBeam);
    }
  }

  // 2. Continuous horizontal bulkhead rails & recessed cove light strips
  const lowerKickRail = new THREE.Mesh(
    new THREE.TorusGeometry(roomRadius - 0.22, 0.055, 8, 48),
    trimMat
  );
  lowerKickRail.rotation.x = Math.PI / 2;
  lowerKickRail.position.y = 0.06;
  group.add(lowerKickRail);

  const lowerCoveStrip = new THREE.Mesh(
    new THREE.TorusGeometry(roomRadius - 0.25, 0.024, 8, 48),
    lowerCoveMat
  );
  lowerCoveStrip.rotation.x = Math.PI / 2;
  lowerCoveStrip.position.y = 0.2;
  group.add(lowerCoveStrip);

  if (isEnvComms) {
    // Deck 6 Observatory lower-wall parapet cap + subtle horizon accent strip (upper dome 100% open!)
    const parapetCap = new THREE.Mesh(
      new THREE.TorusGeometry(roomRadius - 0.18, 0.09, 10, 48),
      trimMat
    );
    parapetCap.rotation.x = Math.PI / 2;
    parapetCap.position.y = 2.04;
    group.add(parapetCap);

    const horizonGlow = new THREE.Mesh(
      new THREE.TorusGeometry(roomRadius - 0.26, 0.024, 8, 48),
      upperCoveMat
    );
    horizonGlow.rotation.x = Math.PI / 2;
    horizonGlow.position.y = 1.94;
    group.add(horizonGlow);
  } else {
    // Upper ceiling cove light ring + structural cornice
    const upperCornice = new THREE.Mesh(
      new THREE.TorusGeometry(roomRadius - 0.24, 0.08, 10, 48),
      ribMat
    );
    upperCornice.rotation.x = Math.PI / 2;
    upperCornice.position.y = roomHeight - 0.12;
    group.add(upperCornice);

    const upperCoveStrip = new THREE.Mesh(
      new THREE.TorusGeometry(roomRadius - 0.34, 0.03, 8, 48),
      upperCoveMat
    );
    upperCoveStrip.rotation.x = Math.PI / 2;
    upperCoveStrip.position.y = roomHeight - 0.22;
    group.add(upperCoveStrip);

    // Central ceiling illumination halo ring
    const oculusRing = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.09, 12, 48), trimMat);
    oculusRing.rotation.x = Math.PI / 2;
    oculusRing.position.y = roomHeight - 0.12;
    group.add(oculusRing);

    const oculusGlow = new THREE.Mesh(new THREE.TorusGeometry(2.78, 0.035, 8, 48), upperCoveMat);
    oculusGlow.rotation.x = Math.PI / 2;
    oculusGlow.position.y = roomHeight - 0.16;
    group.add(oculusGlow);
  }

  // 3. Subtle concentric deck floor architectural trim rings
  for (const r of [3.35, 5.75]) {
    const floorRing = new THREE.Mesh(new THREE.RingGeometry(r - 0.035, r + 0.035, 48), trimMat);
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = 0.012;
    group.add(floorRing);
  }

  // 3b. Crew Core bright Starfleet architectural ceiling skylight & overhead daylight fill
  if (isCrewCore) {
    const coreSkylightMat = new THREE.MeshBasicMaterial({
      color: 0xe6fffb,
      transparent: true,
      opacity: 0.76,
    });
    const coreSkylight = new THREE.Mesh(new THREE.CircleGeometry(2.76, 40), coreSkylightMat);
    coreSkylight.rotation.x = Math.PI / 2;
    coreSkylight.position.y = roomHeight - 0.08;
    group.add(coreSkylight);

    const coreOverheadFill = new THREE.PointLight(0xf0fdfa, 1.55, 20);
    coreOverheadFill.position.set(0, roomHeight - 0.55, 0.4);
    group.add(coreOverheadFill);

    const coreRimFill = new THREE.HemisphereLight(0xe2f8f5, 0x3b5266, 0.95);
    group.add(coreRimFill);
  }

  // 4. Bridge-only architectural elements: Starfleet skylight, tactical horseshoe arch,
  //    helm/ops forward consoles, forward viewscreen, and Disco strobe dancefloor overlay
  let bridgeSkylightMat: THREE.MeshBasicMaterial | null = null;
  let bridgeDiscoFloorMat: THREE.MeshBasicMaterial | null = null;
  let bridgeArchGroup: THREE.Group | null = null;
  let bridgeWarmLight: THREE.PointLight | null = null;
  let bridgeViewscreenMesh: THREE.Mesh | undefined;
  let bridgeViewscreen: BridgeViewscreenRuntime | null = null;
  let bridgeWarpLevel = 0;
  let bridgeWarpLastElapsed = -1;

  if (isBridge) {
    // Warm luminous architectural ceiling oculus (bright in Normal Mode, dims off in Disco Mode)
    bridgeSkylightMat = new THREE.MeshBasicMaterial({
      color: 0xfff8eb,
      transparent: true,
      opacity: 0.72,
    });
    const skylight = new THREE.Mesh(new THREE.CircleGeometry(2.76, 40), bridgeSkylightMat);
    skylight.rotation.x = Math.PI / 2;
    skylight.position.y = roomHeight - 0.08;
    group.add(skylight);

    // Extra soft warm overhead fill for bright Starfleet Bridge Normal Mode
    bridgeWarmLight = new THREE.PointLight(0xfff4df, 1.4, 18);
    bridgeWarmLight.position.set(0, roomHeight - 0.6, 0.2);
    group.add(bridgeWarmLight);

    // Signature Starfleet Bridge architectural group
    bridgeArchGroup = new THREE.Group();
    bridgeArchGroup.name = "starfleet-bridge-architecture";
    group.add(bridgeArchGroup);

    const woodBronzeMat = new THREE.MeshStandardMaterial({
      color: 0x8c5a36, // Warm TNG-inspired brushed wood/bronze horseshoe rail
      roughness: 0.36,
      metalness: 0.42,
    });
    const consoleHullMat = new THREE.MeshStandardMaterial({
      color: 0xbeb3a3, // Clean warm Starfleet console housing
      roughness: 0.48,
      metalness: 0.32,
    });
    const consoleDarkMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.5,
      metalness: 0.55,
    });

    // A. Curved Starfleet Tactical Horseshoe Arch framing the command well behind the crew
    const horseshoeRadius = 2.65;
    const horseshoeZ = 0.25;
    const horseshoeCurve = new THREE.TorusGeometry(horseshoeRadius, 0.11, 14, 48, Math.PI * 0.92);
    const horseshoeRail = new THREE.Mesh(horseshoeCurve, woodBronzeMat);
    horseshoeRail.rotation.x = Math.PI / 2;
    horseshoeRail.rotation.z = Math.PI * 0.04;
    horseshoeRail.position.set(0, 1.18, horseshoeZ);
    bridgeArchGroup.add(horseshoeRail);

    // Recessed LCARS amber tactical strip along the top of the horseshoe rail
    const horseshoeGlow = new THREE.Mesh(
      new THREE.TorusGeometry(horseshoeRadius, 0.028, 8, 48, Math.PI * 0.86),
      lcarsMatA
    );
    horseshoeGlow.rotation.x = Math.PI / 2;
    horseshoeGlow.rotation.z = Math.PI * 0.07;
    horseshoeGlow.position.set(0, 1.29, horseshoeZ);
    bridgeArchGroup.add(horseshoeGlow);

    // Angled support pylons for the horseshoe arch
    for (const angDeg of [16, 62, 118, 164]) {
      const a = (angDeg * Math.PI) / 180;
      const px = Math.cos(a) * horseshoeRadius;
      const pz = horseshoeZ + Math.sin(a) * horseshoeRadius;
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.18, 0.22), consoleHullMat);
      pylon.position.set(px, 0.59, pz);
      pylon.rotation.y = -a + Math.PI / 2;
      bridgeArchGroup.add(pylon);
    }

    // B. Flanking Perimeter Architectural LCARS Wing Consoles (clear of the 12 forward-facing crew stations)
    const lcarsHelmTex = makeLcarsConsoleTexture("#f59e0b", "#38bdf8");
    const lcarsOpsTex = makeLcarsConsoleTexture("#38bdf8", "#fb923c");
    textures.push(lcarsHelmTex, lcarsOpsTex);

    const buildForwardConsole = (side: -1 | 1, tex: THREE.CanvasTexture) => {
      const cg = new THREE.Group();
      cg.position.set(side * 4.25, 0, -2.55);
      cg.rotation.y = side * -0.82;

      const base = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.72, 0.52), consoleHullMat);
      base.position.set(0, 0.36, 0);
      cg.add(base);

      const desk = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.14, 0.68), consoleDarkMat);
      desk.position.set(0, 0.78, -0.02);
      desk.rotation.x = 0.28;
      cg.add(desk);

      const screenMat = new THREE.MeshBasicMaterial({ map: tex });
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 0.56), screenMat);
      screen.position.set(0, 0.86, 0.01);
      screen.rotation.x = -Math.PI / 2 + 0.28;
      cg.add(screen);

      const accent = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.045, 0.05), woodBronzeMat);
      accent.position.set(0, 0.58, 0.26);
      cg.add(accent);

      return cg;
    };
    bridgeArchGroup.add(buildForwardConsole(-1, lcarsHelmTex));
    bridgeArchGroup.add(buildForwardConsole(1, lcarsOpsTex));

    // C. ONE Unified 90-Degree Wraparound Curved Panoramic Viewscreen across the forward (-Z) bulkhead
    const viewscreen = makeViewscreenTexture();
    const viewscreenTex = viewscreen.tex;
    bridgeViewscreen = viewscreen;
    textures.push(viewscreenTex);
    const vsGroup = new THREE.Group();
    vsGroup.name = "bridge-curved-90deg-viewscreen";
    const vsRadius = roomRadius - 0.36;
    const vsHeight = 2.68;
    const vsCenterY = 2.68;
    const arcSpan = Math.PI / 2; // 90 degrees
    const arcStart = Math.PI - arcSpan / 2; // centered on -Z (theta = PI in Three.js CylinderGeometry)

    // Beveled dark-hull curved backing housing (slightly wider & taller than screen)
    const vsBack = new THREE.Mesh(
      new THREE.CylinderGeometry(vsRadius + 0.08, vsRadius + 0.08, vsHeight + 0.32, 48, 1, true, arcStart - 0.035, arcSpan + 0.07),
      new THREE.MeshStandardMaterial({ color: 0x162030, roughness: 0.45, metalness: 0.65, side: THREE.BackSide })
    );
    vsBack.position.y = vsCenterY;
    vsGroup.add(vsBack);

    // Curved inner panoramic screen mesh
    const vsScreenMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(vsRadius, vsRadius, vsHeight, 56, 1, true, arcStart, arcSpan),
      new THREE.MeshBasicMaterial({ map: viewscreenTex, side: THREE.BackSide })
    );
    vsScreenMesh.position.y = vsCenterY;
    vsScreenMesh.name = "bridge-panoramic-viewscreen-surface";
    vsGroup.add(vsScreenMesh);
    bridgeViewscreenMesh = vsScreenMesh;

    // Curved top & bottom beveled Starfleet Command Gold/Bronze frame arcs
    const frameArcStart = Math.PI + Math.PI / 4; // TorusGeometry lies in XY -> after rotX(PI/2), angle PI/2 is +Z, 3*PI/2 is -Z
    for (const dy of [vsHeight / 2 + 0.12, -(vsHeight / 2 + 0.12)]) {
      const bezelArc = new THREE.Mesh(
        new THREE.TorusGeometry(vsRadius - 0.02, 0.095, 12, 56, arcSpan + 0.08),
        woodBronzeMat
      );
      bezelArc.rotation.x = Math.PI / 2;
      bezelArc.rotation.z = frameArcStart - 0.04;
      bezelArc.position.y = vsCenterY + dy;
      vsGroup.add(bezelArc);

      const glowArc = new THREE.Mesh(
        new THREE.TorusGeometry(vsRadius - 0.08, 0.022, 8, 56, arcSpan + 0.02),
        lcarsMatA
      );
      glowArc.rotation.x = Math.PI / 2;
      glowArc.rotation.z = frameArcStart - 0.01;
      glowArc.position.y = vsCenterY + (dy > 0 ? dy - 0.08 : dy + 0.08);
      vsGroup.add(glowArc);
    }

    // Left & right vertical beveled pilasters framing the 90° panoramic arc
    for (const endAngle of [arcStart - 0.03, arcStart + arcSpan + 0.03]) {
      const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.24, vsHeight + 0.42, 0.3), woodBronzeMat);
      pilaster.position.set(
        Math.sin(endAngle) * (vsRadius - 0.02),
        vsCenterY,
        Math.cos(endAngle) * (vsRadius - 0.02)
      );
      pilaster.rotation.y = endAngle;
      vsGroup.add(pilaster);
    }

    bridgeArchGroup.add(vsGroup);

        // D. Glowing Disco Strobe Dancefloor Overlay (strictly invisible in Normal Mode, fades in for Disco!)
    const discoFloorTex = makeDiscoFloorTexture();
    textures.push(discoFloorTex);
    bridgeDiscoFloorMat = new THREE.MeshBasicMaterial({
      map: discoFloorTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const discoFloor = new THREE.Mesh(new THREE.CircleGeometry(3.55, 40), bridgeDiscoFloorMat);
    discoFloor.rotation.x = -Math.PI / 2;
    discoFloor.position.set(0, 0.022, -0.6);
    discoFloor.name = "bridge-disco-dancefloor";
    group.add(discoFloor);
  }

  // Reusable color scratchpad for zero-allocation Bridge Normal <-> Disco interpolation
  const colNormalBg = new THREE.Color(palette.bgHex);
  const colDiscoBg = new THREE.Color(0x05030d);
  const colNormalFog = new THREE.Color(palette.fogHex);
  const colDiscoFog = new THREE.Color(0x070414);
  const colNormalWall = new THREE.Color(0xffffff);
  const colDiscoWall = new THREE.Color(0x1b2042);
  const colNormalPanel = new THREE.Color(panelColorHex);
  const colDiscoPanel = new THREE.Color(0x131836);
  const colNormalFloor = new THREE.Color(0xffffff);
  const colDiscoFloor = new THREE.Color(0x141833);
  const colNormalCeiling = new THREE.Color(0x9aa4b2);
  const colDiscoCeiling = new THREE.Color(0x060914);
  const colNormalKey = new THREE.Color(palette.keyLightHex);
  const colDiscoKey = new THREE.Color(0x7c3aed);
  const colNormalRim = new THREE.Color(palette.rimLightHex);
  const colDiscoRim = new THREE.Color(0x22d3ee);
  const colNormalCove = new THREE.Color(coveColorHex);
  const colDiscoCove = new THREE.Color(0xe879f9);
  const colScratch = new THREE.Color();

  const setBridgeDiscoProgress: StarfleetBulkheadRuntime["setBridgeDiscoProgress"] = (
    rawP,
    scene,
    lights,
    shellMats
  ) => {
    if (!isBridge) return;
    const p = Math.max(0, Math.min(1, rawP));

    if (scene.background instanceof THREE.Color) {
      scene.background.copy(colNormalBg).lerp(colDiscoBg, p);
    } else {
      scene.background = colScratch.copy(colNormalBg).lerp(colDiscoBg, p).clone();
    }
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(colNormalFog).lerp(colDiscoFog, p);
      scene.fog.density = 0.028 + 0.024 * p;
    }

    lights.ambient.intensity = THREE.MathUtils.lerp(palette.ambientIntensity, 0.28, p);
    lights.keyLight.color.copy(colNormalKey).lerp(colDiscoKey, p);
    lights.keyLight.intensity = THREE.MathUtils.lerp(palette.keyLightIntensity, 0.48, p);
    lights.rimLight.color.copy(colNormalRim).lerp(colDiscoRim, p);
    lights.rimLight.intensity = THREE.MathUtils.lerp(palette.rimLightIntensity, 0.65, p);

    if (bridgeWarmLight) {
      bridgeWarmLight.intensity = THREE.MathUtils.lerp(1.4, 0.0, p);
    }

    shellMats.wallMat.color.copy(colNormalWall).lerp(colDiscoWall, p);
    shellMats.floorMat.color.copy(colNormalFloor).lerp(colDiscoFloor, p);
    shellMats.ceilingMat.color.copy(colNormalCeiling).lerp(colDiscoCeiling, p);
    panelMat.color.copy(colNormalPanel).lerp(colDiscoPanel, p);

    upperCoveMat.color.copy(colNormalCove).lerp(colDiscoCove, p);
    upperCoveMat.opacity = THREE.MathUtils.lerp(0.92, 0.65, p);
    lowerCoveMat.color.copy(colNormalCove).lerp(colDiscoRim, p);

    if (bridgeSkylightMat) {
      bridgeSkylightMat.opacity = THREE.MathUtils.lerp(0.72, 0.02, p);
    }
    if (bridgeDiscoFloorMat) {
      bridgeDiscoFloorMat.opacity = p * 0.85;
    }
  };

  const update: StarfleetBulkheadRuntime["update"] = (elapsed, discoProgress, reducedMotion) => {
    if (isBridge && bridgeViewscreen) {
      const dt = bridgeWarpLastElapsed < 0 ? 0 : Math.min(0.1, Math.max(0, elapsed - bridgeWarpLastElapsed));
      bridgeWarpLastElapsed = elapsed;
      // Smooth ramp-up / ramp-down (~1.6 s) between impulse and full warp
      const k = reducedMotion ? 1 : 1 - Math.exp(-dt / 0.55);
      bridgeWarpLevel += (bridgeWarpTarget - bridgeWarpLevel) * k;
      if (Math.abs(bridgeWarpTarget - bridgeWarpLevel) < 0.002) bridgeWarpLevel = bridgeWarpTarget;
      bridgeViewscreen.draw(elapsed, bridgeWarpLevel, !reducedMotion);
      bridgeViewscreen.tex.needsUpdate = true;
    }
    if (!isBridge || !bridgeDiscoFloorMat) return;
    if (discoProgress <= 0.01) {
      bridgeDiscoFloorMat.opacity = 0;
      return;
    }
    const pulse = reducedMotion ? 0.72 : 0.62 + 0.32 * Math.sin(elapsed * 6.2);
    bridgeDiscoFloorMat.opacity = discoProgress * pulse;
  };

  return {
    group,
    wallTex,
    floorTex,
    viewscreenMesh: bridgeViewscreenMesh,
    disposables: { textures },
    setBridgeDiscoProgress,
    update,
  };
}

export function disposeStarfleetBulkheadLayer(runtime: StarfleetBulkheadRuntime): void {
  runtime.group.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => m.dispose());
    }
  });
  for (const tex of runtime.disposables.textures) {
    tex.dispose();
  }
}
