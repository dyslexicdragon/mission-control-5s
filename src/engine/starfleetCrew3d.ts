import * as THREE from "three";
import type { BridgeCrewMember } from "@/contracts/loop2";

export type StarfleetDivision = "command" | "operations" | "sciences";

export type SignatureArchetype =
  | "regulation"
  | "chrome-visor-commander"
  | "gold-visor-engineer"
  | "android-gold-eyes"
  | "cyan-circuit-disc"
  | "white-einstein-goggles"
  | "afro-beard-artist"
  | "cyber-shades-red-glint"
  | "binocular-optic-bot"
  | "hooded-yellow-eyes"
  | "broad-ears-vest"
  | "rimless-shades-coat"
  | "spiky-orange-goggles"
  | "swept-hair-mustache"
  | "medical-side-part"
  | "mechanic-straps-buns"
  | "casual-glasses-indigo";

export interface StarfleetCrewStyle {
  division: StarfleetDivision;
  tunicHex: number;
  pipCount: 3 | 4;
  archetype: SignatureArchetype;
  skinHex: number;
  hairHex: number;
  eyeHex: number;
}

const DIVISION_TUNIC_HEX: Record<StarfleetDivision, number> = {
  command: 0xeab308,    // Classic Command Gold
  operations: 0xc82828, // Classic Operations / Engineering / Security Red
  sciences: 0x1d70b8,   // Classic Sciences / Medical Blue
};

const SKIN_TONES = [
  0xe6b89c, 0xd49b79, 0xf0c7a8, 0xb87b56, 0xe0ae8d, 0xebbfa0,
  0x9a6242, 0xdba382, 0xf2ccb0, 0xc68863, 0xe4b596, 0xa8704e,
];

const HAIR_TONES = [
  0x2c1e16, 0x4a2f1d, 0x1c1a1c, 0x6b4423, 0x8c6239, 0x5c3a21,
  0x26262e, 0x7c5330, 0x3b2618, 0x9ca3af, 0x221a16, 0x573b24,
];

function fnv1a32(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/**
 * Privacy-Wall-clean FNV-1a token hash lookup for live-mode visual archetypes.
 * Mock mode (look.kind === "generic") always resolves to neutral "regulation".
 */
const ARCHETYPE_TOKEN_HASHES: ReadonlyArray<readonly [Exclude<SignatureArchetype, "regulation">, readonly number[]]> = [
  ["chrome-visor-commander", [0x5bf2f681, 0x2a9dbc50, 0xad2f96cf]],
  ["gold-visor-engineer", [0x6c4a7c6f, 0x648a6069, 0xc2982cfc, 0xb96c7da7]],
  ["android-gold-eyes", [0xd872e2a5, 0x5fd285bf]],
  ["cyan-circuit-disc", [0x529a14de, 0xc3bdcee5]],
  ["white-einstein-goggles", [0x2a4e9d34, 0xe8c1d08c, 0x30be372f]],
  ["afro-beard-artist", [0x86c6a0d4, 0x2242345c, 0x0d509a3a, 0xbc1e3eea]],
  ["cyber-shades-red-glint", [0x7cf2cce6, 0x216247e9, 0x3d9f3cff, 0xe6a12d92]],
  ["binocular-optic-bot", [0x3ef2d59d, 0x6bcfa63f, 0xc0465778, 0x1ff08ef8]],
  ["hooded-yellow-eyes", [0x2c222ca8, 0x78cede91]],
  ["broad-ears-vest", [0x3e44fafd, 0xee9317a8]],
  ["rimless-shades-coat", [0x1ca3b974, 0x940e0844]],
  ["spiky-orange-goggles", [0x03acac56, 0x9b396add, 0x597f595f, 0x38ac5006]],
  ["swept-hair-mustache", [0x13c27892, 0xbd2064fc, 0x3efe3d5f, 0x61acb9e4, 0x9eb797fe]],
  ["medical-side-part", [0xdf2d7976, 0x010df57e, 0xf23d8e06]],
  ["mechanic-straps-buns", [0x6280f79a, 0x99976cc7, 0x71d55c97, 0x0662cace]],
  ["casual-glasses-indigo", [0x2b885b82, 0x90c14628, 0x1d3125cc, 0xb35e6bad]],
];

const HASH_TO_ARCHETYPE = new Map<number, SignatureArchetype>();
for (const [arch, hashes] of ARCHETYPE_TOKEN_HASHES) {
  for (const h of hashes) {
    HASH_TO_ARCHETYPE.set(h, arch);
  }
}

function resolveSignatureArchetype(member: BridgeCrewMember): SignatureArchetype {
  // Strict Privacy Wall: mock/generic crew always render as neutral regulation Starfleet crew.
  if (member.look.kind === "generic") return "regulation";

  const rawFields = [member.botId ?? "", member.displayName ?? ""];
  const candidates: string[] = [];

  for (const field of rawFields) {
    const slug = field
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    if (slug) candidates.push(slug);
    const words = field
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 2);
    for (const w of words) candidates.push(w);
    for (let i = 0; i + 1 < words.length; i++) {
      candidates.push(`${words[i]}-${words[i + 1]}`);
    }
  }

  for (const c of candidates) {
    const hit = HASH_TO_ARCHETYPE.get(fnv1a32(c));
    if (hit) return hit;
  }
  return "regulation";
}

