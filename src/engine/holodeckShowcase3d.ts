import * as THREE from "three";
import type { HolodeckShowcasePreset } from "@/holodeck/holodeckBus";

/**
 * Deck 8 Holodeck Showcase Mode: 4 holographic environments + gold-grid materialization sweep.
 *  - standby : classic black & gold grid (room shell untouched)
 *  - tactical: amber/cyan holo-cover barriers, target drones, reticle markers, scanning beams
 *  - beach   : sunlit sand cove, animated ocean, palm silhouettes, panoramic viewport onto space
 *  - nebula  : 360 degree violet/teal/gold nebula + multi-depth starfield
 */

export const HOLODECK_SWEEP_SECONDS = 1.1;
const ROOM_R = 7.4;
const ROOM_H = 5.4;

type Disposable = { dispose: () => void };

export interface HolodeckShowcaseRuntime {
  root: THREE.Group;
  envs: Record<Exclude<HolodeckShowcasePreset, "standby">, THREE.Group>;
  sweep: THREE.Group;
  sweepRing: THREE.Mesh;
  sweepWall: THREE.Mesh;
  sweepVeil: THREE.Mesh;
  shimmerGrid: THREE.LineSegments;
  current: HolodeckShowcasePreset;
  pending: HolodeckShowcasePreset | null;
  sweepT: number;
  sweepStartedAt: number;
  swapped: boolean;
  completed: number;
  animatedUpdaters: Array<(t: number) => void>;
  disposables: Disposable[];
}

function goldGridTexture(lineColor = "#facc15"): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 3;
    for (let i = 0; i <= 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function starTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.25, "rgba(255,250,230,0.85)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(c);
}

function makeStars(
  count: number,
  rMin: number,
  rMax: number,
  size: number,
  map: THREE.Texture,
  seedOffset: number
): THREE.Points {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  let s = 1234 + seedOffset * 7919;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let i = 0; i < count; i++) {
    const u = rnd() * 2 - 1;
    const th = rnd() * Math.PI * 2;
    const r = rMin + (rMax - rMin) * Math.cbrt(rnd());
    const sq = Math.sqrt(1 - u * u);
    pos[i * 3] = Math.cos(th) * sq * r;
    pos[i * 3 + 1] = u * r;
    pos[i * 3 + 2] = Math.sin(th) * sq * r;
    const b = 0.55 + rnd() * 0.45;
    const warm = rnd();
    col[i * 3] = b * (warm > 0.8 ? 1 : 0.9);
    col[i * 3 + 1] = b * 0.95;
    col[i * 3 + 2] = b * (warm < 0.25 ? 1 : 0.88);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    size,
    map,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

// ---------------------------------------------------------------------------
// Tactical Training Sim
// ---------------------------------------------------------------------------

function holoBarrier(w: number, h: number, d: number, color: number, disposables: Disposable[]): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.BoxGeometry(w, h, d);
  const fill = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geo, fill);
  mesh.position.y = h / 2;
  g.add(mesh);
  const edgeGeo = new THREE.EdgesGeometry(geo);
  const edgeMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95 });
  const edges = new THREE.LineSegments(edgeGeo, edgeMat);
  edges.position.y = h / 2;
  g.add(edges);
  const stripeMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (let y = 0.18; y < h; y += 0.26) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.025, d + 0.02), stripeMat);
    stripe.position.y = y;
    g.add(stripe);
  }
  disposables.push(geo, fill, edgeGeo, edgeMat, stripeMat);
  return g;
}

