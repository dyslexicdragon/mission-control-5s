import * as THREE from "three";

export interface WarpCoreTelemetry {
  /** Normalized engineering load 0..1 (0.15 idle cruise -> 1.0 peak). */
  load: number;
  /** Synchronized plasma wave frequency in Hz (0.65 Hz cruise -> 1.55 Hz high load). */
  pulseHz: number;
  /** Current wave travel phase 0..1 (0 = injectors, 1 = chamber convergence). */
  phase: number;
  /** Instantaneous harmonic flash intensity 0..1 at the dilithium chamber. */
  flash: number;
}

const sharedPulseState: WarpCoreTelemetry = {
  load: 0.3,
  pulseHz: 0.85,
  phase: 0,
  flash: 0,
};

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0.3;
  return Math.max(0, Math.min(1, v));
}

export function loadToPulseHz(load: number): number {
  const n = clamp01(load);
  return 0.65 + n * 0.9;
}

export function setWarpCoreTelemetryLoad(load: number): void {
  const n = clamp01(load);
  sharedPulseState.load = n;
  sharedPulseState.pulseHz = loadToPulseHz(n);
}

export function getWarpCorePulseState(): Readonly<WarpCoreTelemetry> {
  return sharedPulseState;
}

interface PlasmaSegment {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  /** Normalized distance from the dilithium chamber (0 = chamber, 1 = injector). */
  distFromCenter: number;
}

export interface WarpCoreLayerRuntime {
  group: THREE.Group;
  coreX: number;
  coreZ: number;
  chamberY: number;
  upperStartY: number;
  lowerStartY: number;
  upperSegments: PlasmaSegment[];
  lowerSegments: PlasmaSegment[];
  innerPlasmaMat: THREE.MeshBasicMaterial;
  upperWaveRing: THREE.Mesh;
  upperWaveMat: THREE.MeshBasicMaterial;
  lowerWaveRing: THREE.Mesh;
  lowerWaveMat: THREE.MeshBasicMaterial;
  dilithiumCrystal: THREE.Mesh;
  dilithiumCrystalMat: THREE.MeshStandardMaterial;
  dilithiumInnerMat: THREE.MeshBasicMaterial;
  chamberHaloSprite: THREE.Sprite;
  chamberHaloMat: THREE.SpriteMaterial;
  columnHaloSprite: THREE.Sprite;
  columnHaloMat: THREE.SpriteMaterial;
  floorGlowMat: THREE.MeshBasicMaterial;
  equatorRingMat: THREE.MeshStandardMaterial;
  injectorRingMats: THREE.MeshStandardMaterial[];
  chamberLight: THREE.PointLight;
  upperLight: THREE.PointLight;
  lowerLight: THREE.PointLight;
  phase: number;
  smoothedLoad: number;
  textures: THREE.Texture[];
}