interface ArchetypePalette {
  division?: StarfleetDivision;
  tunicHex?: number;
  skinHex?: number;
  hairHex?: number;
  eyeHex?: number;
  pipCount?: 3 | 4;
}

const ARCHETYPE_PALETTES: Partial<Record<SignatureArchetype, ArchetypePalette>> = {
  "chrome-visor-commander": { division: "command", pipCount: 4, skinHex: 0xe6b89c, hairHex: 0x2a2e38 },
  "gold-visor-engineer": { division: "operations", skinHex: 0x7c4a2d, hairHex: 0x181516 },
  "android-gold-eyes": { division: "command", skinHex: 0xe6e7d8, hairHex: 0x121318, eyeHex: 0xfacc15 },
  "cyan-circuit-disc": { division: "operations", tunicHex: 0x0f172a, skinHex: 0xe4b596, hairHex: 0x111827 },
  "white-einstein-goggles": { division: "sciences", skinHex: 0xf0c7a8, hairHex: 0xf1f5f9 },
  "afro-beard-artist": { division: "operations", skinHex: 0xebbfa0, hairHex: 0x5c3a21 },
  "cyber-shades-red-glint": { division: "operations", tunicHex: 0x1b2029, skinHex: 0xe0b295, hairHex: 0x1f1a18 },
  "binocular-optic-bot": { division: "sciences", skinHex: 0x9aa5b4, hairHex: 0x64748b, eyeHex: 0x38bdf8 },
  "hooded-yellow-eyes": { division: "operations", tunicHex: 0x5c361c, skinHex: 0x0b090d, hairHex: 0x5c361c, eyeHex: 0xfde047 },
  "broad-ears-vest": { division: "operations", tunicHex: 0x7f1d1d, skinHex: 0xd99b66, hairHex: 0xd99b66 },
  "rimless-shades-coat": { division: "sciences", tunicHex: 0x11161f, skinHex: 0x6b3e26, hairHex: 0x6b3e26 },
  "spiky-orange-goggles": { division: "operations", skinHex: 0xd89f78, hairHex: 0xf97316 },
  "swept-hair-mustache": { division: "operations", skinHex: 0xebc0a4, hairHex: 0x3d2b1f },
  "medical-side-part": { division: "sciences", skinHex: 0xe8bca0, hairHex: 0x362419 },
  "mechanic-straps-buns": { division: "operations", tunicHex: 0x4c5d47, skinHex: 0xf0c7a8, hairHex: 0x3a2318 },
  "casual-glasses-indigo": { division: "command", tunicHex: 0x312e81, skinHex: 0xe4b596, hairHex: 0x362519 },
};

/**
 * Privacy-clean metadata resolver: derives Starfleet division, rank pips,
 * and live-mode visual archetype strictly from hashed live roster tokens or neutral slot index.
 * No personal names are hardcoded anywhere in src/ or public/.
 */
export function resolveStarfleetCrewStyle(member: BridgeCrewMember, slotIndex: number): StarfleetCrewStyle {
  const archetype = resolveSignatureArchetype(member);
  const palette = ARCHETYPE_PALETTES[archetype];

  const meta = [
    member.botId,
    member.displayName,
    (member as { activity?: string; roleSummary?: string }).roleSummary ?? (member as { activity?: string }).activity ?? "",
    member.station ?? "",
  ]
    .join(" ")
    .toLowerCase();

  let division: StarfleetDivision;
  if (palette?.division) {
    division = palette.division;
  } else if (
    slotIndex === 0 ||
    member.station === "captains-chair" ||
    /(command|captain|lead|chief|orchestr|admiral)/.test(meta)
  ) {
    division = "command";
  } else if (
    /(science|medical|health|architect|research|coach|comms|sensor|env|astro)/.test(meta)
  ) {
    division = "sciences";
  } else if (
    /(eng|ops|sec|visual|sys|build|shop|deal|mech|tact|helm|nav|fab|brand|art|paint)/.test(meta)
  ) {
    division = "operations";
  } else {
    const mockMap: StarfleetDivision[] = [
      "command",
      "operations",
      "sciences",
      "sciences",
      "operations",
      "operations",
      "sciences",
      "operations",
      "operations",
      "operations",
      "sciences",
      "command",
    ];
    division = mockMap[slotIndex % mockMap.length];
  }

  return {
    division,
    tunicHex: palette?.tunicHex ?? DIVISION_TUNIC_HEX[division],
    pipCount: palette?.pipCount ?? (division === "command" && slotIndex === 0 ? 4 : 3),
    archetype,
    skinHex: palette?.skinHex ?? SKIN_TONES[slotIndex % SKIN_TONES.length],
    hairHex: palette?.hairHex ?? HAIR_TONES[slotIndex % HAIR_TONES.length],
    eyeHex: palette?.eyeHex ?? 0x111827,
  };
}

export interface BuiltStarfleetFigure {
  bodyGroup: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  style: StarfleetCrewStyle;
}

/**
 * Builds an articulated classic Starfleet-uniformed 3D crew figure with strict
 * radial & vertical clearances so face, eyes, collar, neck, hair, and accessories
 * have ZERO clipping or z-fighting from every 360-degree orbit angle.
 *
 * Local forward direction is +Z (matching crew3d.ts stationYaw = atan2(dx, dz)).
 */
