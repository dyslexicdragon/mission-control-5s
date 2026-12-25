import * as THREE from "three";
import type { PlanetariumDomeLoop3Config } from "@/contracts/loop3";
import { starToDomePosition, starToSpherePosition } from "./skyProjection";
import { attachBsc5Starfield, updateBsc5Twinkle } from "./bsc5Starfield";

export interface ConstellationLabelSpec {
  constellationId: string;
  text: string;
}

export interface PlanetariumStarRef {
  id: string;
  index: number;
  position: THREE.Vector3;
  magnitude: number;
  name: string | null;
}

export interface PlanetariumLayerRuntime {
  group: THREE.Group;
  starPoints: THREE.Points;
  haloPoints: THREE.Points;
  corePoints: THREE.Points;
  instancedCores: THREE.InstancedMesh;
  baseScales: number[];
  basePositions: THREE.Vector3[];
  starPhases: number[];
  constellationGroup: THREE.Group;
  labelGroup: THREE.Group;
  domeRingGroup: THREE.Group;
  glowSpriteTex: THREE.CanvasTexture | null;
  highlight: THREE.Group;
  stars: PlanetariumStarRef[];
  starCount: number;
  edgeCount: number;
  constellationCount: number;
}

const STAR_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aHalo;
  attribute float aPhase;
  uniform float uPixelRatio;
  uniform float uTime;
  uniform float uTwinkle;
  varying vec3 vColor;
  varying float vHalo;
  void main() {
    vColor = color;
    vHalo = aHalo;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 1.0 - uTwinkle * 0.06 * (0.5 + 0.5 * sin(uTime * 1.9 + aPhase));
    gl_PointSize = aSize * uPixelRatio * tw;
  }
`;

const STAR_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vHalo;
  void main() {
    vec2 p = gl_PointCoord - vec2(0.5);
    float d = length(p) * 2.0;
    if (d > 1.0) discard;
    // Crisp pinpoint core with a 1px anti-aliased edge (no blurry blob)
    float core = 1.0 - smoothstep(0.30, 0.62, d);
    // Subtle tight halo, only for the brightest stars (aHalo > 0)
    float halo = vHalo * pow(max(0.0, 1.0 - d), 2.6) * 0.55;
    float a = max(core, halo);
    if (a < 0.015) discard;
    vec3 col = mix(vColor, vec3(1.0), core * 0.55);
    gl_FragColor = vec4(col, a);
  }
`;

interface PointField {
  points: THREE.Points;
  material: THREE.ShaderMaterial;
}

function buildStarPointField(
  positions: number[],
  colors: number[],
  sizes: number[],
  halos: number[],
  phases: number[],
  name: string
): PointField {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute("aSize", new THREE.Float32BufferAttribute(sizes, 1));
  geo.setAttribute("aHalo", new THREE.Float32BufferAttribute(halos, 1));
  geo.setAttribute("aPhase", new THREE.Float32BufferAttribute(phases, 1));
  const material = new THREE.ShaderMaterial({
    vertexShader: STAR_VERTEX,
    fragmentShader: STAR_FRAGMENT,
    uniforms: {
      uPixelRatio: { value: typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 3) : 1 },
      uTime: { value: 0 },
      uTwinkle: { value: 1 },
    },
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const points = new THREE.Points(geo, material);
  points.name = name;
  points.frustumCulled = false;
  return { points, material };
}

/** Empty placeholder point cloud (replaced by the real BSC5 starfield once loaded). */
function emptyStarPoints(name: string): THREE.Points {
  return buildStarPointField([], [], [], [], [], name).points;
}

/** Unit sky direction for horizontal coordinates (matches starToSpherePosition axes). */
function skyDirection(azimuthDeg: number, altitudeDeg: number): THREE.Vector3 {
  const az = THREE.MathUtils.degToRad(azimuthDeg);
  const alt = THREE.MathUtils.degToRad(altitudeDeg);
  return new THREE.Vector3(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt));
}

/** Magnitude -> crisp core diameter in CSS pixels. */
export function coreSizePx(magnitude: number): number {
  return Math.max(4.2, Math.min(12.0, 11.0 - magnitude * 1.2));
}

