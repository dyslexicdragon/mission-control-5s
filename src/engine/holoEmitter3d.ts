import * as THREE from "three";

export interface VolumetricEmitterHandle {
  group: THREE.Group;
  update: (dt: number, elapsed: number, reducedMotion: boolean) => void;
  dispose: () => void;
}

export interface HoloConsoleUnitHandle extends VolumetricEmitterHandle {
  hitMeshes: THREE.Object3D[];
}

export interface CentralHoloPedestalHandle extends VolumetricEmitterHandle {
  setFocused: (label: string | null) => void;
}

function makeVolumetricBeamTexture(accentHex: number): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (ctx) {
    const col = new THREE.Color(accentHex);
    const r = Math.round(col.r * 255);
    const g = Math.round(col.g * 255);
    const b = Math.round(col.b * 255);

    // Smooth vertical falloff: brightest at emitter aperture (bottom, y=256), soft fade toward top (y=0)
    const grad = ctx.createLinearGradient(0, 256, 0, 0);
    grad.addColorStop(0.0, `rgba(${r}, ${g}, ${b}, 0.62)`);
    grad.addColorStop(0.28, `rgba(${r}, ${g}, ${b}, 0.28)`);
    grad.addColorStop(0.72, `rgba(${r}, ${g}, ${b}, 0.11)`);
    grad.addColorStop(1.0, `rgba(${r}, ${g}, ${b}, 0.0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle vertical optical projection rays
    for (let i = 0; i < 16; i++) {
      const x = (i / 16) * 256 + 4;
      const rayW = i % 3 === 0 ? 7 : 3;
      const rayGrad = ctx.createLinearGradient(0, 256, 0, 0);
      rayGrad.addColorStop(0, `rgba(255, 255, 255, ${i % 3 === 0 ? 0.24 : 0.1})`);
      rayGrad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, 0.08)`);
      rayGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = rayGrad;
      ctx.fillRect(x, 0, rayW, 256);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeScanlineTexture(accentHex: number): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (ctx) {
    const col = new THREE.Color(accentHex);
    const r = Math.round(col.r * 255);
    const g = Math.round(col.g * 255);
    const b = Math.round(col.b * 255);
    ctx.clearRect(0, 0, 64, 256);
    for (let y = 0; y < 256; y += 6) {
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.16)`;
      ctx.fillRect(0, y, 64, 2);
    }
    // Bright moving scan band
    const band = ctx.createLinearGradient(0, 100, 0, 148);
    band.addColorStop(0, "rgba(255,255,255,0)");
    band.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.34)`);
    band.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = band;
    ctx.fillRect(0, 100, 64, 48);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeParticleSpriteTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.35, "rgba(255,255,255,0.65)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeHoloConsoleCanvas(
  label: string,
  accentCss: string,
  secondaryCss: string
): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 360;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, c.width, c.height);

    // Translucent holographic glass field
    const bg = ctx.createLinearGradient(0, 0, 0, c.height);
    bg.addColorStop(0, "rgba(7, 16, 30, 0.72)");
    bg.addColorStop(1, "rgba(10, 22, 40, 0.84)");
    ctx.fillStyle = bg;
    ctx.fillRect(10, 10, c.width - 20, c.height - 20);

    // Subtle holographic grid
    ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
    ctx.lineWidth = 1;
    for (let x = 28; x < c.width - 20; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, 16);
      ctx.lineTo(x, c.height - 16);
      ctx.stroke();
    }
    for (let y = 28; y < c.height - 20; y += 36) {
      ctx.beginPath();
      ctx.moveTo(16, y);
      ctx.lineTo(c.width - 16, y);
      ctx.stroke();
    }

    // Glowing corner brackets + thin frame
    ctx.strokeStyle = accentCss;
    ctx.lineWidth = 3;
    ctx.strokeRect(12, 12, c.width - 24, c.height - 24);
    ctx.lineWidth = 7;
    const bLen = 42;
    const corners: [number, number, number, number][] = [
      [12, 12, 1, 1],
      [c.width - 12, 12, -1, 1],
      [12, c.height - 12, 1, -1],
      [c.width - 12, c.height - 12, -1, -1],
    ];
    for (const [cx, cy, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * bLen, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * bLen);
      ctx.stroke();
    }

    // Top holographic header strip
    ctx.fillStyle = accentCss;
    ctx.fillRect(28, 28, c.width - 56, 36);
    ctx.fillStyle = "#060b14";
    ctx.font = "800 20px monospace";
    ctx.fillText("HOLOGRAPHIC CONSOLE · ACTIVE", 42, 53);

    // Main title
    ctx.fillStyle = "#f8fafc";
    ctx.font = "900 44px system-ui, -apple-system, sans-serif";
    ctx.fillText(label.toUpperCase(), 34, 152, c.width - 68);

    // Clean live telemetry bars
    ctx.fillStyle = secondaryCss;
    ctx.globalAlpha = 0.82;
    ctx.fillRect(34, 194, 240, 12);
    ctx.fillRect(34, 220, 168, 12);
    ctx.globalAlpha = 0.55;
    ctx.fillRect(298, 194, 290, 38);
    ctx.globalAlpha = 1;

    // Action prompt
    ctx.fillStyle = accentCss;
    ctx.font = "800 24px monospace";
    ctx.fillText("TAP TO PROJECT CENTER HOLOGRAM ▸", 34, 308);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeFocusedCenterHoloTexture(
  label: string,
  accentCss: string
): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 180;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.fillStyle = "rgba(6, 15, 28, 0.72)";
    ctx.fillRect(8, 8, c.width - 16, c.height - 16);
    ctx.strokeStyle = accentCss;
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, c.width - 20, c.height - 20);
    ctx.fillStyle = accentCss;
    ctx.font = "800 18px monospace";
    ctx.fillText("CENTER HOLOGRAM PROJECTION · FOCUSED", 30, 48);
    ctx.fillStyle = "#f8fafc";
    ctx.font = "900 42px system-ui, -apple-system, sans-serif";
    ctx.fillText(label.toUpperCase(), 30, 124, c.width - 60);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Detailed metallic/lensed emitter ring + glowing optical aperture.
 */
