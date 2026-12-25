import * as THREE from "three";
import type {
  Loop3ConstellationEdge,
  Loop3StarNode,
  PlanetariumDomeLoop3Config,
} from "@/contracts/loop3";
import { MOCK_PLANETARIUM_LOOP3 } from "@/contracts/loop3";

/**
 * Default mid-latitude reference sky coordinates (customizable via your AI assistant).
 */
export const REFERENCE_SKY_OBSERVER = {
  label: "Mid-Latitude Reference Sky",
  latitudeDeg: 40.0,
  longitudeDeg: -105.0,
  timeZone: "UTC",
} as const;

/**
 * Fixed clear-sky winter evening epoch for mock / shell mode
 * (2026-03-19 22:30 MDT = 2026-03-20 04:30 UTC): Orion, Taurus, Gemini, Auriga,
 * Perseus, Cassiopeia and the Big Dipper are all well above the horizon.
 */
export const MOCK_SKY_EPOCH_ISO = "2026-03-20T04:30:00.000Z";

export interface CatalogStar {
  id: string;
  name: string;
  constellation: string;
  constellationId: string;
  raHours: number;
  decDeg: number;
  magnitude: number;
  spectralType: string;
  distanceLy: number;
}

export interface StarSkyMeta {
  id: string;
  name: string | null;
  constellation: string | null;
  constellationId: string | null;
  magnitude: number;
  spectralType: string | null;
  distanceLy: number | null;
  altitudeDeg: number;
  azimuthDeg: number;
}

const C = (
  id: string,
  name: string,
  constellation: string,
  constellationId: string,
  raHours: number,
  decDeg: number,
  magnitude: number,
  spectralType: string,
  distanceLy: number
): CatalogStar => ({ id, name, constellation, constellationId, raHours, decDeg, magnitude, spectralType, distanceLy });

