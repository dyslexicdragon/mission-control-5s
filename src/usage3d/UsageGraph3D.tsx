"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { AudioBus } from "@/contracts/loop1";
import type {
  UsageCluster3D,
  UsageGraph3DProps,
  UsageTimeframe,
} from "@/contracts/loop3";
import {
  buildUsageColumnChart,
  buildUsageColumns,
  TOTAL_COLUMN_ID,
  type UsageColumnChartRuntime,
} from "@/engine/usageColumnChart3d";

export interface ExtendedUsageGraph3DProps extends UsageGraph3DProps {
  audio?: AudioBus;
}

const TIMEFRAME_LABELS: Record<UsageTimeframe, string> = {
  today: "Today",
  week: "Week",
  month: "Month",
};

function draw2DFallback(
  canvas: HTMLCanvasElement,
  clusters: UsageCluster3D[],
  selectedClusterId: string | null
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = "#060b17";
  ctx.fillRect(0, 0, w, h);

  clusters.forEach((c) => {
    const px = w / 2 + c.cx * 52;
    const py = h / 2 - c.cy * 44;
    const r = Math.max(12, Math.sqrt(c.particleCount) * 4.5);
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fillStyle = c.colorHex + "44";
    ctx.fill();
    ctx.lineWidth = selectedClusterId === c.id ? 3 : 1.5;
    ctx.strokeStyle = selectedClusterId === c.id ? "#ffffff" : c.colorHex;
    ctx.stroke();
  });
}