export function buildEmitterApertureRing(opts: {
  radius: number;
  accentHex: number;
  trimHex?: number;
  pipCount?: number;
}): {
  group: THREE.Group;
  apertureMat: THREE.MeshStandardMaterial;
  lensRingMat: THREE.MeshStandardMaterial;
} {
  const { radius, accentHex, trimHex = 0x94a3b8, pipCount = 6 } = opts;
  const group = new THREE.Group();
  group.name = "holo-emitter-aperture";

  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x26303d,
    metalness: 0.84,
    roughness: 0.26,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimHex,
    metalness: 0.88,
    roughness: 0.22,
  });
  const apertureMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.4,
    metalness: 0.2,
    roughness: 0.15,
  });
  const lensRingMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: accentHex,
    emissiveIntensity: 0.75,
    metalness: 0.85,
    roughness: 0.18,
  });

  // Outer machined bezel ring
  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius, Math.max(0.016, radius * 0.12), 12, 36),
    housingMat
  );
  outerRing.rotation.x = Math.PI / 2;
  group.add(outerRing);

  // Inner metallic lens collar
  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.74, Math.max(0.012, radius * 0.075), 10, 32),
    trimMat
  );
  innerRing.rotation.x = Math.PI / 2;
  innerRing.position.y = 0.012;
  group.add(innerRing);

  // Recessed dark optical well
  const well = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.72, radius * 0.78, Math.max(0.03, radius * 0.16), 28),
    housingMat
  );
  well.position.y = -0.015;
  group.add(well);

  // Glowing optical aperture lens disc
  const lens = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 0.62, 28),
    apertureMat
  );
  lens.rotation.x = -Math.PI / 2;
  lens.position.y = 0.016;
  group.add(lens);

  // Center optical ring highlight
  const coreRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.34, Math.max(0.008, radius * 0.045), 8, 24),
    lensRingMat
  );
  coreRing.rotation.x = Math.PI / 2;
  coreRing.position.y = 0.022;
  group.add(coreRing);

  // Radial optical diode pips around the bezel
  for (let i = 0; i < pipCount; i++) {
    const a = (i / pipCount) * Math.PI * 2;
    const pip = new THREE.Mesh(
      new THREE.CylinderGeometry(
        Math.max(0.01, radius * 0.065),
        Math.max(0.01, radius * 0.065),
        Math.max(0.02, radius * 0.12),
        8
      ),
      lensRingMat
    );
    pip.position.set(Math.cos(a) * radius * 0.96, 0.02, Math.sin(a) * radius * 0.96);
    group.add(pip);
  }

  return { group, apertureMat, lensRingMat };
}