/** Real bright Northern Hemisphere stars (J2000 RA/Dec, apparent V magnitude). */
export const BRIGHT_NORTHERN_CATALOG: readonly CatalogStar[] = [
  // Ursa Minor
  C("polaris", "Polaris", "Ursa Minor", "ursa-minor", 2.5303, 89.264, 1.98, "F7 Ib", 433),
  C("kochab", "Kochab", "Ursa Minor", "ursa-minor", 14.8451, 74.1555, 2.08, "K4 III", 131),
  C("pherkad", "Pherkad", "Ursa Minor", "ursa-minor", 15.3455, 71.834, 3.05, "A3 III", 487),
  C("yildun", "Yildun", "Ursa Minor", "ursa-minor", 17.5369, 86.5865, 4.36, "A1 V", 183),
  // Ursa Major (Big Dipper)
  C("dubhe", "Dubhe", "Ursa Major", "ursa-major", 11.0621, 61.751, 1.79, "K0 III", 123),
  C("merak", "Merak", "Ursa Major", "ursa-major", 11.0307, 56.3824, 2.37, "A1 V", 79),
  C("phecda", "Phecda", "Ursa Major", "ursa-major", 11.8972, 53.6948, 2.44, "A0 V", 83),
  C("megrez", "Megrez", "Ursa Major", "ursa-major", 12.2571, 57.0326, 3.31, "A3 V", 81),
  C("alioth", "Alioth", "Ursa Major", "ursa-major", 12.9005, 55.9598, 1.77, "A1 III-IVp", 83),
  C("mizar", "Mizar", "Ursa Major", "ursa-major", 13.3988, 54.9254, 2.27, "A2 V", 83),
  C("alkaid", "Alkaid", "Ursa Major", "ursa-major", 13.7923, 49.3133, 1.86, "B3 V", 104),
  // Cassiopeia
  C("caph", "Caph", "Cassiopeia", "cassiopeia", 0.1529, 59.1498, 2.27, "F2 III", 54),
  C("schedar", "Schedar", "Cassiopeia", "cassiopeia", 0.6751, 56.5373, 2.23, "K0 III", 228),
  C("gamma-cas", "Gamma Cas", "Cassiopeia", "cassiopeia", 0.9451, 60.7167, 2.47, "B0.5 IVe", 550),
  C("ruchbah", "Ruchbah", "Cassiopeia", "cassiopeia", 1.4303, 60.2353, 2.68, "A5 IV", 99),
  C("segin", "Segin", "Cassiopeia", "cassiopeia", 1.9066, 63.67, 3.37, "B3 III", 410),
  // Cepheus (circumpolar helper)
  C("alderamin", "Alderamin", "Cepheus", "cepheus", 21.3097, 62.5856, 2.46, "A8 V", 49),
  // Cygnus
  C("deneb", "Deneb", "Cygnus", "cygnus", 20.6905, 45.2803, 1.25, "A2 Ia", 2615),
  C("sadr", "Sadr", "Cygnus", "cygnus", 20.3705, 40.2567, 2.23, "F8 Ib", 1800),
  C("gienah-cyg", "Gienah", "Cygnus", "cygnus", 20.7702, 33.9703, 2.48, "K0 III", 72),
  C("delta-cyg", "Fawaris", "Cygnus", "cygnus", 19.7496, 45.1308, 2.87, "B9.5 III", 165),
  C("albireo", "Albireo", "Cygnus", "cygnus", 19.512, 27.9597, 3.18, "K3 II", 430),
  // Lyra
  C("vega", "Vega", "Lyra", "lyra", 18.6156, 38.7837, 0.03, "A0 V", 25),
  C("sheliak", "Sheliak", "Lyra", "lyra", 18.8347, 33.3627, 3.52, "B7 V", 960),
  C("sulafat", "Sulafat", "Lyra", "lyra", 18.9824, 32.6896, 3.24, "B9 III", 620),
  // Aquila
  C("altair", "Altair", "Aquila", "aquila", 19.8464, 8.8683, 0.76, "A7 V", 17),
  C("tarazed", "Tarazed", "Aquila", "aquila", 19.771, 10.6133, 2.72, "K3 II", 460),
  C("alshain", "Alshain", "Aquila", "aquila", 19.9219, 6.4068, 3.71, "G8 IV", 45),
  // Boötes
  C("arcturus", "Arcturus", "Boötes", "bootes", 14.261, 19.1824, -0.05, "K1.5 III", 37),
  C("izar", "Izar", "Boötes", "bootes", 14.7498, 27.0742, 2.37, "K0 II-III", 203),
  C("muphrid", "Muphrid", "Boötes", "bootes", 13.9114, 18.3977, 2.68, "G0 IV", 37),
  // Leo
  C("regulus", "Regulus", "Leo", "leo", 10.1395, 11.9672, 1.4, "B8 IV", 79),
  C("algieba", "Algieba", "Leo", "leo", 10.3329, 19.8415, 2.28, "K1 III", 130),
  C("denebola", "Denebola", "Leo", "leo", 11.8177, 14.572, 2.14, "A3 V", 36),
  // Gemini
  C("castor", "Castor", "Gemini", "gemini", 7.5766, 31.8883, 1.58, "A1 V", 51),
  C("pollux", "Pollux", "Gemini", "gemini", 7.7553, 28.0262, 1.14, "K0 III", 34),
  C("alhena", "Alhena", "Gemini", "gemini", 6.6285, 16.3993, 1.93, "A1.5 IV", 109),
  // Auriga
  C("capella", "Capella", "Auriga", "auriga", 5.2782, 45.998, 0.08, "G3 III", 43),
  C("menkalinan", "Menkalinan", "Auriga", "auriga", 5.9921, 44.9474, 1.9, "A1 IV", 81),
  C("mahasim", "Mahasim", "Auriga", "auriga", 5.9954, 37.2126, 2.62, "A0 V", 173),
  C("hassaleh", "Hassaleh", "Auriga", "auriga", 4.9499, 33.1661, 2.69, "K3 II", 490),
  // Perseus
  C("mirfak", "Mirfak", "Perseus", "perseus", 3.4054, 49.8612, 1.79, "F5 Ib", 510),
  C("algol", "Algol", "Perseus", "perseus", 3.1361, 40.9556, 2.12, "B8 V", 90),
  C("atik", "Atik", "Perseus", "perseus", 3.7154, 32.2882, 2.85, "B1 Ib", 750),
  // Taurus
  C("aldebaran", "Aldebaran", "Taurus", "taurus", 4.5987, 16.5093, 0.85, "K5 III", 65),
  C("elnath", "Elnath", "Taurus", "taurus", 5.4382, 28.6075, 1.65, "B7 III", 134),
  C("alcyone", "Alcyone", "Taurus", "taurus", 3.7914, 24.1051, 2.87, "B7 III", 440),
  // Orion
  C("betelgeuse", "Betelgeuse", "Orion", "orion", 5.9195, 7.407, 0.5, "M1-2 Ia-ab", 550),
  C("rigel", "Rigel", "Orion", "orion", 5.2423, -8.2016, 0.13, "B8 Ia", 860),
  C("bellatrix", "Bellatrix", "Orion", "orion", 5.4189, 6.3497, 1.64, "B2 III", 250),
  C("mintaka", "Mintaka", "Orion", "orion", 5.5334, -0.2991, 2.23, "O9.5 II", 1200),
  C("alnilam", "Alnilam", "Orion", "orion", 5.6036, -1.2019, 1.69, "B0 Ia", 2000),
  C("alnitak", "Alnitak", "Orion", "orion", 5.6793, -1.9426, 1.77, "O9.5 Ib", 1260),
  C("saiph", "Saiph", "Orion", "orion", 5.7959, -9.6696, 2.09, "B0.5 Ia", 650),
  // Canis Major
  C("sirius", "Sirius", "Canis Major", "canis-major", 6.7525, -16.7161, -1.46, "A1 V", 8.6),
  C("mirzam", "Mirzam", "Canis Major", "canis-major", 6.3783, -17.9559, 1.98, "B1 II-III", 500),
  C("adhara", "Adhara", "Canis Major", "canis-major", 6.977, -28.9721, 1.5, "B2 II", 430),
  C("wezen", "Wezen", "Canis Major", "canis-major", 7.1399, -26.3932, 1.84, "F8 Ia", 1600),
  // Scorpius
  C("antares", "Antares", "Scorpius", "scorpius", 16.4901, -26.4319, 1.06, "M1.5 Iab", 550),
  C("dschubba", "Dschubba", "Scorpius", "scorpius", 16.0056, -22.6217, 2.29, "B0.3 IV", 490),
  C("shaula", "Shaula", "Scorpius", "scorpius", 17.5601, -37.1038, 1.62, "B2 IV", 570),
];

