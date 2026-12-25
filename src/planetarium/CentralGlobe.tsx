"use client";

import { useEffect } from "react";
import * as THREE from "three";
import type {
  CentralGlobeBodyId,
  CentralGlobeProps,
  SunImageChannel,
} from "@/contracts/deck6StellarCartography";
import type { DataMode } from "@/contracts/loop1";
import { planetariumBus, type CentralGlobeEngineSpec } from "./planetariumBus";

export interface CentralGlobeRuntime {
  group: THREE.Group;
  hitbox: THREE.Mesh;
  globeMesh: THREE.Mesh;
  cloudsMesh: THREE.Mesh;
  rimMesh: THREE.Mesh;
  pedestalRing: THREE.Mesh;
  currentBody: CentralGlobeBodyId;
  currentChannel: SunImageChannel;
  transitionProgress: number;
  transitionDurationSec: number;
  spinSpeed: number;
  textures: Map<string, THREE.Texture>;
  earthMat: THREE.ShaderMaterial;
  moonMat: THREE.ShaderMaterial;
  sunMat: THREE.MeshBasicMaterial;
  marsMat: THREE.MeshStandardMaterial;
  rimMat: THREE.ShaderMaterial;
  cloudsMat: THREE.MeshLambertMaterial;
  /** Grab-to-spin interaction state (yaw lives on globeMesh.rotation.y). */
  spin: CentralGlobeSpinState;
  pulseRing: THREE.Mesh;
}

export interface CentralGlobeSpinState {
  dragging: boolean;
  /** User pitch tilt in radians (clamped). */
  pitch: number;
  /** Momentum in rad/s after release. */
  yawVel: number;
  pitchVel: number;
  lastMoveAt: number;
  /** Seconds since release while momentum glides; -1 when idle. */
  coastT: number;
  /** 0..1 blend back into the gentle auto-spin after momentum settles. */
  autoBlend: number;
  /** Turbo-spin burst velocity (rad/s) from the double-click Easter egg. */
  turboVel: number;
  /** Seconds since the Easter egg pulse started; -1 when idle. */
  pulseT: number;
  reducedMotion: boolean;
}