function makeLabelSprite(text: string): THREE.Sprite {
  const canvas = document.createElement("canvas");
  const font = "600 30px system-ui, -apple-system, Segoe UI, sans-serif";
  const measure = canvas.getContext("2d");
  let w = 160;
  if (measure) {
    measure.font = font;
    w = Math.ceil(measure.measureText(text.toUpperCase()).width) + 28;
  }
  canvas.width = w;
  canvas.height = 48;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.font = font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 5;
    ctx.strokeStyle = "rgba(2, 6, 23, 0.9)";
    ctx.strokeText(text.toUpperCase(), w / 2, 25);
    ctx.fillStyle = "rgba(165, 220, 255, 0.92)";
    ctx.fillText(text.toUpperCase(), w / 2, 25);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, opacity: 0.9 });
  const sprite = new THREE.Sprite(mat);
  const h = 0.34;
  sprite.scale.set((h * w) / 48, h, 1);
  sprite.renderOrder = 5;
  return sprite;
}

function makeReticle(): THREE.Group {
  const g = new THREE.Group();
  g.name = "planetarium-star-reticle";
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.2, 0.225, 40),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthTest: false, depthWrite: false })
  );
  const ticks: number[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ticks.push(Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0, Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0);
  }
  const tickGeo = new THREE.BufferGeometry();
  tickGeo.setAttribute("position", new THREE.Float32BufferAttribute(ticks, 3));
  const tickLines = new THREE.LineSegments(
    tickGeo,
    new THREE.LineBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false })
  );
  ring.renderOrder = 6;
  tickLines.renderOrder = 6;
  g.add(ring, tickLines);
  g.visible = false;
  return g;
}

/**
 * Build true 3D holographic planetarium ceiling dome geometry for Deck 6 (env-comms).
 * Enforces skyboxTextureAllowed === false: pure 3D star coordinates + 3D line constellations.
 */
