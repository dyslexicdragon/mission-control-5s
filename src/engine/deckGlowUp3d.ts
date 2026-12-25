import * as THREE from "three";
import type { UsageGraph3DResponse } from "@/contracts/loop3";
import type { BaselineDailyTask, FleetTelemetryResponse } from "@/engineering/useFleetTelemetry";
import type { FleetHoloKey } from "@/engineering/fleetHoloBus";
import {
  buildCeilingEmitterVolumetric,
  buildCentralHoloPedestal,
  buildEmitterApertureRing,
  buildVolumetricBeamCone,
  type VolumetricEmitterHandle,
} from "./holoEmitter3d";

export interface AnimatedDiegeticHandle {
  group: THREE.Group;
  update: (dt: number, elapsed: number, reducedMotion: boolean) => void;
  setFocused?: (label: string | null) => void;
  dispose: () => void;
}

export interface EngineRoomVatsRuntime {
  group: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    usageGraph: UsageGraph3DResponse | null,
    fleetTelemetry: FleetTelemetryResponse | null,
    load: number,
    reducedMotion: boolean
  ) => void;
  pickHoloEmitter: (raycaster: THREE.Raycaster) => FleetHoloKey | null;
  getEmitterWorldPositions: () => Record<FleetHoloKey, THREE.Vector3>;
  dispose: () => void;
}

function makeCanvasPanel(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function drawLcarsFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  accent: string,
  secondary: string,
  title: string,
  subtitle: string
): void {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#0b111c");
  bg.addColorStop(1, "#070b12");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "rgba(255,255,255,0.025)";
  for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 2);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  ctx.fillStyle = accent;
  ctx.fillRect(16, 16, 14, 46);
  ctx.fillStyle = "rgba(245, 158, 11, 0.14)";
  ctx.fillRect(36, 16, w - 52, 46);

  ctx.fillStyle = "#f8fafc";
  ctx.font = "800 22px system-ui, -apple-system, sans-serif";
  ctx.fillText(title, 48, 44);

  ctx.fillStyle = secondary;
  ctx.font = "700 13px monospace";
  ctx.fillText(subtitle, 48, 60);
}

/* ============================================================================
 * DECK 2 — READY ROOM (Star Trek Observation Lounge / All-Hands Conference)
 * ============================================================================ */
export function buildReadyRoomGlowUp(): AnimatedDiegeticHandle {
  const group = new THREE.Group();
  group.name = "ready-room-observation-lounge";

  const gunmetal = new THREE.MeshStandardMaterial({
    color: 0x2c333f,
    metalness: 0.72,
    roughness: 0.34,
  });
  const warmWalnut = new THREE.MeshStandardMaterial({
    color: 0x4b2f21,
    metalness: 0.18,
    roughness: 0.28,
  });
  const brushedCopper = new THREE.MeshStandardMaterial({
    color: 0xb8763e,
    metalness: 0.82,
    roughness: 0.26,
  });
  const creamGlow = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 0.72,
    metalness: 0.2,
    roughness: 0.3,
  });
  const chairLeather = new THREE.MeshStandardMaterial({
    color: 0x3b2d27,
    metalness: 0.15,
    roughness: 0.62,
  });

  const centerZ = -0.8;

  // Sleek central holographic emitter pedestal in the open center of the Ready Room
  const centralPad = buildCentralHoloPedestal({
    accentHex: 0xf59e0b,
    secondaryHex: 0xfde68a,
    accentCss: "#f59e0b",
    position: [0, 0, centerZ],
    scale: 1.0,
    idleBeam: true,
  });
  group.add(centralPad.group);

  // Warm walnut & copper curved briefing ring framing the open central emitter pad
  const ringRadius = 2.05;
  const ringArcs: [number, number][] = [
    [-Math.PI * 0.76, -Math.PI * 0.24],
    [Math.PI * 0.24, Math.PI * 0.76],
  ];
  for (const [startA, endA] of ringArcs) {
    const span = endA - startA;
    const deskArc = new THREE.Mesh(
      new THREE.TorusGeometry(ringRadius, 0.24, 10, 28, span),
      warmWalnut
    );
    deskArc.rotation.x = Math.PI / 2;
    deskArc.rotation.z = startA;
    deskArc.scale.set(1, 1, 0.22);
    deskArc.position.set(0, 0.78, centerZ);
    group.add(deskArc);

    const trimArc = new THREE.Mesh(
      new THREE.TorusGeometry(ringRadius + 0.24, 0.024, 8, 28, span),
      brushedCopper
    );
    trimArc.rotation.x = Math.PI / 2;
    trimArc.rotation.z = startA;
    trimArc.position.set(0, 0.78, centerZ);
    group.add(trimArc);

    for (const frac of [0.22, 0.78]) {
      const a = startA + span * frac;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.74, 12), gunmetal);
      leg.position.set(Math.cos(a) * ringRadius, 0.37, centerZ + Math.sin(a) * ringRadius);
      group.add(leg);
    }
  }

  // Executive lounge chairs arranged cleanly around the outer perimeter (center sightline wide open)
  const buildChair = (x: number, z: number, rotY: number) => {
    const c = new THREE.Group();
    c.position.set(x, 0, z);
    c.rotation.y = rotY;

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.22, 0.08, 16), gunmetal);
    base.position.y = 0.04;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.42, 12), brushedCopper);
    stem.position.y = 0.26;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.44), chairLeather);
    seat.position.y = 0.49;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.54, 0.08), chairLeather);
    back.position.set(0, 0.78, -0.2);
    back.rotation.x = -0.09;
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.04, 0.09), brushedCopper);
    crest.position.set(0, 1.06, -0.23);
    c.add(base, stem, seat, back, crest);
    group.add(c);
  };

  for (const angle of [-Math.PI * 0.68, -Math.PI * 0.32, Math.PI * 0.32, Math.PI * 0.68]) {
    const r = 2.68;
    const cx = Math.cos(angle) * r;
    const cz = centerZ + Math.sin(angle) * r;
    buildChair(cx, cz, Math.atan2(-cx, centerZ - cz));
  }

  // Warm overhead observation lounge light halo
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.048, 12, 56), creamGlow);
  halo.rotation.x = Math.PI / 2;
  halo.position.set(0, 4.42, centerZ);
  group.add(halo);

  const loungeLight = new THREE.PointLight(0xffdfba, 1.75, 14);
  loungeLight.position.set(0, 3.85, centerZ);
  group.add(loungeLight);

  return {
    group,
    setFocused: (label) => centralPad.setFocused(label),
    update: (dt, elapsed, reducedMotion) => {
      centralPad.update(dt, elapsed, reducedMotion);
    },
    dispose: () => {
      centralPad.dispose();
    },
  };
}

