import * as THREE from "three";

export type HolodeckArtProgramId = "attractor" | "hypertorus" | "quantum" | "lattice";

export interface HolodeckArtProgramDef {
  id: HolodeckArtProgramId;
  label: string;
  shortLabel: string;
  accentHex: string;
}

export const HOLODECK_ART_PROGRAMS: readonly HolodeckArtProgramDef[] = [
  { id: "attractor", label: "Luminous Particle Ribbon", shortLabel: "Ribbon", accentHex: "#38bdf8" },
  { id: "hypertorus", label: "Iridescent Hyper-Torus", shortLabel: "Hyper-Torus", accentHex: "#a78bfa" },
  { id: "quantum", label: "Quantum Harmonic Wave", shortLabel: "Quantum", accentHex: "#34d399" },
  { id: "lattice", label: "Starfleet Tesseract Lattice", shortLabel: "Lattice", accentHex: "#facc15" },
] as const;

export interface HolodeckArtRuntime {
  group: THREE.Group;
  programId: HolodeckArtProgramId;
  update: (dt: number, elapsed: number, reducedMotion: boolean) => void;
  dispose: () => void;
}

export interface HolodeckArchRuntime {
  group: THREE.Group;
  consoleHitbox: THREE.Mesh;
  screenMat: THREE.MeshBasicMaterial;
  screenTex: THREE.CanvasTexture;
  updateScreen: (programLabel: string) => void;
  dispose: () => void;
}

/**
 * Classic Star Trek TNG-style Holodeck Computer Arch:
 * - Brushed silvery metallic starship doors (never dark/black),
 * - Positioned flush all the way against the curved wall (ROOM_RADIUS = 7.4),
 * - Recessed deep into a two-person-wide (2.48m) × two-person-deep (1.38m) alcove,
 * - Holodeck control console mounted on the inner left side wall inside the recessed alcove,
 * - Crisp, legible starship lettering across the top lintel reading "COMPUTER".
 */