export function buildPlanetariumLayer(
  config: PlanetariumDomeLoop3Config,
  roomRadius: number,
  roomHeight: number,
  labelSpecs?: ReadonlyMap<string, string>
): PlanetariumLayerRuntime {
  const group = new THREE.Group();
  group.name = "deck6-planetarium-3d";

  const domeRadius = Math.max(roomRadius * 0.96, Math.min(config.domeRadiusUnits || 9, 10.5));
  const domeBaseY = roomHeight - 0.15;

  // 1. Subtle holographic geodesic ceiling dome ribs (altitude + azimuth meridian rings)
  const domeRingGroup = new THREE.Group();
  const ringMat = new THREE.LineBasicMaterial({ color: 0x1e6091, transparent: true, opacity: 0.28 });

  for (const altDeg of [15, 35, 55, 75]) {
    const alt = THREE.MathUtils.degToRad(altDeg);
    const r = Math.cos(alt) * domeRadius;
    const y = domeBaseY + Math.sin(alt) * domeRadius * 0.86;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.sin(a) * r, y, -Math.cos(a) * r));
    }
    domeRingGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ringMat));
  }

  for (let m = 0; m < 8; m++) {
    const az = (m / 8) * Math.PI * 2;
    const pts: THREE.Vector3[] = [];
    for (let step = 0; step <= 20; step++) {
      const alt = THREE.MathUtils.degToRad(6 + (step / 20) * 84);
      const horiz = Math.cos(alt) * domeRadius;
      pts.push(new THREE.Vector3(Math.sin(az) * horiz, domeBaseY + Math.sin(alt) * domeRadius * 0.86, -Math.cos(az) * horiz));
    }
    domeRingGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ringMat));
  }

  const collarMesh = new THREE.Mesh(
    new THREE.TorusGeometry(roomRadius - 0.18, 0.05, 10, 64),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 })
  );
  collarMesh.rotation.x = Math.PI / 2;
  collarMesh.position.y = roomHeight - 0.05;
  domeRingGroup.add(collarMesh);
  group.add(domeRingGroup);

  // 2. Crisp pinpoint catalog stars (custom sharp shader, magnitude-scaled, spectral tints)
  const starPosMap = new Map<string, THREE.Vector3>();
  const stars: PlanetariumStarRef[] = [];
  const positions: number[] = [];
  const colors: number[] = [];
  const sizes: number[] = [];
  const halos: number[] = [];
  const phases: number[] = [];
  const baseScales: number[] = [];
  const basePositions: THREE.Vector3[] = [];
  const starPhases: number[] = [];
  const c = new THREE.Color();

  config.stars.forEach((star, idx) => {
    const pos = starToDomePosition(star, domeRadius, domeBaseY);
    starPosMap.set(star.id, pos);
    basePositions.push(pos);
    stars.push({ id: star.id, index: idx, position: pos, magnitude: star.magnitude, name: star.name });

    positions.push(pos.x, pos.y, pos.z);
    c.set(star.colorHex || "#E8F0FF");
    colors.push(c.r, c.g, c.b);
    const core = coreSizePx(star.magnitude);
    const bright = star.magnitude <= 1.2;
    sizes.push(bright ? core * 2.4 : core);
    halos.push(bright ? 1 : 0);
    phases.push(idx * 1.17);
    baseScales.push(core);
    starPhases.push(idx * 1.17);
  });

  const coreField = buildStarPointField(positions, colors, sizes, halos, phases, "planetarium-crisp-star-cores");
  const corePoints = coreField.points;
  group.add(corePoints);

  // Kept for runtime compatibility: invisible instanced proxy carrying star ids for picking.
  const instancedCores = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.05, 6, 6),
    new THREE.MeshBasicMaterial({ visible: false }),
    Math.max(1, config.stars.length)
  );
  instancedCores.name = "planetarium-instanced-stars";
  instancedCores.visible = false;
  group.add(instancedCores);

  // 3. Real 1:1 naked-eye background sky (Yale BSC5 / HYG, mag <= 6.5) + Milky Way band.
  //    No procedural filler stars: placeholder stays empty until the real catalog loads.
  const starPoints = emptyStarPoints("planetarium-bsc5-real-stars");
  group.add(starPoints);

  // haloPoints kept as an alias for compatibility (halos are drawn inside the crisp core shader)
  const haloPoints = corePoints;

  // 4. Crisp 3D constellation lines
  const constellationGroup = new THREE.Group();
  constellationGroup.name = "planetarium-constellations-3d";
  const linePositions: number[] = [];
  const lineColors: number[] = [];
  const constellationIds = new Set<string>();

  for (const edge of config.edges) {
    const from = starPosMap.get(edge.fromStarId);
    const to = starPosMap.get(edge.toStarId);
    if (!from || !to) continue;
    constellationIds.add(edge.constellationId);
    const edgeColor = new THREE.Color(edge.glowHex || "#5CC8F5");
    // Pull endpoints slightly back from the star cores so lines never cover the pinpoint
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = dir.length();
    const gap = Math.min(0.12, len * 0.12);
    dir.normalize();
    const a = from.clone().addScaledVector(dir, gap);
    const b = to.clone().addScaledVector(dir, -gap);
    linePositions.push(a.x, a.y, a.z, b.x, b.y, b.z);
    lineColors.push(edgeColor.r, edgeColor.g, edgeColor.b, edgeColor.r, edgeColor.g, edgeColor.b);
  }

  if (linePositions.length > 0) {
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(linePositions, 3));
    lineGeo.setAttribute("color", new THREE.Float32BufferAttribute(lineColors, 3));
    const lineMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false });
    constellationGroup.add(new THREE.LineSegments(lineGeo, lineMat));
  }
  group.add(constellationGroup);

  // 5. Subtle toggleable constellation labels at each constellation centroid
  const labelGroup = new THREE.Group();
  labelGroup.name = "planetarium-constellation-labels";
  const centroids = new Map<string, { sum: THREE.Vector3; n: number; top: number }>();
  for (const star of config.stars) {
    if (!star.constellationId) continue;
    const pos = starPosMap.get(star.id);
    if (!pos) continue;
    const entry = centroids.get(star.constellationId) ?? { sum: new THREE.Vector3(), n: 0, top: -Infinity };
    entry.sum.add(pos);
    entry.n += 1;
    entry.top = Math.max(entry.top, pos.y);
    centroids.set(star.constellationId, entry);
  }
  const pretty = (id: string) =>
    labelSpecs?.get(id) ?? id.split("-").map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(" ");
  for (const [cid, entry] of centroids) {
    if (!constellationIds.has(cid) && entry.n < 2) continue;
    const sprite = makeLabelSprite(pretty(cid));
    const centroid = entry.sum.multiplyScalar(1 / entry.n);
    sprite.position.set(centroid.x, entry.top + 0.36, centroid.z);
    sprite.userData.constellationId = cid;
    labelGroup.add(sprite);
  }
  labelGroup.visible = config.showConstellationLabels;
  group.add(labelGroup);

  // 6. Selection / hover reticle
  const highlight = makeReticle();
  group.add(highlight);

  const runtime: PlanetariumLayerRuntime = {
    group,
    starPoints,
    haloPoints,
    corePoints,
    instancedCores,
    baseScales,
    basePositions,
    starPhases,
    constellationGroup,
    labelGroup,
    domeRingGroup,
    glowSpriteTex: null,
    highlight,
    stars,
    starCount: config.stars.length,
    edgeCount: config.edges.length,
    constellationCount: constellationIds.size,
  };

  void attachBsc5Starfield(
    group,
    {
      liveSky: Boolean(config.liveSky),
      belowHorizonTint: false,
      namedDirs: config.stars.map((st) => skyDirection(st.azimuthDeg, st.altitudeDeg)),
      place: (alt, az) => (alt < 0 ? null : starToDomePosition({ azimuthDeg: az, altitudeDeg: alt, depth: 1 }, domeRadius, domeBaseY)),
    },
    domeRadius * 1.01
  ).then((pts) => {
    if (!pts) return;
    group.remove(runtime.starPoints);
    runtime.starPoints.geometry.dispose();
    (runtime.starPoints.material as THREE.Material).dispose();
    runtime.starPoints = pts;
  });

  return runtime;
}