/* ============================================================================
 * DECK 3 — ENGINE ROOM (Twin Sight-Glass Tanks + Wall Consoles + Ceiling Holo Arc)
 * ============================================================================ */
function makeSightGlassStencilTexture(
  kind: "plan-drain" | "bonus-fill"
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const padTop = 76;
    const padBot = 76;
    const span = canvas.height - padTop - padBot;
    const spineX = 148;

    // Vertical sight-glass reference hairline
    ctx.strokeStyle = kind === "plan-drain" ? "rgba(251, 191, 36, 0.72)" : "rgba(52, 211, 153, 0.78)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(spineX, padTop);
    ctx.lineTo(spineX, canvas.height - padBot);
    ctx.stroke();

    const drawStenciledTick = (
      fracFromBottom: number,
      tickLen: number,
      thick: number,
      label?: string
    ) => {
      const y = canvas.height - padBot - fracFromBottom * span;
      // Subtle dark backing for high contrast over glowing fluid
      ctx.strokeStyle = "rgba(2, 6, 23, 0.85)";
      ctx.lineWidth = thick + 4;
      ctx.beginPath();
      ctx.moveTo(spineX - tickLen * 0.45, y);
      ctx.lineTo(spineX + tickLen, y);
      ctx.stroke();

      ctx.strokeStyle = kind === "plan-drain" ? "#fef3c7" : "#d1fae5";
      ctx.lineWidth = thick;
      ctx.beginPath();
      ctx.moveTo(spineX - tickLen * 0.45, y);
      ctx.lineTo(spineX + tickLen, y);
      ctx.stroke();

      if (label) {
        ctx.font = "900 46px monospace";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.lineWidth = 10;
        ctx.strokeStyle = "rgba(2, 6, 23, 0.92)";
        ctx.strokeText(label, spineX + tickLen + 16, y);
        ctx.fillStyle = kind === "plan-drain" ? "#fde68a" : "#6ee7b7";
        ctx.fillText(label, spineX + tickLen + 16, y);
      }
    };

    if (kind === "plan-drain") {
      // Main Plan Usage Tank: drains DOWN from 100% (top) -> 50% (mid) -> 0% (bottom)
      for (let pct = 0; pct <= 100; pct += 10) {
        const frac = pct / 100;
        if (pct === 0 || pct === 50 || pct === 100) {
          drawStenciledTick(frac, 66, 7, `${pct}%`);
        } else if (pct === 25 || pct === 75) {
          drawStenciledTick(frac, 46, 5);
        } else {
          drawStenciledTick(frac, 30, 3.5);
        }
      }
      // Extra 25% & 75% medium ticks
      drawStenciledTick(0.25, 48, 5);
      drawStenciledTick(0.75, 48, 5);
    } else {
      // Bonus Fuel Tank: fills UP from 0 (bottom) -> +5M -> +10M -> +15M -> +20M (top), NO % sign
      for (let m = 0; m <= 20; m += 1) {
        const frac = m / 20;
        if (m % 5 === 0) {
          const label = m === 0 ? "0" : `+${m}M`;
          drawStenciledTick(frac, 64, 7, label);
        } else {
          drawStenciledTick(frac, 28, 3.5);
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function drawCeilingHoloGraph(
  canvas: HTMLCanvasElement,
  key: FleetHoloKey,
  telemetry: FleetTelemetryResponse | null
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const accent =
    key === "plan-usage" ? "#fbbf24" : key === "bonus-fuel" ? "#34d399" : "#22d3ee";
  const borderCol =
    key === "plan-usage"
      ? "rgba(251, 191, 36, 0.85)"
      : key === "bonus-fuel"
        ? "rgba(52, 211, 153, 0.85)"
        : "rgba(34, 211, 238, 0.85)";

  // Smoked translucent holographic glass backing + scanlines
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "rgba(6, 14, 28, 0.88)");
  bg.addColorStop(1, "rgba(4, 10, 20, 0.82)");
  ctx.fillStyle = bg;
  ctx.fillRect(6, 6, w - 12, h - 12);

  ctx.fillStyle = "rgba(255,255,255,0.03)";
  for (let y = 10; y < h - 10; y += 8) ctx.fillRect(8, y, w - 16, 2);

  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  // Corner reticle brackets
  ctx.fillStyle = accent;
  const bLen = 28;
  ctx.fillRect(6, 6, bLen, 8);
  ctx.fillRect(6, 6, 8, bLen);
  ctx.fillRect(w - 6 - bLen, 6, bLen, 8);
  ctx.fillRect(w - 14, 6, 8, bLen);
  ctx.fillRect(6, h - 14, bLen, 8);
  ctx.fillRect(6, h - 6 - bLen, 8, bLen);
  ctx.fillRect(w - 6 - bLen, h - 14, bLen, 8);
  ctx.fillRect(w - 14, h - 6 - bLen, 8, bLen);

  // Data extraction with verified fallback
  const fallbackBaseline: BaselineDailyTask[] = [
    { date: "2026-12-15", created: 1, completed: 1, source: "verified-baseline" },
    { date: "2026-12-16", created: 2, completed: 2, source: "verified-baseline" },
    { date: "2026-12-17", created: 4, completed: 3, source: "verified-baseline" },
    { date: "2026-12-18", created: 5, completed: 5, source: "verified-baseline" },
    { date: "2026-12-19", created: 9, completed: 9, source: "verified-baseline" },
    { date: "2026-12-20", created: 6, completed: 5, source: "verified-baseline" },
    { date: "2026-12-21", created: 22, completed: 22, source: "verified-baseline" },
    { date: "2026-12-22", created: 40, completed: 37, source: "verified-baseline" },
    { date: "2026-12-23", created: 24, completed: 21, source: "verified-baseline" },
    { date: "2026-12-24", created: 68, completed: 70, source: "verified-baseline" },
  ];
  const baseline =
    telemetry?.tasks.baselineDaily && telemetry.tasks.baselineDaily.length > 0
      ? telemetry.tasks.baselineDaily
      : fallbackBaseline;

  const usageMap = new Map<string, number>();
  const usageRows = telemetry?.planUsage.daily ?? [
    { date: "2026-12-15", sharePct: 3 },
    { date: "2026-12-16", sharePct: 6 },
    { date: "2026-12-17", sharePct: 12 },
    { date: "2026-12-18", sharePct: 6 },
    { date: "2026-12-19", sharePct: 8 },
    { date: "2026-12-20", sharePct: 8 },
    { date: "2026-12-21", sharePct: 13 },
    { date: "2026-12-22", sharePct: 16 },
    { date: "2026-12-23", sharePct: 3 },
    { date: "2026-12-24", sharePct: 9 },
    { date: "2026-12-25", sharePct: 3 },
  ];
  for (const u of usageRows) {
    const k = u.date === "2026-12-25" ? "2026-12-24" : u.date;
    usageMap.set(k, (usageMap.get(k) ?? 0) + u.sharePct);
  }

  // Header strip (crisp title + headline figure ONLY — zero prose!)
  ctx.fillStyle = accent;
  ctx.font = "900 28px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const title =
    key === "tasks-output"
      ? "TASKS OUTPUT"
      : key === "plan-usage"
        ? "PLAN USAGE (GIVEN)"
        : "BONUS FUEL";
  ctx.fillText(title, 28, 48);

  const headline =
    key === "tasks-output"
      ? `${telemetry?.tasks.summary.completed ?? 175} / ${telemetry?.tasks.summary.created ?? 181}`
      : key === "plan-usage"
        ? `${(telemetry?.planUsage.weekly.weeklyLimitUsedPct ?? 16.8).toFixed(1)}% · ${(telemetry?.planUsage.throughputEfficiency.multiplier ?? 5.2).toFixed(1)}×`
        : `+${((telemetry?.localSetupEarned.totalLoggedTokenEq ?? 16919685) / 1_000_000).toFixed(2)}M`;
  ctx.textAlign = "right";
  ctx.fillStyle = "#f8fafc";
  ctx.font = "900 32px monospace";
  ctx.fillText(headline, w - 28, 50);

  ctx.strokeStyle = "rgba(148, 163, 184, 0.28)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(24, 64);
  ctx.lineTo(w - 24, 64);
  ctx.stroke();

  if (key === "tasks-output") {
    // Simple Paired BAR GRAPH: Created (amber) vs Completed (cyan)
    const padL = 56;
    const padR = 26;
    const padT = 84;
    const padB = 56;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxV = Math.max(70, ...baseline.map((d) => Math.max(d.created, d.completed)));

    for (const frac of [0, 0.5, 1]) {
      const y = padT + plotH * (1 - frac);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.fillStyle = "#94a3b8";
      ctx.font = "700 18px monospace";
      ctx.textAlign = "right";
      ctx.fillText(String(Math.round(maxV * frac)), padL - 10, y + 6);
    }

    const slot = plotW / baseline.length;
    baseline.forEach((row, i) => {
      const x0 = padL + i * slot;
      const bw = Math.max(8, slot * 0.34);
      const hNew = (row.created / maxV) * plotH;
      const hDone = (row.completed / maxV) * plotH;
      ctx.fillStyle = "#f59e0b";
      ctx.fillRect(x0 + slot * 0.14, padT + plotH - hNew, bw, Math.max(3, hNew));
      ctx.fillStyle = "#22d3ee";
      ctx.fillRect(x0 + slot * 0.14 + bw + 3, padT + plotH - hDone, bw, Math.max(3, hDone));
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "700 18px monospace";
      ctx.textAlign = "center";
      ctx.fillText(row.date.slice(8), x0 + slot / 2, h - 22);
    });
  } else if (key === "plan-usage") {
    // Simple LINE GRAPH: Daily Usage Share % (gold) vs Daily Tasks Done (cyan)
    const padL = 62;
    const padR = 56;
    const padT = 84;
    const padB = 56;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxTasks = Math.max(70, ...baseline.map((d) => d.completed));
    const maxUsage = 18;

    for (const frac of [0, 0.5, 1]) {
      const y = padT + plotH * (1 - frac);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.fillStyle = "#fbbf24";
      ctx.font = "700 18px monospace";
      ctx.textAlign = "right";
      ctx.fillText(`${Math.round(maxUsage * frac)}%`, padL - 8, y + 6);
      ctx.fillStyle = "#38bdf8";
      ctx.textAlign = "left";
      ctx.fillText(String(Math.round(maxTasks * frac)), w - padR + 8, y + 6);
    }

    const slot = plotW / baseline.length;
    // Tasks Done line (cyan)
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 5;
    ctx.beginPath();
    baseline.forEach((row, i) => {
      const cx = padL + i * slot + slot / 2;
      const cy = padT + plotH - (row.completed / maxTasks) * plotH;
      if (i === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    });
    ctx.stroke();

    // Usage % line (gold)
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    baseline.forEach((row, i) => {
      const u = usageMap.get(row.date) ?? 0;
      const cx = padL + i * slot + slot / 2;
      const cy = padT + plotH - (u / maxUsage) * plotH;
      if (i === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    });
    ctx.stroke();

    baseline.forEach((row, i) => {
      const cx = padL + i * slot + slot / 2;
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "700 18px monospace";
      ctx.textAlign = "center";
      ctx.fillText(row.date.slice(8), cx, h - 22);
    });
  } else {
    // Simple BAR GRAPH: Bonus Fuel by local source (NO % conversion)
    const breakdown = telemetry?.localSetupEarned.loggedBreakdown ?? [
      { id: "market-watch-trim", label: "Market / Social", window: "", tokenEq: 13_300_000 },
      { id: "weekly-scan-routine", label: "Weekly Scan", window: "", tokenEq: 1_900_000 },
      { id: "hardware-parts-watch", label: "Parts Watch", window: "", tokenEq: 1_720_000 },
    ];
    const maxB = Math.max(1, ...breakdown.map((b) => b.tokenEq));
    const cols = ["#10b981", "#2dd4bf", "#38bdf8"];

    breakdown.forEach((b, idx) => {
      const y = 96 + idx * 84;
      const name = b.label.toLowerCase().includes("market")
        ? "Market / Social"
        : b.label.toLowerCase().includes("wed")
          ? "Wed Scan"
          : b.label.toLowerCase().includes("pico")
            ? "Pico"
            : b.label.slice(0, 12);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "800 24px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(name, 28, y + 26);

      const barX = 205;
      const barMaxW = 365;
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.fillRect(barX, y, barMaxW, 38);
      ctx.fillStyle = cols[idx % cols.length];
      ctx.fillRect(barX, y, Math.max(14, (b.tokenEq / maxB) * barMaxW), 38);

      ctx.fillStyle = "#6ee7b7";
      ctx.font = "900 24px monospace";
      ctx.textAlign = "right";
      ctx.fillText(`+${(b.tokenEq / 1_000_000).toFixed(2)}M`, w - 26, y + 28);
    });
  }
}

export function buildEngineRoomVats(
  initialUsage: UsageGraph3DResponse | null,
  initialTelemetry: FleetTelemetryResponse | null = null
): EngineRoomVatsRuntime {
  const group = new THREE.Group();
  group.name = "engine-room-containment-vats";
  const textures: THREE.Texture[] = [];

  const gunmetal = new THREE.MeshStandardMaterial({
    color: 0x262c36,
    metalness: 0.78,
    roughness: 0.3,
  });
  const copper = new THREE.MeshStandardMaterial({
    color: 0xb86f35,
    metalness: 0.84,
    roughness: 0.24,
  });
  const emeraldTrim = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    metalness: 0.72,
    roughness: 0.26,
    emissive: 0x059669,
    emissiveIntensity: 0.32,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbbeeff,
    transparent: true,
    opacity: 0.2,
    roughness: 0.08,
    metalness: 0.1,
    transmission: 0.35,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const vatRadius = 0.68;
  const vatHeight = 2.86;
  const vatBaseY = 0.4;
  const PARTICLE_COUNT = 260;

  // Shared helper to build a tall cylindrical sight-glass containment tank (ZERO bottom plaques!)
  const buildSightGlassTank = (
    name: string,
    x: number,
    z: number,
    stencilRotY: number,
    kind: "plan-drain" | "bonus-fill",
    trimMat: THREE.Material
  ) => {
    const tg = new THREE.Group();
    tg.name = name;
    tg.position.set(x, 0, z);
    group.add(tg);

    const basePed = new THREE.Mesh(
      new THREE.CylinderGeometry(vatRadius + 0.14, vatRadius + 0.24, vatBaseY, 32),
      gunmetal
    );
    basePed.position.y = vatBaseY / 2;
    tg.add(basePed);

    const crownCap = new THREE.Mesh(
      new THREE.CylinderGeometry(vatRadius + 0.18, vatRadius + 0.12, 0.3, 32),
      gunmetal
    );
    crownCap.position.y = vatBaseY + vatHeight + 0.15;
    tg.add(crownCap);

    for (const ry of [vatBaseY + 0.04, vatBaseY + vatHeight * 0.5, vatBaseY + vatHeight - 0.04]) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(vatRadius + 0.042, 0.032, 12, 48),
        trimMat
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = ry;
      tg.add(ring);
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const strut = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.028, vatHeight + 0.14, 10),
        trimMat
      );
      strut.position.set(
        Math.cos(a) * (vatRadius + 0.055),
        vatBaseY + vatHeight / 2,
        Math.sin(a) * (vatRadius + 0.055)
      );
      tg.add(strut);
    }

    const glassCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(vatRadius, vatRadius, vatHeight, 36, 1, true),
      glassMat
    );
    glassCyl.position.y = vatBaseY + vatHeight / 2;
    tg.add(glassCyl);

    // Painted-on industrial sight-glass graduation ticks & numbers stenciled directly onto glass wall
    const stencilTex = makeSightGlassStencilTexture(kind);
    textures.push(stencilTex);
    const stencilMat = new THREE.MeshBasicMaterial({
      map: stencilTex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const stencilArc = new THREE.Mesh(
      new THREE.CylinderGeometry(
        vatRadius + 0.014,
        vatRadius + 0.014,
        vatHeight,
        24,
        1,
        true,
        -Math.PI * 0.28,
        Math.PI * 0.56
      ),
      stencilMat
    );
    stencilArc.position.y = vatBaseY + vatHeight / 2;
    stencilArc.rotation.y = stencilRotY;
    tg.add(stencilArc);

    const fluidMat = new THREE.MeshStandardMaterial({
      color: kind === "plan-drain" ? 0x22d3ee : 0x10b981,
      emissive: kind === "plan-drain" ? 0x06b6d4 : 0x059669,
      emissiveIntensity: 0.92,
      transparent: true,
      opacity: 0.44,
      roughness: 0.15,
      metalness: 0.1,
      depthWrite: false,
    });
    const fluidMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(vatRadius - 0.065, vatRadius - 0.065, 1, 32),
      fluidMat
    );
    tg.add(fluidMesh);

    const meniscusMat = new THREE.MeshBasicMaterial({
      color: kind === "plan-drain" ? 0x67e8f9 : 0x6ee7b7,
      transparent: true,
      opacity: 0.94,
    });
    const meniscusRing = new THREE.Mesh(
      new THREE.TorusGeometry(vatRadius - 0.07, 0.022, 10, 48),
      meniscusMat
    );
    meniscusRing.rotation.x = Math.PI / 2;
    tg.add(meniscusRing);

    const pPos = new Float32Array(PARTICLE_COUNT * 3);
    const pCol = new Float32Array(PARTICLE_COUNT * 3);
    const pMeta: { angle: number; radius: number; yNorm: number; speed: number; spin: number }[] = [];
    const colA = new THREE.Color(kind === "plan-drain" ? 0x38bdf8 : 0x34d399);
    const colB = new THREE.Color(kind === "plan-drain" ? 0xfbbf24 : 0x2dd4bf);
    const colC = new THREE.Color(kind === "plan-drain" ? 0x67e8f9 : 0xa7f3d0);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const m = {
        angle: Math.random() * Math.PI * 2,
        radius: (0.12 + Math.random() * 0.78) * (vatRadius - 0.1),
        yNorm: Math.random(),
        speed: 0.12 + Math.random() * 0.28,
        spin: (0.5 + Math.random() * 1.1) * (Math.random() > 0.5 ? 1 : -1),
      };
      pMeta.push(m);
      const c = i % 5 === 0 ? colB : i % 3 === 0 ? colC : colA;
      pCol[i * 3] = c.r;
      pCol[i * 3 + 1] = c.g;
      pCol[i * 3 + 2] = c.b;
    }

    const pGeom = new THREE.BufferGeometry();
    pGeom.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    pGeom.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
    const vatParticles = new THREE.Points(
      pGeom,
      new THREE.PointsMaterial({
        size: 0.088,
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    tg.add(vatParticles);

    const vatLight = new THREE.PointLight(kind === "plan-drain" ? 0x22d3ee : 0x10b981, 1.85, 6.2);
    vatLight.position.set(0, vatBaseY + vatHeight * 0.5, 0);
    tg.add(vatLight);

    return { tg, fluidMesh, fluidMat, meniscusRing, pGeom, pMeta, vatLight };
  };

  // 1A. LEFT TANK — Main Plan Usage Tank (drains DOWN: 100% -> 50% -> 0%, ZERO bottom plaque)
  const planTank = buildSightGlassTank(
    "engineering-main-plan-tank",
    -2.15,
    -1.65,
    0.34,
    "plan-drain",
    copper
  );

  // 1B. RIGHT TANK — Bonus Fuel Tank (fills UP from bottom: 0 -> +5M -> +10M -> +15M -> +20M, ZERO bottom plaque)
  const bonusTank = buildSightGlassTank(
    "engineering-bonus-fuel-tank",
    2.15,
    -1.65,
    -0.34,
    "bonus-fill",
    emeraldTrim
  );

  const computeRemainingPlanFrac = (
    ug: UsageGraph3DResponse | null,
    ft: FleetTelemetryResponse | null
  ): number => {
    const usedFromTelemetry = ft?.planUsage?.weekly?.weeklyLimitUsedPct;
    if (typeof usedFromTelemetry === "number" && Number.isFinite(usedFromTelemetry)) {
      return Math.max(0.05, Math.min(0.98, 1 - usedFromTelemetry / 100));
    }
    if (ug && Number.isFinite(ug.summary?.usedPct) && ug.summary.usedPct > 0) {
      return Math.max(0.05, Math.min(0.98, 1 - ug.summary.usedPct / 100));
    }
    return 0.832;
  };

  const computeBonusFillFrac = (ft: FleetTelemetryResponse | null): number => {
    const tokenEq = ft?.localSetupEarned?.totalLoggedTokenEq ?? 16_919_685;
    // Scale: 0 .. +20M token-eq
    return Math.max(0.05, Math.min(1.0, tokenEq / 20_000_000));
  };

  let currentPlanFrac = computeRemainingPlanFrac(initialUsage, initialTelemetry);
  let currentBonusFrac = computeBonusFillFrac(initialTelemetry);

  // 2. Aft Flanking Mini-Containment Vats (pushed cleanly back along aft wall)
  const miniCoords: [number, number, number][] = [
    [-4.45, -3.75, 0x34d399],
    [4.45, -3.75, 0xf59e0b],
  ];
  const miniCores: THREE.Mesh[] = [];
  for (const [mx, mz, col] of miniCoords) {
    const mg = new THREE.Group();
    mg.position.set(mx, 0, mz);
    const mBase = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.3, 20), gunmetal);
    mBase.position.y = 0.15;
    const mTop = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.36, 0.24, 20), gunmetal);
    mTop.position.y = 2.35;
    const mGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.9, 24, 1, true), glassMat);
    mGlass.position.y = 1.26;
    const mCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.21, 1.48, 20),
      new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.85,
        transparent: true,
        opacity: 0.55,
      })
    );
    mCore.position.y = 1.1;
    miniCores.push(mCore);
    mg.add(mBase, mTop, mGlass, mCore);
    group.add(mg);
  }

  // 3. Side LCARS Consoles pushed outward cleanly against the curved bulkhead walls (ZERO overlap!)
  const buildStandingConsole = (
    x: number,
    z: number,
    rotY: number,
    tex: THREE.CanvasTexture,
    accentHex: number
  ) => {
    const cg = new THREE.Group();
    cg.position.set(x, 0, z);
    cg.rotation.y = rotY;

    const stand = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 0.38), gunmetal);
    stand.position.y = 0.5;
    const screenFrame = new THREE.Mesh(new THREE.BoxGeometry(1.74, 1.14, 0.1), gunmetal);
    screenFrame.position.set(0, 1.58, -0.05);
    screenFrame.rotation.x = -0.12;
    const screenTrim = new THREE.Mesh(
      new THREE.BoxGeometry(1.78, 0.048, 0.12),
      new THREE.MeshStandardMaterial({
        color: accentHex,
        emissive: accentHex,
        emissiveIntensity: 0.8,
      })
    );
    screenTrim.position.set(0, 2.15, -0.12);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.64, 1.04),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    screen.position.set(0, 1.58, 0.008);
    screen.rotation.x = -0.12;

    cg.add(stand, screenFrame, screenTrim, screen);
    group.add(cg);
  };

  const maintTex = makeCanvasPanel(768, 480, (ctx, w, h) => {
    drawLcarsFrame(
      ctx,
      w,
      h,
      "#f59e0b",
      "#34d399",
      "FLEET 5S MAINTENANCE & AUDIT REPORT",
      "BOT HYGIENE · ROUTINES · PROFILES · LIVE PORTS"
    );
    const items = [
      ["LAST FLEET 5S AUDIT", "VERIFIED · CLEAN", "#34d399"],
      ["STANDING RULES / APPROVALS", "GUARDED · 0 DRIFT", "#fbbf24"],
      ["RECURRING FAILURE WATCH", "0 ACTIVE LOOPS", "#38bdf8"],
      ["HARDWARE & LIVE PORTS", "3081 · 3082 · 8308", "#a78bfa"],
      ["CLEANUP & PROFILE HYGIENE", "100% PRIVACY WALL", "#34d399"],
    ];
    items.forEach(([k, v, col], idx) => {
      const y = 112 + idx * 66;
      ctx.fillStyle = "rgba(30, 41, 59, 0.65)";
      ctx.fillRect(24, y - 26, w - 48, 52);
      ctx.fillStyle = col;
      ctx.fillRect(24, y - 26, 8, 52);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "700 18px system-ui, sans-serif";
      ctx.fillText(k, 46, y + 5);
      ctx.fillStyle = col;
      ctx.font = "800 18px monospace";
      ctx.fillText(v, 445, y + 5);
    });
  });
  textures.push(maintTex);

  const effTex = makeCanvasPanel(768, 480, (ctx, w, h) => {
    drawLcarsFrame(
      ctx,
      w,
      h,
      "#22d3ee",
      "#fbbf24",
      "5S EFFICIENCY & UNDER-THE-SKIN TELEMETRY",
      "FIRST-PASS · BURN RUNWAY · TOOL EFFICIENCY · SIGNAL/NOISE"
    );
    const metrics = [
      { label: "FIRST-PASS SUCCESS RATE", val: "92% (8% REWORK)", pct: 0.92, col: "#34d399" },
      { label: "BURN RATE & RESET RUNWAY", val: "NOMINAL · 4.2d LEFT", pct: 0.72, col: "#22d3ee" },
      { label: "TOOL CALLS / COMPLETED TASK", val: "6.4 AVG (LEAN)", pct: 0.81, col: "#fbbf24" },
      { label: "SEARCH ROUTING EFFICIENCY", val: "84% LOCAL / QUICK", pct: 0.84, col: "#38bdf8" },
      { label: "ROUTINE SIGNAL-TO-NOISE", val: "96% · 100% ON-DEMAND", pct: 0.96, col: "#a78bfa" },
    ];
    metrics.forEach((m, i) => {
      const y = 104 + i * 68;
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "700 16px system-ui, sans-serif";
      ctx.fillText(m.label, 28, y);
      ctx.fillStyle = m.col;
      ctx.font = "800 16px monospace";
      ctx.fillText(m.val, 445, y);

      ctx.fillStyle = "rgba(148, 163, 184, 0.16)";
      ctx.fillRect(28, y + 12, w - 56, 16);
      ctx.fillStyle = m.col;
      ctx.fillRect(28, y + 12, Math.round((w - 56) * m.pct), 16);
    });
  });
  textures.push(effTex);

  // Pushed outward against curved outer hull walls (|x| = 4.45, z = -0.65)
  // Side standing consoles removed: left side now carries the single consolidated module-tag console,
  // right side carries the front-facing holographic graph table (placed by SharedRoomEngine).
  void maintTex;
  void effTex;

  // 4. RING OF 3 CLICKABLE 3D CEILING-ARC HOLOGRAPHIC EMITTERS ABOVE WARP CORE
  const ceilingRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.65, 0.045, 12, 64),
    gunmetal
  );
  ceilingRing.rotation.x = Math.PI / 2;
  ceilingRing.position.set(0, 4.92, -1.25);
  group.add(ceilingRing);

  const ceilingRingGlow = new THREE.Mesh(
    new THREE.TorusGeometry(2.62, 0.016, 8, 64),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 })
  );
  ceilingRingGlow.rotation.x = Math.PI / 2;
  ceilingRingGlow.position.set(0, 4.88, -1.25);
  group.add(ceilingRingGlow);

  const holoHitboxes: THREE.Object3D[] = [];
  const ceilingVolumetrics: VolumetricEmitterHandle[] = [];
  const emitterSpecs: Array<{
    key: FleetHoloKey;
    pos: [number, number, number];
    rotY: number;
    rotX: number;
    accentHex: number;
  }> = [
    // Brought forward (+Z, toward the camera) and lifted so all 3 sit fully in front of the Warp Core top & tank tops
    { key: "tasks-output", pos: [-2.62, 3.74, -0.1], rotY: 0.26, rotX: 0.12, accentHex: 0x22d3ee },
    { key: "plan-usage", pos: [0, 3.08, 0.15], rotY: 0, rotX: 0.12, accentHex: 0xfbbf24 },
    { key: "bonus-fuel", pos: [2.62, 3.74, -0.1], rotY: -0.26, rotX: 0.12, accentHex: 0x34d399 },
  ];

  const holoPanels: Record<
    FleetHoloKey,
    {
      canvas: HTMLCanvasElement;
      tex: THREE.CanvasTexture;
      anchor: THREE.Object3D;
      emitterGlow: THREE.MeshStandardMaterial;
    }
  > = {} as Record<
    FleetHoloKey,
    {
      canvas: HTMLCanvasElement;
      tex: THREE.CanvasTexture;
      anchor: THREE.Object3D;
      emitterGlow: THREE.MeshStandardMaterial;
    }
  >;

  for (const spec of emitterSpecs) {
    const eg = new THREE.Group();
    eg.name = `ceiling-holo-emitter-${spec.key}`;
    eg.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    eg.rotation.y = spec.rotY;
    group.add(eg);

    // Suspension struts up to overhead ceiling gantry ring
    for (const sx of [-0.52, 0.52]) {
      const strut = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.018, 0.72, 8),
        copper
      );
      strut.position.set(sx, 0.56, -0.05);
      eg.add(strut);
    }

    // Emitter projector housing bar
    const emitterPod = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.09, 0.16),
      gunmetal
    );
    emitterPod.position.set(0, 0.5, -0.04);
    emitterPod.userData.fleetHoloKey = spec.key;
    eg.add(emitterPod);

    const emitterGlow = new THREE.MeshStandardMaterial({
      color: spec.accentHex,
      emissive: spec.accentHex,
      emissiveIntensity: 1.35,
    });
    const emitterLens = new THREE.Mesh(
      new THREE.BoxGeometry(1.06, 0.032, 0.09),
      emitterGlow
    );
    emitterLens.position.set(0, 0.44, -0.02);
    emitterLens.userData.fleetHoloKey = spec.key;
    eg.add(emitterLens);

    // Angled 3D Holographic Graph Panel
    const canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 400;
    drawCeilingHoloGraph(canvas, spec.key, initialTelemetry);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    textures.push(tex);

    const panelW = spec.key === "plan-usage" ? 1.46 : 1.56;
    const panelH = spec.key === "plan-usage" ? 0.78 : 0.86;
    const panelMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(panelW, panelH),
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide,
      })
    );
    panelMesh.rotation.x = spec.rotX;
    panelMesh.userData.fleetHoloKey = spec.key;
    // Always render fully in front of the Warp Core top and tank tops
    (panelMesh.material as THREE.MeshBasicMaterial).depthTest = false;
    panelMesh.renderOrder = 20;
    eg.add(panelMesh);

    // Generous invisible click hitbox for effortless 1-tap raycasting
    const hitbox = new THREE.Mesh(
      new THREE.PlaneGeometry(panelW + 0.18, panelH + 0.24),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })
    );
    hitbox.position.set(0, 0.06, 0.04);
    hitbox.rotation.x = spec.rotX;
    hitbox.userData.fleetHoloKey = spec.key;
    eg.add(hitbox);
    holoHitboxes.push(hitbox, panelMesh, emitterPod, emitterLens);

    const vol = buildCeilingEmitterVolumetric({
      panelW,
      panelH,
      panelRotX: spec.rotX,
      accentHex: spec.accentHex,
    });
    eg.add(vol.group);
    ceilingVolumetrics.push(vol);

    holoPanels[spec.key] = { canvas, tex, anchor: panelMesh, emitterGlow };
  }

  let lastTelemetrySig = "";

  const updateTankVisuals = (
    tank: typeof planTank,
    frac: number,
    isPlan: boolean,
    dt: number,
    elapsed: number,
    load: number,
    reducedMotion: boolean
  ) => {
    const fluidH = Math.max(0.2, vatHeight * frac);
    tank.fluidMesh.scale.y = fluidH;
    tank.fluidMesh.position.y = vatBaseY + fluidH / 2;
    tank.meniscusRing.position.y = vatBaseY + fluidH;

    if (isPlan) {
      const hue = frac > 0.35 ? 0.52 : 0.1;
      tank.fluidMat.color.setHSL(hue, 0.85, 0.55);
      tank.fluidMat.emissive.setHSL(hue, 0.9, 0.45);
      tank.vatLight.color.setHSL(hue, 0.9, 0.55);
    }

    const speedMult = reducedMotion ? 0.12 : 0.72 + load * 1.3;
    const posAttr = tank.pGeom.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const m = tank.pMeta[i];
      if (!reducedMotion) {
        // Plan tank swirls gently downward/circulation; Bonus Fuel tank rises UP from bottom!
        const dir = isPlan ? -1 : 1;
        m.yNorm = (m.yNorm + dt * m.speed * speedMult * dir + 1) % 1;
        m.angle += dt * m.spin * speedMult;
      }
      const rPulse = m.radius * (0.9 + 0.1 * Math.sin(elapsed * 2 + i));
      posAttr.setXYZ(
        i,
        Math.cos(m.angle) * rPulse,
        vatBaseY + 0.08 + m.yNorm * Math.max(0.16, fluidH - 0.12),
        Math.sin(m.angle) * rPulse
      );
    }
    posAttr.needsUpdate = true;

    if (!reducedMotion) {
      tank.vatLight.intensity = 1.65 + Math.sin(elapsed * 3.1 + (isPlan ? 0 : 1.8)) * 0.28;
    }
  };

  const update = (
    dt: number,
    elapsed: number,
    usageGraph: UsageGraph3DResponse | null,
    fleetTelemetry: FleetTelemetryResponse | null,
    load: number,
    reducedMotion: boolean
  ) => {
    const targetPlan = computeRemainingPlanFrac(usageGraph, fleetTelemetry);
    const targetBonus = computeBonusFillFrac(fleetTelemetry);
    currentPlanFrac += (targetPlan - currentPlanFrac) * Math.min(1, dt * 3);
    currentBonusFrac += (targetBonus - currentBonusFrac) * Math.min(1, dt * 3);

    updateTankVisuals(planTank, currentPlanFrac, true, dt, elapsed, load, reducedMotion);
    updateTankVisuals(bonusTank, currentBonusFrac, false, dt, elapsed, load, reducedMotion);

    // Refresh ceiling-arc 3D holo-graphs whenever telemetry payload updates
    const sig = fleetTelemetry
      ? `${fleetTelemetry.tasks.summary.completed}:${fleetTelemetry.planUsage.weekly.weeklyLimitUsedPct}:${fleetTelemetry.localSetupEarned.totalLoggedTokenEq}`
      : "fallback";
    if (sig !== lastTelemetrySig) {
      lastTelemetrySig = sig;
      (["tasks-output", "plan-usage", "bonus-fuel"] as FleetHoloKey[]).forEach((k) => {
        drawCeilingHoloGraph(holoPanels[k].canvas, k, fleetTelemetry);
        holoPanels[k].tex.needsUpdate = true;
      });
    }

    if (!reducedMotion) {
      miniCores.forEach((mc, i) => {
        const mat = mc.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = 0.7 + Math.sin(elapsed * 2.4 + i * 1.7) * 0.22;
      });
      (["tasks-output", "plan-usage", "bonus-fuel"] as FleetHoloKey[]).forEach((k, idx) => {
        holoPanels[k].emitterGlow.emissiveIntensity = 1.15 + Math.sin(elapsed * 2.6 + idx * 1.4) * 0.3;
      });
    }
    for (const vol of ceilingVolumetrics) {
      vol.update(dt, elapsed, reducedMotion);
    }
  };

  const pickHoloEmitter = (raycaster: THREE.Raycaster): FleetHoloKey | null => {
    const hits = raycaster.intersectObjects(holoHitboxes, false);
    if (hits.length === 0) return null;
    const key = hits[0].object.userData.fleetHoloKey as FleetHoloKey | undefined;
    return key ?? null;
  };

  const getEmitterWorldPositions = (): Record<FleetHoloKey, THREE.Vector3> => {
    const out = {} as Record<FleetHoloKey, THREE.Vector3>;
    (["tasks-output", "plan-usage", "bonus-fuel"] as FleetHoloKey[]).forEach((k) => {
      const v = new THREE.Vector3();
      holoPanels[k].anchor.getWorldPosition(v);
      out[k] = v;
    });
    return out;
  };

  update(0.016, 0, initialUsage, initialTelemetry, 0.3, false);

  return {
    group,
    update,
    pickHoloEmitter,
    getEmitterWorldPositions,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      ceilingVolumetrics.forEach((v) => v.dispose());
    },
  };
}
/* ============================================================================
 * DECK 4 — CREW ROSTER / CREW DECK ("The Works" Starfleet Biometric Core)
 * ============================================================================ */
