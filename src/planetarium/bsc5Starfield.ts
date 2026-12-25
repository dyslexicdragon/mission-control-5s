import * as THREE from "three";
import {
  MOCK_SKY_EPOCH_ISO,
  equatorialToHorizontal,
} from "./skyProjection";

/**
 * Real 1:1 naked-eye sky for Deck 6 Stellar Cartography.
 * Source: HYG database v4.1 (astronexus), which merges the Yale Bright Star Catalog (BSC5)
 * with Hipparcos/Gliese; every star with V mag <= 6.5 (8,920 real stars), Sun excluded.
 * Asset: /deck6/stars-bsc5.json = compact array of [raDeg, decDeg, vMag, bMinusV] (J2000).
 */
export const BSC5_ASSET_URL = "/deck6/stars-bsc5.json";

export type Bsc5Row = [number, number, number, number];

let catalogPromise: Promise<Bsc5Row[]> | null = null;

export function loadBsc5Catalog(): Promise<Bsc5Row[]> {
  if (!catalogPromise) {
    catalogPromise = fetch(BSC5_ASSET_URL)
      .then((r) => (r.ok ? (r.json() as Promise<unknown>) : Promise.reject(new Error("bsc5 " + r.status))))
      .then((data) => {
        if (!Array.isArray(data)) return [];
        return data.filter(
          (row): row is Bsc5Row =>
            Array.isArray(row) && row.length >= 4 && row.every((v) => typeof v === "number" && Number.isFinite(v))
        );
      })
      .catch(() => {
        catalogPromise = null;
        return [];
      });
  }
  return catalogPromise;
}

/** Sky epoch used by skyProjection for the same config: mock = fixed clear winter evening, live = now. */
export function skyEpochFor(liveSky: boolean): Date {
  return liveSky ? new Date() : new Date(MOCK_SKY_EPOCH_ISO);
}