function buildTactical(rt: { animatedUpdaters: Array<(t: number) => void>; disposables: Disposable[] }): THREE.Group {
  const g = new THREE.Group();
  g.name = "holodeck-env-tactical";
  const amber = 0xf59e0b;
  const cyan = 0x22d3ee;

  const overlay = new THREE.Group();
  [1.6, 3.0, 4.4, 5.8].forEach((r, i) => {
    const mat = new THREE.MeshBasicMaterial({
      color: i % 2 ? amber : cyan,
      transparent: true,
      opacity: 0.55 - i * 0.07,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    rt.disposables.push(mat);
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.03, r + 0.03, 96), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    overlay.add(ring);
  });
  const spokePts: number[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    spokePts.push(Math.cos(a) * 1.0, 0.022, Math.sin(a) * 1.0, Math.cos(a) * 6.0, 0.022, Math.sin(a) * 6.0);
  }
  const spokeGeo = new THREE.BufferGeometry();
  spokeGeo.setAttribute("position", new THREE.Float32BufferAttribute(spokePts, 3));
  const spokeMat = new THREE.LineBasicMaterial({ color: amber, transparent: true, opacity: 0.32 });
  overlay.add(new THREE.LineSegments(spokeGeo, spokeMat));
  overlay.position.z = -1.2;
  rt.disposables.push(spokeGeo, spokeMat);
  g.add(overlay);

  const layout: Array<[number, number, number, number, number, number, number]> = [
    [-2.6, -0.2, 0.35, 1.7, 1.15, 0.22, amber],
    [2.6, -0.2, -0.35, 1.7, 1.15, 0.22, cyan],
    [-3.9, -2.6, 1.2, 1.9, 1.35, 0.22, cyan],
    [3.9, -2.6, -1.2, 1.9, 1.35, 0.22, amber],
    [-1.5, -4.3, 0, 1.5, 0.95, 0.22, amber],
    [1.5, -4.3, 0, 1.5, 0.95, 0.22, cyan],
    [0, 2.1, 0, 2.2, 0.8, 0.22, amber],
    [-4.8, 0.9, 0.8, 1.3, 1.5, 0.22, amber],
    [4.8, 0.9, -0.8, 1.3, 1.5, 0.22, cyan],
  ];
  for (const [x, z, ry, w, h, d, col] of layout) {
    const b = holoBarrier(w, h, d, col, rt.disposables);
    b.position.set(x, 0, z);
    b.rotation.y = ry;
    g.add(b);
  }

  const drones: THREE.Group[] = [];
  const droneMat = new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.9 });
  const droneCoreMat = new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.95 });
  const reticleMat = new THREE.LineBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.9 });
  rt.disposables.push(droneMat, droneCoreMat, reticleMat);
  const droneSpots: Array<[number, number, number]> = [
    [-3.2, 2.3, -3.4],
    [3.3, 2.6, -3.6],
    [0.2, 3.1, -5.0],
    [-1.9, 1.9, -1.6],
    [2.1, 2.0, -1.4],
    [4.6, 3.0, -0.6],
    [-4.7, 2.9, -0.4],
  ];
  droneSpots.forEach(([x, y, z], i) => {
    const d = new THREE.Group();
    d.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), droneMat));
    d.add(new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), droneCoreMat));
    const haloMat = new THREE.MeshBasicMaterial({ color: i % 2 ? cyan : amber, transparent: true, opacity: 0.85 });
    rt.disposables.push(haloMat);
    d.add(new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.018, 8, 32), haloMat));
    const rp: number[] = [];
    const rr = 0.5;
    for (let k = 0; k < 32; k++) {
      if (k % 8 >= 6) continue;
      const a0 = (k / 32) * Math.PI * 2;
      const a1 = ((k + 1) / 32) * Math.PI * 2;
      rp.push(Math.cos(a0) * rr, Math.sin(a0) * rr, 0, Math.cos(a1) * rr, Math.sin(a1) * rr, 0);
    }
    rp.push(-0.68, 0, 0, -0.42, 0, 0, 0.42, 0, 0, 0.68, 0, 0, 0, -0.68, 0, 0, -0.42, 0, 0, 0.42, 0, 0, 0.68, 0);
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute("position", new THREE.Float32BufferAttribute(rp, 3));
    rt.disposables.push(rGeo);
    d.add(new THREE.LineSegments(rGeo, reticleMat));
    d.position.set(x, y, z);
    d.userData.base = [x, y, z];
    d.userData.phase = i * 0.9;
    g.add(d);
    drones.push(d);
  });

  const beams: THREE.Mesh[] = [];
  const beamMat = new THREE.MeshBasicMaterial({
    color: cyan,
    transparent: true,
    opacity: 0.18,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const beamMat2 = beamMat.clone();
  beamMat2.color.setHex(amber);
  rt.disposables.push(beamMat, beamMat2);
  const pylons: Array<[number, number, THREE.Material]> = [
    [-5.4, -4.8, beamMat],
    [5.4, -4.8, beamMat2],
  ];
  for (const [x, z, m] of pylons) {
    const pylonMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.8 });
    rt.disposables.push(pylonMat);
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 2.6, 10), pylonMat);
    pylon.position.set(x, 1.3, z);
    g.add(pylon);
    const beamGeo = new THREE.PlaneGeometry(6.2, 2.4);
    beamGeo.translate(3.1, 0, 0);
    const beam = new THREE.Mesh(beamGeo, m);
    beam.position.set(x, 1.35, z);
    g.add(beam);
    beams.push(beam);
  }

  rt.animatedUpdaters.push((t) => {
    for (const d of drones) {
      const base = d.userData.base as [number, number, number];
      const p = d.userData.phase as number;
      d.position.set(
        base[0] + Math.sin(t * 0.7 + p) * 0.35,
        base[1] + Math.sin(t * 1.6 + p) * 0.16,
        base[2] + Math.cos(t * 0.5 + p) * 0.3
      );
      d.rotation.y = t * 0.9 + p;
      d.children[3].rotation.z = -t * 0.6;
    }
    beams[0].rotation.y = Math.sin(t * 0.55) * 1.1 + 0.6;
    beams[1].rotation.y = Math.PI - (Math.sin(t * 0.55 + 1.2) * 1.1 + 0.6);
    overlay.rotation.y = t * 0.04;
  });
  return g;
}