export function buildCrewCoreGlowUp(): AnimatedDiegeticHandle {
  const group = new THREE.Group();
  group.name = "crew-core-starship-glowup";

  // Center structural columns & chunky foreground side boards removed!
  // Replaced with sleek room-center holographic emitter pedestal for wide-open sightlines.
  const centralPad = buildCentralHoloPedestal({
    accentHex: 0x2dd4bf,
    secondaryHex: 0xf59e0b,
    accentCss: "#2dd4bf",
    position: [0, 0, -0.8],
    scale: 1.05,
    idleBeam: true,
  });
  group.add(centralPad.group);

  // Clean subtle floor telemetry ring framing the open center emitter pad
  const floorHalo = new THREE.Mesh(
    new THREE.RingGeometry(1.52, 1.62, 64),
    new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
    })
  );
  floorHalo.rotation.x = -Math.PI / 2;
  floorHalo.position.set(0, 0.018, -0.8);
  group.add(floorHalo);

  return {
    group,
    setFocused: (label) => centralPad.setFocused(label),
    update: (dt, elapsed, reducedMotion) => {
      centralPad.update(dt, elapsed, reducedMotion);
      if (!reducedMotion) {
        floorHalo.rotation.z = elapsed * 0.12;
      }
    },
    dispose: () => {
      centralPad.dispose();
    },
  };
}