export function buildRelocatedHolodeckArch(initialProgramLabel: string): HolodeckArchRuntime {
  const group = new THREE.Group();
  group.name = "holodeck-relocated-arch";

  // Flush against the curved back-right wall (ROOM_RADIUS = 7.4) facing inward
  const wallAngle = 0.34;
  const wallR = 7.34;
  group.position.set(Math.sin(wallAngle) * wallR, 0, -Math.cos(wallAngle) * wallR);
  group.rotation.y = -wallAngle;

  // Brushed silver / titanium starship alloy materials (bright & metallic, never black)
  const brushedSilverFrame = new THREE.MeshStandardMaterial({
    color: 0xbac6d4,
    emissive: 0x1e293b,
    emissiveIntensity: 0.24,
    metalness: 0.82,
    roughness: 0.28,
  });
  const alloyInnerWall = new THREE.MeshStandardMaterial({
    color: 0x9aa8ba,
    emissive: 0x172030,
    emissiveIntensity: 0.22,
    metalness: 0.78,
    roughness: 0.32,
  });
  const doorSilverMat = new THREE.MeshStandardMaterial({
    color: 0xdbe4ee,
    emissive: 0x263244,
    emissiveIntensity: 0.28,
    metalness: 0.86,
    roughness: 0.22,
  });
  const doorBevelMat = new THREE.MeshStandardMaterial({
    color: 0x8f9eb0,
    metalness: 0.85,
    roughness: 0.26,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.9,
    metalness: 0.62,
    roughness: 0.24,
  });
  const alcoveLightStripMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe2e8f0,
    emissiveIntensity: 1.25,
    roughness: 0.2,
  });

  // Two-person-wide (2.48m clear inner width) × two-person-deep (1.38m clear recess)
  // Local z = 0 sits flush against the wall; local z = +alcoveDepth extends inward into the Holodeck
  const innerW = 2.48;
  const innerH = 2.95;
  const alcoveDepth = 1.38;
  const cheekThick = 0.28;
  const outerW = innerW + cheekThick * 2;
  const lintelH = 0.56;

  // Back wall backing plate (seals flush against cylindrical wall)
  const backBacking = new THREE.Mesh(
    new THREE.BoxGeometry(outerW + 0.52, innerH + lintelH + 0.14, 0.12),
    brushedSilverFrame
  );
  backBacking.position.set(0, (innerH + lintelH) / 2, -0.02);
  group.add(backBacking);

  // Outer curved-wall seal flanges so the arch sits flush all the way against the wall with zero gap
  for (const sx of [-1, 1]) {
    const flange = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, innerH + lintelH + 0.1, 0.44),
      brushedSilverFrame
    );
    flange.position.set(sx * (outerW / 2 + 0.18), (innerH + lintelH) / 2, 0.14);
    flange.rotation.y = sx * 0.22;
    group.add(flange);
  }

  // Deep recessed alcove side cheek walls (left & right)
  for (const sx of [-1, 1]) {
    const cheek = new THREE.Mesh(
      new THREE.BoxGeometry(cheekThick, innerH + lintelH, alcoveDepth),
      brushedSilverFrame
    );
    cheek.position.set(sx * (innerW / 2 + cheekThick / 2), (innerH + lintelH) / 2, alcoveDepth / 2);
    group.add(cheek);

    // Inner metallic alcove wall liner
    const liner = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, innerH, alcoveDepth - 0.12),
      alloyInnerWall
    );
    liner.position.set(sx * (innerW / 2 - 0.01), innerH / 2, alcoveDepth / 2);
    group.add(liner);

    // Vertical gold-accented front jamb trim
    const jambTrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, innerH - 0.12, 0.05),
      goldTrimMat
    );
    jambTrim.position.set(sx * (innerW / 2 + 0.06), innerH / 2, alcoveDepth + 0.01);
    group.add(jambTrim);
  }

  // Recessed alcove floor threshold & ceiling soffit
  const threshold = new THREE.Mesh(
    new THREE.BoxGeometry(innerW + 0.12, 0.06, alcoveDepth + 0.16),
    alloyInnerWall
  );
  threshold.position.set(0, 0.03, alcoveDepth / 2 + 0.04);
  group.add(threshold);

  const soffit = new THREE.Mesh(
    new THREE.BoxGeometry(outerW, lintelH, alcoveDepth + 0.08),
    brushedSilverFrame
  );
  soffit.position.set(0, innerH + lintelH / 2, alcoveDepth / 2);
  group.add(soffit);

  // Overhead illuminated ceiling light bar inside the alcove recess
  const ceilingStrip = new THREE.Mesh(
    new THREE.BoxGeometry(innerW - 0.36, 0.04, 0.24),
    alcoveLightStripMat
  );
  ceilingStrip.position.set(0, innerH - 0.02, alcoveDepth * 0.52);
  group.add(ceilingStrip);

  const alcoveLight = new THREE.PointLight(0xf1f5f9, 1.85, 6.5);
  alcoveLight.position.set(0, innerH - 0.22, alcoveDepth * 0.58);
  group.add(alcoveLight);

  // Crisp, legible starship "COMPUTER" lettering across the top header/lintel
  const lintelCanvas = document.createElement("canvas");
  lintelCanvas.width = 1024;
  lintelCanvas.height = 192;
  const lCtx = lintelCanvas.getContext("2d");
  if (lCtx) {
    // Brushed metallic silver header plate
    const grad = lCtx.createLinearGradient(0, 0, 0, 192);
    grad.addColorStop(0, "#d4dde8");
    grad.addColorStop(0.5, "#eef3f8");
    grad.addColorStop(1, "#aebbc9");
    lCtx.fillStyle = grad;
    lCtx.fillRect(0, 0, 1024, 192);

    // Subtle inset dark starship plaque band
    lCtx.fillStyle = "#162030";
    lCtx.fillRect(36, 26, 952, 140);
    lCtx.strokeStyle = "#facc15";
    lCtx.lineWidth = 6;
    lCtx.strokeRect(36, 26, 952, 140);

    // Flanking LCARS gold bars
    lCtx.fillStyle = "#facc15";
    lCtx.fillRect(58, 52, 92, 88);
    lCtx.fillRect(874, 52, 92, 88);
    lCtx.fillStyle = "#38bdf8";
    lCtx.fillRect(162, 52, 22, 88);
    lCtx.fillRect(840, 52, 22, 88);

    // Crisp starship "COMPUTER" lettering
    lCtx.fillStyle = "#f8fafc";
    lCtx.font = "900 92px system-ui, -apple-system, sans-serif";
    lCtx.textAlign = "center";
    lCtx.textBaseline = "middle";
    lCtx.fillText("ARCH", 512, 100);
  }
  const lintelTex = new THREE.CanvasTexture(lintelCanvas);
  lintelTex.colorSpace = THREE.SRGBColorSpace;
  lintelTex.anisotropy = 8;

  const lintelSign = new THREE.Mesh(
    new THREE.PlaneGeometry(outerW - 0.14, lintelH - 0.08),
    new THREE.MeshBasicMaterial({ map: lintelTex })
  );
  lintelSign.position.set(0, innerH + lintelH / 2, alcoveDepth + 0.055);
  group.add(lintelSign);

  // Silvery metallic bi-parting starship doors flush at the back of the deep recess
  const doorW = (innerW - 0.06) / 2;
  const doorH = innerH - 0.08;
  const doorZ = 0.09;
  for (const sx of [-1, 1]) {
    const doorPanel = new THREE.Mesh(
      new THREE.BoxGeometry(doorW - 0.02, doorH, 0.09),
      doorSilverMat
    );
    doorPanel.position.set(sx * (doorW / 2 + 0.005), doorH / 2 + 0.04, doorZ);
    group.add(doorPanel);

    // Beveled horizontal starship alloy panel bands on each silver door
    for (const bandY of [0.78, 1.54, 2.28]) {
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(doorW - 0.14, 0.045, 0.02),
        doorBevelMat
      );
      band.position.set(sx * (doorW / 2 + 0.005), bandY, doorZ + 0.052);
      group.add(band);
    }

    // Inset metallic door frame detail
    const insetPlate = new THREE.Mesh(
      new THREE.BoxGeometry(doorW - 0.24, doorH - 0.42, 0.02),
      alloyInnerWall
    );
    insetPlate.position.set(sx * (doorW / 2 + 0.005), doorH / 2 + 0.04, doorZ + 0.046);
    group.add(insetPlate);
  }

  // Crisp bi-parting center seam with subtle warm alloy glow
  const seam = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, doorH - 0.08, 0.025),
    goldTrimMat
  );
  seam.position.set(0, doorH / 2 + 0.04, doorZ + 0.052);
  group.add(seam);

  // Holodeck Control Console mounted on the INNER LEFT SIDE WALL inside the recessed arch alcove
  // (right beside the silvery starship doors, inside the two-person-deep recess!)
  const consolePod = new THREE.Group();
  consolePod.name = "holodeck-alcove-side-console";
  consolePod.position.set(-innerW / 2 + 0.09, 1.32, alcoveDepth * 0.56);
  consolePod.rotation.y = Math.PI / 2; // Mounted flush on the inner left alcove wall, facing inward across the recess
  group.add(consolePod);

  const wallMountPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.84, 0.62, 0.08),
    brushedSilverFrame
  );
  wallMountPlate.position.set(0, 0, -0.02);
  const podBezel = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.52, 0.1),
    doorBevelMat
  );
  podBezel.position.set(0, 0.02, 0.04);
  podBezel.rotation.x = -0.18;
  const podTrim = new THREE.Mesh(
    new THREE.BoxGeometry(0.78, 0.04, 0.05),
    goldTrimMat
  );
  podTrim.position.set(0, 0.27, 0.09);
  consolePod.add(wallMountPlate, podBezel, podTrim);

  const screenCanvas = document.createElement("canvas");
  screenCanvas.width = 320;
  screenCanvas.height = 220;
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;

  const updateScreen = (programLabel: string) => {
    const ctx = screenCanvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#08101e";
    ctx.fillRect(0, 0, 320, 220);
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, 310, 210);

    ctx.fillStyle = "#facc15";
    ctx.fillRect(14, 14, 292, 34);
    ctx.fillStyle = "#090d16";
    ctx.font = "900 18px monospace";
    ctx.fillText("HOLODECK CONTROL", 26, 37);

    ctx.fillStyle = "#38bdf8";
    ctx.font = "800 18px system-ui, sans-serif";
    ctx.fillText("TAP TO CYCLE PROGRAM", 22, 92);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "800 20px monospace";
    ctx.fillText(programLabel.slice(0, 18).toUpperCase(), 22, 132);

    ctx.fillStyle = "#34d399";
    ctx.fillRect(22, 162, 82, 26);
    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(116, 162, 82, 26);
    ctx.fillStyle = "#a78bfa";
    ctx.fillRect(210, 162, 82, 26);
    screenTex.needsUpdate = true;
  };
  updateScreen(initialProgramLabel);

  const screenMat = new THREE.MeshBasicMaterial({ map: screenTex });
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.44), screenMat);
  screenMesh.position.set(0, 0.02, 0.098);
  screenMesh.rotation.x = -0.18;
  consolePod.add(screenMesh);

  const consoleHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(1.05, 1.15, 0.72),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  consoleHitbox.position.set(0, 0, 0.18);
  consoleHitbox.userData.holodeckArchConsole = true;
  consolePod.add(consoleHitbox);

  return {
    group,
    consoleHitbox,
    screenMat,
    screenTex,
    updateScreen,
    dispose: () => {
      screenTex.dispose();
      lintelTex.dispose();
    },
  };
}

