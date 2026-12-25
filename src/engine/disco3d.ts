import * as THREE from "three";

export const DISCO_BPM = 118;
const BEAT_SEC = 60 / DISCO_BPM;
const BALL_RADIUS = 0.68;
const CEILING_Y = 5.4;
const DESCEND_Y = 3.05;
const HIDDEN_Y = CEILING_Y + BALL_RADIUS + 0.7;
const TRANSITION_SEC = 1.1;
const DANCE_CENTER = new THREE.Vector3(0, 0, -0.6);
const BALL_Z = -1.7;

const SPOT_COLORS = [0xff3fa4, 0x38bdf8, 0xfacc15, 0x34d399, 0xa855f7, 0xfb7185];

export interface DiscoLayerRuntime {
  group: THREE.Group;
  rig: THREE.Group;
  ball: THREE.Mesh;
  spotsGroup: THREE.Group;
  spots: { disc: THREE.Mesh; beam: THREE.Mesh; phase: number; radius: number; speed: number }[];
  lights: { light: THREE.PointLight; phase: number; radius: number }[];
  active: boolean;
  progress: number;
  spin: number;
}

function makeGlowTexture(inner: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0, inner);
    g.addColorStop(0.45, inner.replace("1)", "0.55)"));
    g.addColorStop(1, inner.replace("1)", "0)"));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Faceted chrome mirror ball: flat-shaded icosahedron with per-tile tinted mirror facets + glint dots. */
export function buildDiscoLayer(): DiscoLayerRuntime {
  const group = new THREE.Group();
  group.name = "bridge-disco";

  const rig = new THREE.Group();
  rig.position.set(0, HIDDEN_Y, BALL_Z);
  group.add(rig);

  const geo = new THREE.IcosahedronGeometry(BALL_RADIUS, 1).toNonIndexed();
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color();
  for (let f = 0; f < count / 3; f++) {
    const k = (f * 37) % 11;
    if (k === 0) c.setHSL(0.9, 0.6, 0.62);
    else if (k === 3) c.setHSL(0.55, 0.6, 0.62);
    else if (k === 6) c.setHSL(0.13, 0.6, 0.66);
    else if (k % 2 === 0) c.setHSL(0.6, 0.12, 0.78);
    else c.setHSL(0.62, 0.18, 0.5);
    for (let v = 0; v < 3; v++) {
      colors[(f * 3 + v) * 3] = c.r;
      colors[(f * 3 + v) * 3 + 1] = c.g;
      colors[(f * 3 + v) * 3 + 2] = c.b;
    }
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const ballMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    metalness: 0.92,
    roughness: 0.12,
    emissive: 0x9aa7c7,
    emissiveIntensity: 0.22,
  });
  const ball = new THREE.Mesh(geo, ballMat);
  rig.add(ball);
  const edgeLines = new THREE.LineSegments(
    new THREE.EdgesGeometry(geo, 1),
    new THREE.LineBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.55 })
  );
  edgeLines.scale.setScalar(1.003);
  rig.add(edgeLines);

  // Glinting mirror highlights
  const glintGeo = new THREE.SphereGeometry(0.035, 6, 6);
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (let i = 0; i < 14; i++) {
    const phi = Math.acos(1 - (2 * (i + 0.5)) / 14);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const g = new THREE.Mesh(glintGeo, glintMat);
    g.position.setFromSphericalCoords(BALL_RADIUS + 0.01, phi, theta);
    rig.add(g);
  }

  // Chrome rod from ball up into the ceiling
  const rodLen = CEILING_Y - DESCEND_Y + 1.2;
  const rod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, rodLen, 10),
    new THREE.MeshStandardMaterial({ color: 0xd7dee9, metalness: 0.95, roughness: 0.18 })
  );
  rod.position.y = BALL_RADIUS + rodLen / 2 - 0.02;
  rig.add(rod);
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.12, 0.08, 16),
    new THREE.MeshStandardMaterial({ color: 0xb9c3d4, metalness: 0.9, roughness: 0.25 })
  );
  cap.position.y = BALL_RADIUS + 0.06;
  rig.add(cap);

  // Orbiting colored floor spots + soft vertical beams
  const spotsGroup = new THREE.Group();
  spotsGroup.position.copy(DANCE_CENTER);
  group.add(spotsGroup);
  const spots: DiscoLayerRuntime["spots"] = [];
  const beamTex = makeGlowTexture("rgba(255,255,255,1)");
  for (let i = 0; i < 18; i++) {
    const color = SPOT_COLORS[i % SPOT_COLORS.length];
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(0.34 + (i % 3) * 0.08, 20),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.035;
    spotsGroup.add(disc);

    const beam = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5, 3.4),
      new THREE.MeshBasicMaterial({
        color,
        map: beamTex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    spotsGroup.add(beam);

    spots.push({
      disc,
      beam,
      phase: (i / 18) * Math.PI * 2,
      radius: 0.7 + (i % 4) * 0.5,
      speed: i % 2 === 0 ? 1 : -1,
    });
  }

  const lights: DiscoLayerRuntime["lights"] = [];
  for (let i = 0; i < 3; i++) {
    const light = new THREE.PointLight(SPOT_COLORS[i * 2], 0, 9, 1.4);
    light.position.set(0, 3.2, -0.6);
    group.add(light);
    lights.push({ light, phase: (i / 3) * Math.PI * 2, radius: 2.2 });
  }

  group.visible = false;
  return { group, rig, ball, spotsGroup, spots, lights, active: false, progress: 0, spin: 0 };
}

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export function setDiscoActive(runtime: DiscoLayerRuntime, active: boolean, instant: boolean) {
  runtime.active = active;
  if (instant) runtime.progress = active ? 1 : 0;
}