// ---------------------------------------------------------------------------
// Beach with Open-Space Viewport
// ---------------------------------------------------------------------------

const VERT_P = "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }";

function buildBeach(rt: { animatedUpdaters: Array<(t: number) => void>; disposables: Disposable[] }): THREE.Group {
  const g = new THREE.Group();
  g.name = "holodeck-env-beach";
  const starMap = starTexture();
  rt.disposables.push(starMap);

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: VERT_P,
    fragmentShader: [
      "varying vec3 vP;",
      "void main(){",
      "  float h = clamp(vP.y / 5.4, 0.0, 1.0);",
      "  vec3 horizon = vec3(1.0, 0.80, 0.52);",
      "  vec3 mid = vec3(0.55, 0.78, 0.95);",
      "  vec3 top = vec3(0.20, 0.48, 0.82);",
      "  vec3 col = mix(horizon, mid, smoothstep(0.05, 0.45, h));",
      "  col = mix(col, top, smoothstep(0.45, 1.0, h));",
      "  float ang = atan(vP.x, vP.z);",
      "  float sun = exp(-pow(ang - 2.2, 2.0) * 3.0) * exp(-pow(h - 0.42, 2.0) * 18.0);",
      "  col += vec3(1.0, 0.85, 0.55) * sun * 0.55;",
      "  gl_FragColor = vec4(col, 1.0);",
      "}",
    ].join("\n"),
  });
  rt.disposables.push(skyMat);
  const gap = THREE.MathUtils.degToRad(118);
  const surround = new THREE.Mesh(
    new THREE.CylinderGeometry(ROOM_R - 0.12, ROOM_R - 0.12, ROOM_H, 64, 1, true, Math.PI + gap / 2, Math.PI * 2 - gap),
    skyMat
  );
  surround.position.y = ROOM_H / 2;
  g.add(surround);

  const ceilMat = new THREE.MeshBasicMaterial({ color: 0x6fb0e6, side: THREE.DoubleSide });
  rt.disposables.push(ceilMat);
  const ceil = new THREE.Mesh(new THREE.CircleGeometry(ROOM_R - 0.1, 48), ceilMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = ROOM_H - 0.02;
  g.add(ceil);

  const spaceMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: VERT_P,
    fragmentShader: [
      "varying vec3 vP;",
      "void main(){",
      "  float h = clamp(vP.y / 5.4, 0.0, 1.0);",
      "  vec3 col = mix(vec3(0.015, 0.02, 0.06), vec3(0.05, 0.03, 0.12), h);",
      "  float band = exp(-pow((vP.x * 0.12 + h - 0.55), 2.0) * 20.0);",
      "  col += vec3(0.16, 0.10, 0.28) * band;",
      "  gl_FragColor = vec4(col, 1.0);",
      "}",
    ].join("\n"),
  });
  rt.disposables.push(spaceMat);
  const spaceBack = new THREE.Mesh(
    new THREE.CylinderGeometry(ROOM_R - 0.05, ROOM_R - 0.05, ROOM_H, 48, 1, true, Math.PI - gap / 2 - 0.05, gap + 0.1),
    spaceMat
  );
  spaceBack.position.y = ROOM_H / 2;
  g.add(spaceBack);

  const vpStars = makeStars(1100, 6.2, 7.1, 0.17, starMap, 3);
  {
    const p = vpStars.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const a = Math.PI + (Math.random() - 0.5) * (gap + 0.1);
      const r = 6.3 + Math.random() * 0.8;
      p.setXYZ(i, Math.sin(a) * r, Math.random() * ROOM_H, Math.cos(a) * r);
    }
    p.needsUpdate = true;
  }
  g.add(vpStars);

  const planetMat = new THREE.MeshBasicMaterial({ color: 0xd2ad7e });
  rt.disposables.push(planetMat);
  const planet = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 18), planetMat);
  planet.position.set(2.4, 3.4, -6.4);
  g.add(planet);
  const shadeMat = new THREE.MeshBasicMaterial({ color: 0x2a2320 });
  rt.disposables.push(shadeMat);
  const planetShade = new THREE.Mesh(new THREE.SphereGeometry(0.625, 24, 18, 0, Math.PI), shadeMat);
  planetShade.position.copy(planet.position);
  planetShade.rotation.y = 0.9;
  g.add(planetShade);

  const frameMat = new THREE.MeshStandardMaterial({ color: 0xb9c2cf, metalness: 0.75, roughness: 0.32 });
  const frameGlow = new THREE.MeshBasicMaterial({ color: 0xfcd34d });
  rt.disposables.push(frameMat, frameGlow);
  const rr = ROOM_R - 0.2;
  const edgeA = Math.PI - gap / 2;
  const edgeB = Math.PI + gap / 2;
  [edgeA, edgeB].forEach((a) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.34, ROOM_H, 0.42), frameMat);
    post.position.set(Math.sin(a) * rr, ROOM_H / 2, Math.cos(a) * rr);
    post.rotation.y = a;
    g.add(post);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.06, ROOM_H, 0.06), frameGlow);
    trim.position.set(Math.sin(a) * (rr - 0.22), ROOM_H / 2, Math.cos(a) * (rr - 0.22));
    g.add(trim);
  });
  const header = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, 0.42, 48, 1, true, edgeA - 0.04, gap + 0.08), frameMat);
  header.position.y = ROOM_H - 0.24;
  g.add(header);
  const sill = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, 0.5, 48, 1, true, edgeA - 0.04, gap + 0.08), frameMat);
  sill.position.y = 0.25;
  g.add(sill);
  const sillGlow = new THREE.Mesh(new THREE.CylinderGeometry(rr - 0.2, rr - 0.2, 0.05, 48, 1, true, edgeA, gap), frameGlow);
  sillGlow.position.y = 0.52;
  g.add(sillGlow);
  [-0.36, 0, 0.36].forEach((f) => {
    const a = Math.PI + f * gap;
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, ROOM_H - 0.6, 0.16), frameMat);
    m.position.set(Math.sin(a) * rr, ROOM_H / 2, Math.cos(a) * rr);
    m.rotation.y = a;
    g.add(m);
  });

  const sandGeo = new THREE.CircleGeometry(ROOM_R - 0.1, 96);
  sandGeo.rotateX(-Math.PI / 2);
  {
    const p = sandGeo.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      p.setY(i, 0.03 + Math.sin(x * 0.9) * 0.035 + Math.cos(z * 0.7 + x * 0.3) * 0.03);
    }
    sandGeo.computeVertexNormals();
  }
  const sandMat = new THREE.MeshStandardMaterial({ color: 0xe9c27a, roughness: 0.95, metalness: 0.0 });
  rt.disposables.push(sandGeo, sandMat);
  g.add(new THREE.Mesh(sandGeo, sandMat));

  const oceanGeo = new THREE.PlaneGeometry(13.5, 6.0, 90, 44);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = new THREE.MeshStandardMaterial({
    color: 0x1f8fb5,
    roughness: 0.18,
    metalness: 0.35,
    transparent: true,
    opacity: 0.92,
  });
  const oceanUniforms = { uTime: { value: 0 } };
  oceanMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = oceanUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime; varying float vWave;")
      .replace(
        "#include <begin_vertex>",
        [
          "#include <begin_vertex>",
          "float w = sin(position.x * 1.7 + uTime * 1.4) * 0.07 + sin(position.z * 2.3 - uTime * 1.1) * 0.05 + sin((position.x + position.z) * 3.1 + uTime * 2.0) * 0.025;",
          "transformed.y += w;",
          "vWave = w;",
        ].join("\n")
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uTime; varying float vWave;")
      .replace(
        "#include <dithering_fragment>",
        [
          "#include <dithering_fragment>",
          "float shimmer = smoothstep(0.06, 0.13, vWave) * (0.55 + 0.45 * sin(uTime * 3.0 + vWave * 60.0));",
          "gl_FragColor.rgb += vec3(0.75, 0.95, 1.0) * shimmer * 0.45;",
        ].join("\n")
      );
  };
  rt.disposables.push(oceanGeo, oceanMat);
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.set(0, 0.08, -3.9);
  g.add(ocean);

  const foamMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.55, depthWrite: false });
  rt.disposables.push(foamMat);
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(13.0, 0.24), foamMat);
  foam.rotation.x = -Math.PI / 2;
  foam.position.set(0, 0.11, -0.9);
  g.add(foam);

  const palmMat = new THREE.MeshStandardMaterial({ color: 0x1d3a22, roughness: 0.9 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5b3d22, roughness: 0.9 });
  rt.disposables.push(palmMat, trunkMat);
  const palms: Array<[number, number, number, number]> = [
    [-1.55, -3.0, 0.9, 0.18],
    [-4.6, -1.6, 1.0, -0.16],
    [1.6, -3.1, 0.92, -0.2],
    [4.7, -1.8, 1.0, 0.16],
  ];
  palms.forEach(([x, z, s, lean]) => {
    const palm = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.07 * s, 0.13 * s, 2.8 * s, 8), trunkMat);
    trunk.position.y = 1.4 * s;
    trunk.rotation.z = lean;
    palm.add(trunk);
    const topX = -Math.sin(lean) * 2.8 * s;
    for (let k = 0; k < 7; k++) {
      const frond = new THREE.Mesh(new THREE.SphereGeometry(0.5 * s, 8, 6), palmMat);
      frond.scale.set(1.7, 0.12, 0.38);
      const a = (k / 7) * Math.PI * 2;
      frond.position.set(topX + Math.cos(a) * 0.75 * s, 2.75 * s - 0.12, Math.sin(a) * 0.75 * s);
      frond.rotation.y = -a;
      frond.rotation.z = -0.35;
      palm.add(frond);
    }
    palm.position.set(x, 0, z);
    g.add(palm);
  });

  const rockMat = new THREE.MeshStandardMaterial({ color: 0x8a7355, roughness: 1 });
  rt.disposables.push(rockMat);
  const rocks: Array<[number, number, number]> = [
    [-3.4, -0.6, 0.35],
    [3.6, -0.7, 0.3],
    [-6.0, -2.2, 0.5],
    [6.1, -2.4, 0.45],
  ];
  rocks.forEach(([x, z, s]) => {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
    rock.position.set(x, s * 0.5, z);
    rock.rotation.set(s, x, z);
    g.add(rock);
  });

  const sun = new THREE.PointLight(0xffe2b0, 22, 26, 1.3);
  sun.position.set(-3.5, 4.6, 2.5);
  g.add(sun);
  g.add(new THREE.HemisphereLight(0xbfe3ff, 0xd9b36a, 1.2));

  rt.animatedUpdaters.push((t) => {
    oceanUniforms.uTime.value = t;
    foam.position.z = -0.9 + Math.sin(t * 0.9) * 0.18;
    foamMat.opacity = 0.42 + Math.sin(t * 1.8) * 0.14;
    (vpStars.material as THREE.PointsMaterial).opacity = 0.82 + Math.sin(t * 2.3) * 0.18;
  });
  return g;
}