interface FloatingBeamParts {
  group: THREE.Group;
  beamMat: THREE.MeshBasicMaterial;
  beamTex: THREE.CanvasTexture;
  particlesMat: THREE.PointsMaterial;
  particleTex: THREE.CanvasTexture;
  update: (dt: number, elapsed: number, reducedMotion: boolean, intensityScale?: number) => void;
  dispose: () => void;
}

/**
 * Visible additive volumetric projection cone + floating light particles.
 * Projects from y=0 upward to y=height (or downward if direction=-1).
 */
export function buildVolumetricBeamCone(opts: {
  bottomRadius: number;
  topRadius: number;
  height: number;
  accentHex: number;
  opacity?: number;
  particleCount?: number;
  direction?: 1 | -1;
}): FloatingBeamParts {
  const {
    bottomRadius,
    topRadius,
    height,
    accentHex,
    opacity = 0.42,
    particleCount = 26,
    direction = 1,
  } = opts;
  const group = new THREE.Group();
  group.name = "holo-volumetric-beam";

  const beamTex = makeVolumetricBeamTexture(accentHex);
  const beamMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Outer volumetric cone
  const rTop = direction === 1 ? topRadius : bottomRadius;
  const rBot = direction === 1 ? bottomRadius : topRadius;
  const coneGeo = new THREE.CylinderGeometry(rTop, rBot, height, 28, 1, true);
  if (direction === -1) {
    // Flip UVs so brightest end stays at the emitter (top)
    const uv = coneGeo.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      uv.setY(i, 1 - uv.getY(i));
    }
    uv.needsUpdate = true;
  }
  const outerCone = new THREE.Mesh(coneGeo, beamMat);
  outerCone.position.y = direction * (height / 2);
  group.add(outerCone);

  // Subtle inner bright core beam
  const innerCone = new THREE.Mesh(
    new THREE.CylinderGeometry(rTop * 0.56, rBot * 0.62, height * 0.92, 20, 1, true),
    beamMat
  );
  innerCone.position.y = direction * (height * 0.46);
  group.add(innerCone);

  // Floating light particles rising/drifting along the projection beam
  const particleTex = makeParticleSpriteTexture();
  const pGeom = new THREE.BufferGeometry();
  const positions = new Float32Array(particleCount * 3);
  const meta: { t: number; angle: number; radial: number; speed: number; spin: number }[] = [];

  for (let i = 0; i < particleCount; i++) {
    const t = (i + 0.35) / particleCount;
    const angle = i * 2.39996;
    const radial = 0.25 + ((i * 37) % 100) / 145;
    const speed = 0.16 + ((i * 19) % 10) * 0.022;
    const spin = (i % 2 === 0 ? 1 : -1) * (0.28 + ((i * 13) % 7) * 0.05);
    meta.push({ t, angle, radial, speed, spin });
    const rAtT = (bottomRadius + (topRadius - bottomRadius) * t) * radial;
    positions[i * 3] = Math.cos(angle) * rAtT;
    positions[i * 3 + 1] = direction * t * height;
    positions[i * 3 + 2] = Math.sin(angle) * rAtT;
  }
  pGeom.setAttribute("position", new THREE.BufferAttribute(positions, 3));

  const particlesMat = new THREE.PointsMaterial({
    color: accentHex,
    map: particleTex,
    size: Math.max(0.055, Math.min(0.11, topRadius * 0.14)),
    transparent: true,
    opacity: Math.min(0.92, opacity + 0.36),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const points = new THREE.Points(pGeom, particlesMat);
  group.add(points);

  const update = (
    dt: number,
    elapsed: number,
    reducedMotion: boolean,
    intensityScale = 1
  ) => {
    beamMat.opacity = Math.min(0.85, opacity * intensityScale * (reducedMotion ? 1 : 0.92 + Math.sin(elapsed * 2.4) * 0.08));
    particlesMat.opacity = Math.min(0.95, (opacity + 0.36) * intensityScale);
    if (reducedMotion) return;

    beamTex.offset.x = (elapsed * 0.06) % 1;
    const posAttr = pGeom.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < particleCount; i++) {
      const m = meta[i];
      m.t = (m.t + dt * m.speed * Math.max(0.75, intensityScale)) % 1;
      m.angle += dt * m.spin;
      const rAtT = (bottomRadius + (topRadius - bottomRadius) * m.t) * m.radial;
      posAttr.setXYZ(
        i,
        Math.cos(m.angle) * rAtT,
        direction * m.t * height,
        Math.sin(m.angle) * rAtT
      );
    }
    posAttr.needsUpdate = true;
  };

  const dispose = () => {
    beamTex.dispose();
    particleTex.dispose();
    pGeom.dispose();
  };

  return { group, beamMat, beamTex, particlesMat, particleTex, update, dispose };
}