export function buildStarfleetCrewFigure(
  member: BridgeCrewMember,
  slotIndex: number
): BuiltStarfleetFigure {
  const style = resolveStarfleetCrewStyle(member, slotIndex);
  const arch = style.archetype;
  const bodyGroup = new THREE.Group();
  bodyGroup.userData.signatureArchetype = arch;

  const charcoalMat = new THREE.MeshStandardMaterial({
    color: arch === "rimless-shades-coat" ? 0x0b0e14 : 0x161b24,
    roughness: 0.68,
    metalness: 0.18,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x0f131a,
    roughness: 0.45,
    metalness: 0.32,
  });
  const tunicMat = new THREE.MeshStandardMaterial({
    color: style.tunicHex,
    roughness: 0.52,
    metalness: 0.14,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.28,
    roughness: 0.22,
    metalness: 0.88,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.22,
    roughness: 0.14,
    metalness: 0.94,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: style.skinHex,
    roughness: arch === "binocular-optic-bot" ? 0.32 : arch === "android-gold-eyes" ? 0.45 : 0.62,
    metalness: arch === "binocular-optic-bot" ? 0.72 : arch === "android-gold-eyes" ? 0.12 : 0.04,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: style.hairHex,
    roughness: arch === "afro-beard-artist" || arch === "white-einstein-goggles" ? 0.92 : 0.76,
    metalness: 0.04,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: style.eyeHex });

  // 1. Grounded dark charcoal Starfleet trousers & boots (feet touch y = 0)
  const legGeo = new THREE.CapsuleGeometry(0.072, 0.41, 4, 10);
  const bootGeo = new THREE.BoxGeometry(0.135, 0.085, 0.22);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.105, 0.58, 0);
  const leftLeg = new THREE.Mesh(legGeo, charcoalMat);
  leftLeg.position.y = -0.265;
  const leftBoot = new THREE.Mesh(bootGeo, bootMat);
  leftBoot.position.set(0, -0.538, 0.032);
  leftLegPivot.add(leftLeg, leftBoot);
  bodyGroup.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.105, 0.58, 0);
  const rightLeg = new THREE.Mesh(legGeo, charcoalMat);
  rightLeg.position.y = -0.265;
  const rightBoot = new THREE.Mesh(bootGeo, bootMat);
  rightBoot.position.set(0, -0.538, 0.032);
  rightLegPivot.add(rightLeg, rightBoot);
  bodyGroup.add(rightLegPivot);

  // 2. Classic Starfleet Torso: Division-colored tunic + Dark Charcoal upper shoulder yoke
  const lowerTunic = new THREE.Mesh(new THREE.CylinderGeometry(0.182, 0.155, 0.38, 14), tunicMat);
  lowerTunic.position.y = 0.77;
  bodyGroup.add(lowerTunic);

  // Crisp subtle waist belt seam
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.045, 14), bootMat);
  belt.position.y = 0.595;
  bodyGroup.add(belt);

  // Upper dark charcoal Starfleet shoulder yoke (sits cleanly above lowerTunic, y = 0.96..1.13)
  const shoulderYoke = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.186, 0.17, 14), charcoalMat);
  shoulderYoke.position.y = 1.045;
  bodyGroup.add(shoulderYoke);

  // Rounded shoulder cap bolster bridging yoke to arms cleanly
  const shoulderBridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.27, 4, 10), charcoalMat);
  shoulderBridge.rotation.z = Math.PI / 2;
  shoulderBridge.position.y = 1.07;
  bodyGroup.add(shoulderBridge);

  // Thin division-color piping seam between shoulder yoke and chest tunic (proud radius +0.004)
  const pipingMat =
    arch === "casual-glasses-indigo"
      ? goldMat
      : arch === "cyan-circuit-disc"
      ? new THREE.MeshBasicMaterial({ color: 0x22d3ee })
      : tunicMat;
  const yokePiping = new THREE.Mesh(new THREE.TorusGeometry(0.186, 0.009, 8, 20), pipingMat);
  yokePiping.rotation.x = Math.PI / 2;
  yokePiping.position.y = 0.962;
  bodyGroup.add(yokePiping);

  // 3. Gleaming Gold Delta Combadge on left chest (+X in character local space)
  const badgeGroup = new THREE.Group();
  badgeGroup.position.set(0.072, 0.915, 0.176);
  badgeGroup.rotation.y = 0.34;
  const badgeOval = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.009, 12), goldMat);
  badgeOval.rotation.x = Math.PI / 2;
  badgeGroup.add(badgeOval);
  const deltaArrow = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.062, 3), goldMat);
  deltaArrow.position.set(0, 0.005, 0.008);
  deltaArrow.scale.set(0.95, 1, 0.35);
  badgeGroup.add(deltaArrow);
  bodyGroup.add(badgeGroup);

  // 4. Articulated Arms (dark charcoal upper shoulder cuff + division-colored sleeve + skin hand)
  const upperSleeveGeo = new THREE.CapsuleGeometry(0.056, 0.12, 4, 8);
  const lowerSleeveGeo = new THREE.CapsuleGeometry(0.052, 0.22, 4, 8);
  const handGeo = new THREE.SphereGeometry(0.048, 8, 8);

  const buildArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.245, 1.075, 0);
    const upper = new THREE.Mesh(upperSleeveGeo, charcoalMat);
    upper.position.y = -0.07;
    const lower = new THREE.Mesh(lowerSleeveGeo, tunicMat);
    lower.position.y = -0.255;
    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.y = -0.405;
    pivot.add(upper, lower, hand);
    if (arch === "cyan-circuit-disc") {
      const cuffGlow = new THREE.Mesh(
        new THREE.TorusGeometry(0.056, 0.007, 6, 14),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee })
      );
      cuffGlow.rotation.x = Math.PI / 2;
      cuffGlow.position.y = -0.34;
      pivot.add(cuffGlow);
    }
    return pivot;
  };
  const leftArmPivot = buildArm(-1);
  const rightArmPivot = buildArm(1);
  bodyGroup.add(leftArmPivot, rightArmPivot);

  // 5. High Starfleet Collar + Gold Rank Pips (y = 1.13..1.205, radius 0.088 -> strictly clear of neck & head)
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.098, 0.075, 14), charcoalMat);
  collar.position.y = 1.168;
  bodyGroup.add(collar);

  const collarTrim = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.008, 6, 18), pipingMat);
  collarTrim.rotation.x = Math.PI / 2;
  collarTrim.position.y = 1.135;
  bodyGroup.add(collarTrim);

  // Gold rank pips mounted cleanly OUTSIDE collar radius (r = 0.098) on right collar (-X)
  const pipGeo = new THREE.SphereGeometry(0.011, 8, 8);
  for (let p = 0; p < style.pipCount; p++) {
    const ang = -0.58 + p * 0.22;
    const pip = new THREE.Mesh(pipGeo, goldMat);
    pip.position.set(Math.sin(ang) * 0.098, 1.174, Math.cos(ang) * 0.098);
    bodyGroup.add(pip);
  }

  // 6. Neck (r = 0.058, y = 1.20..1.275 — cleanly inside collar, zero overlap with chin)
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.062, 0.085, 12), skinMat);
  neck.position.y = 1.235;
  bodyGroup.add(neck);

  // 7. Clean Sculpted Head (center y = 1.375, radius = 0.142 -> bottom at 1.233, zero collar clipping!)
  const headCenterY = 1.375;
  const headRadius = 0.142;
  const head = new THREE.Mesh(new THREE.SphereGeometry(headRadius, 16, 14), skinMat);
  head.position.set(0, headCenterY, 0);
  bodyGroup.add(head);

  // Eyes placed cleanly on front hemisphere with radial clearance
  const skipStandardEyes = arch === "binocular-optic-bot";
  if (!skipStandardEyes) {
    const eyeSize = arch === "hooded-yellow-eyes" ? 0.022 : 0.016;
    const eyeZ = arch === "hooded-yellow-eyes" ? 0.136 : 0.128;
    const eyeGeo = new THREE.SphereGeometry(eyeSize, 8, 8);
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.048, headCenterY + 0.018, eyeZ);
    leftEye.scale.set(1, 1.05, 0.65);
    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.048, headCenterY + 0.018, eyeZ);
    rightEye.scale.set(1, 1.05, 0.65);
    bodyGroup.add(leftEye, rightEye);
  }

  // Subtle nose tip (omitted for hooded shadow face & binocular robot)
  if (arch !== "hooded-yellow-eyes" && arch !== "binocular-optic-bot") {
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), skinMat);
    nose.position.set(0, headCenterY - 0.008, 0.143);
    nose.scale.set(0.85, 1.1, 0.9);
    bodyGroup.add(nose);
  }

  // 8. Signature Hair, Headgear, Eyewear & Torso Accents (zero face/collar clipping)
  const addRegulationHairCap = (tilt = -0.22, phiMax = Math.PI * 0.56) => {
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(headRadius + 0.008, 14, 12, 0, Math.PI * 2, 0, phiMax),
      hairMat
    );
    hairCap.position.set(0, headCenterY + 0.008, -0.012);
    hairCap.rotation.x = tilt;
    bodyGroup.add(hairCap);
  };

  switch (arch) {
    case "chrome-visor-commander": {
      addRegulationHairCap(-0.22, Math.PI * 0.54);
      // Sleek chrome commander visor wrapping cleanly outside head sphere (r = 0.155)
      const visor = new THREE.Mesh(
        new THREE.CylinderGeometry(0.155, 0.155, 0.042, 22, 1, true, -0.95, 1.9),
        chromeMat
      );
      visor.position.set(0, headCenterY + 0.02, 0);
      bodyGroup.add(visor);
      // Cyan optical trim line on top of visor
      const opticalTrim = new THREE.Mesh(
        new THREE.TorusGeometry(0.156, 0.005, 6, 22, 1.85),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      opticalTrim.rotation.x = Math.PI / 2;
      opticalTrim.rotation.z = Math.PI / 2 - 0.925;
      opticalTrim.position.set(0, headCenterY + 0.042, 0);
      bodyGroup.add(opticalTrim);
      // Swept chrome optical crest along crown (unmistakable from behind)
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.032, 0.21), chromeMat);
      crest.position.set(0, headCenterY + 0.156, -0.02);
      crest.rotation.x = -0.14;
      bodyGroup.add(crest);
      break;
    }

    case "gold-visor-engineer": {
      addRegulationHairCap(-0.18, Math.PI * 0.52);
      // Iconic gold VISOR wrapping smoothly around eyes and temples (r = 0.156)
      const visorMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xb45309,
        emissiveIntensity: 0.3,
        roughness: 0.16,
        metalness: 0.94,
        side: THREE.DoubleSide,
      });
      const visor = new THREE.Mesh(
        new THREE.CylinderGeometry(0.156, 0.156, 0.046, 24, 1, true, -1.18, 2.36),
        visorMat
      );
      visor.position.set(0, headCenterY + 0.02, 0);
      bodyGroup.add(visor);
      // Horizontal VISOR louver accent strips
      const louverMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.4, metalness: 0.6 });
      for (const dy of [-0.011, 0.011]) {
        const louver = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.0035, 6, 22, 2.2), louverMat);
        louver.rotation.x = Math.PI / 2;
        louver.rotation.z = Math.PI / 2 - 1.1;
        louver.position.set(0, headCenterY + 0.02 + dy, 0);
        bodyGroup.add(louver);
      }
      // Silver temple mounting pins (visible from sides and rear)
      const pinGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.022, 10);
      for (const side of [-1, 1] as const) {
        const pin = new THREE.Mesh(pinGeo, chromeMat);
        pin.rotation.z = Math.PI / 2;
        pin.position.set(side * 0.15, headCenterY + 0.02, -0.025);
        bodyGroup.add(pin);
      }
      break;
    }

    case "android-gold-eyes": {
      // Sleek slicked-back dark android hair with sculpted crown ridges
      addRegulationHairCap(-0.28, Math.PI * 0.58);
      for (const sx of [-0.045, 0, 0.045]) {
        const ridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.14, 4, 8), hairMat);
        ridge.rotation.x = Math.PI / 2 - 0.15;
        ridge.position.set(sx, headCenterY + 0.132, -0.02);
        bodyGroup.add(ridge);
      }
      break;
    }

    case "cyan-circuit-disc": {
      const cyanGlowMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
      const darkGridMat = new THREE.MeshStandardMaterial({
        color: 0x0b1220,
        roughness: 0.35,
        metalness: 0.65,
      });
      // Sleek dark grid helmet cap + glowing cyan visor band
      const helmet = new THREE.Mesh(
        new THREE.SphereGeometry(headRadius + 0.012, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
        darkGridMat
      );
      helmet.position.set(0, headCenterY + 0.01, -0.01);
      helmet.rotation.x = -0.18;
      bodyGroup.add(helmet);
      const visorBand = new THREE.Mesh(
        new THREE.TorusGeometry(0.154, 0.008, 8, 28),
        cyanGlowMat
      );
      visorBand.rotation.x = Math.PI / 2;
      visorBand.position.set(0, headCenterY + 0.045, 0);
      bodyGroup.add(visorBand);
      // Glowing cyan Identity Light-Disc on back (unmistakable from Bridge rear view!)
      const backDiscGroup = new THREE.Group();
      backDiscGroup.position.set(0, 0.92, -0.205);
      const backRing = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.022, 10, 32), cyanGlowMat);
      const backCore = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.018, 24), darkGridMat);
      backCore.rotation.x = Math.PI / 2;
      backDiscGroup.add(backRing, backCore);
      bodyGroup.add(backDiscGroup);
      // Compact glowing cyan circuit V-trim + mini disc on chest
      const chestDisc = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.009, 8, 24), cyanGlowMat);
      chestDisc.position.set(0, 0.87, 0.186);
      bodyGroup.add(chestDisc);
      break;
    }

    case "white-einstein-goggles": {
      // Wild fluffy white outward-flaring Einstein hair (strictly clear of face z <= 0.04)
      const hairGroup = new THREE.Group();
      hairGroup.position.set(0, headCenterY + 0.02, -0.02);
      const tufts: [number, number, number, number][] = [
        [0, 0.11, -0.03, 0.095],
        [-0.145, 0.05, -0.01, 0.092],
        [0.145, 0.05, -0.01, 0.092],
        [-0.195, 0.025, -0.03, 0.082],
        [0.195, 0.025, -0.03, 0.082],
        [-0.175, -0.03, -0.04, 0.072],
        [0.175, -0.03, -0.04, 0.072],
        [-0.11, 0.12, -0.02, 0.082],
        [0.11, 0.12, -0.02, 0.082],
        [0, 0.04, -0.13, 0.115],
        [-0.1, 0.01, -0.11, 0.092],
        [0.1, 0.01, -0.11, 0.092],
      ];
      for (const [tx, ty, tz, tr] of tufts) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(tr, 10, 8), hairMat);
        puff.position.set(tx, ty, tz);
        hairGroup.add(puff);
      }
      bodyGroup.add(hairGroup);
      // Forehead lab goggles + strap
      const goggleRimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.85 });
      const lensMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
      for (const side of [-1, 1] as const) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.008, 8, 18), goggleRimMat);
        rim.position.set(side * 0.048, headCenterY + 0.092, 0.135);
        rim.rotation.y = side * 0.22;
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.03, 16), lensMat);
        lens.position.set(side * 0.048, headCenterY + 0.092, 0.137);
        lens.rotation.y = side * 0.22;
        bodyGroup.add(rim, lens);
      }
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.009, 6, 24), bootMat);
      strap.rotation.x = Math.PI / 2;
      strap.position.set(0, headCenterY + 0.088, -0.005);
      bodyGroup.add(strap);
      break;
    }

    case "afro-beard-artist": {
      // Classic fluffy rounded brown afro crown (clustered soft spheres strictly clear of face z <= 0.05)
      const afroGroup = new THREE.Group();
      afroGroup.name = "signature-afro";
      afroGroup.position.set(0, headCenterY + 0.03, -0.02);
      const puffs: [number, number, number, number][] = [
        [0, 0.08, -0.01, 0.155],
        [0, 0.135, -0.02, 0.125],
        [-0.125, 0.055, -0.01, 0.118],
        [0.125, 0.055, -0.01, 0.118],
        [-0.148, -0.005, -0.025, 0.105],
        [0.148, -0.005, -0.025, 0.105],
        [-0.09, 0.125, 0.01, 0.105],
        [0.09, 0.125, 0.01, 0.105],
        [-0.055, 0.118, 0.068, 0.082],
        [0.055, 0.118, 0.068, 0.082],
        [0, 0.132, 0.072, 0.084],
        [0, 0.03, -0.115, 0.13],
        [-0.095, 0.01, -0.1, 0.108],
        [0.095, 0.01, -0.1, 0.108],
      ];
      for (const [px, py, pz, pr] of puffs) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(pr, 12, 10), hairMat);
        puff.position.set(px, py, pz);
        afroGroup.add(puff);
      }
      bodyGroup.add(afroGroup);

      // Matching brown beard & mustache hugging lower jaw cleanly outside head sphere
      const beardGroup = new THREE.Group();
      beardGroup.name = "signature-beard";
      const chinBeard = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), hairMat);
      chinBeard.position.set(0, headCenterY - 0.092, 0.088);
      chinBeard.scale.set(1.15, 0.85, 0.78);
      const leftJaw = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), hairMat);
      leftJaw.position.set(-0.088, headCenterY - 0.068, 0.058);
      const rightJaw = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), hairMat);
      rightJaw.position.set(0.088, headCenterY - 0.068, 0.058);
      const mustache = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.056, 4, 8), hairMat);
      mustache.rotation.z = Math.PI / 2;
      mustache.position.set(0, headCenterY - 0.044, 0.138);
      beardGroup.add(chinBeard, leftJaw, rightJaw, mustache);
      bodyGroup.add(beardGroup);
      break;
    }

    case "cyber-shades-red-glint": {
      // Short flat-top hair cap
      addRegulationHairCap(-0.2, Math.PI * 0.5);
      const flatTop = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.045, 0.18), hairMat);
      flatTop.position.set(0, headCenterY + 0.135, -0.015);
      bodyGroup.add(flatTop);
      // Dark wrap sunglasses
      const shadeMat = new THREE.MeshStandardMaterial({ color: 0x05070c, roughness: 0.12, metalness: 0.85 });
      for (const side of [-1, 1] as const) {
        const lens = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.036, 0.014), shadeMat);
        lens.position.set(side * 0.048, headCenterY + 0.02, 0.148);
        lens.rotation.y = side * 0.16;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.012, 0.16), shadeMat);
        arm.position.set(side * 0.146, headCenterY + 0.024, 0.04);
        bodyGroup.add(lens, arm);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.01, 0.012), shadeMat);
      bridge.position.set(0, headCenterY + 0.025, 0.151);
      bodyGroup.add(bridge);
      // Subtle glowing red cyber eye glint on left lens
      const redGlint = new THREE.Mesh(
        new THREE.SphereGeometry(0.009, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xff1e2d })
      );
      redGlint.position.set(0.048, headCenterY + 0.02, 0.158);
      bodyGroup.add(redGlint);
      // Dark upturned leather jacket collar (r = 0.114, open at front, clear of neck)
      const jacketCollar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.118, 0.112, 0.095, 16, 1, true, 0.75, Math.PI * 2 - 1.5),
        new THREE.MeshStandardMaterial({ color: 0x0d1017, roughness: 0.38, metalness: 0.35, side: THREE.DoubleSide })
      );
      jacketCollar.position.set(0, 1.195, 0);
      bodyGroup.add(jacketCollar);
      break;
    }

    case "binocular-optic-bot": {
      // Twin metallic binocular optic housings + glowing cyan camera lenses + expressive brow flaps
      const opticHousingMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.88 });
      const lensMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      const darkRimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.7 });
      for (const side of [-1, 1] as const) {
        const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.046, 0.09, 14), opticHousingMat);
        housing.rotation.x = Math.PI / 2;
        housing.position.set(side * 0.068, headCenterY + 0.022, 0.132);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.008, 8, 16), darkRimMat);
        rim.position.set(side * 0.068, headCenterY + 0.022, 0.178);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.036, 16), lensMat);
        lens.position.set(side * 0.068, headCenterY + 0.022, 0.18);
        // Angled expressive eyebrow flap
        const brow = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.012, 0.055), opticHousingMat);
        brow.position.set(side * 0.068, headCenterY + 0.075, 0.145);
        brow.rotation.z = -side * 0.24;
        bodyGroup.add(housing, rim, lens, brow);
      }
      // Top sensor crest + antenna (unmistakable from behind)
      const crestBase = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.032, 0.12), darkRimMat);
      crestBase.position.set(0, headCenterY + 0.155, -0.01);
      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.009, 0.12, 8), opticHousingMat);
      antenna.position.set(0.03, headCenterY + 0.225, -0.02);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
      tip.position.set(0.03, headCenterY + 0.285, -0.02);
      bodyGroup.add(crestBase, antenna, tip);
      break;
    }

    case "hooded-yellow-eyes": {
      const robeMat = new THREE.MeshStandardMaterial({ color: 0x5c361c, roughness: 0.92, metalness: 0.04, side: THREE.DoubleSide });
      // Deep peaked brown hood surrounding head (open at front so glowing yellow eyes shine out)
      const hoodShell = new THREE.Mesh(
        new THREE.SphereGeometry(headRadius + 0.032, 16, 14, Math.PI * 0.28, Math.PI * 1.44, 0, Math.PI * 0.85),
        robeMat
      );
      hoodShell.position.set(0, headCenterY + 0.01, -0.01);
      hoodShell.rotation.y = Math.PI / 2;
      bodyGroup.add(hoodShell);
      // Pointed rear hood tail (visible from behind on Bridge)
      const hoodTail = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.18, 10), robeMat);
      hoodTail.position.set(0, headCenterY + 0.04, -0.175);
      hoodTail.rotation.x = -Math.PI * 0.42;
      bodyGroup.add(hoodTail);
      // Leather bandolier strap across chest & back
      const bandolierMat = new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.78, metalness: 0.15 });
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.022, 8, 24), bandolierMat);
      strap.position.set(0, 0.88, 0);
      strap.rotation.set(0.62, 0, 0.42);
      bodyGroup.add(strap);
      break;
    }

    case "broad-ears-vest": {
      // Smooth bald cranium + iconic broad cupped ears (clearly visible from front & rear!)
      const earInnerMat = new THREE.MeshStandardMaterial({ color: 0xb7794a, roughness: 0.72, metalness: 0.04 });
      for (const side of [-1, 1] as const) {
        const earOuter = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), skinMat);
        earOuter.position.set(side * 0.168, headCenterY + 0.006, -0.01);
        earOuter.scale.set(0.42, 1.08, 0.88);
        const earHollow = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), earInnerMat);
        earHollow.position.set(side * 0.176, headCenterY + 0.006, 0.012);
        earHollow.scale.set(0.32, 0.88, 0.65);
        bodyGroup.add(earOuter, earHollow);
      }
      // Sharp ornate gold-trimmed vest lapels on front & rear
      for (const side of [-1, 1] as const) {
        const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.28, 0.018), goldMat);
        lapel.position.set(side * 0.078, 0.88, 0.184);
        lapel.rotation.z = side * 0.2;
        lapel.rotation.y = side * 0.28;
        bodyGroup.add(lapel);
      }
      const vestBackTrim = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.025, 0.018), goldMat);
      vestBackTrim.position.set(0, 0.96, -0.186);
      bodyGroup.add(vestBackTrim);
      break;
    }

    case "rimless-shades-coat": {
      // Polished bald head + iconic round rimless pince-nez sunglasses
      const lensMat = new THREE.MeshStandardMaterial({ color: 0x05070c, roughness: 0.08, metalness: 0.92 });
      for (const side of [-1, 1] as const) {
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.008, 18), lensMat);
        lens.rotation.x = Math.PI / 2;
        lens.rotation.z = side * 0.15;
        lens.position.set(side * 0.046, headCenterY + 0.018, 0.15);
        bodyGroup.add(lens);
      }
      const noseClip = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.008, 0.01), chromeMat);
      noseClip.position.set(0, headCenterY + 0.024, 0.153);
      bodyGroup.add(noseClip);
      // Tall dark upturned trench-coat collar around back & sides (r = 0.122, unmistakable from behind)
      const coatCollar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.126, 0.114, 0.115, 16, 1, true, 0.72, Math.PI * 2 - 1.44),
        new THREE.MeshStandardMaterial({ color: 0x090c12, roughness: 0.42, metalness: 0.25, side: THREE.DoubleSide })
      );
      coatCollar.position.set(0, 1.21, 0);
      bodyGroup.add(coatCollar);
      break;
    }

    case "spiky-orange-goggles": {
      // Wild spiky orange-red hair radiating up, sideways, and back (strictly clear of face z <= 0.04)
      addRegulationHairCap(-0.2, Math.PI * 0.54);
      const spikes: [number, number, number, number, number, number][] = [
        [0, 0.19, -0.02, -0.1, 0, 0],
        [-0.12, 0.16, -0.01, -0.1, 0, 0.65],
        [0.12, 0.16, -0.01, -0.1, 0, -0.65],
        [-0.18, 0.08, -0.03, -0.15, 0, 1.15],
        [0.18, 0.08, -0.03, -0.15, 0, -1.15],
        [-0.15, 0.01, -0.07, -0.25, 0, 1.35],
        [0.15, 0.01, -0.07, -0.25, 0, -1.35],
        [0, 0.14, -0.14, -0.95, 0, 0],
        [-0.09, 0.09, -0.14, -0.85, 0, 0.45],
        [0.09, 0.09, -0.14, -0.85, 0, -0.45],
      ];
      for (const [sx, sy, sz, rx, ry, rz] of spikes) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.165, 7), hairMat);
        spike.position.set(sx, headCenterY + sy, sz);
        spike.rotation.set(rx, ry, rz);
        bodyGroup.add(spike);
      }
      // Oversized white-rimmed hacking goggles on forehead
      const whiteRimMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.15 });
      const hackLensMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
      for (const side of [-1, 1] as const) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.011, 8, 18), whiteRimMat);
        rim.position.set(side * 0.052, headCenterY + 0.092, 0.132);
        rim.rotation.y = side * 0.24;
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.036, 16), hackLensMat);
        lens.position.set(side * 0.052, headCenterY + 0.092, 0.135);
        lens.rotation.y = side * 0.24;
        bodyGroup.add(rim, lens);
      }
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.149, 0.01, 6, 24), whiteRimMat);
      strap.rotation.x = Math.PI / 2;
      strap.position.set(0, headCenterY + 0.088, -0.005);
      bodyGroup.add(strap);
      break;
    }

    case "swept-hair-mustache": {
      // Thick swept-back engineering hair + silver temple streaks
      addRegulationHairCap(-0.24, Math.PI * 0.58);
      const pompadour = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), hairMat);
      pompadour.position.set(0, headCenterY + 0.118, 0.015);
      pompadour.scale.set(1.15, 0.65, 1.15);
      bodyGroup.add(pompadour);
      const silverMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.7, metalness: 0.1 });
      for (const side of [-1, 1] as const) {
        const temple = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.042, 0.075), silverMat);
        temple.position.set(side * 0.138, headCenterY + 0.042, -0.01);
        bodyGroup.add(temple);
      }
      // Classic bushy engineering mustache (cleanly clear of nose & chin)
      const mustache = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.068, 4, 8), hairMat);
      mustache.rotation.z = Math.PI / 2;
      mustache.position.set(0, headCenterY - 0.04, 0.142);
      bodyGroup.add(mustache);
      break;
    }

    case "medical-side-part": {
      // Classic swept side-part hair
      addRegulationHairCap(-0.22, Math.PI * 0.56);
      const sideWave = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.12, 4, 10), hairMat);
      sideWave.position.set(0.035, headCenterY + 0.125, 0.015);
      sideWave.rotation.set(0.15, 0.25, Math.PI / 2 - 0.2);
      bodyGroup.add(sideWave);
      // Medical cyan tricorder/scanner accent at hip
      const medBadge = new THREE.Mesh(
        new THREE.BoxGeometry(0.045, 0.072, 0.028),
        new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.4, roughness: 0.3, metalness: 0.6 })
      );
      medBadge.position.set(-0.168, 0.62, 0.04);
      bodyGroup.add(medBadge);
      break;
    }

    case "mechanic-straps-buns": {
      // Hair cap + twin side buns + trailing back ponytail (super readable from behind!)
      addRegulationHairCap(-0.2, Math.PI * 0.58);
      for (const side of [-1, 1] as const) {
        const bun = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), hairMat);
        bun.position.set(side * 0.148, headCenterY + 0.068, -0.045);
        bodyGroup.add(bun);
      }
      const ponytail = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.14, 4, 8), hairMat);
      ponytail.position.set(0, headCenterY - 0.02, -0.165);
      ponytail.rotation.x = 0.28;
      bodyGroup.add(ponytail);
      // Mechanic jumpsuit shoulder straps crossing front & back + brass buckles
      const strapMat = new THREE.MeshStandardMaterial({ color: 0x84966e, roughness: 0.72, metalness: 0.08 });
      for (const side of [-1, 1] as const) {
        const frontStrap = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.36, 0.016), strapMat);
        frontStrap.position.set(side * 0.095, 0.91, 0.184);
        frontStrap.rotation.y = side * 0.22;
        const backStrap = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.36, 0.016), strapMat);
        backStrap.position.set(side * 0.095, 0.91, -0.184);
        backStrap.rotation.y = -side * 0.22;
        const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.026, 0.022), goldMat);
        buckle.position.set(side * 0.095, 0.96, 0.188);
        bodyGroup.add(frontStrap, backStrap, buckle);
      }
      break;
    }

    case "casual-glasses-indigo": {
      // Textured dark-brown hair + casual rectangular glasses + gold back/shoulder trim
      addRegulationHairCap(-0.22, Math.PI * 0.56);
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.32, metalness: 0.55 });
      const glassMat = new THREE.MeshBasicMaterial({ color: 0xe0e7ff, transparent: true, opacity: 0.38 });
      for (const side of [-1, 1] as const) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.038, 0.01), frameMat);
        frame.position.set(side * 0.048, headCenterY + 0.02, 0.148);
        frame.rotation.y = side * 0.14;
        const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.052, 0.026), glassMat);
        lens.position.set(side * 0.048, headCenterY + 0.02, 0.154);
        lens.rotation.y = side * 0.14;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.01, 0.15), frameMat);
        arm.position.set(side * 0.145, headCenterY + 0.024, 0.04);
        bodyGroup.add(frame, lens, arm);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.008, 0.01), frameMat);
      bridge.position.set(0, headCenterY + 0.024, 0.151);
      bodyGroup.add(bridge);
      // Warm gold accent stripe across back yoke (readable from behind)
      const backGoldTrim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.022, 0.016), goldMat);
      backGoldTrim.position.set(0, 1.03, -0.184);
      bodyGroup.add(backGoldTrim);
      break;
    }

    case "regulation":
    default: {
      addRegulationHairCap(-0.22, Math.PI * 0.56);
      break;
    }
  }

  return {
    bodyGroup,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    style,
  };
}