type EdgeTuple = [string, string, string];
const E = (constellationId: string, pairs: Array<[string, string]>): EdgeTuple[] =>
  pairs.map(([a, b]) => [constellationId, a, b] as EdgeTuple);

const CATALOG_EDGES: readonly EdgeTuple[] = [
  ...E("ursa-minor", [["polaris", "yildun"], ["yildun", "kochab"], ["kochab", "pherkad"]]),
  ...E("ursa-major", [["dubhe", "merak"], ["merak", "phecda"], ["phecda", "megrez"], ["megrez", "dubhe"], ["megrez", "alioth"], ["alioth", "mizar"], ["mizar", "alkaid"]]),
  ...E("cassiopeia", [["caph", "schedar"], ["schedar", "gamma-cas"], ["gamma-cas", "ruchbah"], ["ruchbah", "segin"]]),
  ...E("cygnus", [["deneb", "sadr"], ["sadr", "albireo"], ["delta-cyg", "sadr"], ["sadr", "gienah-cyg"]]),
  ...E("lyra", [["vega", "sheliak"], ["sheliak", "sulafat"], ["sulafat", "vega"]]),
  ...E("aquila", [["tarazed", "altair"], ["altair", "alshain"]]),
  ...E("bootes", [["muphrid", "arcturus"], ["arcturus", "izar"]]),
  ...E("leo", [["regulus", "algieba"], ["algieba", "denebola"]]),
  ...E("gemini", [["castor", "pollux"], ["pollux", "alhena"], ["castor", "alhena"]]),
  ...E("auriga", [["capella", "menkalinan"], ["menkalinan", "mahasim"], ["mahasim", "hassaleh"], ["hassaleh", "capella"]]),
  ...E("perseus", [["mirfak", "algol"], ["mirfak", "atik"]]),
  ...E("taurus", [["alcyone", "aldebaran"], ["aldebaran", "elnath"]]),
  ...E("orion", [["betelgeuse", "bellatrix"], ["bellatrix", "mintaka"], ["mintaka", "alnilam"], ["alnilam", "alnitak"], ["alnitak", "betelgeuse"], ["mintaka", "rigel"], ["alnitak", "saiph"], ["rigel", "saiph"]]),
  ...E("canis-major", [["mirzam", "sirius"], ["sirius", "wezen"], ["wezen", "adhara"]]),
  ...E("scorpius", [["dschubba", "antares"], ["antares", "shaula"]]),
];