export function setPlanetariumLabelsVisible(runtime: PlanetariumLayerRuntime, visible: boolean): void {
  runtime.labelGroup.visible = visible;
}

export function setPlanetariumHighlight(
  runtime: PlanetariumLayerRuntime,
  starId: string | null,
  camera: THREE.Camera
): void {
  const star = starId ? runtime.stars.find((s) => s.id === starId) : undefined;
  if (!star) {
    runtime.highlight.visible = false;
    return;
  }
  runtime.highlight.visible = true;
  runtime.highlight.position.copy(star.position);
  runtime.highlight.quaternion.copy(camera.quaternion);
  const dist = camera.position.distanceTo(star.position);
  runtime.highlight.scale.setScalar(Math.max(0.55, dist / 7.5));
}

export function updatePlanetariumLayer(
  runtime: PlanetariumLayerRuntime,
  elapsedTime: number,
  reducedMotion: boolean
): void {
  updateBsc5Twinkle(runtime.starPoints.name === "bsc5-real-starfield" ? runtime.starPoints : null, elapsedTime, reducedMotion);
  for (const pts of [runtime.corePoints, runtime.starPoints]) {
    const mat = pts.material as THREE.ShaderMaterial;
    if (mat.uniforms?.uTime) {
      mat.uniforms.uTime.value = elapsedTime;
      mat.uniforms.uTwinkle.value = reducedMotion ? 0 : 1;
    }
  }
}

export function disposePlanetariumLayer(runtime: PlanetariumLayerRuntime): void {
  runtime.group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    const mats = Array.isArray(mat) ? mat : mat ? [mat] : [];
    for (const m of mats) {
      const spriteMat = m as THREE.SpriteMaterial;
      if (spriteMat.map) spriteMat.map.dispose();
      m.dispose();
    }
  });
  runtime.glowSpriteTex?.dispose();
  runtime.group.userData.bsc5Disposed = true;
}

function makeCardinalSprite(letter: string): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 72;
  canvas.height = 72;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.beginPath();
    ctx.arc(36, 36, 26, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(2, 6, 23, 0.85)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = letter === "N" ? "rgba(251, 191, 36, 0.95)" : "rgba(56, 189, 248, 0.85)";
    ctx.stroke();
    ctx.font = "800 32px system-ui, -apple-system, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = letter === "N" ? "#fde68a" : "#e0f2fe";
    ctx.fillText(letter, 36, 38);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.75, 0.75, 1);
  sprite.renderOrder = 7;
  return sprite;
}

/**
 * Build Full 3D Navigable Celestial Sphere (above AND below Earth's horizon)
 * centered at (0, 0, 0) with a translucent horizon ring, N/E/S/W cardinal markers,
 * subtle azimuth ticks, and subtle below-horizon hemisphere tint.
 */