/**
 * Interactive Generative 3D Computer Art Programs running live in the center of the Holodeck.
 */
export function buildHolodeckComputerArt(programId: HolodeckArtProgramId): HolodeckArtRuntime {
  const group = new THREE.Group();
  group.name = "holodeck-computer-art-" + programId;
  group.position.set(0, 0, -1.35);

  const padRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.22, 0.03, 10, 56),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.75 })
  );
  padRing.rotation.x = Math.PI / 2;
  padRing.position.y = 0.04;
  group.add(padRing);

  if (programId === "attractor") {
    const count = 640;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const c1 = new THREE.Color(0x38bdf8);
    const c2 = new THREE.Color(0xa78bfa);
    const c3 = new THREE.Color(0xfacc15);
    const tmp = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const t = (i / count) * Math.PI * 6;
      const r = 0.78 + 0.34 * Math.cos(3 * t);
      positions[i * 3] = Math.cos(t) * r;
      positions[i * 3 + 1] = 1.65 + Math.sin(2 * t) * 0.62;
      positions[i * 3 + 2] = Math.sin(t) * r;

      const mix = i / count;
      tmp.copy(mix < 0.5 ? c1 : c2).lerp(mix < 0.5 ? c2 : c3, (mix % 0.5) * 2);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    const pGeom = new THREE.BufferGeometry();
    pGeom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    pGeom.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const points = new THREE.Points(
      pGeom,
      new THREE.PointsMaterial({
        size: 0.095,
        vertexColors: true,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );

    const knot = new THREE.Mesh(
      new THREE.TorusKnotGeometry(0.68, 0.045, 140, 18, 2, 3),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.85,
        metalness: 0.75,
        roughness: 0.15,
      })
    );
    knot.position.y = 1.68;

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.018, 10, 64),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 })
    );
    halo.position.y = 1.68;

    group.add(points, knot, halo);

    return {
      group,
      programId,
      update: (dt, elapsed, reducedMotion) => {
        if (reducedMotion) return;
        knot.rotation.y += dt * 0.55;
        knot.rotation.x += dt * 0.25;
        halo.rotation.x = Math.PI / 2 + Math.sin(elapsed * 0.8) * 0.45;
        halo.rotation.y += dt * 0.4;
        const attr = pGeom.getAttribute("position") as THREE.BufferAttribute;
        for (let i = 0; i < count; i++) {
          const t = (i / count) * Math.PI * 6 + elapsed * 0.55;
          const r = 0.76 + 0.36 * Math.cos(3 * t + elapsed * 0.4);
          attr.setXYZ(
            i,
            Math.cos(t) * r,
            1.68 + Math.sin(2 * t + elapsed * 0.7) * 0.64,
            Math.sin(t) * r
          );
        }
        attr.needsUpdate = true;
      },
      dispose: () => {},
    };
  }

  if (programId === "hypertorus") {
    const core = new THREE.Mesh(
      new THREE.TorusKnotGeometry(0.72, 0.22, 160, 28, 3, 5),
      new THREE.MeshStandardMaterial({
        color: 0xa78bfa,
        emissive: 0x7c3aed,
        emissiveIntensity: 0.75,
        metalness: 0.88,
        roughness: 0.14,
      })
    );
    core.position.y = 1.72;

    const cage = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.18, 2),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        wireframe: true,
        transparent: true,
        opacity: 0.38,
      })
    );
    cage.position.y = 1.72;

    const orbitRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.32, 0.025, 10, 64),
      new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.8 })
    );
    orbitRing.position.y = 1.72;

    group.add(core, cage, orbitRing);

    return {
      group,
      programId,
      update: (dt, elapsed, reducedMotion) => {
        if (reducedMotion) return;
        core.rotation.y += dt * 0.6;
        core.rotation.z += dt * 0.32;
        const s = 1 + Math.sin(elapsed * 1.9) * 0.07;
        core.scale.set(s, 1 / s, s);
        const mat = core.material as THREE.MeshStandardMaterial;
        mat.color.setHSL((0.72 + elapsed * 0.06) % 1, 0.82, 0.62);
        mat.emissive.setHSL((0.76 + elapsed * 0.06) % 1, 0.85, 0.42);
        cage.rotation.y -= dt * 0.28;
        cage.rotation.x += dt * 0.15;
        orbitRing.rotation.x = elapsed * 0.7;
        orbitRing.rotation.y = elapsed * 0.5;
      },
      dispose: () => {},
    };
  }

  if (programId === "quantum") {
    const gridN = 10;
    const total = gridN * gridN;
    const sphereGeom = new THREE.SphereGeometry(0.065, 12, 12);
    const sphereMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 0.9,
      metalness: 0.5,
      roughness: 0.2,
    });
    const inst = new THREE.InstancedMesh(sphereGeom, sphereMat, total);
    group.add(inst);

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const updateWave = (elapsed: number) => {
      let idx = 0;
      for (let ix = 0; ix < gridN; ix++) {
        for (let iz = 0; iz < gridN; iz++) {
          const u = (ix / (gridN - 1) - 0.5) * 2.2;
          const v = (iz / (gridN - 1) - 0.5) * 2.2;
          const d = Math.sqrt(u * u + v * v);
          const y =
            1.55 + Math.sin(d * 3.4 - elapsed * 2.8) * 0.48 + Math.cos(u * 2.1 + elapsed) * 0.18;
          dummy.position.set(u, y, v);
          const sc = 0.7 + 0.45 * Math.sin(d * 2.6 - elapsed * 2.8);
          dummy.scale.setScalar(Math.max(0.35, sc));
          dummy.updateMatrix();
          inst.setMatrixAt(idx, dummy.matrix);
          color.setHSL((0.42 + (y - 1.0) * 0.22) % 1, 0.85, 0.58);
          inst.setColorAt(idx, color);
          idx++;
        }
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    };
    updateWave(0);

    return {
      group,
      programId,
      update: (_dt, elapsed, reducedMotion) => {
        if (reducedMotion) return;
        updateWave(elapsed);
        inst.rotation.y = elapsed * 0.22;
      },
      dispose: () => {},
    };
  }

  const outerCube = new THREE.Mesh(
    new THREE.BoxGeometry(1.55, 1.55, 1.55),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, wireframe: true, transparent: true, opacity: 0.82 })
  );
  outerCube.position.y = 1.72;

  const midCube = new THREE.Mesh(
    new THREE.BoxGeometry(1.02, 1.02, 1.02),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.88 })
  );
  midCube.position.y = 1.72;

  const innerCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.05,
      metalness: 0.7,
      roughness: 0.15,
    })
  );
  innerCrystal.position.y = 1.72;
  group.add(outerCube, midCube, innerCrystal);

  return {
    group,
    programId: "lattice",
    update: (dt, elapsed, reducedMotion) => {
      if (reducedMotion) return;
      outerCube.rotation.y += dt * 0.38;
      outerCube.rotation.x += dt * 0.18;
      midCube.rotation.y -= dt * 0.62;
      midCube.rotation.z += dt * 0.35;
      innerCrystal.rotation.y += dt * 1.1;
      innerCrystal.position.y = 1.72 + Math.sin(elapsed * 2.2) * 0.12;
    },
    dispose: () => {},
  };
}