const CATALOG_BY_ID = new Map(BRIGHT_NORTHERN_CATALOG.map((s) => [s.id, s]));

/** Spectral class -> realistic tint. */
export function spectralColorHex(spectralType: string | null | undefined): string {
  const letter = (spectralType || "").trim().charAt(0).toUpperCase();
  switch (letter) {
    case "O": return "#A9C4FF";
    case "B": return "#C3D8FF";
    case "A": return "#F4F7FF";
    case "F": return "#FFF8EC";
    case "G": return "#FFF1C2";
    case "K": return "#FFD2A1";
    case "M": return "#FFB38A";
    default: return "#E8F0FF";
  }
}

const SPECTRAL_COLOR_WORD: Record<string, string> = {
  O: "Blue", B: "Blue-White", A: "White", F: "Yellow-White", G: "Yellow", K: "Orange", M: "Red",
};

/** e.g. "B8 Ia" -> "Blue-White Supergiant" */
export function describeSpectral(spectralType: string | null | undefined): string {
  if (!spectralType) return "Unknown";
  const letter = spectralType.trim().charAt(0).toUpperCase();
  const color = SPECTRAL_COLOR_WORD[letter] || "White";
  const lum = spectralType.replace(/^[OBAFGKM][0-9.]*/, "");
  let kind = "Star";
  if (/Ia|Ib|Iab/.test(lum)) kind = "Supergiant";
  else if (/^\s*III/.test(lum)) kind = "Giant";
  else if (/^\s*II/.test(lum)) kind = "Bright Giant";
  else if (/^\s*IV/.test(lum)) kind = "Subgiant";
  else if (/^\s*V/.test(lum)) kind = "Main-Sequence";
  return color + " " + kind;
}

/**
 * Local Sidereal Time (degrees) for a given UTC Date and longitude (east positive).
 */
export function computeLocalSiderealDeg(date: Date, longitudeDeg: number): number {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const d = jd - 2451545.0;
  const gmst = 280.46061837 + 360.98564736629 * d;
  return (((gmst + longitudeDeg) % 360) + 360) % 360;
}

/** Real local altitude / azimuth (azimuth measured from North through East). */
export function equatorialToHorizontal(
  raHours: number,
  decDeg: number,
  date: Date,
  latitudeDeg: number = REFERENCE_SKY_OBSERVER.latitudeDeg,
  longitudeDeg: number = REFERENCE_SKY_OBSERVER.longitudeDeg
): { altitudeDeg: number; azimuthDeg: number } {
  const lstDeg = computeLocalSiderealDeg(date, longitudeDeg);
  const latRad = THREE.MathUtils.degToRad(latitudeDeg);
  const haRad = THREE.MathUtils.degToRad(lstDeg - raHours * 15);
  const decRad = THREE.MathUtils.degToRad(decDeg);
  const sinAlt = Math.sin(decRad) * Math.sin(latRad) + Math.cos(decRad) * Math.cos(latRad) * Math.cos(haRad);
  const altRad = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  const cosAz =
    (Math.sin(decRad) - Math.sin(altRad) * Math.sin(latRad)) /
    Math.max(1e-6, Math.cos(altRad) * Math.cos(latRad));
  let azDeg = THREE.MathUtils.radToDeg(Math.acos(Math.max(-1, Math.min(1, cosAz))));
  if (Math.sin(haRad) > 0) azDeg = 360 - azDeg;
  return { altitudeDeg: THREE.MathUtils.radToDeg(altRad), azimuthDeg: azDeg };
}

export interface PlanetariumSky {
  config: PlanetariumDomeLoop3Config;
  meta: Map<string, StarSkyMeta>;
  constellationLabels: Map<string, string>;
  observedAt: Date;
  live: boolean;
}

const MIN_ALT_DEG = 0;

/**
 * Project the real catalog onto the local reference sky for a given time.
 */