export function updateDiscoLayer(
  runtime: DiscoLayerRuntime,
  dt: number,
  elapsed: number,
  reducedMotion: boolean,
  camera: THREE.Camera
) {
  const target = runtime.active ? 1 : 0;
  if (runtime.progress !== target) {
    const step = reducedMotion ? dt / 0.6 : dt / TRANSITION_SEC;
    runtime.progress =
      target > runtime.progress
        ? Math.min(target, runtime.progress + step)
        : Math.max(target, runtime.progress - step);
  }
  const p = easeInOut(runtime.progress);
  runtime.group.visible = runtime.progress > 0.001;
  if (!runtime.group.visible) return;

  runtime.rig.position.y = HIDDEN_Y + (DESCEND_Y - HIDDEN_Y) * p;

  if (!reducedMotion) {
    runtime.spin += dt * 0.9;
  }
  runtime.ball.rotation.y = runtime.spin;
  runtime.rig.rotation.y = runtime.spin;
  const beatPulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin((elapsed / BEAT_SEC) * Math.PI * 2);
  (runtime.ball.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.18 + 0.22 * beatPulse * p;

  const camAngle = Math.atan2(camera.position.x - DANCE_CENTER.x, camera.position.z - DANCE_CENTER.z);
  for (const s of runtime.spots) {
    const ang = s.phase + (reducedMotion ? 0 : elapsed * 0.55 * s.speed);
    const x = Math.cos(ang) * s.radius;
    const z = Math.sin(ang) * s.radius * 0.8;
    s.disc.position.x = x;
    s.disc.position.z = z;
    const twinkle = reducedMotion ? 0.7 : 0.55 + 0.45 * Math.sin(elapsed * 3.1 + s.phase * 2);
    (s.disc.material as THREE.MeshBasicMaterial).opacity = 0.85 * p * twinkle;

    s.beam.position.set(x, 1.7, z);
    s.beam.rotation.y = camAngle;
    (s.beam.material as THREE.MeshBasicMaterial).opacity = 0.16 * p * twinkle;
  }

  for (const l of runtime.lights) {
    const ang = l.phase + (reducedMotion ? 0 : elapsed * 0.8);
    l.light.position.set(
      DANCE_CENTER.x + Math.cos(ang) * l.radius,
      3.1,
      DANCE_CENTER.z + Math.sin(ang) * l.radius
    );
    l.light.intensity = (reducedMotion ? 6 : 5 + 4 * beatPulse) * p;
  }
}

export function disposeDiscoLayer(runtime: DiscoLayerRuntime) {
  runtime.group.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        const map = (m as THREE.MeshBasicMaterial).map;
        if (map) map.dispose();
        m.dispose();
      });
    }
  });
}