export function UsageGraph3D({
  data,
  reducedMotion,
  selectedClusterId,
  onSelectCluster,
  onTimeframeChange,
  audio,
}: ExtendedUsageGraph3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFallback, setWebglFallback] = useState(false);
  const [hoveredClusterId, setHoveredClusterId] = useState<string | null>(null);
  const [panelSelectedColumn, setPanelSelectedColumn] = useState<string | null>(null);

  const onSelectRef = useRef(onSelectCluster);
  onSelectRef.current = onSelectCluster;
  const audioRef = useRef(audio);
  audioRef.current = audio;

  const usageColumns = useMemo(() => buildUsageColumns(data), [data]);
  const usageOffline = usageColumns.length === 0;

  const inspectedCluster = useMemo(() => {
    const targetId = hoveredClusterId ?? selectedClusterId ?? data.clusters[0]?.id ?? null;
    if (targetId === TOTAL_COLUMN_ID) return null;
    return data.clusters.find((c) => c.id === targetId) ?? null;
  }, [data.clusters, hoveredClusterId, selectedClusterId]);
  const inspectingTotal =
    hoveredClusterId === TOTAL_COLUMN_ID ||
    (hoveredClusterId === null && panelSelectedColumn === TOTAL_COLUMN_ID);
  const totalColumn = usageColumns.find((c) => c.isTotal) ?? null;

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const width = Math.max(260, container.clientWidth || 340);
    const height = 270;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglFallback(true);
      canvas.width = width;
      canvas.height = height;
      draw2DFallback(canvas, data.clusters, selectedClusterId);
      return;
    }

    setWebglFallback(false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060c18);

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 40);
    camera.position.set(0, 0.55, 4.5);
    camera.lookAt(0, -0.25, 0);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // Subtle holographic floor reference grid ring
    const baseRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.8, 0.015, 8, 64),
      new THREE.MeshBasicMaterial({ color: 0x1e3a5f, transparent: true, opacity: 0.6 })
    );
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = -1.55;
    rootGroup.add(baseRing);

    // (Cutoff is shown in the header text; the old floating cutoff ring crossed the columns.)

    // 3D holographic particle columns: one per bot + dedicated TOTAL column
    const chart: UsageColumnChartRuntime = buildUsageColumnChart({
      maxHeight: 2.0,
      spacing: 0.95,
      readout: false,
    });
    chart.group.position.y = -1.5;
    chart.setData(data);
    rootGroup.add(chart.group);
    const columnIdForCluster = (clusterId: string | null): string | null => {
      if (!clusterId) return null;
      const c = data.clusters.find((x) => x.id === clusterId);
      return c ? "bot:" + c.botId : null;
    };
    chart.setSelected(columnIdForCluster(selectedClusterId));

    // Orbit drag + hover/tap raycast
    let yaw = 0.25;
    let pitch = 0.14;
    let dragging = false;
    let moved = false;
    let lastX = 0;
    let lastY = 0;
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    // Returns a column id ("bot:<botId>" or TOTAL) or null
    const pickCluster = (clientX: number, clientY: number): string | null => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      rootGroup.updateMatrixWorld(true);
      return chart.pick(raycaster);
    };
    const clusterIdForColumn = (colId: string | null): string | null => {
      if (!colId || colId === TOTAL_COLUMN_ID) return null;
      const botId = colId.slice(4);
      return data.clusters.find((x) => x.botId === botId)?.id ?? null;
    };

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      moved = false;
      lastX = e.clientX;
      lastY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (dragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
        lastX = e.clientX;
        lastY = e.clientY;
        yaw += dx * 0.008;
        pitch = Math.max(-0.5, Math.min(0.65, pitch + dy * 0.005));
        return;
      }
      const hovered = pickCluster(e.clientX, e.clientY);
      chart.setHover(hovered);
      canvas.dataset.usageHover = hovered ?? "";
      setHoveredClusterId(clusterIdForColumn(hovered) ?? (hovered === TOTAL_COLUMN_ID ? TOTAL_COLUMN_ID : null));
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      if (!moved) {
        const hitId = pickCluster(e.clientX, e.clientY);
        if (hitId) {
          audioRef.current?.playUi("ui-click");
          chart.setSelected(hitId, true);
          canvas.dataset.usageSelected = hitId;
          setPanelSelectedColumn(hitId);
          const clusterId = clusterIdForColumn(hitId);
          if (clusterId) onSelectRef.current(clusterId);
        }
      }
    };

    const onPointerLeave = () => {
      dragging = false;
      chart.setHover(null);
      canvas.dataset.usageHover = "";
      setHoveredClusterId(null);
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointerleave", onPointerLeave);

    let rafId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    const animate = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      chart.update(dt, clock.elapsedTime, reducedMotion);
      if (!reducedMotion && !dragging) {
        yaw += dt * 0.22;
      }
      rootGroup.rotation.y = yaw;
      rootGroup.rotation.x = pitch;
      renderer.render(scene, camera);
      if (!reducedMotion) {
        rafId = requestAnimationFrame(animate);
      }
    };

    // Always render initial frame; keep animating particle drift unless reduced motion
    if (reducedMotion) {
      chart.update(0.016, 0, true);
      rootGroup.rotation.y = yaw;
      rootGroup.rotation.x = pitch;
      renderer.render(scene, camera);
    } else {
      animate();
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      scene.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = m.material;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else if (mat) mat.dispose();
      });
      chart.dispose();
      renderer.dispose();
    };
  }, [data, reducedMotion, selectedClusterId]);

  const overCutoff =
    data.cutoffPct !== null && data.summary.usedPct >= data.cutoffPct;

  return (
    <div
      data-usage-graph="3d"
      data-timeframe={data.timeframe}
      data-particle-count={String(data.particles.length)}
      className="space-y-3"
    >
      {/* Timeframe Selector (44px+ buttons) */}
      <div className="flex items-center justify-between gap-2">
        <div role="group" aria-label="Usage timeframe" className="flex gap-1.5">
          {data.availableTimeframes.map((tf) => {
            const active = tf === data.timeframe;
            return (
              <button
                key={tf}
                type="button"
                data-action={"usage-timeframe-" + tf}
                aria-pressed={active}
                onClick={() => {
                  audio?.playUi("ui-click");
                  onTimeframeChange(tf);
                }}
                className={
                  "min-h-[44px] min-w-[64px] rounded-xl border px-3 text-xs font-bold transition " +
                  (active
                    ? "border-cyan-400 bg-cyan-500/25 text-cyan-100"
                    : "border-slate-700 bg-slate-900/90 text-slate-300 hover:border-cyan-400/50")
                }
              >
                {TIMEFRAME_LABELS[tf]}
              </button>
            );
          })}
        </div>

        <div className="text-right">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {usageOffline ? "Usage offline" : data.summary.resetLabel}
          </p>
          <p
            className={
              "text-sm font-extrabold " +
              (overCutoff ? "text-amber-300" : "text-cyan-200")
            }
          >
            {usageOffline ? "—" : data.summary.usedPct.toFixed(1) + "%"}
            {!usageOffline && data.cutoffPct !== null ? " / " + String(data.cutoffPct) + "%" : ""}
          </p>
        </div>
      </div>

      {/* Interactive 3D Particle Canvas */}
      <div
        ref={containerRef}
        className="relative overflow-hidden rounded-2xl border border-cyan-500/35 bg-slate-950"
      >
        <canvas
          ref={canvasRef}
          data-usage-canvas="3d"
          aria-label="3D particle usage graph by bot"
          className="block h-[270px] w-full cursor-grab active:cursor-grabbing"
          style={{ touchAction: "none" }}
        />
        <div className="pointer-events-none absolute left-2.5 top-2 flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-slate-950/80 px-2.5 py-0.5 text-[10px] font-semibold text-cyan-200">
          <span>
            {usageOffline
              ? "Usage offline"
              : String(usageColumns.length - 1) + " bot columns + TOTAL"}
          </span>
          {data.cutoffPct !== null && (
            <span className="text-amber-300">· Cutoff {data.cutoffPct}%</span>
          )}
        </div>
        {webglFallback && (
          <span className="pointer-events-none absolute bottom-2 right-2 rounded bg-slate-900/80 px-2 py-0.5 text-[10px] text-slate-400">
            2D preview
          </span>
        )}
      </div>

      {/* Frameless holographic readout (hover / click a column) */}
      {usageOffline ? (
        <p data-usage-inspection="offline" className="px-1 text-xs text-slate-400">
          Usage graph is offline — no bot usage reported.
        </p>
      ) : inspectingTotal && totalColumn ? (
        <div data-usage-inspection="total" className="px-1">
          <p className="text-sm font-extrabold tracking-wide text-amber-100 [text-shadow:0_0_10px_rgba(251,191,36,0.7)]">
            TOTAL USAGE · {totalColumn.particles} particles · {totalColumn.sharePct}% combined share
          </p>
          <p className="text-xs text-cyan-100/80">
            {totalColumn.breakdown.map((b) => b.label + " " + b.sharePct + "%").join(" · ")}
          </p>
        </div>
      ) : inspectedCluster ? (
        <div data-usage-inspection={inspectedCluster.id} className="px-1">
          <p
            className="text-sm font-extrabold text-slate-50"
            style={{ textShadow: "0 0 10px " + inspectedCluster.colorHex }}
          >
            {inspectedCluster.label} · {inspectedCluster.sharePct}% share
          </p>
          <p className="text-xs text-slate-300">
            {inspectedCluster.particleCount} usage particles · {inspectedCluster.botId} ·{" "}
            {data.summary.pulledLabel}
          </p>
        </div>
      ) : null}

      {/* Keyboard-Reachable 44px+ Cluster List */}
      <div className="grid grid-cols-2 gap-1.5">
        {data.clusters.map((cluster) => {
          const selected = cluster.id === (inspectedCluster?.id ?? null);
          return (
            <button
              key={cluster.id}
              type="button"
              data-action={"usage-cluster-" + cluster.id}
              aria-pressed={selected}
              onClick={() => {
                audio?.playUi("ui-click");
                onSelectCluster(cluster.id);
              }}
              className={
                "flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-semibold transition " +
                (selected
                  ? "border-cyan-400 bg-cyan-500/20 text-cyan-50"
                  : "border-slate-800 bg-slate-900/80 text-slate-200 hover:border-slate-600")
              }
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: cluster.colorHex }}
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                />
                <span className="truncate">{cluster.label}</span>
              </span>
              <span className="shrink-0 font-mono text-[11px] text-cyan-200">
                {cluster.sharePct}%
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
