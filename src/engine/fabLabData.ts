export type FabLabZoneKind = "room" | "shelving-bay";

export interface FabLabBinItem {
  code: string;
  positionCode: string;
  title: string;
  rack: string;
  shelf: string;
  size: string;
  color: "blue" | "red" | "amber" | "slate";
  items: string[];
  safetyNote?: string;
}

export interface FabLabZoneSpec {
  id: string;
  name: string;
  shortName: string;
  kind: FabLabZoneKind;
  dimensions: string;
  summary: string;
  accentHex: string;
  /** World-space focus yaw (radians) when user clicks this zone */
  focusYaw: number;
  specs: { label: string; value: string }[];
  shelves?: { name: string; dims: string; count: number }[];
  bins?: FabLabBinItem[];
}

export const FAB_LAB_ZONES: readonly FabLabZoneSpec[] = [
  {
    id: "leftbay",
    name: "Fab Lab Main Floor",
    shortName: "Main Shop Floor",
    kind: "room",
    dimensions: "17'0\" × 13'0\" · 7'7\" ceiling",
    summary: "Primary open shop floor along the west wall with worktable zone and overhead duct clearance.",
    accentHex: "#22d3ee",
    focusYaw: -0.32,
    specs: [
      { label: "Clear Footprint", value: "17'0\" N–S × 13'0\" E–W" },
      { label: "Overhead Duct", value: "6'10\" clear along partition side" },
      { label: "Power", value: "Dedicated feed routed from utility room" },
      { label: "Natural Light", value: "West wall window (south corner)" },
    ],
    shelves: [
      { name: "Main Worktable & Assembly Bench", dims: "72\"W × 30\"D × 36\"H", count: 1 },
      { name: "SE Corner Storage Rack (Rack 1)", dims: "36\"W × 20\"D × 75\"H", count: 2 },
    ],
  },
  {
    id: "rack-1",
    name: "Rack 1 · SE Storage Bay",
    shortName: "Rack 1 (Bins 001–008)",
    kind: "shelving-bay",
    dimensions: "36\"W × 20\"D × 75\"H · 4 Tiers",
    summary: "Primary QR-labeled Uline bin rack in the southeast corner of the main shop floor.",
    accentHex: "#fbbf24",
    focusYaw: -0.18,
    specs: [
      { label: "Rack Type", value: "Heavy-duty 4-shelf modular rack" },
      { label: "Active Bins", value: "8 QR-tagged bins (BIN-001 to BIN-008)" },
      { label: "Bin Format", value: "Uline 13\" × 18\" × 11\"" },
      { label: "Zone", value: "Fab Lab Main Floor · SE Corner" },
    ],
    shelves: [
      { name: "Shelf 1 (Bottom)", dims: "R1-S1-01 · R1-S1-02", count: 2 },
      { name: "Shelf 2", dims: "R1-S2-01 · R1-S2-02", count: 2 },
      { name: "Shelf 3", dims: "R1-S3-01 · R1-S3-02", count: 2 },
      { name: "Shelf 4 (Top)", dims: "R1-S4-01 · R1-S4-02", count: 2 },
    ],
    bins: [
      {
        code: "BIN-001",
        positionCode: "R1-S1-01",
        title: "Home Repair Misc",
        rack: "Rack 1",
        shelf: "Shelf 1",
        size: "Uline 13×18×11",
        color: "blue",
        items: [
          "Straight stop valves (2, boxed)",
          "Wax-free toilet seal w/ bolts",
          "Piano hinges 1-1/16 × 12 in (2)",
          "3 in line levels (2 packs)",
          "LED bulbs (3 A19 + 1 globe)",
          "Trim strips, weatherstrip & small hardware",
        ],
      },
      {
        code: "BIN-002",
        positionCode: "R1-S1-02",
        title: "Yard & Sprinklers",
        rack: "Rack 1",
        shelf: "Shelf 1",
        size: "Uline 13×18×11",
        color: "red",
        items: [
          "Grass seed + fertilizer & hand spreader",
          "50 ft garden soaker hose + short hose",
          "Brass hose Y-splitter & nozzle",
          "Rotor & pop-up sprinkler heads",
          "Hose-end weed & feed concentrate",
        ],
        safetyNote: "Herbicide inside: keep cap tight and stored away from pet supplies.",
      },
      {
        code: "BIN-003",
        positionCode: "R1-S2-01",
        title: "Wood / Deck Screws & Nails",
        rack: "Rack 1",
        shelf: "Shelf 2",
        size: "Uline 13×18×11",
        color: "blue",
        items: [
          "Deck screws #10 × 3-1/2 in & #10 × 3 in",
          "Deck screws #8 × 1-5/8 in (2 tubs)",
          "Mixed deck screw assortment tub",
          "Framing-nailer nails 2-1/4 in",
          "Black screws + plastic wall anchors",
        ],
      },
      {
        code: "BIN-004",
        positionCode: "R1-S2-02",
        title: "Bags & Wrap",
        rack: "Rack 1",
        shelf: "Shelf 2",
        size: "Uline 13×18×11",
        color: "red",
        items: [
          "Clear zip-top parts bags (mixed sizes)",
          "Clear plastic bag rolls (2)",
          "Heavy dark utility bags",
          "Hand stretch-wrap roll",
        ],
      },
      {
        code: "BIN-005",
        positionCode: "R1-S3-01",
        title: "Tape & Floor Marking",
        rack: "Rack 1",
        shelf: "Shelf 3",
        size: "Uline 13×18×11",
        color: "blue",
        items: [
          "Yellow & black/white floor-marking tape",
          "Gorilla Tape (2) & nano tape",
          "Foil / metal tape & electrical / gaffer tape",
          "Double-sided tape & tape dispensers",
        ],
      },
      {
        code: "BIN-006",
        positionCode: "R1-S3-02",
        title: "Pet Supplies",
        rack: "Rack 1",
        shelf: "Shelf 3",
        size: "Uline 13×18×11",
        color: "blue",
        items: [
          "Stainless bowls (2)",
          "Harnesses, collars & training leads",
          "Grooming clippers & scissors",
          "First-aid sprays & training dummy",
        ],
        safetyNote: "Keep separated from herbicide and solvent bins.",
      },
      {
        code: "BIN-007",
        positionCode: "R1-S4-01",
        title: "Work Gloves (~20 pairs)",
        rack: "Rack 1",
        shelf: "Shelf 4",
        size: "Uline 13×18×11",
        color: "blue",
        items: [
          "Impact / mechanic gloves",
          "Cut-resistant coated gloves",
          "Leather work gloves",
          "Nitrile / latex-dipped & chemical gloves",
        ],
      },
      {
        code: "BIN-008",
        positionCode: "R1-S4-02",
        title: "Household Cleaners",
        rack: "Rack 1",
        shelf: "Shelf 4",
        size: "Uline 13×18×11",
        color: "red",
        items: [
          "Heavy-duty degreaser & multi-surface sprays",
          "Calcium / lime / rust remover (acid)",
          "91% isopropyl alcohol & adhesive remover",
          "Disinfectant & dusting aerosols",
        ],
        safetyNote: "Flammables & acid: move solvents to flammables cabinet; never mix acid with bleach.",
      },
    ],
  },
  {
    id: "storage-wall",
    name: "Under-Duct Storage Wall",
    shortName: "Under-Duct Racks",
    kind: "shelving-bay",
    dimensions: "90\" Usable Run · 6'10\" Clear",
    summary: "Dedicated 90-inch storage run along the central partition beneath the overhead HVAC duct.",
    accentHex: "#34d399",
    focusYaw: -0.05,
    specs: [
      { label: "Usable Span", value: "90\" south-to-north along partition" },
      { label: "Headroom", value: "82\" clear under duct band" },
      { label: "Metal Racks", value: "2 × 52\"W × 18\"D × 72\"H" },
      { label: "Plastic Racks", value: "Modular 36\"W × 20\"D × 75\"H bays" },
    ],
    shelves: [
      { name: "Metal Rack A (Heavy Bulk)", dims: "52\"W × 18\"D × 72\"H", count: 1 },
      { name: "Metal Rack B (Shop Stock)", dims: "52\"W × 18\"D × 72\"H", count: 1 },
    ],
    bins: [
      {
        code: "TBD-01",
        positionCode: "UW-S1-01",
        title: "Paints & Solvents (Low Shelf)",
        rack: "Under-Duct A",
        shelf: "Bottom Shelf",
        size: "Bulk Tote",
        color: "red",
        items: [
          "Interior / project paint cans",
          "Industrial cleaners & paint thinner",
          "Automotive spray cleaners & lubricants",
        ],
        safetyNote: "Flammable solvents & aerosols: tight lids, bottom shelf, below 120°F, away from heat.",
      },
      {
        code: "TBD-02",
        positionCode: "UW-S2-01",
        title: "Household Overflow Storage",
        rack: "Under-Duct B",
        shelf: "Mid Shelf",
        size: "Bulk Tote",
        color: "slate",
        items: [
          "Overflow cookware & kitchen supplies",
          "Seasonal coats & jackets",
          "Spare footwear storage",
        ],
      },
    ],
  },
  {
    id: "front",
    name: "Electronics Workbench Bay",
    shortName: "Electronics Bay",
    kind: "room",
    dimensions: "13'6\" × 13'2\" · 7'7\" ceiling",
    summary: "North-east enclosed room slated for the clean electronics workbench, soldering, and test instruments.",
    accentHex: "#38bdf8",
    focusYaw: 0.42,
    specs: [
      { label: "Clear Footprint", value: "13'6\" N–S × 13'2\" E–W" },
      { label: "Wall Outlets", value: "3 wall outlets (south, west, east)" },
      { label: "Role", value: "Clean electronics bench & parts drawers" },
      { label: "Access", value: "Partition doorway north of stairwell" },
    ],
    shelves: [
      { name: "ESD Electronics Workbench", dims: "72\"W × 30\"D × 36\"H", count: 1 },
      { name: "Component Organizer Rack", dims: "36\"W × 18\"D × 72\"H", count: 1 },
    ],
    bins: [
      {
        code: "ELEC-01",
        positionCode: "EB-S1-01",
        title: "Microcontrollers & Sensors",
        rack: "Bench Rack",
        shelf: "Shelf 1",
        size: "Parts Case",
        color: "blue",
        items: [
          "Dev boards, jumper leads & breadboards",
          "Environmental & optical sensor modules",
          "USB-C power cables & logic probes",
        ],
      },
      {
        code: "ELEC-02",
        positionCode: "EB-S2-01",
        title: "Soldering & Test Gear",
        rack: "Bench Rack",
        shelf: "Shelf 2",
        size: "Parts Case",
        color: "amber",
        items: [
          "Temperature-controlled iron & flux",
          "Digital multimeter & bench PSU leads",
          "Heat-shrink tubing & crimp ferrules",
        ],
      },
    ],
  },
  {
    id: "rightbay",
    name: "Laundry & Electrical Panel Bay",
    shortName: "Laundry & Panel",
    kind: "room",
    dimensions: "9'8\" × 13'0\" clear",
    summary: "North-west utility bay containing the wet wall, main electrical panel, laundry appliances, and air compressor.",
    accentHex: "#f59e0b",
    focusYaw: -0.58,
    specs: [
      { label: "Clear Width", value: "9'8\" clear north of 16\" wet wall" },
      { label: "Panel Keep-Clear", value: "36\"D × 30\"W × 78\"H — NEVER BLOCK" },
      { label: "Circuit", value: "Breaker 18 · 20 A (wet wall / washer)" },
      { label: "Fixtures", value: "Washer, dryer, sewer stub, air compressor" },
    ],
  },
  {
    id: "furnace",
    name: "Utility & Mechanical Room",
    shortName: "Mechanical Room",
    kind: "room",
    dimensions: "11'5\" × 13'4\"",
    summary: "South-east mechanical room housing the furnace, water heater, and mandatory 30-inch service clearances.",
    accentHex: "#fb923c",
    focusYaw: 0.35,
    specs: [
      { label: "Footprint", value: "11'5\" N–S × 13'4\" E–W" },
      { label: "Service Clearance", value: "30\" clear in front of furnace & water heater" },
      { label: "Circuit", value: "Breaker 2 · 20 A (shop LED lighting)" },
      { label: "Window", value: "East exterior wall" },
    ],
  },
  {
    id: "closetB",
    name: "Basement Storage Closet",
    shortName: "Storage Closet",
    kind: "room",
    dimensions: "7'8\" × 4'2\"",
    summary: "Enclosed closet projecting west into the laundry bay with west-facing access door.",
    accentHex: "#a78bfa",
    focusYaw: -0.25,
    specs: [
      { label: "Footprint", value: "92\" N–S × 50\" E–W" },
      { label: "Power", value: "No outlets inside" },
      { label: "Door", value: "West wall facing open walkway" },
    ],
  },
  {
    id: "stairsBroom",
    name: "Stairwell & Under-Stair Bay",
    shortName: "Stairwell",
    kind: "room",
    dimensions: "3'1\" wide · 9'7\" run (14 steps)",
    summary: "Central stair run rising east to the main-floor entry landing with enclosed storage beneath.",
    accentHex: "#94a3b8",
    focusYaw: 0.12,
    specs: [
      { label: "Run & Width", value: "14 steps · 3'1\" wide × 9'7\" run" },
      { label: "Connects To", value: "Main-floor entry landing & Upper Workshop level" },
      { label: "Under-Stair", value: "Enclosed bulk storage nook" },
    ],
  },
];

export function getFabLabZone(id: string | null): FabLabZoneSpec | null {
  if (!id) return null;
  return FAB_LAB_ZONES.find((z) => z.id === id) ?? null;
}