function makeRadialGlowTexture(
  innerColor: string,
  midColor: string,
  outerColor: string,
  size = 256
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const cx = size / 2;
    const grad = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
    grad.addColorStop(0.0, innerColor);
    grad.addColorStop(0.28, midColor);
    grad.addColorStop(0.65, outerColor);
    grad.addColorStop(1.0, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildWarpCoreLayer(roomHeight = 5.4): WarpCoreLayerRuntime {
  const group = new THREE.Group();
  group.name = "engineering-warp-core";

  const coreX = 0;
  const coreZ = -0.95;
  const chamberY = Math.min(2.6, roomHeight * 0.48);
  const upperStartY = roomHeight - 0.65;
  const lowerStartY = 0.68;
  const textures: THREE.Texture[] = [];

  const coreRoot = new THREE.Group();
  coreRoot.position.set(coreX, 0, coreZ);
  group.add(coreRoot);

  // Shared dark brushed-metallic materials
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x162434,
    roughness: 0.32,
    metalness: 0.86,
  });
  const collarMetalMat = new THREE.MeshStandardMaterial({
    color: 0x22364a,
    roughness: 0.26,
    metalness: 0.9,
  });
  const trimCyanMat = new THREE.MeshStandardMaterial({
    color: 0x00e5ff,
    emissive: 0x00e5ff,
    emissiveIntensity: 1.15,
    roughness: 0.2,
    metalness: 0.4,
  });
  const trimCobaltMat = new THREE.MeshStandardMaterial({
    color: 0x2979ff,
    emissive: 0x2979ff,
    emissiveIntensity: 1.1,
    roughness: 0.22,
    metalness: 0.45,
  });

  // 1. Stepped octagonal deck plinth & lower antimatter injector base
  const baseOuter = new THREE.Mesh(
    new THREE.CylinderGeometry(1.55, 1.82, 0.22, 32),
    darkMetalMat
  );
  baseOuter.position.y = 0.11;
  coreRoot.add(baseOuter);

  const baseMid = new THREE.Mesh(
    new THREE.CylinderGeometry(1.18, 1.4, 0.2, 24),
    collarMetalMat
  );
  baseMid.position.y = 0.31;
  coreRoot.add(baseMid);

  const baseGlowRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.48, 0.032, 12, 56),
    trimCyanMat
  );
  baseGlowRing.rotation.x = Math.PI / 2;
  baseGlowRing.position.y = 0.23;
  coreRoot.add(baseGlowRing);

  const lowerInjectorRingMat = trimCobaltMat.clone();
  const lowerInjectorRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.78, 0.055, 14, 48),
    lowerInjectorRingMat
  );
  lowerInjectorRing.rotation.x = Math.PI / 2;
  lowerInjectorRing.position.y = lowerStartY - 0.14;
  coreRoot.add(lowerInjectorRing);

  // 4 angled floor antimatter conduit struts
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 0.22), collarMetalMat);
    strut.position.set(Math.cos(angle) * 1.12, 0.48, Math.sin(angle) * 1.12);
    strut.rotation.y = -angle;
    strut.rotation.z = 0.48;
    coreRoot.add(strut);
  }

  // 2. Upper matter injector ceiling manifold & structural conduits
  const ceilingCap = new THREE.Mesh(
    new THREE.CylinderGeometry(1.68, 1.26, 0.32, 32),
    darkMetalMat
  );
  ceilingCap.position.y = roomHeight - 0.16;
  coreRoot.add(ceilingCap);

  const ceilingCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(1.06, 0.94, 0.26, 24),
    collarMetalMat
  );
  ceilingCollar.position.y = roomHeight - 0.44;
  coreRoot.add(ceilingCollar);

  const upperInjectorRingMat = trimCyanMat.clone();
  const upperInjectorRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.78, 0.055, 14, 48),
    upperInjectorRingMat
  );
  upperInjectorRing.rotation.x = Math.PI / 2;
  upperInjectorRing.position.y = upperStartY + 0.14;
  coreRoot.add(upperInjectorRing);

  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 0.22), collarMetalMat);
    strut.position.set(Math.cos(angle) * 1.1, roomHeight - 0.56, Math.sin(angle) * 1.1);
    strut.rotation.y = -angle;
    strut.rotation.z = -0.48;
    coreRoot.add(strut);
  }

  // 3. Central translucent glass containment cylinder + 4 structural spine rails
  const glassHeight = upperStartY - lowerStartY + 0.26;
  const glassCenterY = (upperStartY + lowerStartY) / 2;
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xb8f4ff,
    emissive: 0x0a3854,
    emissiveIntensity: 0.22,
    transparent: true,
    opacity: 0.24,
    roughness: 0.08,
    metalness: 0.08,
    transmission: 0.52,
    ior: 1.48,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const glassCylinder = new THREE.Mesh(
    new THREE.CylinderGeometry(0.66, 0.66, glassHeight, 48, 1, true),
    glassMat
  );
  glassCylinder.position.y = glassCenterY;
  coreRoot.add(glassCylinder);

  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const rail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, glassHeight + 0.35, 12),
      collarMetalMat
    );
    rail.position.set(Math.cos(angle) * 0.72, glassCenterY, Math.sin(angle) * 0.72);
    coreRoot.add(rail);
  }

  // 4. Inner incandescent plasma spine
  const innerPlasmaMat = new THREE.MeshBasicMaterial({
    color: 0xb8f4ff,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const innerPlasma = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, glassHeight - 0.1, 24),
    innerPlasmaMat
  );
  innerPlasma.position.y = glassCenterY;
  coreRoot.add(innerPlasma);

  // 5. Multi-segment luminous cyan/cobalt plasma column (upper & lower)
  const upperSegments: PlasmaSegment[] = [];
  const lowerSegments: PlasmaSegment[] = [];
  const segCount = 6;
  const chamberClearance = 0.48;

  const upperSpan = upperStartY - (chamberY + chamberClearance);
  const lowerSpan = chamberY - chamberClearance - lowerStartY;

  for (let i = 0; i < segCount; i++) {
    const t = (i + 0.5) / segCount; // 0 near chamber, 1 near injector
    const uY = chamberY + chamberClearance + t * upperSpan;
    const uMat = new THREE.MeshStandardMaterial({
      color: 0x00e5ff,
      emissive: 0x00e5ff,
      emissiveIntensity: 0.95,
      roughness: 0.18,
      metalness: 0.15,
      transparent: true,
      opacity: 0.84,
    });
    const uSeg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, (upperSpan / segCount) * 0.66, 32),
      uMat
    );
    uSeg.position.y = uY;
    coreRoot.add(uSeg);
    upperSegments.push({ mesh: uSeg, mat: uMat, distFromCenter: t });

    const lY = chamberY - chamberClearance - t * lowerSpan;
    const lMat = new THREE.MeshStandardMaterial({
      color: 0x2979ff,
      emissive: 0x00c8ff,
      emissiveIntensity: 0.9,
      roughness: 0.18,
      metalness: 0.15,
      transparent: true,
      opacity: 0.84,
    });
    const lSeg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, (lowerSpan / segCount) * 0.66, 32),
      lMat
    );
    lSeg.position.y = lY;
    coreRoot.add(lSeg);
    lowerSegments.push({ mesh: lSeg, mat: lMat, distFromCenter: t });
  }

  // 6. Brushed dark-metallic magnetic constriction rings spaced along upper & lower columns
  const ringOffsets = [0.22, 0.52, 0.82];
  for (const frac of ringOffsets) {
    const positions = [
      chamberY + chamberClearance + frac * upperSpan,
      chamberY - chamberClearance - frac * lowerSpan,
    ];
    for (const ry of positions) {
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(0.75, 0.085, 16, 48),
        collarMetalMat
      );
      collar.rotation.x = Math.PI / 2;
      collar.position.y = ry;
      coreRoot.add(collar);

      const innerFlange = new THREE.Mesh(
        new THREE.TorusGeometry(0.64, 0.025, 10, 40),
        trimCyanMat
      );
      innerFlange.rotation.x = Math.PI / 2;
      innerFlange.position.y = ry;
      coreRoot.add(innerFlange);
    }
  }

  // 7. Synchronized traveling plasma wave rings (upper downward, lower upward)
  const upperWaveMat = new THREE.MeshBasicMaterial({
    color: 0xe0fbff,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const upperWaveRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.47, 0.095, 16, 40),
    upperWaveMat
  );
  upperWaveRing.rotation.x = Math.PI / 2;
  upperWaveRing.position.y = upperStartY;
  coreRoot.add(upperWaveRing);

  const lowerWaveMat = new THREE.MeshBasicMaterial({
    color: 0x80d8ff,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const lowerWaveRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.47, 0.095, 16, 40),
    lowerWaveMat
  );
  lowerWaveRing.rotation.x = Math.PI / 2;
  lowerWaveRing.position.y = lowerStartY;
  coreRoot.add(lowerWaveRing);

  // 8. Central armored Dilithium Reaction Chamber with viewport windows
  const chamberGroup = new THREE.Group();
  chamberGroup.position.y = chamberY;
  coreRoot.add(chamberGroup);

  const flangeTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.84, 0.98, 0.16, 36),
    darkMetalMat
  );
  flangeTop.position.y = 0.4;
  chamberGroup.add(flangeTop);

  const flangeBot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.98, 0.84, 0.16, 36),
    darkMetalMat
  );
  flangeBot.position.y = -0.4;
  chamberGroup.add(flangeBot);

  const equatorRingMat = new THREE.MeshStandardMaterial({
    color: 0x00e5ff,
    emissive: 0x00e5ff,
    emissiveIntensity: 1.5,
    roughness: 0.18,
    metalness: 0.35,
  });
  const equatorRingTop = new THREE.Mesh(
    new THREE.TorusGeometry(0.97, 0.032, 12, 48),
    equatorRingMat
  );
  equatorRingTop.rotation.x = Math.PI / 2;
  equatorRingTop.position.y = 0.32;
  chamberGroup.add(equatorRingTop);

  const equatorRingBot = equatorRingTop.clone();
  equatorRingBot.position.y = -0.32;
  chamberGroup.add(equatorRingBot);

  // 6 armored viewport mullions around the reaction chamber
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.68, 0.14), collarMetalMat);
    mullion.position.set(Math.cos(a) * 0.92, 0, Math.sin(a) * 0.92);
    mullion.rotation.y = -a;
    chamberGroup.add(mullion);
  }

  // Viewport glass sleeve
  const chamberGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.88, 0.88, 0.64, 36, 1, true),
    glassMat
  );
  chamberGroup.add(chamberGlass);

  // Luminous pulsing dilithium reaction core inside chamber
  const dilithiumCrystalMat = new THREE.MeshStandardMaterial({
    color: 0xe0fbff,
    emissive: 0x00e5ff,
    emissiveIntensity: 2.2,
    roughness: 0.1,
    metalness: 0.25,
  });
  const dilithiumCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.36, 1),
    dilithiumCrystalMat
  );
  dilithiumCrystal.scale.set(1.0, 1.32, 1.0);
  chamberGroup.add(dilithiumCrystal);

  const dilithiumInnerMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dilithiumInner = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 24, 24),
    dilithiumInnerMat
  );
  chamberGroup.add(dilithiumInner);

  // 9. Volumetric halo sprites + shimmering floor reflection pool
  const chamberHaloTex = makeRadialGlowTexture(
    "rgba(235, 253, 255, 0.95)",
    "rgba(0, 229, 255, 0.52)",
    "rgba(41, 121, 255, 0.14)",
    256
  );
  textures.push(chamberHaloTex);
  const chamberHaloMat = new THREE.SpriteMaterial({
    map: chamberHaloTex,
    color: 0x80f3ff,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const chamberHaloSprite = new THREE.Sprite(chamberHaloMat);
  chamberHaloSprite.position.set(0, chamberY, 0);
  chamberHaloSprite.scale.set(3.2, 2.6, 1);
  coreRoot.add(chamberHaloSprite);

  const columnHaloMat = new THREE.SpriteMaterial({
    map: chamberHaloTex,
    color: 0x2979ff,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const columnHaloSprite = new THREE.Sprite(columnHaloMat);
  columnHaloSprite.position.set(0, glassCenterY, 0);
  columnHaloSprite.scale.set(2.5, glassHeight * 1.15, 1);
  coreRoot.add(columnHaloSprite);

  const floorGlowTex = makeRadialGlowTexture(
    "rgba(0, 229, 255, 0.65)",
    "rgba(41, 121, 255, 0.32)",
    "rgba(14, 165, 233, 0.08)",
    256
  );
  textures.push(floorGlowTex);
  const floorGlowMat = new THREE.MeshBasicMaterial({
    map: floorGlowTex,
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const floorGlow = new THREE.Mesh(new THREE.CircleGeometry(3.2, 48), floorGlowMat);
  floorGlow.rotation.x = -Math.PI / 2;
  floorGlow.position.y = 0.015;
  coreRoot.add(floorGlow);

  // 10. Real point lights casting cool cyan/blue reflections across Engineering
  const chamberLight = new THREE.PointLight(0x00e5ff, 3.6, 13, 1.5);
  chamberLight.position.set(0, chamberY, 0.55);
  coreRoot.add(chamberLight);

  const upperLight = new THREE.PointLight(0x2979ff, 1.9, 9, 1.6);
  upperLight.position.set(0, upperStartY - 0.5, 0.4);
  coreRoot.add(upperLight);

  const lowerLight = new THREE.PointLight(0x22d3ee, 2.2, 9, 1.5);
  lowerLight.position.set(0, 0.85, 0.5);
  coreRoot.add(lowerLight);

  return {
    group,
    coreX,
    coreZ,
    chamberY,
    upperStartY,
    lowerStartY,
    upperSegments,
    lowerSegments,
    innerPlasmaMat,
    upperWaveRing,
    upperWaveMat,
    lowerWaveRing,
    lowerWaveMat,
    dilithiumCrystal,
    dilithiumCrystalMat,
    dilithiumInnerMat,
    chamberHaloSprite,
    chamberHaloMat,
    columnHaloSprite,
    columnHaloMat,
    floorGlowMat,
    equatorRingMat,
    injectorRingMats: [upperInjectorRingMat, lowerInjectorRingMat],
    chamberLight,
    upperLight,
    lowerLight,
    phase: 0,
    smoothedLoad: sharedPulseState.load,
    textures,
  };
}

export function updateWarpCoreLayer(
  rt: WarpCoreLayerRuntime,
  dt: number,
  elapsed: number,
  telemetryLoad: number,
  reducedMotion: boolean
): void {
  const targetLoad = clamp01(telemetryLoad);
  const lerpAlpha = reducedMotion ? 1 : Math.min(1, dt * 2.5);
  rt.smoothedLoad += (targetLoad - rt.smoothedLoad) * lerpAlpha;

  const pulseHz = loadToPulseHz(rt.smoothedLoad);
  if (!reducedMotion) {
    rt.phase = (rt.phase + dt * pulseHz) % 1;
  } else {
    rt.phase = 0.72;
  }

  // Wave travels from injector (dist = 1) to dilithium chamber (dist = 0)
  const waveDist = 1 - rt.phase;
  const upperY = rt.chamberY + 0.36 + waveDist * (rt.upperStartY - (rt.chamberY + 0.36));
  const lowerY = rt.chamberY - 0.36 - waveDist * (rt.chamberY - 0.36 - rt.lowerStartY);

  rt.upperWaveRing.position.y = upperY;
  rt.lowerWaveRing.position.y = lowerY;

  // Harmonic convergence flash peaks sharply when phase wraps near 1.0 / 0.0
  const distToWrap = Math.min(rt.phase, 1 - rt.phase);
  const flash = Math.exp(-Math.pow(distToWrap / 0.11, 2));
  const energyBoost = 0.8 + rt.smoothedLoad * 0.65;

  sharedPulseState.load = rt.smoothedLoad;
  sharedPulseState.pulseHz = pulseHz;
  sharedPulseState.phase = rt.phase;
  sharedPulseState.flash = flash;

  // Wave ring scale & glow
  const ringScale = 1 + 0.14 * Math.sin(rt.phase * Math.PI);
  rt.upperWaveRing.scale.set(ringScale, ringScale, 1 + 0.25 * flash);
  rt.lowerWaveRing.scale.set(ringScale, ringScale, 1 + 0.25 * flash);
  rt.upperWaveMat.opacity = 0.55 + 0.45 * Math.sin(rt.phase * Math.PI);
  rt.lowerWaveMat.opacity = 0.55 + 0.45 * Math.sin(rt.phase * Math.PI);

  // Illuminate each plasma segment as the wave passes through it
  for (const seg of rt.upperSegments) {
    const d = Math.abs(seg.distFromCenter - waveDist);
    const waveHit = Math.exp(-Math.pow(d / 0.19, 2));
    seg.mat.emissiveIntensity = (0.75 + waveHit * 1.9 + flash * 0.55) * energyBoost;
    const radial = 1 + waveHit * 0.09;
    seg.mesh.scale.set(radial, 1, radial);
  }
  for (const seg of rt.lowerSegments) {
    const d = Math.abs(seg.distFromCenter - waveDist);
    const waveHit = Math.exp(-Math.pow(d / 0.19, 2));
    seg.mat.emissiveIntensity = (0.7 + waveHit * 1.85 + flash * 0.55) * energyBoost;
    const radial = 1 + waveHit * 0.09;
    seg.mesh.scale.set(radial, 1, radial);
  }

  // Dilithium chamber harmonic flash & crystal rotation
  if (!reducedMotion) {
    rt.dilithiumCrystal.rotation.y = elapsed * (0.65 + rt.smoothedLoad * 0.8);
    rt.dilithiumCrystal.rotation.x = Math.sin(elapsed * 0.9) * 0.16;
  }
  const crystalScale = 1 + flash * 0.18;
  rt.dilithiumCrystal.scale.set(crystalScale, crystalScale * 1.32, crystalScale);
  rt.dilithiumCrystalMat.emissiveIntensity = (1.8 + flash * 3.0) * energyBoost;
  rt.dilithiumInnerMat.opacity = Math.min(1, 0.72 + flash * 0.28);
  rt.innerPlasmaMat.opacity = Math.min(1, 0.62 + flash * 0.35);

  // Equatorial & injector glow rings
  rt.equatorRingMat.emissiveIntensity = (1.25 + flash * 2.2) * energyBoost;
  const injectGlow = Math.exp(-Math.pow((1 - waveDist) / 0.2, 2));
  for (const mat of rt.injectorRingMats) {
    mat.emissiveIntensity = (0.9 + injectGlow * 1.4) * energyBoost;
  }

  // Volumetric halo sprites & floor shimmer
  const haloSize = 3.0 + flash * 1.05 + rt.smoothedLoad * 0.35;
  rt.chamberHaloSprite.scale.set(haloSize, haloSize * 0.82, 1);
  rt.chamberHaloMat.opacity = Math.min(0.95, (0.58 + flash * 0.36) * energyBoost);
  rt.columnHaloMat.opacity = Math.min(0.55, (0.28 + flash * 0.16) * energyBoost);
  rt.floorGlowMat.opacity = Math.min(0.85, (0.45 + flash * 0.32) * energyBoost);

  // Point lights cast pulsing cool cyan/blue reflections onto Engineering deck & consoles
  rt.chamberLight.intensity = (2.9 + flash * 3.1) * energyBoost;
  rt.upperLight.intensity = (1.45 + injectGlow * 1.15) * energyBoost;
  rt.lowerLight.intensity = (1.75 + flash * 1.35 + injectGlow * 0.7) * energyBoost;
}

export function disposeWarpCoreLayer(rt: WarpCoreLayerRuntime): void {
  for (const tex of rt.textures) {
    tex.dispose();
  }
  rt.textures.length = 0;
}