export function buildCatalogSky(date: Date, live: boolean): PlanetariumSky {
  const stars: Loop3StarNode[] = [];
  const meta = new Map<string, StarSkyMeta>();
  const labels = new Map<string, string>();
  const ids = new Set<string>();

  for (const s of BRIGHT_NORTHERN_CATALOG) {
    const h = equatorialToHorizontal(s.raHours, s.decDeg, date);
    if (h.altitudeDeg < MIN_ALT_DEG) continue;
    const magFactor = Math.max(0.5, Math.min(1.6, (4.5 - s.magnitude) * 0.2 + 0.6));
    stars.push({
      id: s.id,
      name: s.name,
      azimuthDeg: +h.azimuthDeg.toFixed(2),
      altitudeDeg: +h.altitudeDeg.toFixed(2),
      depth: 1,
      magnitude: s.magnitude,
      glow: +magFactor.toFixed(2),
      colorHex: spectralColorHex(s.spectralType),
      constellationId: s.constellationId,
    });
    meta.set(s.id, {
      id: s.id,
      name: s.name,
      constellation: s.constellation,
      constellationId: s.constellationId,
      magnitude: s.magnitude,
      spectralType: s.spectralType,
      distanceLy: s.distanceLy,
      altitudeDeg: +h.altitudeDeg.toFixed(1),
      azimuthDeg: +h.azimuthDeg.toFixed(1),
    });
    labels.set(s.constellationId, s.constellation);
    ids.add(s.id);
  }

  // Daytime / sparse fallback: never leave the dome empty
  if (stars.length < 8) {
    const fallback = buildMockContractSky();
    return { ...fallback, observedAt: date, live };
  }

  const edges: Loop3ConstellationEdge[] = [];
  CATALOG_EDGES.forEach(([cid, a, b], i) => {
    if (ids.has(a) && ids.has(b)) {
      edges.push({
        id: "ce-" + cid + "-" + i,
        constellationId: cid,
        fromStarId: a,
        toStarId: b,
        glowHex: "#5CC8F5",
        geometry: "3d-line",
      });
    }
  });

  return {
    config: {
      ...MOCK_PLANETARIUM_LOOP3,
      liveSky: live,
      observer: {
        latitudeDeg: REFERENCE_SKY_OBSERVER.latitudeDeg,
        longitudeDeg: REFERENCE_SKY_OBSERVER.longitudeDeg,
      },
      stars,
      edges,
    },
    meta,
    constellationLabels: labels,
    observedAt: date,
    live,
  };
}

/** Metadata for the frozen 9-star contract mock dome (kept as a compatibility fallback). */
function buildMockContractSky(): PlanetariumSky {
  const meta = new Map<string, StarSkyMeta>();
  const labels = new Map<string, string>();
  for (const s of MOCK_PLANETARIUM_LOOP3.stars) {
    const match = BRIGHT_NORTHERN_CATALOG.find((c) => c.name === s.name);
    meta.set(s.id, {
      id: s.id,
      name: s.name,
      constellation: match?.constellation ?? (s.constellationId ? s.constellationId : null),
      constellationId: s.constellationId,
      magnitude: s.magnitude,
      spectralType: match?.spectralType ?? null,
      distanceLy: match?.distanceLy ?? null,
      altitudeDeg: s.altitudeDeg,
      azimuthDeg: s.azimuthDeg,
    });
  }
  return { config: MOCK_PLANETARIUM_LOOP3, meta, constellationLabels: labels, observedAt: new Date(MOCK_SKY_EPOCH_ISO), live: false };
}

/** Mock / shell mode: fixed clear-sky evening epoch. */
export function buildMockEveningSky(): PlanetariumSky {
  return buildCatalogSky(new Date(MOCK_SKY_EPOCH_ISO), false);
}

/** Live personal mode: real UTC clock over general reference coordinates. */
export function buildLiveSky(now: Date = new Date()): PlanetariumSky {
  return buildCatalogSky(now, true);
}

/**
 * Build a live overhead PlanetariumDomeLoop3Config for general reference coordinates.
 * (Kept for existing callers.)
 */
export function buildLivePlanetarium(now: Date = new Date()): PlanetariumDomeLoop3Config {
  return buildLiveSky(now).config;
}