/** B-V colour index -> approximate stellar RGB (O/B blue-white ... M red-orange), normalised to max 1. */
export function bvToRgb(bv: number): [number, number, number] {
  const b = Math.max(-0.4, Math.min(2.0, bv));
  // Ballesteros (2012) B-V -> effective temperature
  const t = 4600 * (1 / (0.92 * b + 1.7) + 1 / (0.92 * b + 0.62));
  const k = t / 100;
  let r: number;
  let g: number;
  let bl: number;
  if (k <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(k) - 161.1195681661;
  } else {
    r = 329.698727446 * Math.pow(k - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(k - 60, -0.0755148492);
  }
  if (k >= 66) bl = 255;
  else if (k <= 19) bl = 0;
  else bl = 138.5177312231 * Math.log(k - 10) - 305.0447927307;
  const clamp = (v: number) => Math.max(0, Math.min(255, v)) / 255;
  // Slightly soften saturation so faint stars stay legible on the dark holographic sky
  const soft = (v: number) => 0.18 + 0.82 * clamp(v);
  const rgb: [number, number, number] = [soft(r), soft(g), soft(bl)];
  const m = Math.max(rgb[0], rgb[1], rgb[2]);
  return [rgb[0] / m, rgb[1] / m, rgb[2] / m];
}

const STAR_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aBright;
  attribute float aPhase;
  uniform float uPixelRatio;
  uniform float uTime;
  uniform float uTwinkle;
  varying vec3 vColor;
  varying float vBright;
  void main() {
    vColor = color;
    vBright = aBright;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 1.0 - uTwinkle * 0.05 * (0.5 + 0.5 * sin(uTime * 1.7 + aPhase));
    gl_PointSize = aSize * uPixelRatio * tw;
  }
`;

const STAR_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vBright;
  void main() {
    vec2 p = gl_PointCoord - vec2(0.5);
    float d = length(p) * 2.0;
    if (d > 1.0) discard;
    float core = 1.0 - smoothstep(0.0, 0.55, d);
    float glow = pow(max(0.0, 1.0 - d), 2.2) * 0.55;
    float a = min(1.0, core + glow) * vBright;
    if (a < 0.012) discard;
    vec3 col = mix(vColor, vec3(1.0), core * 0.45 * smoothstep(0.35, 1.0, vBright));
    gl_FragColor = vec4(col, a);
  }
`;

/** Logarithmic (Pogson) brightness: flux ratio 10^(-0.4 dm) mapped to perceived size/alpha. */
function magToSizePx(mag: number): number {
  const flux = Math.pow(10, -0.4 * (mag - 6.5)); // 1 at mag 6.5, ~1585 at Sirius
  return Math.max(1.6, Math.min(11.5, 1.5 + 1.25 * Math.log2(flux + 1)));
}
function magToAlpha(mag: number): number {
  const flux = Math.pow(10, -0.4 * (mag - 6.5));
  return Math.max(0.32, Math.min(1.0, 0.34 + 0.1 * Math.log2(flux + 1)));
}

export interface Bsc5Placement {
  /** Map horizontal coords to the layer's 3D position; return null to skip (e.g. below dome rim). */
  place: (altitudeDeg: number, azimuthDeg: number) => THREE.Vector3 | null;
  /** Directions (unit vectors) of the named constellation stars already drawn, to avoid double dots. */
  namedDirs: THREE.Vector3[];
  liveSky: boolean;
  belowHorizonTint: boolean;
}

function buildStarPoints(rows: Bsc5Row[], opts: Bsc5Placement, epoch: Date): THREE.Points {
  const positions: number[] = [];
  const colors: number[] = [];
  const sizes: number[] = [];
  const bright: number[] = [];
  const phases: number[] = [];
  const cosTol = Math.cos(THREE.MathUtils.degToRad(0.12));
  const dir = new THREE.Vector3();
  let drawn = 0;
  rows.forEach((row, i) => {
    const [raDeg, decDeg, mag, bv] = row;
    const h = equatorialToHorizontal(raDeg / 15, decDeg, epoch);
    const pos = opts.place(h.altitudeDeg, h.azimuthDeg);
    if (!pos) return;
    dir.copy(pos).normalize();
    for (const n of opts.namedDirs) {
      if (dir.dot(n) > cosTol) return;
    }
    positions.push(pos.x, pos.y, pos.z);
    const [r, g, b] = bvToRgb(bv);
    const dim = opts.belowHorizonTint && h.altitudeDeg < 0 ? 0.72 : 1;
    colors.push(r * dim, g * dim, b * dim);
    sizes.push(magToSizePx(mag));
    bright.push(magToAlpha(mag) * (dim < 1 ? 0.85 : 1));
    phases.push((i * 0.618034) % (Math.PI * 2));
    drawn += 1;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute("aSize", new THREE.Float32BufferAttribute(sizes, 1));
  geo.setAttribute("aBright", new THREE.Float32BufferAttribute(bright, 1));
  geo.setAttribute("aPhase", new THREE.Float32BufferAttribute(phases, 1));
  const mat = new THREE.ShaderMaterial({
    vertexShader: STAR_VERT,
    fragmentShader: STAR_FRAG,
    uniforms: {
      uPixelRatio: { value: typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 3) : 1 },
      uTime: { value: 0 },
      uTwinkle: { value: 1 },
    },
    vertexColors: true,
    transparent: true,
    depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.name = "bsc5-real-starfield";
  pts.frustumCulled = false;
  pts.userData.bsc5Drawn = drawn;
  pts.userData.bsc5Catalog = rows.length;
  return pts;
}

/* ---------------- Milky Way galactic-plane band (J2000) ---------------- */

const NGP_RA = 192.85948;
const NGP_DEC = 27.12825;
const L_NCP = 122.93192;

export function galacticToEquatorial(lDeg: number, bDeg: number): { raDeg: number; decDeg: number } {
  const l = THREE.MathUtils.degToRad(lDeg);
  const b = THREE.MathUtils.degToRad(bDeg);
  const dN = THREE.MathUtils.degToRad(NGP_DEC);
  const aN = THREE.MathUtils.degToRad(NGP_RA);
  const ln = THREE.MathUtils.degToRad(L_NCP);
  const sinDec = Math.sin(b) * Math.sin(dN) + Math.cos(b) * Math.cos(dN) * Math.cos(ln - l);
  const dec = Math.asin(Math.max(-1, Math.min(1, sinDec)));
  const y = Math.cos(b) * Math.sin(ln - l);
  const x = Math.sin(b) * Math.cos(dN) - Math.cos(b) * Math.sin(dN) * Math.cos(ln - l);
  const ra = (aN + Math.atan2(y, x) + Math.PI * 2) % (Math.PI * 2);
  return { raDeg: THREE.MathUtils.radToDeg(ra), decDeg: THREE.MathUtils.radToDeg(dec) };
}

/** Deterministic hash noise in [0,1) for band texture (no Math.random). */
function hashNoise(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function buildMilkyWayTexture(): THREE.CanvasTexture {
  const W = 1024;
  const H = 128;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const img = ctx.createImageData(W, H);
    for (let px = 0; px < W; px++) {
      const l = (px / W) * 360;
      // Brighter toward the galactic centre (l = 0), dimmer toward the anticentre (l = 180)
      const centre = 0.55 + 0.45 * Math.cos(THREE.MathUtils.degToRad(l));
      // Great Rift dust lane: dark split through Cygnus / Aquila / Sagittarius (l ~ 0..90)
      const riftZone = Math.exp(-Math.pow(((l + 180) % 360 - 180 - 40) / 38, 2));
      for (let py = 0; py < H; py++) {
        const b = ((py + 0.5) / H - 0.5) * 2; // -1..1 across the band
        const across = Math.exp(-b * b * 5.5);
        const n1 = hashNoise(px * 0.035, py * 0.09);
        const n2 = hashNoise(px * 0.11 + 7.3, py * 0.23 + 2.1);
        const mottled = 0.72 + 0.28 * (n1 * 0.6 + n2 * 0.4);
        const rift = 1 - 0.55 * riftZone * Math.exp(-Math.pow((b + 0.08) / 0.16, 2));
        const a = across * centre * mottled * rift;
        const o = (py * W + px) * 4;
        img.data[o] = 196;
        img.data[o + 1] = 208;
        img.data[o + 2] = 236;
        img.data[o + 3] = Math.round(Math.max(0, Math.min(1, a)) * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

function buildMilkyWayBand(opts: Bsc5Placement, epoch: Date, radius: number): THREE.Mesh {
  const L_STEPS = 360;
  const B_HALF = 16; // deg galactic latitude half-width
  const B_STEPS = 12;
  const verts: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= L_STEPS; i++) {
    const l = (i / L_STEPS) * 360;
    for (let j = 0; j <= B_STEPS; j++) {
      const b = -B_HALF + (j / B_STEPS) * B_HALF * 2;
      const eq = galacticToEquatorial(l, b);
      const h = equatorialToHorizontal(eq.raDeg / 15, eq.decDeg, epoch);
      const pos = opts.place(h.altitudeDeg, h.azimuthDeg);
      if (pos) {
        pos.multiplyScalar(radius / Math.max(1e-6, pos.length()));
        verts.push(pos.x, pos.y, pos.z);
      } else {
        verts.push(NaN, NaN, NaN);
      }
      uvs.push(i / L_STEPS, j / B_STEPS);
    }
  }
  const cols = B_STEPS + 1;
  const ok = (k: number) => Number.isFinite(verts[k * 3]);
  for (let i = 0; i < L_STEPS; i++) {
    for (let j = 0; j < B_STEPS; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = i * cols + j + 1;
      const d = (i + 1) * cols + j + 1;
      if (ok(a) && ok(b) && ok(c) && ok(d)) idx.push(a, b, c, b, d, c);
    }
  }
  for (let k = 0; k < verts.length; k++) if (!Number.isFinite(verts[k])) verts[k] = 0;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({
    map: buildMilkyWayTexture(),
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "milky-way-galactic-band";
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Attach the real BSC5 starfield + Milky Way band to a planetarium layer group.
 * Loads asynchronously; resolves to the created star Points (or null if the layer was disposed).
 */
export function attachBsc5Starfield(
  group: THREE.Group,
  opts: Bsc5Placement,
  bandRadius: number
): Promise<THREE.Points | null> {
  const epoch = skyEpochFor(opts.liveSky);
  return loadBsc5Catalog().then((rows) => {
    if (group.userData.bsc5Disposed || rows.length === 0) return null;
    const band = buildMilkyWayBand(opts, epoch, bandRadius);
    group.add(band);
    const pts = buildStarPoints(rows, opts, epoch);
    group.add(pts);
    group.userData.bsc5Count = pts.userData.bsc5Drawn;
    if (typeof document !== "undefined") {
      const key = group.name === "deck6-celestial-sphere-3d" ? "bsc5SphereStars" : "bsc5DomeStars";
      document.documentElement.dataset[key] = String(pts.userData.bsc5Drawn);
      document.documentElement.dataset.bsc5Catalog = String(rows.length);
    }
    return pts;
  });
}

export function updateBsc5Twinkle(points: THREE.Points | null, elapsed: number, reducedMotion: boolean): void {
  if (!points) return;
  const mat = points.material as THREE.ShaderMaterial;
  if (mat.uniforms?.uTime) {
    mat.uniforms.uTime.value = elapsed;
    mat.uniforms.uTwinkle.value = reducedMotion ? 0 : 1;
  }
}