export function buildCelestialSphereLayer(
  config: PlanetariumDomeLoop3Config,
  labelSpecs?: ReadonlyMap<string, string>,
  sphereRadius = 11.5
): PlanetariumLayerRuntime {
  const group = new THREE.Group();
  group.name = "deck6-celestial-sphere-3d";

  // 1. Translucent Horizon Ring + Azimuth Ticks + N/E/S/W Cardinal Markers + Below-Horizon Tint
  const domeRingGroup = new THREE.Group();
  domeRingGroup.name = "celestial-horizon-ring-group";

  // Main horizon circle at altitude = 0 deg (y = 0)
  const horizonPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 128; i++) {
    const a = (i / 128) * Math.PI * 2;
    horizonPts.push(new THREE.Vector3(Math.sin(a) * sphereRadius, 0, -Math.cos(a) * sphereRadius));
  }
  const horizonLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(horizonPts),
    new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 })
  );
  domeRingGroup.add(horizonLine);

  // Subtle translucent horizon band ring
  const bandRing = new THREE.Mesh(
    new THREE.RingGeometry(sphereRadius * 0.988, sphereRadius * 1.008, 96),
    new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  bandRing.rotation.x = Math.PI / 2;
  domeRingGroup.add(bandRing);

  // Azimuth tick marks every 15 deg (longer ticks at 45 deg and 90 deg)
  const tickVerts: number[] = [];
  for (let deg = 0; deg < 360; deg += 15) {
    const rad = THREE.MathUtils.degToRad(deg);
    const len = deg % 90 === 0 ? 0.55 : deg % 45 === 0 ? 0.34 : 0.18;
    const x = Math.sin(rad) * sphereRadius;
    const z = -Math.cos(rad) * sphereRadius;
    tickVerts.push(x, -len * 0.5, z, x, len * 0.5, z);
  }
  const tickGeo = new THREE.BufferGeometry();
  tickGeo.setAttribute("position", new THREE.Float32BufferAttribute(tickVerts, 3));
  domeRingGroup.add(
    new THREE.LineSegments(
      tickGeo,
      new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.62 })
    )
  );

  // Subtle altitude reference circles at +30, +60, -30, -60 deg
  for (const altDeg of [-60, -30, 30, 60]) {
    const alt = THREE.MathUtils.degToRad(altDeg);
    const r = Math.cos(alt) * sphereRadius;
    const y = Math.sin(alt) * sphereRadius;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.sin(a) * r, y, -Math.cos(a) * r));
    }
    domeRingGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({
          color: altDeg < 0 ? 0x1e3a5f : 0x1e6091,
          transparent: true,
          opacity: altDeg < 0 ? 0.18 : 0.22,
        })
      )
    );
  }

  // Subtle translucent below-horizon hemisphere tint (altitude < 0)
  const belowHemi = new THREE.Mesh(
    new THREE.SphereGeometry(sphereRadius * 1.03, 48, 24, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0x0c2440,
      transparent: true,
      opacity: 0.24,
      side: THREE.BackSide,
      depthWrite: false,
    })
  );
  belowHemi.name = "celestial-below-horizon-tint";
  domeRingGroup.add(belowHemi);

  // Crisp cardinal markers N / E / S / W on the horizon ring
  const cardinals: Array<[string, number]> = [
    ["N", 0],
    ["E", 90],
    ["S", 180],
    ["W", 270],
  ];
  for (const [letter, azDeg] of cardinals) {
    const rad = THREE.MathUtils.degToRad(azDeg);
    const sp = makeCardinalSprite(letter);
    sp.position.set(Math.sin(rad) * (sphereRadius * 0.94), 0.35, -Math.cos(rad) * (sphereRadius * 0.94));
    domeRingGroup.add(sp);
  }

  group.add(domeRingGroup);

  // 2. Real 1:1 naked-eye sky (Yale BSC5 / HYG, mag <= 6.5), above AND below the horizon.
  //    No procedural filler stars: placeholder stays empty until the real catalog loads.
  const starPoints = emptyStarPoints("celestial-bsc5-real-stars");
  group.add(starPoints);
  const tmpColor = new THREE.Color();

  // 3. All 61 catalog stars (above AND below horizon)
  const starMap = new Map<string, THREE.Vector3>();
  const stars: PlanetariumStarRef[] = [];
  const catPos: number[] = [];
  const catCol: number[] = [];
  const catSize: number[] = [];
  const catHalo: number[] = [];
  const catPhase: number[] = [];
  const baseScales: number[] = [];
  const basePositions: THREE.Vector3[] = [];
  const starPhases: number[] = [];
  const constellationBuckets = new Map<string, THREE.Vector3[]>();

  config.stars.forEach((star, idx) => {
    const pos = starToSpherePosition(star, sphereRadius);
    starMap.set(star.id, pos);
    stars.push({ id: star.id, index: idx, position: pos.clone(), magnitude: star.magnitude, name: star.name });
    catPos.push(pos.x, pos.y, pos.z);
    tmpColor.set(star.colorHex || "#eef4ff");
    if (star.altitudeDeg < 0) {
      // Subtle cool dimming below horizon so above vs below is immediately legible
      tmpColor.lerp(new THREE.Color(0x7ca6d8), 0.25);
      tmpColor.multiplyScalar(0.8);
    }
    catCol.push(tmpColor.r, tmpColor.g, tmpColor.b);
    const sz = coreSizePx(star.magnitude);
    catSize.push(sz);
    catHalo.push(star.magnitude < 1.3 ? 1.0 : star.magnitude < 2.2 ? 0.5 : 0);
    const phase = idx * 0.91;
    catPhase.push(phase);
    baseScales.push(sz);
    basePositions.push(pos.clone());
    starPhases.push(phase);

    if (star.constellationId) {
      const arr = constellationBuckets.get(star.constellationId) ?? [];
      arr.push(pos);
      constellationBuckets.set(star.constellationId, arr);
    }
  });

  const corePoints = buildStarPointField(catPos, catCol, catSize, catHalo, catPhase, "celestial-catalog-stars").points;
  group.add(corePoints);

  // Dummy instancedCores / haloPoints to satisfy PlanetariumLayerRuntime shape
  const instancedCores = new THREE.InstancedMesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({ visible: false }),
    0
  );
  const haloPoints = starPoints;

  // 4. 3D Constellation lines (above & below horizon)
  const constellationGroup = new THREE.Group();
  constellationGroup.name = "celestial-constellations";
  const edgeVerts: number[] = [];
  const edgeCols: number[] = [];
  const aboveCol = new THREE.Color(0x5cc8f5);
  const belowCol = new THREE.Color(0x3a6a99);

  for (const edge of config.edges) {
    const a = starMap.get(edge.fromStarId);
    const b = starMap.get(edge.toStarId);
    if (!a || !b) continue;
    edgeVerts.push(a.x, a.y, a.z, b.x, b.y, b.z);
    const c = a.y < 0 && b.y < 0 ? belowCol : aboveCol;
    edgeCols.push(c.r, c.g, c.b, c.r, c.g, c.b);
  }
  if (edgeVerts.length > 0) {
    const edgeGeo = new THREE.BufferGeometry();
    edgeGeo.setAttribute("position", new THREE.Float32BufferAttribute(edgeVerts, 3));
    edgeGeo.setAttribute("color", new THREE.Float32BufferAttribute(edgeCols, 3));
    constellationGroup.add(
      new THREE.LineSegments(
        edgeGeo,
        new THREE.LineBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0.56,
        })
      )
    );
  }
  group.add(constellationGroup);

  // 5. Constellation Labels
  const labelGroup = new THREE.Group();
  labelGroup.name = "celestial-constellation-labels";
  for (const [cid, pts] of constellationBuckets.entries()) {
    if (pts.length === 0) continue;
    const centroid = new THREE.Vector3();
    for (const p of pts) centroid.add(p);
    centroid.divideScalar(pts.length).normalize().multiplyScalar(sphereRadius * 0.92);
    const text = labelSpecs?.get(cid) ?? cid.replace(/-/g, " ");
    const sprite = makeLabelSprite(text);
    sprite.position.copy(centroid);
    labelGroup.add(sprite);
  }
  group.add(labelGroup);

  const highlight = makeReticle();
  group.add(highlight);

  const runtime: PlanetariumLayerRuntime = {
    group,
    starPoints,
    haloPoints,
    corePoints,
    instancedCores,
    baseScales,
    basePositions,
    starPhases,
    constellationGroup,
    labelGroup,
    domeRingGroup,
    glowSpriteTex: null,
    highlight,
    stars,
    starCount: config.stars.length,
    edgeCount: config.edges.length,
    constellationCount: constellationBuckets.size,
  };

  void attachBsc5Starfield(
    group,
    {
      liveSky: Boolean(config.liveSky),
      belowHorizonTint: true,
      namedDirs: config.stars.map((st) => skyDirection(st.azimuthDeg, st.altitudeDeg)),
      place: (alt, az) => starToSpherePosition({ azimuthDeg: az, altitudeDeg: alt, depth: 1 }, sphereRadius),
    },
    sphereRadius * 1.015
  ).then((pts) => {
    if (!pts) return;
    group.remove(runtime.starPoints);
    runtime.starPoints.geometry.dispose();
    (runtime.starPoints.material as THREE.Material).dispose();
    runtime.starPoints = pts;
    runtime.haloPoints = pts;
  });

  return runtime;
}