export function catalogStarById(id: string): CatalogStar | undefined {
  return CATALOG_BY_ID.get(id);
}

/**
 * Convert spherical sky coordinates + real 3D depth into room-space ceiling dome 3D coordinates.
 * Dome base starts at domeBaseY (just above the upper hull rim) and arches upward.
 */
export function starToDomePosition(
  star: Pick<Loop3StarNode, "azimuthDeg" | "altitudeDeg" | "depth">,
  domeRadius: number,
  domeBaseY: number
): THREE.Vector3 {
  const az = THREE.MathUtils.degToRad(star.azimuthDeg);
  // Clamp altitude to [4, 89.5] deg so low stars stay just inside the ceiling rim
  const alt = THREE.MathUtils.degToRad(Math.max(4, Math.min(89.5, star.altitudeDeg)));
  const depthScale = 0.62 + Math.max(0.2, Math.min(1.0, star.depth)) * 0.38;
  const r = domeRadius * depthScale;

  const horiz = Math.cos(alt) * r;
  const x = Math.sin(az) * horiz;
  const z = -Math.cos(az) * horiz;
  const y = domeBaseY + Math.sin(alt) * r * 0.86;
  return new THREE.Vector3(x, y, z);
}

/* ------------------------------------------------------------------ */
/* Deck 6 v2: Full 3D Celestial Sphere (above & below horizon) + Slew */
/* ------------------------------------------------------------------ */

export const CATALOG_STAR_COUNT = BRIGHT_NORTHERN_CATALOG.length;

/**
 * Project ALL catalog stars (above AND below horizon, NOT clipped at alt >= 0)
 * for Full 3D Celestial Sphere mode.
 */
export function buildFullCatalogSky(date: Date, live: boolean): PlanetariumSky {
  const stars: Loop3StarNode[] = [];
  const meta = new Map<string, StarSkyMeta>();
  const labels = new Map<string, string>();
  const ids = new Set<string>();

  for (const s of BRIGHT_NORTHERN_CATALOG) {
    const h = equatorialToHorizontal(s.raHours, s.decDeg, date);
    const magFactor = Math.max(0.5, Math.min(1.6, (4.5 - s.magnitude) * 0.2 + 0.6));
    stars.push({
      id: s.id,
      name: s.name,
      azimuthDeg: +h.azimuthDeg.toFixed(2),
      altitudeDeg: +h.altitudeDeg.toFixed(2),
      depth: 1,
      magnitude: s.magnitude,
      glow: +magFactor.toFixed(2),
      colorHex: spectralColorHex(s.spectralType),
      constellationId: s.constellationId,
    });
    meta.set(s.id, {
      id: s.id,
      name: s.name,
      constellation: s.constellation,
      constellationId: s.constellationId,
      magnitude: s.magnitude,
      spectralType: s.spectralType,
      distanceLy: s.distanceLy,
      altitudeDeg: +h.altitudeDeg.toFixed(1),
      azimuthDeg: +h.azimuthDeg.toFixed(1),
    });
    labels.set(s.constellationId, s.constellation);
    ids.add(s.id);
  }

  const edges: Loop3ConstellationEdge[] = [];
  CATALOG_EDGES.forEach(([cid, a, b], i) => {
    if (ids.has(a) && ids.has(b)) {
      edges.push({
        id: "ce-full-" + cid + "-" + i,
        constellationId: cid,
        fromStarId: a,
        toStarId: b,
        glowHex: "#5CC8F5",
        geometry: "3d-line",
      });
    }
  });

  return {
    config: {
      ...MOCK_PLANETARIUM_LOOP3,
      liveSky: live,
      observer: {
        latitudeDeg: REFERENCE_SKY_OBSERVER.latitudeDeg,
        longitudeDeg: REFERENCE_SKY_OBSERVER.longitudeDeg,
      },
      stars,
      edges,
    },
    meta,
    constellationLabels: labels,
    observedAt: date,
    live,
  };
}

export function buildMockFullSky(): PlanetariumSky {
  return buildFullCatalogSky(new Date(MOCK_SKY_EPOCH_ISO), false);
}

export function buildLiveFullSky(now: Date = new Date()): PlanetariumSky {
  return buildFullCatalogSky(now, true);
}