/**
 * Distinct live 3D holographic sculpture for each of the 6 Holodeck prototype/project boxes.
 */
export function buildHolodeckProjectHologram(
  protoId: string,
  accentHex: string
): { group: THREE.Group; spinTargets: THREE.Object3D[]; bobTargets: THREE.Object3D[] } {
  const group = new THREE.Group();
  group.name = "holodeck-project-hologram-" + protoId;
  group.position.set(0, 0, -1.35);

  const color = new THREE.Color(accentHex);
  const spinTargets: THREE.Object3D[] = [];
  const bobTargets: THREE.Object3D[] = [];

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.12, 2.25, 32, 1, true),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beam.position.y = 1.14;
  group.add(beam);

  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(1.06, 0.025, 10, 48),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 })
  );
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 0.06;
  group.add(halo);

  const holoRoot = new THREE.Group();
  holoRoot.position.y = 1.52;
  holoRoot.userData.baseY = 1.52;
  group.add(holoRoot);
  spinTargets.push(holoRoot);
  bobTargets.push(holoRoot);

  const holoMat = (hex: number, opacity = 0.82) =>
    new THREE.MeshStandardMaterial({
      color: hex,
      emissive: hex,
      emissiveIntensity: 0.72,
      transparent: true,
      opacity,
      roughness: 0.2,
      metalness: 0.55,
    });

  switch (protoId) {
    case "legofication-preview": {
      const palette = [0xef4444, 0xfacc15, 0x3b82f6, 0xf8fafc, 0xf59e0b];
      const layers: [number, number, number, number][] = [
        [0.95, 0.26, 0.65, -0.45],
        [0.78, 0.26, 0.55, -0.18],
        [0.6, 0.26, 0.45, 0.09],
        [0.42, 0.26, 0.35, 0.36],
        [0.24, 0.24, 0.24, 0.62],
      ];
      layers.forEach(([w, h, d, y], i) => {
        const brick = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), holoMat(palette[i % palette.length], 0.88));
        brick.position.y = y;
        holoRoot.add(brick);
        const studCount = Math.max(1, Math.round(w / 0.24));
        for (let sx = 0; sx < studCount; sx++) {
          const stud = new THREE.Mesh(
            new THREE.CylinderGeometry(0.065, 0.065, 0.06, 12),
            holoMat(palette[i % palette.length], 0.92)
          );
          stud.position.set(((sx + 0.5) / studCount - 0.5) * (w - 0.08), y + h / 2 + 0.03, 0);
          holoRoot.add(stud);
        }
      });
      break;
    }

    case "bin-qr-scanner": {
      const frameMat = holoMat(0x38bdf8, 0.78);
      for (const sx of [-0.55, 0.55]) {
        for (const sz of [-0.26, 0.26]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.35, 0.05), frameMat);
          post.position.set(sx, 0, sz);
          holoRoot.add(post);
        }
      }
      for (const sy of [-0.5, -0.05, 0.4]) {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.04, 0.56), frameMat);
        shelf.position.y = sy;
        holoRoot.add(shelf);
        for (const bx of [-0.26, 0.26]) {
          const bin = new THREE.Mesh(
            new THREE.BoxGeometry(0.42, 0.28, 0.42),
            holoMat(bx < 0 ? 0x0ea5e9 : 0xf59e0b, 0.75)
          );
          bin.position.set(bx, sy + 0.16, 0);
          holoRoot.add(bin);
        }
      }
      const laser = new THREE.Mesh(
        new THREE.PlaneGeometry(1.45, 0.06),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
      );
      laser.position.set(0, 0.12, 0.34);
      holoRoot.add(laser);
      break;
    }

    case "voice-dispatch-orb": {
      const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.46, 2), holoMat(0xf59e0b, 0.88));
      holoRoot.add(orb);
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.72 + i * 0.2, 0.022, 10, 48),
          holoMat(i === 1 ? 0x38bdf8 : 0xfbbf24, 0.85)
        );
        ring.rotation.x = i * 0.9;
        ring.rotation.y = i * 0.6;
        holoRoot.add(ring);
      }
      break;
    }

    case "workstation-thermal": {
      const chassis = new THREE.Mesh(
        new THREE.BoxGeometry(0.86, 1.15, 0.52),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, wireframe: true, transparent: true, opacity: 0.7 })
      );
      holoRoot.add(chassis);
      for (const fy of [-0.28, 0.28]) {
        const fanRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.03, 10, 32), holoMat(0x22d3ee, 0.9));
        fanRing.position.set(0, fy, 0.27);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 16), holoMat(0xf59e0b, 0.9));
        hub.rotation.x = Math.PI / 2;
        hub.position.set(0, fy, 0.27);
        holoRoot.add(fanRing, hub);
      }
      for (let i = 0; i < 6; i++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.04, 0.32), holoMat(0x38bdf8, 0.65));
        fin.position.set(0, -0.4 + i * 0.16, -0.05);
        holoRoot.add(fin);
      }
      break;
    }

    case "pantry-quick-add": {
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(1.12, 0.52, 0.82),
        new THREE.MeshBasicMaterial({ color: 0x34d399, wireframe: true, transparent: true, opacity: 0.8 })
      );
      crate.position.y = -0.18;
      holoRoot.add(crate);
      for (let i = 0; i < 6; i++) {
        const jar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.11, 0.36, 14),
          holoMat(i % 2 === 0 ? 0x34d399 : 0xfacc15, 0.82)
        );
        jar.position.set(((i % 3) - 1) * 0.32, 0.12, (Math.floor(i / 3) - 0.5) * 0.34);
        holoRoot.add(jar);
      }
      break;
    }

    default: {
      for (const sx of [-0.46, 0.46]) {
        const mod = new THREE.Mesh(
          new THREE.CylinderGeometry(0.34, 0.34, 0.68, 6),
          holoMat(sx < 0 ? 0xa78bfa : 0x38bdf8, 0.85)
        );
        mod.position.x = sx;
        holoRoot.add(mod);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.18), holoMat(0xfacc15, 0.9));
      holoRoot.add(bridge);
      break;
    }
  }

  return { group, spinTargets, bobTargets };
}