const EARTH_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalObj;
  void main() {
    vUv = uv;
    vNormalObj = normalize(normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const EARTH_FRAG = /* glsl */ `
  uniform sampler2D uDayTex;
  uniform sampler2D uNightTex;
  uniform vec3 uSunDir;
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vNormalObj;
  void main() {
    vec3 dayCol = texture2D(uDayTex, vUv).rgb;
    vec3 nightCol = texture2D(uNightTex, vUv).rgb;
    float ndl = dot(normalize(vNormalObj), normalize(uSunDir));
    float dayMix = smoothstep(-0.14, 0.18, ndl);
    float twilight = smoothstep(-0.22, 0.0, ndl) * (1.0 - smoothstep(0.0, 0.22, ndl));
    vec3 col = mix(nightCol * 1.35 + vec3(0.015, 0.03, 0.06), dayCol * (0.35 + 0.85 * max(0.0, ndl)), dayMix);
    col += vec3(0.32, 0.16, 0.06) * twilight * 0.45;
    gl_FragColor = vec4(col, uOpacity);
  }
`;

const MOON_FRAG = /* glsl */ `
  uniform sampler2D uTex;
  uniform vec3 uSunDir;
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vNormalObj;
  void main() {
    vec3 texCol = texture2D(uTex, vUv).rgb;
    float ndl = dot(normalize(vNormalObj), normalize(uSunDir));
    float lit = smoothstep(-0.08, 0.16, ndl);
    vec3 col = texCol * (0.18 + 0.92 * lit);
    gl_FragColor = vec4(col, uOpacity);
  }
`;

const RIM_VERT = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const RIM_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uOpacity;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  void main() {
    float fresnel = pow(1.0 - max(0.0, dot(vNormalView, vViewDir)), 2.6);
    gl_FragColor = vec4(uColor, fresnel * uIntensity * uOpacity);
  }
`;

function subsolarDir(latDeg: number, lonDeg: number): THREE.Vector3 {
  const lat = THREE.MathUtils.degToRad(latDeg);
  const lon = THREE.MathUtils.degToRad(lonDeg);
  return new THREE.Vector3(
    Math.cos(lat) * Math.cos(lon),
    Math.sin(lat),
    -Math.cos(lat) * Math.sin(lon)
  ).normalize();
}

function sunChannelTint(channel: SunImageChannel): THREE.Color {
  if (channel === "aia304") return new THREE.Color(0xff6b3d);
  if (channel === "hmiif") return new THREE.Color(0xfff1c4);
  return new THREE.Color(0xffd269);
}

function makePlaceholderTexture(hex: number): THREE.DataTexture {
  const c = new THREE.Color(hex);
  const data = new Uint8Array([
    Math.round(c.r * 255),
    Math.round(c.g * 255),
    Math.round(c.b * 255),
    255,
  ]);
  const tex = new THREE.DataTexture(data, 1, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Live NASA SDO frames are full-disk photographs (square, black corners, caption strip),
 * not 2:1 equirectangular maps. Wrapping them straight onto the sphere looks flat and
 * stretched, so reproject the disk orthographically onto the hemisphere facing the
 * viewer and fill the far side with the photoreal fallback surface.
 */
function reprojectSdoDiskToEquirect(
  diskImg: HTMLImageElement | ImageBitmap,
  baseImg: HTMLImageElement | ImageBitmap | null,
  facingYawRad: number
): THREE.CanvasTexture | null {
  const sw = (diskImg as HTMLImageElement).naturalWidth || diskImg.width;
  const sh = (diskImg as HTMLImageElement).naturalHeight || diskImg.height;
  if (!sw || !sh) return null;
  const src = document.createElement("canvas");
  src.width = sw;
  src.height = sh;
  const sctx = src.getContext("2d", { willReadFrequently: true });
  if (!sctx) return null;
  sctx.drawImage(diskImg as CanvasImageSource, 0, 0);
  const px = sctx.getImageData(0, 0, sw, sh).data;
  const cx = (sw - 1) / 2;
  const cy = (sh - 1) / 2;

  // Detect the solar limb from the radial brightness profile around the image centre.
  const r0 = Math.floor(sw * 0.25);
  const r1 = Math.floor(sw * 0.5) - 1;
  const prof: number[] = [];
  for (let r = r0; r < r1; r++) {
    let sum = 0;
    const steps = 240;
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * Math.PI * 2;
      const x = Math.min(sw - 1, Math.max(0, Math.round(cx + Math.cos(a) * r)));
      const y = Math.min(sh - 1, Math.max(0, Math.round(cy + Math.sin(a) * r)));
      const i = (y * sw + x) * 4;
      sum += (px[i] + px[i + 1] + px[i + 2]) / 3;
    }
    prof.push(sum / steps);
  }
  let peakIdx = 0;
  for (let i = 1; i < prof.length; i++) if (prof[i] > prof[peakIdx]) peakIdx = i;
  let dropIdx = 1;
  let maxDrop = -Infinity;
  for (let i = 1; i < prof.length; i++) {
    const d = prof[i - 1] - prof[i];
    if (d > maxDrop) {
      maxDrop = d;
      dropIdx = i;
    }
  }
  const R = maxDrop > 0.12 * prof[peakIdx] ? r0 + dropIdx - 0.5 : r0 + peakIdx;
  if (!(R > sw * 0.2)) return null;

  const W = 2048;
  const H = 1024;
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  const octx = out.getContext("2d");
  if (!octx) return null;
  let base: Uint8ClampedArray | null = null;
  if (baseImg) {
    const bc = document.createElement("canvas");
    bc.width = W;
    bc.height = H;
    const bctx = bc.getContext("2d", { willReadFrequently: true });
    if (bctx) {
      bctx.drawImage(baseImg as CanvasImageSource, 0, 0, W, H);
      base = bctx.getImageData(0, 0, W, H).data;
    }
  }
  const img = octx.createImageData(W, H);
  const o = img.data;

  // Local direction on the globe that faces the camera (+z world) given mesh rotation.y.
  const fx = -Math.sin(facingYawRad);
  const fz = Math.cos(facingYawRad);
  // Camera-right (+x world) in local space.
  const rx = Math.cos(facingYawRad);
  const rz = Math.sin(facingYawRad);

  const sample = (x: number, y: number, c: number) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const x1 = Math.min(sw - 1, x0 + 1);
    const y1 = Math.min(sh - 1, y0 + 1);
    const ax = x - x0;
    const ay = y - y0;
    const p = (yy: number, xx: number) => px[(yy * sw + xx) * 4 + c];
    return (
      p(y0, x0) * (1 - ax) * (1 - ay) +
      p(y0, x1) * ax * (1 - ay) +
      p(y1, x0) * (1 - ax) * ay +
      p(y1, x1) * ax * ay
    );
  };

  for (let j = 0; j < H; j++) {
    const v = (j + 0.5) / H;
    const theta = v * Math.PI;
    const ny = Math.cos(theta);
    const st = Math.sin(theta);
    for (let i = 0; i < W; i++) {
      const u = (i + 0.5) / W;
      const phi = u * Math.PI * 2;
      const nx = -Math.cos(phi) * st;
      const nz = Math.sin(phi) * st;
      const pz = nx * fx + nz * fz;
      const pr = nx * rx + nz * rz;
      const oi = (j * W + i) * 4;
      // far side: fallback surface, slightly dimmed to sit behind the limb
      const back = [0, 1, 2].map((c) => (base ? base[oi + c] * 0.62 : 150));
      let col = back;
      if (pz > -0.12) {
        const sx = Math.min(sw - 1.001, Math.max(0, cx + R * pr));
        const sy = Math.min(sh - 1.001, Math.max(0, cy - R * ny));
        const mu = Math.max(0, pz);
        const ld = 0.45 + 0.55 * Math.pow(mu, 0.6);
        const front = [0, 1, 2].map((c) => sample(sx, sy, c) * ld);
        let t = Math.min(1, Math.max(0, (pz + 0.1) / 0.22));
        t = t * t * (3 - 2 * t);
        col = front.map((f, c) => f * t + back[c] * (1 - t));
      }
      o[oi] = col[0];
      o[oi + 1] = col[1];
      o[oi + 2] = col[2];
      o[oi + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(out);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function buildCentralGlobeRuntime(): CentralGlobeRuntime {
  const group = new THREE.Group();
  group.name = "deck6-central-globe";
  group.position.set(0, 1.56, -1.35);

  const textures = new Map<string, THREE.Texture>();
  const loader = new THREE.TextureLoader();

  const loadTex = (key: string, url: string, fallbackHex: number): THREE.Texture => {
    const existing = textures.get(key);
    if (existing) return existing;
    const placeholder = makePlaceholderTexture(fallbackHex);
    textures.set(key, placeholder);
    loader.load(
      url,
      (loaded) => {
        loaded.colorSpace = THREE.SRGBColorSpace;
        loaded.wrapS = THREE.RepeatWrapping;
        loaded.wrapT = THREE.ClampToEdgeWrapping;
        loaded.needsUpdate = true;
        textures.set(key, loaded);
        if (key === "earth-day") earthMat.uniforms.uDayTex.value = loaded;
        if (key === "earth-night") earthMat.uniforms.uNightTex.value = loaded;
        if (key === "earth-clouds") {
          cloudsMat.map = loaded;
          cloudsMat.needsUpdate = true;
        }
        if (key === "sun-fallback" && runtime.currentBody === "sun") {
          sunMat.map = loaded;
          sunMat.needsUpdate = true;
        }
        if (key === "mars-color") {
          marsMat.map = loaded;
          marsMat.needsUpdate = true;
        }
        if (key === "moon-lro") moonMat.uniforms.uTex.value = loaded;
      },
      undefined,
      () => {
        /* keep placeholder if offline */
      }
    );
    return placeholder;
  };

  const dayPh = makePlaceholderTexture(0x1f6aa5);
  const nightPh = makePlaceholderTexture(0x0b1526);
  const moonPh = makePlaceholderTexture(0x9ca3af);

  const earthMat = new THREE.ShaderMaterial({
    vertexShader: EARTH_VERT,
    fragmentShader: EARTH_FRAG,
    uniforms: {
      uDayTex: { value: dayPh },
      uNightTex: { value: nightPh },
      uSunDir: { value: subsolarDir(-0.17, 114.39) },
      uOpacity: { value: 1 },
    },
    transparent: true,
  });

  const moonMat = new THREE.ShaderMaterial({
    vertexShader: EARTH_VERT,
    fragmentShader: MOON_FRAG,
    uniforms: {
      uTex: { value: moonPh },
      uSunDir: { value: new THREE.Vector3(0.6, 0.25, 0.75).normalize() },
      uOpacity: { value: 1 },
    },
    transparent: true,
  });

  const sunMat = new THREE.MeshBasicMaterial({
    color: 0xffd269,
    transparent: true,
    opacity: 1,
  });

  const marsMat = new THREE.MeshStandardMaterial({
    color: 0xe6a17c,
    roughness: 0.85,
    metalness: 0.05,
    transparent: true,
    opacity: 1,
  });

  const cloudsMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });

  const rimMat = new THREE.ShaderMaterial({
    vertexShader: RIM_VERT,
    fragmentShader: RIM_FRAG,
    uniforms: {
      uColor: { value: new THREE.Color(0x56c2ff) },
      uIntensity: { value: 0.82 },
      uOpacity: { value: 1 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });

  const globeRadius = 0.62;
  const globeGeo = new THREE.SphereGeometry(globeRadius, 48, 36);
  const globeMesh = new THREE.Mesh(globeGeo, earthMat);
  globeMesh.name = "deck6-central-globe-mesh";
  globeMesh.rotation.y = 2.35;

  const cloudsMesh = new THREE.Mesh(new THREE.SphereGeometry(globeRadius * 1.016, 40, 28), cloudsMat);
  cloudsMesh.name = "deck6-central-globe-clouds";

  const rimMesh = new THREE.Mesh(new THREE.SphereGeometry(globeRadius * 1.075, 40, 28), rimMat);
  rimMesh.name = "deck6-central-globe-rim";

  // Invisible generous raycast hitbox for effortless phone & desktop tapping
  const hitbox = new THREE.Mesh(
    new THREE.SphereGeometry(globeRadius * 1.24, 16, 12),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hitbox.name = "deck6-central-globe-hitbox";
  hitbox.userData.centralGlobe = true;

  // Sleek holographic projector ring beneath the globe
  const pedestalRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.74, 0.022, 12, 64),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.68 })
  );
  pedestalRing.rotation.x = Math.PI / 2;
  pedestalRing.position.set(0, -0.78, 0);

  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.68, 48),
    new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.set(0, -0.79, 0);

  // Luminous holographic equatorial pulse ring (Easter egg on double-click / double-tap)
  const pulseRing = new THREE.Mesh(
    new THREE.TorusGeometry(globeRadius * 1.2, 0.026, 10, 96),
    new THREE.MeshBasicMaterial({
      color: 0x7df9ff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  pulseRing.rotation.x = Math.PI / 2;
  pulseRing.name = "deck6-central-globe-pulse";
  pulseRing.renderOrder = 6;
  (pulseRing.material as THREE.MeshBasicMaterial).depthTest = false;
  pulseRing.visible = false;

  group.add(globeMesh, cloudsMesh, rimMesh, hitbox, pedestalRing, innerRing, pulseRing);

  const runtime: CentralGlobeRuntime = {
    group,
    hitbox,
    globeMesh,
    cloudsMesh,
    rimMesh,
    pedestalRing,
    currentBody: "earth",
    currentChannel: "aia171",
    transitionProgress: 1,
    transitionDurationSec: 0.6,
    spinSpeed: 0.14,
    textures,
    earthMat,
    moonMat,
    sunMat,
    marsMat,
    rimMat,
    cloudsMat,
    pulseRing,
    spin: {
      dragging: false,
      pitch: 0,
      yawVel: 0,
      pitchVel: 0,
      lastMoveAt: 0,
      coastT: -1,
      autoBlend: 1,
      turboVel: 0,
      pulseT: -1,
      reducedMotion: false,
    },
  };

  // Preload all local bundled textures (zero external hotlinking)
  loadTex("earth-day", "/deck6/globes/earth-day.jpg", 0x1f6aa5);
  loadTex("earth-night", "/deck6/globes/earth-night.jpg", 0x0b1526);
  loadTex("earth-clouds", "/deck6/globes/earth-clouds.png", 0xffffff);
  loadTex("sun-fallback", "/deck6/globes/sun-fallback.jpg", 0xffb338);
  loadTex("mars-color", "/deck6/globes/mars-color.jpg", 0xc8643a);
  loadTex("moon-lro", "/deck6/globes/moon-lro.jpg", 0x9ca3af);

  return runtime;
}

export function applyCentralGlobeData(
  runtime: CentralGlobeRuntime,
  spec: CentralGlobeEngineSpec
): void {
  const { data, sunChannel, mode, transitionMs, reducedMotion } = spec;
  const changed = runtime.currentBody !== data.body || runtime.currentChannel !== sunChannel;
  runtime.currentBody = data.body;
  runtime.currentChannel = sunChannel;
  runtime.transitionDurationSec = Math.max(0.05, transitionMs / 1000);

  if (changed) {
    runtime.transitionProgress = reducedMotion ? 1 : 0;
  }

  runtime.cloudsMesh.visible = data.body === "earth";

  if (data.body === "earth") {
    runtime.globeMesh.material = runtime.earthMat;
    if (data.subsolar) {
      runtime.earthMat.uniforms.uSunDir.value.copy(
        subsolarDir(data.subsolar.latitudeDeg, data.subsolar.longitudeDeg)
      );
    }
    runtime.rimMat.uniforms.uColor.value.setHex(0x56c2ff);
    runtime.rimMat.uniforms.uIntensity.value = 0.82;
    (runtime.pedestalRing.material as THREE.MeshBasicMaterial).color.setHex(0x38bdf8);
    runtime.spinSpeed = 0.14;
  } else if (data.body === "sun") {
    runtime.globeMesh.material = runtime.sunMat;
    const fallbackTex = runtime.textures.get("sun-fallback") ?? null;
    runtime.sunMat.map = fallbackTex;
    runtime.sunMat.color.copy(sunChannelTint(sunChannel));
    runtime.sunMat.needsUpdate = true;
    runtime.rimMat.uniforms.uColor.value.copy(sunChannelTint(sunChannel));
    runtime.rimMat.uniforms.uIntensity.value = 1.05;
    (runtime.pedestalRing.material as THREE.MeshBasicMaterial).color.setHex(0xf59e0b);
    runtime.spinSpeed = 0.08;

    // Live mode: try server-proxied SDO channel image, seamlessly keeping fallback if unavailable
    if (mode === "live") {
      const liveUrl = "/api/v5/deck6/sun/image/" + sunChannel;
      const loader = new THREE.TextureLoader();
      loader.load(
        liveUrl,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.needsUpdate = true;
          // SDO frames are disks: unwrap onto the sphere instead of stretching the square image.
          const fb = runtime.textures.get("sun-fallback");
          const fbImg = fb && fb.image && (fb.image as HTMLImageElement).width > 1 ? (fb.image as HTMLImageElement) : null;
          let mapped: THREE.Texture = tex;
          try {
            const eq = reprojectSdoDiskToEquirect(
              tex.image as HTMLImageElement,
              fbImg,
              runtime.globeMesh.rotation.y
            );
            if (eq) mapped = eq;
          } catch {
            /* keep raw frame if canvas unavailable */
          }
          runtime.textures.set("sun-live-" + sunChannel, mapped);
          if (runtime.currentBody === "sun" && runtime.currentChannel === sunChannel) {
            runtime.sunMat.map = mapped;
            runtime.sunMat.color.setHex(0xffffff);
            runtime.sunMat.needsUpdate = true;
          }
        },
        undefined,
        () => {
          // Automatic fallback to bundled sun-fallback.jpg (never broken)
        }
      );
    }
  } else if (data.body === "mars") {
    runtime.globeMesh.material = runtime.marsMat;
    runtime.rimMat.uniforms.uColor.value.setHex(0xe8885a);
    runtime.rimMat.uniforms.uIntensity.value = 0.65;
    (runtime.pedestalRing.material as THREE.MeshBasicMaterial).color.setHex(0xf97316);
    runtime.spinSpeed = 0.12;
  } else {
    runtime.globeMesh.material = runtime.moonMat;
    const phase = data.lunarPhase?.phaseFraction ?? 0.5;
    const angle = phase * Math.PI * 2;
    runtime.moonMat.uniforms.uSunDir.value
      .set(Math.sin(angle), 0.15, -Math.cos(angle))
      .normalize();
    runtime.rimMat.uniforms.uColor.value.setHex(0xdbeafe);
    runtime.rimMat.uniforms.uIntensity.value = 0.5;
    (runtime.pedestalRing.material as THREE.MeshBasicMaterial).color.setHex(0x94a3b8);
    runtime.spinSpeed = 0.06;
  }
}

export function updateCentralGlobe(
  runtime: CentralGlobeRuntime,
  dt: number,
  elapsed: number,
  reducedMotion: boolean
): void {
  if (runtime.transitionProgress < 1) {
    runtime.transitionProgress = reducedMotion
      ? 1
      : Math.min(1, runtime.transitionProgress + dt / runtime.transitionDurationSec);
  }
  const ease = 1 - Math.pow(1 - runtime.transitionProgress, 3);
  const scale = 0.84 + 0.16 * ease;
  runtime.globeMesh.scale.setScalar(scale);
  runtime.cloudsMesh.scale.setScalar(scale);
  runtime.rimMesh.scale.setScalar(scale);

  runtime.earthMat.uniforms.uOpacity.value = ease;
  runtime.moonMat.uniforms.uOpacity.value = ease;
  runtime.sunMat.opacity = ease;
  runtime.marsMat.opacity = ease;
  runtime.rimMat.uniforms.uOpacity.value = ease;
  runtime.cloudsMat.opacity = 0.52 * ease;

  const sp = runtime.spin;
  sp.reducedMotion = reducedMotion;
  let yawDelta = 0;
  let pitchDelta = 0;

  if (sp.dragging) {
    // Direct manipulation: rotation is applied by dragCentralGlobe().
    sp.autoBlend = 0;
  } else {
    if (sp.coastT >= 0) {
      // Momentum glide with ~0.95 per-frame (60fps) damping
      const decay = Math.pow(0.95, dt * 60);
      yawDelta += sp.yawVel * dt;
      pitchDelta += sp.pitchVel * dt;
      sp.yawVel *= decay;
      sp.pitchVel *= decay;
      sp.coastT += dt;
      if (Math.abs(sp.yawVel) < 0.05 && Math.abs(sp.pitchVel) < 0.05) {
        sp.coastT = -1;
        sp.yawVel = 0;
        sp.pitchVel = 0;
      }
    } else if (sp.autoBlend < 1) {
      // Gently resume the slow auto-spin
      sp.autoBlend = Math.min(1, sp.autoBlend + dt / 1.2);
    }
    if (!reducedMotion) {
      const eased = sp.autoBlend * sp.autoBlend * (3 - 2 * sp.autoBlend);
      yawDelta += dt * runtime.spinSpeed * eased;
    }
  }

  if (sp.turboVel !== 0) {
    yawDelta += sp.turboVel * dt;
    sp.turboVel *= Math.pow(0.965, dt * 60);
    if (Math.abs(sp.turboVel) < 0.08) sp.turboVel = 0;
  }

  if (yawDelta !== 0) {
    runtime.globeMesh.rotation.y += yawDelta;
    runtime.cloudsMesh.rotation.y += yawDelta * (sp.dragging || sp.coastT >= 0 || sp.turboVel !== 0 ? 1 : 1.35);
  } else if (!reducedMotion && !sp.dragging) {
    runtime.cloudsMesh.rotation.y += dt * runtime.spinSpeed * 0.35 * sp.autoBlend;
  }
  if (pitchDelta !== 0) {
    sp.pitch = THREE.MathUtils.clamp(sp.pitch + pitchDelta, -PITCH_LIMIT, PITCH_LIMIT);
  }
  // Tilt eases back toward level once the user lets go and momentum has settled
  if (!sp.dragging && sp.coastT < 0 && sp.pitch !== 0) {
    sp.pitch *= Math.pow(0.985, dt * 60);
    if (Math.abs(sp.pitch) < 0.002) sp.pitch = 0;
  }
  runtime.globeMesh.rotation.x = sp.pitch;
  runtime.cloudsMesh.rotation.x = sp.pitch;

  if (sp.pulseT >= 0) {
    sp.pulseT += dt;
    const t = sp.pulseT / PULSE_SEC;
    const mat = runtime.pulseRing.material as THREE.MeshBasicMaterial;
    if (t >= 1) {
      sp.pulseT = -1;
      runtime.pulseRing.visible = false;
      mat.opacity = 0;
    } else {
      runtime.pulseRing.visible = true;
      runtime.pulseRing.scale.setScalar(0.95 + t * 0.55);
      mat.opacity = 0.95 * (1 - t) * (1 - t);
    }
  }

  if (!reducedMotion) {
    runtime.group.position.y = 1.56 + Math.sin(elapsed * 1.1) * 0.03;
  } else {
    runtime.group.position.y = 1.56;
  }
}

const PITCH_LIMIT = 0.95;
const PULSE_SEC = 1.1;

function nowMs(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

/** Pointer went down on the globe: stop momentum so the grab feels solid. */
export function beginCentralGlobeDrag(runtime: CentralGlobeRuntime): void {
  const sp = runtime.spin;
  sp.dragging = true;
  sp.yawVel = 0;
  sp.pitchVel = 0;
  sp.coastT = -1;
  sp.autoBlend = 0;
  sp.lastMoveAt = nowMs();
}

/** Drag delta in screen px -> yaw + clamped pitch, tracking release velocity. */
export function dragCentralGlobe(runtime: CentralGlobeRuntime, dx: number, dy: number): void {
  const sp = runtime.spin;
  const dYaw = dx * 0.0095;
  const dPitch = dy * 0.0075;
  runtime.globeMesh.rotation.y += dYaw;
  runtime.cloudsMesh.rotation.y += dYaw;
  sp.pitch = THREE.MathUtils.clamp(sp.pitch + dPitch, -PITCH_LIMIT, PITCH_LIMIT);
  const now = nowMs();
  const dtMs = Math.max(8, Math.min(80, now - sp.lastMoveAt));
  sp.lastMoveAt = now;
  const instYaw = THREE.MathUtils.clamp((dYaw / dtMs) * 1000, -14, 14);
  const instPitch = THREE.MathUtils.clamp((dPitch / dtMs) * 1000, -8, 8);
  sp.yawVel = sp.yawVel * 0.35 + instYaw * 0.65;
  sp.pitchVel = sp.pitchVel * 0.35 + instPitch * 0.65;
}

/** Pointer released: glide with momentum unless the pointer had stopped moving. */
export function endCentralGlobeDrag(runtime: CentralGlobeRuntime): void {
  const sp = runtime.spin;
  sp.dragging = false;
  const idle = nowMs() - sp.lastMoveAt;
  if (idle > 90 || sp.reducedMotion) {
    sp.yawVel = 0;
    sp.pitchVel = 0;
  }
  if (Math.abs(sp.yawVel) > 0.05 || Math.abs(sp.pitchVel) > 0.05) {
    sp.coastT = 0;
  } else {
    sp.coastT = -1;
  }
}

/** Zero-clutter Easter egg: joyful turbo-spin burst + holographic equatorial pulse ring. */
export function triggerCentralGlobeEasterEgg(runtime: CentralGlobeRuntime): void {
  const sp = runtime.spin;
  const dir = sp.yawVel < -0.2 ? -1 : 1;
  sp.turboVel = sp.reducedMotion ? 0 : dir * 11;
  sp.pulseT = 0;
  runtime.pulseRing.visible = true;
}

export function disposeCentralGlobe(runtime: CentralGlobeRuntime): void {
  runtime.group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
  });
  runtime.earthMat.dispose();
  runtime.moonMat.dispose();
  runtime.sunMat.dispose();
  runtime.marsMat.dispose();
  runtime.rimMat.dispose();
  runtime.cloudsMat.dispose();
  (runtime.pulseRing.material as THREE.Material).dispose();
  for (const tex of runtime.textures.values()) {
    tex.dispose();
  }
  runtime.textures.clear();
}

export interface CentralGlobeDriverProps extends CentralGlobeProps {
  sunChannel?: SunImageChannel;
  mode?: DataMode;
}

/**
 * Contract-compliant React driver that synchronizes the 3D central globe
 * inside SharedRoomEngine via planetariumBus.
 */
export function CentralGlobe({
  data,
  transitionMs,
  reducedMotion,
  sunChannel = "aia171",
  mode = "mock",
}: CentralGlobeDriverProps) {
  useEffect(() => {
    planetariumBus.setGlobeSpec({
      data,
      sunChannel,
      mode,
      transitionMs,
      reducedMotion,
    });
  }, [data, sunChannel, mode, transitionMs, reducedMotion]);

  return null;
}