// ---------------------------------------------------------------------------
// Deep-Space Nebula / Starfield
// ---------------------------------------------------------------------------

function buildNebula(rt: { animatedUpdaters: Array<(t: number) => void>; disposables: Disposable[] }): THREE.Group {
  const g = new THREE.Group();
  g.name = "holodeck-env-nebula";
  const starMap = starTexture();
  rt.disposables.push(starMap);

  const uniforms = { uTime: { value: 0 } };
  const nebMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms,
    vertexShader: "varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: [
      "varying vec3 vD; uniform float uTime;",
      "float hash(vec3 p){ p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }",
      "float noise(vec3 x){",
      "  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);",
      "  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),",
      "             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);",
      "}",
      "float fbm(vec3 p){ float v = 0.0; float a = 0.5; for(int i=0;i<5;i++){ v += a * noise(p); p = p * 2.03 + vec3(1.7); a *= 0.5; } return v; }",
      "void main(){",
      "  vec3 d = normalize(vD);",
      "  float t = uTime * 0.015;",
      "  float n1 = fbm(d * 2.4 + vec3(t, 0.0, -t));",
      "  float n2 = fbm(d * 4.6 + vec3(-t * 1.3, t, 2.0));",
      "  float n3 = fbm(d * 1.6 + vec3(4.0, t, 1.0));",
      "  vec3 col = vec3(0.012, 0.01, 0.04);",
      "  float cloudV = smoothstep(0.42, 0.78, n1);",
      "  float cloudT = smoothstep(0.48, 0.82, n2) * smoothstep(0.3, 0.7, n3);",
      "  float cloudG = smoothstep(0.62, 0.9, n3) * smoothstep(0.45, 0.8, n1);",
      "  col += vec3(0.55, 0.22, 0.95) * cloudV * 0.9;",
      "  col += vec3(0.10, 0.80, 0.78) * cloudT * 0.75;",
      "  col += vec3(1.0, 0.74, 0.30) * cloudG * 0.8;",
      "  float fil = pow(smoothstep(0.5, 0.85, n2 * n1 * 1.8), 1.5);",
      "  col += vec3(0.9, 0.8, 1.0) * fil * 0.35;",
      "  gl_FragColor = vec4(col, 1.0);",
      "}",
    ].join("\n"),
  });
  rt.disposables.push(nebMat);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(ROOM_R - 0.1, 48, 32), nebMat);
  dome.position.y = ROOM_H / 2;
  g.add(dome);

  const far = makeStars(2600, 6.4, 7.1, 0.12, starMap, 1);
  const mid = makeStars(900, 5.0, 6.3, 0.18, starMap, 2);
  const near = makeStars(220, 3.6, 4.9, 0.28, starMap, 5);
  [far, mid, near].forEach((p) => {
    p.position.y = ROOM_H / 2;
    g.add(p);
  });

  rt.animatedUpdaters.push((t) => {
    uniforms.uTime.value = t;
    far.rotation.y = t * 0.004;
    mid.rotation.y = -t * 0.008;
    (near.material as THREE.PointsMaterial).opacity = 0.75 + Math.sin(t * 1.7) * 0.25;
    (mid.material as THREE.PointsMaterial).opacity = 0.85 + Math.sin(t * 1.1 + 1.0) * 0.15;
  });
  return g;
}