/* ============================================================================
 * DECK 5 — SECURITY / TACTICAL (Central Volumetric Emitter + Holographic Shield Dome)
 * ============================================================================ */
export function buildTacticalDefenseGlowUp(): AnimatedDiegeticHandle {
  const group = new THREE.Group();
  group.name = "tactical-defense-core";

  const centerZ = -0.95;

  // Center structural columns & chunky physical defense pylons removed!
  // Sleek central holographic emitter pedestal projecting the tactical shield perimeter hologram.
  const centralPad = buildCentralHoloPedestal({
    accentHex: 0xf43f5e,
    secondaryHex: 0xf59e0b,
    accentCss: "#f43f5e",
    position: [0, 0, centerZ],
    scale: 1.05,
    idleBeam: true,
  });
  group.add(centralPad.group);

  const shieldDomeMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    wireframe: true,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const shieldDome = new THREE.Mesh(
    new THREE.SphereGeometry(1.18, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    shieldDomeMat
  );
  shieldDome.position.set(0, 0.56, centerZ);
  group.add(shieldDome);

  const shieldScanRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.92, 0.018, 10, 48),
    new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  shieldScanRing.rotation.x = Math.PI / 2;
  shieldScanRing.position.set(0, 1.05, centerZ);
  group.add(shieldScanRing);

  const defenseCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.34, 1),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      wireframe: true,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  defenseCore.position.set(0, 1.15, centerZ);
  group.add(defenseCore);

  return {
    group,
    setFocused: (label) => {
      centralPad.setFocused(label);
      const idleVisible = !label;
      shieldDome.visible = idleVisible;
      shieldScanRing.visible = idleVisible;
      defenseCore.visible = idleVisible;
    },
    update: (dt, elapsed, reducedMotion) => {
      centralPad.update(dt, elapsed, reducedMotion);
      if (reducedMotion) return;
      defenseCore.rotation.y += dt * 0.65;
      defenseCore.rotation.x += dt * 0.25;
      shieldDome.rotation.y -= dt * 0.18;
      const wave = (Math.sin(elapsed * 1.9) + 1) * 0.5;
      shieldScanRing.position.y = 0.62 + wave * 0.92;
      const rScale = Math.sqrt(Math.max(0.1, 1 - Math.pow(wave * 0.92, 2)));
      shieldScanRing.scale.set(rScale * 1.24, rScale * 1.24, 1);
      shieldDomeMat.opacity = 0.2 + Math.sin(elapsed * 2.5) * 0.06;
    },
    dispose: () => {
      centralPad.dispose();
    },
  };
}