/**
 * Map spherical sky coordinates (altitude -90..+90 deg, azimuth 0..360 deg from N through E)
 * onto a full 3D celestial sphere centered at (0, 0, 0).
 */
export function starToSpherePosition(
  star: Pick<Loop3StarNode, "azimuthDeg" | "altitudeDeg" | "depth">,
  sphereRadius: number
): THREE.Vector3 {
  const az = THREE.MathUtils.degToRad(star.azimuthDeg);
  const alt = THREE.MathUtils.degToRad(Math.max(-89.8, Math.min(89.8, star.altitudeDeg)));
  const depthScale = 0.88 + Math.max(0.2, Math.min(1.0, star.depth)) * 0.12;
  const r = sphereRadius * depthScale;
  const horiz = Math.cos(alt) * r;
  return new THREE.Vector3(Math.sin(az) * horiz, Math.sin(alt) * r, -Math.cos(az) * horiz);
}

/**
 * Client-side pure J2000 -> JNow (IAU 1976 precession) + solar separation + Alt/Az
 * matching the frozen deck-6 stellar cartography spec (used in mock / offline fallback).
 */
export function precessJ2000ToJNow(
  raHoursJ2000: number,
  decDegJ2000: number,
  date: Date
): { raHours: number; decDeg: number; epochYear: number } {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const T = (jd - 2451545.0) / 36525.0;
  const epochYear = +(2000 + T * 100).toFixed(2);
  const arcsecToRad = Math.PI / (180 * 3600);
  const zeta = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T * T * T) * arcsecToRad;
  const z = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T * T * T) * arcsecToRad;
  const theta = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T * T * T) * arcsecToRad;

  const ra0 = THREE.MathUtils.degToRad(raHoursJ2000 * 15);
  const dec0 = THREE.MathUtils.degToRad(decDegJ2000);
  const A = Math.cos(dec0) * Math.sin(ra0 + zeta);
  const B = Math.cos(theta) * Math.cos(dec0) * Math.cos(ra0 + zeta) - Math.sin(theta) * Math.sin(dec0);
  const C = Math.sin(theta) * Math.cos(dec0) * Math.cos(ra0 + zeta) + Math.cos(theta) * Math.sin(dec0);

  let ra = Math.atan2(A, B) + z;
  ra = ((ra % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const dec = Math.asin(Math.max(-1, Math.min(1, C)));
  return {
    raHours: +(THREE.MathUtils.radToDeg(ra) / 15).toFixed(4),
    decDeg: +THREE.MathUtils.radToDeg(dec).toFixed(4),
    epochYear,
  };
}

/** Low-precision solar equatorial coordinates (~0.01 deg) for Sun-separation safety check. */
export function computeSolarEquatorial(date: Date): { raHours: number; decDeg: number } {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const n = jd - 2451545.0;
  const L = (((280.460 + 0.9856474 * n) % 360) + 360) % 360;
  const g = THREE.MathUtils.degToRad((((357.528 + 0.9856003 * n) % 360) + 360) % 360);
  const lambda = THREE.MathUtils.degToRad(L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g));
  const eps = THREE.MathUtils.degToRad(23.439 - 0.0000004 * n);
  let ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda));
  ra = ((ra % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const dec = Math.asin(Math.max(-1, Math.min(1, Math.sin(eps) * Math.sin(lambda))));
  return {
    raHours: THREE.MathUtils.radToDeg(ra) / 15,
    decDeg: THREE.MathUtils.radToDeg(dec),
  };
}

/** Great-circle angular separation in degrees (0..180) between two equatorial positions. */
export function angularSeparationDeg(
  ra1Hours: number,
  dec1Deg: number,
  ra2Hours: number,
  dec2Deg: number
): number {
  const r1 = THREE.MathUtils.degToRad(ra1Hours * 15);
  const d1 = THREE.MathUtils.degToRad(dec1Deg);
  const r2 = THREE.MathUtils.degToRad(ra2Hours * 15);
  const d2 = THREE.MathUtils.degToRad(dec2Deg);
  const cosSep = Math.sin(d1) * Math.sin(d2) + Math.cos(d1) * Math.cos(d2) * Math.cos(r1 - r2);
  return +THREE.MathUtils.radToDeg(Math.acos(Math.max(-1, Math.min(1, cosSep)))).toFixed(2);
}