// ---------------------------------------------------------------------------
// Runtime + gold-grid sweep
// ---------------------------------------------------------------------------

export function createHolodeckShowcaseRuntime(): HolodeckShowcaseRuntime {
  const root = new THREE.Group();
  root.name = "holodeck-showcase";
  const partial = {
    animatedUpdaters: [] as Array<(t: number) => void>,
    disposables: [] as Disposable[],
  };
  const tactical = buildTactical(partial);
  const beach = buildBeach(partial);
  const nebula = buildNebula(partial);
  tactical.visible = false;
  beach.visible = false;
  nebula.visible = false;
  root.add(tactical, beach, nebula);

  const sweep = new THREE.Group();
  sweep.name = "holodeck-sweep";
  sweep.visible = false;

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sweepRing = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.0, 96), ringMat);
  sweepRing.rotation.x = -Math.PI / 2;
  sweepRing.position.y = 0.06;
  sweep.add(sweepRing);

  const gridTex = goldGridTexture();
  gridTex.repeat.set(14, 2);
  partial.disposables.push(gridTex);
  const wallMat = new THREE.MeshBasicMaterial({
    map: gridTex,
    color: 0xfef08a,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sweepWall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, ROOM_H, 64, 1, true), wallMat);
  sweepWall.position.y = ROOM_H / 2;
  sweep.add(sweepWall);

  const veilMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0,
    side: THREE.BackSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sweepVeil = new THREE.Mesh(new THREE.CylinderGeometry(ROOM_R - 0.08, ROOM_R - 0.08, ROOM_H, 48, 1, true), veilMat);
  sweepVeil.position.y = ROOM_H / 2;
  sweep.add(sweepVeil);

  const shimMat = new THREE.LineBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const shimGeo = new THREE.CylinderGeometry(ROOM_R - 0.1, ROOM_R - 0.1, ROOM_H, 40, 6, true);
  const shimmerGrid = new THREE.LineSegments(new THREE.EdgesGeometry(shimGeo, 1), shimMat);
  shimGeo.dispose();
  shimmerGrid.position.y = ROOM_H / 2;
  sweep.add(shimmerGrid);
  partial.disposables.push(ringMat, wallMat, veilMat, shimMat);
  root.add(sweep);

  return {
    root,
    envs: { tactical, beach, nebula },
    sweep,
    sweepRing,
    sweepWall,
    sweepVeil,
    shimmerGrid,
    current: "standby",
    pending: null,
    sweepT: -1,
    sweepStartedAt: 0,
    swapped: false,
    completed: 0,
    animatedUpdaters: partial.animatedUpdaters,
    disposables: partial.disposables,
  };
}