/**
 * Sleek pushed-back holographic console unit (replaces chunky physical boards & duplicate wall monitors).
 */
export function buildHoloConsoleUnit(opts: {
  label: string;
  moduleId: string;
  accentHex: number;
  accentCss: string;
  secondaryCss: string;
  panelWidth?: number;
  panelHeight?: number;
  dimMode?: boolean;
}): HoloConsoleUnitHandle {
  const {
    label,
    moduleId,
    accentHex,
    accentCss,
    secondaryCss,
    panelWidth = 1.65,
    panelHeight = 0.92,
    dimMode = false,
  } = opts;

  const group = new THREE.Group();
  group.name = `holo-console-${moduleId}`;
  const hitMeshes: THREE.Object3D[] = [];

  const gunmetal = new THREE.MeshStandardMaterial({
    color: dimMode ? 0x17202c : 0x26303d,
    metalness: 0.82,
    roughness: 0.28,
  });
  const alloyTrim = new THREE.MeshStandardMaterial({
    color: dimMode ? 0x475569 : 0x94a3b8,
    metalness: 0.88,
    roughness: 0.22,
  });

  // Sleek low-profile sloped console pedestal (no chunky physical board sticking up!)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.08, 0.56), gunmetal);
  plinth.position.set(0, 0.04, 0);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.72, 16), gunmetal);
  stem.position.set(0, 0.44, -0.02);
  const deckPlate = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.1, 0.54), gunmetal);
  deckPlate.position.set(0, 0.84, 0.04);
  deckPlate.rotation.x = 0.14;
  const frontBevel = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.03, 0.04), alloyTrim);
  frontBevel.position.set(0, 0.82, 0.31);
  group.add(plinth, stem, deckPlate, frontBevel);

  // Detailed metallic/lensed optical emitter ring mounted flush on the console top
  const aperture = buildEmitterApertureRing({
    radius: 0.24,
    accentHex,
    trimHex: dimMode ? 0x64748b : 0xb88652,
    pipCount: 6,
  });
  aperture.group.position.set(0, 0.91, 0.04);
  group.add(aperture.group);

  // Volumetric light cone projecting upward from console aperture to floating hologram
  const beamH = 0.98;
  const beam = buildVolumetricBeamCone({
    bottomRadius: 0.16,
    topRadius: panelWidth * 0.44,
    height: beamH,
    accentHex,
    opacity: dimMode ? 0.24 : 0.38,
    particleCount: 18,
    direction: 1,
  });
  beam.group.position.set(0, 0.92, 0.04);
  group.add(beam.group);

  // Floating translucent holographic display plane (NO physical backing frame!)
  const holoTex = makeHoloConsoleCanvas(label, accentCss, secondaryCss);
  const holoMat = new THREE.MeshBasicMaterial({
    map: holoTex,
    transparent: true,
    opacity: dimMode ? 0.82 : 0.93,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const holoY = 1.66;
  const holoMesh = new THREE.Mesh(new THREE.PlaneGeometry(panelWidth, panelHeight), holoMat);
  holoMesh.position.set(0, holoY, 0.06);
  holoMesh.rotation.x = -0.06;
  holoMesh.userData.moduleId = moduleId;
  group.add(holoMesh);

  // Subtle animated scanlines hovering just in front of the hologram plane
  const scanTex = makeScanlineTexture(accentHex);
  const scanMat = new THREE.MeshBasicMaterial({
    map: scanTex,
    transparent: true,
    opacity: dimMode ? 0.34 : 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const scanMesh = new THREE.Mesh(new THREE.PlaneGeometry(panelWidth, panelHeight), scanMat);
  scanMesh.position.set(0, holoY, 0.075);
  scanMesh.rotation.x = -0.06;
  group.add(scanMesh);

  // Generous invisible raycast hitbox covering both the console & projected hologram
  const hitbox = new THREE.Mesh(
    new THREE.BoxGeometry(panelWidth + 0.16, panelHeight + 0.95, 0.55),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitbox.position.set(0, 1.38, 0.08);
  hitbox.userData.moduleId = moduleId;
  group.add(hitbox);
  hitMeshes.push(hitbox, holoMesh);

  const update = (dt: number, elapsed: number, reducedMotion: boolean) => {
    beam.update(dt, elapsed, reducedMotion, 1);
    if (reducedMotion) return;
    scanTex.offset.y = (elapsed * 0.22) % 1;
    aperture.apertureMat.emissiveIntensity = (dimMode ? 1.0 : 1.3) + Math.sin(elapsed * 2.3) * 0.25;
    holoMesh.position.y = holoY + Math.sin(elapsed * 1.5) * 0.015;
    scanMesh.position.y = holoMesh.position.y;
  };

  const dispose = () => {
    beam.dispose();
    holoTex.dispose();
    scanTex.dispose();
  };

  return { group, hitMeshes, update, dispose };
}

/**
 * Sleek room-center holographic emitter pedestal/pad (replaces center structural columns on Decks 2-8).
 * Projects a focused volumetric hologram straight up when a console/item is clicked.
 */
export function buildCentralHoloPedestal(opts: {
  accentHex: number;
  secondaryHex: number;
  accentCss: string;
  position: [number, number, number];
  scale?: number;
  idleBeam?: boolean;
}): CentralHoloPedestalHandle {
  const {
    accentHex,
    secondaryHex,
    accentCss,
    position,
    scale = 1,
    idleBeam = true,
  } = opts;

  const group = new THREE.Group();
  group.name = "central-holo-emitter-pedestal";
  group.position.set(position[0], position[1], position[2]);
  group.scale.setScalar(scale);

  const gunmetal = new THREE.MeshStandardMaterial({
    color: 0x242d3b,
    metalness: 0.84,
    roughness: 0.26,
  });
  const brushedAlloy = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.88,
    roughness: 0.2,
  });
  const accentGlow = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.05,
    metalness: 0.35,
    roughness: 0.22,
  });
  const secondaryGlow = new THREE.MeshStandardMaterial({
    color: secondaryHex,
    emissive: secondaryHex,
    emissiveIntensity: 0.85,
    metalness: 0.35,
    roughness: 0.24,
  });

  // Low-profile tiered high-tech emitter pad (completely open sightlines!)
  const baseTier = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.32, 0.12, 32), gunmetal);
  baseTier.position.y = 0.06;
  const midTier = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 1.02, 0.14, 32), gunmetal);
  midTier.position.y = 0.19;
  const outerGlowRing = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.024, 10, 48), secondaryGlow);
  outerGlowRing.rotation.x = Math.PI / 2;
  outerGlowRing.position.y = 0.125;
  const innerGlowRing = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.026, 10, 48), accentGlow);
  innerGlowRing.rotation.x = Math.PI / 2;
  innerGlowRing.position.y = 0.265;
  group.add(baseTier, midTier, outerGlowRing, innerGlowRing);

  // 4 machined emitter stabilization fins
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.34), brushedAlloy);
    fin.position.set(Math.cos(a) * 0.96, 0.15, Math.sin(a) * 0.96);
    fin.rotation.y = -a;
    group.add(fin);
  }

  // Central optical emitter aperture
  const aperture = buildEmitterApertureRing({
    radius: 0.54,
    accentHex,
    trimHex: 0xb67b42,
    pipCount: 8,
  });
  aperture.group.position.y = 0.28;
  group.add(aperture.group);

  // Volumetric projection light cone + floating particles rising straight up
  const beam = buildVolumetricBeamCone({
    bottomRadius: 0.38,
    topRadius: 1.18,
    height: 2.35,
    accentHex,
    opacity: idleBeam ? 0.32 : 0.14,
    particleCount: 34,
    direction: 1,
  });
  beam.group.position.y = 0.29;
  group.add(beam.group);

  // Subtle holographic rotating emitter rings floating midair in the beam
  const floatRingA = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.014, 8, 48),
    new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  floatRingA.rotation.x = Math.PI / 2;
  floatRingA.position.y = 0.92;

  const floatRingB = new THREE.Mesh(
    new THREE.TorusGeometry(0.88, 0.012, 8, 48),
    new THREE.MeshBasicMaterial({
      color: secondaryHex,
      transparent: true,
      opacity: 0.4,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  floatRingB.rotation.x = Math.PI / 2;
  floatRingB.position.y = 1.52;
  group.add(floatRingA, floatRingB);

  // Focused center hologram header plane (visible when a console/item is focused!)
  const scanTex = makeScanlineTexture(accentHex);
  const focusGroup = new THREE.Group();
  focusGroup.position.set(0, 1.88, 0);
  focusGroup.visible = false;
  group.add(focusGroup);

  let focusTex: THREE.CanvasTexture | null = null;
  const focusMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const focusPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.6), focusMat);
  const focusScan = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 0.6),
    new THREE.MeshBasicMaterial({
      map: scanTex,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  focusScan.position.z = 0.015;
  focusGroup.add(focusPlane, focusScan);

  let isFocused = false;
  const setFocused = (label: string | null) => {
    isFocused = Boolean(label);
    if (focusTex) {
      focusTex.dispose();
      focusTex = null;
    }
    if (label) {
      focusTex = makeFocusedCenterHoloTexture(label, accentCss);
      focusMat.map = focusTex;
      focusMat.needsUpdate = true;
      focusGroup.visible = true;
    } else {
      focusGroup.visible = false;
    }
  };

  const update = (dt: number, elapsed: number, reducedMotion: boolean) => {
    const intensity = isFocused ? 1.75 : 1.0;
    beam.update(dt, elapsed, reducedMotion, intensity);
    aperture.apertureMat.emissiveIntensity =
      (isFocused ? 2.1 : 1.25) + (reducedMotion ? 0 : Math.sin(elapsed * 2.5) * 0.22);
    if (reducedMotion) return;
    scanTex.offset.y = (elapsed * 0.28) % 1;
    floatRingA.rotation.z = elapsed * 0.45;
    floatRingB.rotation.z = -elapsed * 0.32;
    floatRingA.position.y = 0.92 + Math.sin(elapsed * 1.6) * 0.06;
    floatRingB.position.y = 1.52 + Math.cos(elapsed * 1.4) * 0.07;
    if (focusGroup.visible) {
      focusGroup.position.y = 1.9 + Math.sin(elapsed * 1.8) * 0.03;
    }
  };

  const dispose = () => {
    beam.dispose();
    scanTex.dispose();
    if (focusTex) focusTex.dispose();
  };

  return { group, setFocused, update, dispose };
}

/**
 * Volumetric emitter head + downward projection beam + scanlines for Deck 3 ceiling-arc holo-charts.
 */
export function buildCeilingEmitterVolumetric(opts: {
  panelW: number;
  panelH: number;
  panelRotX: number;
  accentHex: number;
}): VolumetricEmitterHandle {
  const { panelW, panelH, panelRotX, accentHex } = opts;
  const group = new THREE.Group();
  group.name = "ceiling-holo-volumetric-addon";

  // Inverted metallic/lensed emitter ring mounted under the ceiling emitter pod
  const aperture = buildEmitterApertureRing({
    radius: 0.16,
    accentHex,
    trimHex: 0xb67b42,
    pipCount: 6,
  });
  aperture.group.position.set(0, 0.43, -0.02);
  aperture.group.rotation.x = Math.PI; // Lens faces downward toward chart
  group.add(aperture.group);

  // Downward volumetric light cone radiating from ceiling lens onto the holographic chart
  const beam = buildVolumetricBeamCone({
    bottomRadius: 0.13,
    topRadius: panelW * 0.42,
    height: 0.72,
    accentHex,
    opacity: 0.34,
    particleCount: 16,
    direction: -1,
  });
  beam.group.position.set(0, 0.42, -0.01);
  group.add(beam.group);

  // Subtle animated scanline overlay across the ceiling chart plane
  const scanTex = makeScanlineTexture(accentHex);
  const scanMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(panelW, panelH),
    new THREE.MeshBasicMaterial({
      map: scanTex,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  scanMesh.position.set(0, 0, 0.014);
  scanMesh.rotation.x = panelRotX;
  group.add(scanMesh);

  const update = (dt: number, elapsed: number, reducedMotion: boolean) => {
    beam.update(dt, elapsed, reducedMotion, 1);
    if (reducedMotion) return;
    scanTex.offset.y = (elapsed * 0.24) % 1;
    aperture.apertureMat.emissiveIntensity = 1.35 + Math.sin(elapsed * 2.6) * 0.25;
  };

  const dispose = () => {
    beam.dispose();
    scanTex.dispose();
  };

  return { group, update, dispose };
}

/**
 * Single side console carrying ALL of a deck's module tags, stacked as crisp clickable holographic rows.
 * Used ship-wide on Decks 2-8 so the front/back wall behind the centerpiece stays clear.
 */
export function buildConsolidatedTagConsole(opts: {
  tags: ReadonlyArray<{ label: string; moduleId: string }>;
  accentHex: number;
  accentCss: string;
  secondaryCss: string;
  dimMode?: boolean;
}): HoloConsoleUnitHandle {
  const { tags, accentHex, accentCss, secondaryCss, dimMode = false } = opts;
  const base = buildHoloConsoleUnit({
    label: "",
    moduleId: tags[0]?.moduleId ?? "consolidated",
    accentHex,
    accentCss,
    secondaryCss,
    dimMode,
  });
  const group = base.group;
  group.name = "holo-console-consolidated-tags";

  // Drop the single-label hologram + its whole-console hitbox; each tag row gets its own hit target.
  const removed: THREE.Object3D[] = [];
  group.children.forEach((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh && (mesh.userData.moduleId !== undefined || (mesh.geometry as THREE.PlaneGeometry).type === "PlaneGeometry")) {
      removed.push(child);
    }
  });
  removed.forEach((child) => group.remove(child));

  const hitMeshes: THREE.Object3D[] = [];
  const rows: THREE.Mesh[] = [];
  const textures: THREE.Texture[] = [];
  const n = Math.max(1, tags.length);
  const rowW = 1.78;
  const rowH = n >= 3 ? 0.4 : 0.5;
  const gap = 0.08;
  const totalH = n * rowH + (n - 1) * gap;
  const topY = 1.62 + totalH / 2;

  tags.forEach((tag, i) => {
    const c = document.createElement("canvas");
    c.width = 640;
    c.height = 150;
    const ctx = c.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, c.width, c.height);
      const bg = ctx.createLinearGradient(0, 0, 0, c.height);
      bg.addColorStop(0, "rgba(7, 16, 30, 0.78)");
      bg.addColorStop(1, "rgba(10, 22, 40, 0.88)");
      ctx.fillStyle = bg;
      ctx.fillRect(8, 8, c.width - 16, c.height - 16);
      ctx.strokeStyle = accentCss;
      ctx.lineWidth = 4;
      ctx.strokeRect(10, 10, c.width - 20, c.height - 20);
      ctx.fillStyle = secondaryCss;
      ctx.fillRect(26, 30, 10, c.height - 60);
      ctx.fillStyle = "#f8fafc";
      ctx.font = "900 58px system-ui, -apple-system, sans-serif";
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.fillText(tag.label.toUpperCase(), 58, c.height / 2 + 2, c.width - 90);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    textures.push(tex);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(rowW, rowH),
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: dimMode ? 0.86 : 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    mesh.position.set(0, topY - rowH / 2 - i * (rowH + gap), 0.06);
    mesh.rotation.x = -0.06;
    mesh.userData.moduleId = tag.moduleId;
    mesh.name = "consolidated-tag-" + tag.moduleId;
    group.add(mesh);
    rows.push(mesh);
    hitMeshes.push(mesh);
  });

  const baseUpdate = base.update;
  const update = (dt: number, elapsed: number, reducedMotion: boolean) => {
    baseUpdate(dt, elapsed, reducedMotion);
  };
  const dispose = () => {
    base.dispose();
    textures.forEach((t) => t.dispose());
  };
  return { group, hitMeshes, update, dispose };
}