/* ============================================================================
 * DECK 6 — STELLAR CARTOGRAPHY (Optical Volumetric Pedestal Mount — GLOBES UNTOUCHED!)
 * ============================================================================ */
export function buildStellarPedestalGlowUp(): AnimatedDiegeticHandle {
  const group = new THREE.Group();
  group.name = "deck6-stellar-pedestal-glowup";

  // HARD CONSTRAINT: Central Globe lives at (0, 1.56, -1.35) with pedestalRing at y = 0.78.
  // Physical pedestal geometry stays strictly at y <= 0.76 so the globe is NEVER moved or clipped,
  // and dark atmosphere stays completely untouched!
  const gx = 0;
  const gz = -1.35;

  const gunmetal = new THREE.MeshStandardMaterial({
    color: 0x24303e,
    metalness: 0.82,
    roughness: 0.26,
  });
  const brushedBronze = new THREE.MeshStandardMaterial({
    color: 0xb67b42,
    metalness: 0.86,
    roughness: 0.22,
  });
  const cyanGlow = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.95,
    metalness: 0.3,
    roughness: 0.2,
  });

  const base1 = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.34, 0.14, 8), gunmetal);
  base1.position.set(gx, 0.07, gz);
  const base2 = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 1.02, 0.16, 16), gunmetal);
  base2.position.set(gx, 0.22, gz);
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.62, 0.34, 24), gunmetal);
  column.position.set(gx, 0.47, gz);
  const cradleCup = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.48, 0.14, 32), brushedBronze);
  cradleCup.position.set(gx, 0.68, gz);
  group.add(base1, base2, column, cradleCup);

  const collarLow = new THREE.Mesh(new THREE.TorusGeometry(1.04, 0.028, 10, 48), brushedBronze);
  collarLow.rotation.x = Math.PI / 2;
  collarLow.position.set(gx, 0.16, gz);

  const collarMid = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.024, 10, 48), cyanGlow);
  collarMid.rotation.x = Math.PI / 2;
  collarMid.position.set(gx, 0.36, gz);

  const collarTop = new THREE.Mesh(new THREE.TorusGeometry(0.77, 0.026, 12, 56), cyanGlow);
  collarTop.rotation.x = Math.PI / 2;
  collarTop.position.set(gx, 0.74, gz);
  group.add(collarLow, collarMid, collarTop);

  // Optical emitter aperture ring seated cleanly at y = 0.74 beneath the globe
  const opticalHead = buildEmitterApertureRing({
    radius: 0.44,
    accentHex: 0x38bdf8,
    trimHex: 0xb67b42,
    pipCount: 8,
  });
  opticalHead.group.position.set(gx, 0.74, gz);
  group.add(opticalHead.group);

  // Subtle upward volumetric projection cone & floating light particles cradling the globe
  const globeBeam = buildVolumetricBeamCone({
    bottomRadius: 0.34,
    topRadius: 0.88,
    height: 0.68,
    accentHex: 0x38bdf8,
    opacity: 0.22,
    particleCount: 22,
    direction: 1,
  });
  globeBeam.group.position.set(gx, 0.75, gz);
  group.add(globeBeam.group);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 0.14), brushedBronze);
    strut.position.set(gx + Math.cos(a) * 0.74, 0.44, gz + Math.sin(a) * 0.74);
    strut.rotation.y = -a;
    strut.rotation.z = 0.22;
    group.add(strut);
  }

  const floorAstro = new THREE.Mesh(
    new THREE.RingGeometry(1.42, 1.52, 64),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    })
  );
  floorAstro.rotation.x = -Math.PI / 2;
  floorAstro.position.set(gx, 0.02, gz);
  group.add(floorAstro);

  return {
    group,
    update: (dt, elapsed, reducedMotion) => {
      globeBeam.update(dt, elapsed, reducedMotion, 1);
      if (reducedMotion) return;
      cyanGlow.emissiveIntensity = 0.85 + Math.sin(elapsed * 2.2) * 0.18;
      opticalHead.apertureMat.emissiveIntensity = 1.2 + Math.sin(elapsed * 2.2) * 0.22;
      floorAstro.rotation.z = elapsed * 0.08;
    },
    dispose: () => {
      globeBeam.dispose();
    },
  };
}