export interface HolodeckShowcaseSceneRefs {
  roomShellGroup: THREE.Group;
  dynamicGroup: THREE.Group;
  panelGroup: THREE.Group;
  stageGroup: THREE.Group;
}

/** Standby keeps the classic grid room + arch + panels; beach/nebula are immersive. */
export function applyHolodeckShowcasePreset(
  rt: HolodeckShowcaseRuntime,
  preset: HolodeckShowcasePreset,
  refs: HolodeckShowcaseSceneRefs
): void {
  rt.current = preset;
  rt.envs.tactical.visible = preset === "tactical";
  rt.envs.beach.visible = preset === "beach";
  rt.envs.nebula.visible = preset === "nebula";
  const immersive = preset === "beach" || preset === "nebula";
  refs.roomShellGroup.visible = !immersive;
  refs.dynamicGroup.visible = !immersive;
  refs.panelGroup.visible = !immersive;
  refs.stageGroup.visible = !immersive;
}

/** Returns true when a transition actually starts (caller plays the shimmer SFX). */
export function requestHolodeckShowcasePreset(
  rt: HolodeckShowcaseRuntime,
  preset: HolodeckShowcasePreset,
  refs: HolodeckShowcaseSceneRefs,
  reducedMotion: boolean
): boolean {
  const target = rt.pending ?? rt.current;
  if (preset === target) return false;
  if (reducedMotion) {
    rt.pending = null;
    rt.sweepT = -1;
    rt.sweep.visible = false;
    applyHolodeckShowcasePreset(rt, preset, refs);
    rt.completed += 1;
    return true;
  }
  rt.pending = preset;
  rt.sweepT = 0;
  rt.sweepStartedAt = performance.now();
  rt.swapped = false;
  rt.sweep.visible = true;
  return true;
}

export function updateHolodeckShowcase(
  rt: HolodeckShowcaseRuntime,
  dt: number,
  t: number,
  refs: HolodeckShowcaseSceneRefs,
  reducedMotion: boolean
): void {
  if (!reducedMotion) {
    for (const fn of rt.animatedUpdaters) fn(t);
  }
  if (rt.sweepT < 0 || rt.pending === null) return;
  rt.sweepT += dt;
  // Wall-clock timing keeps the materialization at ~1.1 s even when frames are slow.
  const p = Math.min(1, (performance.now() - rt.sweepStartedAt) / (HOLODECK_SWEEP_SECONDS * 1000));
  if (!rt.swapped && p >= 0.5) {
    rt.swapped = true;
    applyHolodeckShowcasePreset(rt, rt.pending, refs);
  }
  const radius = 0.3 + p * (ROOM_R + 0.4);
  rt.sweepRing.scale.setScalar(radius);
  (rt.sweepRing.material as THREE.MeshBasicMaterial).opacity = 0.95 * (1 - Math.pow(p, 3));
  const wallR = 0.6 + p * (ROOM_R - 0.4);
  rt.sweepWall.scale.set(wallR, 1, wallR);
  (rt.sweepWall.material as THREE.MeshBasicMaterial).opacity = 0.85 * Math.sin(Math.PI * Math.min(1, p * 1.05));
  const shimmer = Math.max(0, 1 - Math.abs(p - 0.5) / 0.32);
  (rt.sweepVeil.material as THREE.MeshBasicMaterial).opacity = shimmer * 0.22;
  (rt.shimmerGrid.material as THREE.LineBasicMaterial).opacity = shimmer * 0.9;
  rt.shimmerGrid.rotation.y = p * 0.35;
  if (p >= 1) {
    if (!rt.swapped) applyHolodeckShowcasePreset(rt, rt.pending, refs);
    rt.pending = null;
    rt.sweepT = -1;
    rt.sweep.visible = false;
    rt.completed += 1;
  }
}

export function restoreHolodeckRoom(refs: HolodeckShowcaseSceneRefs): void {
  refs.roomShellGroup.visible = true;
  refs.dynamicGroup.visible = true;
  refs.panelGroup.visible = true;
  refs.stageGroup.visible = true;
}

export function disposeHolodeckShowcaseRuntime(rt: HolodeckShowcaseRuntime): void {
  rt.root.traverse((child) => {
    const c = child as THREE.Mesh;
    if (c.geometry) c.geometry.dispose();
    const m = c.material as THREE.Material | THREE.Material[] | undefined;
    if (m) {
      const mats = Array.isArray(m) ? m : [m];
      mats.forEach((mm) => {
        const map = (mm as THREE.MeshBasicMaterial).map;
        if (map) map.dispose();
        mm.dispose();
      });
    }
  });
  rt.disposables.forEach((d) => d.dispose());
  rt.root.removeFromParent();
}
