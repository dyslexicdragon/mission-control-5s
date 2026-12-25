"use client";

import React, { useEffect, useState } from "react";
import {
  subscribeTaskWorkerBots,
  type TaskWorkerBurst,
  type TaskWorkerKind,
} from "./taskWorkerBus";

interface WorkerTheme {
  accent: string;
  glow: string;
  tag: string;
  shell: string;
  visor: string;
}

const THEMES: Record<TaskWorkerKind, WorkerTheme> = {
  "password-overlay": {
    accent: "#38bdf8",
    glow: "rgba(56, 189, 248, 0.75)",
    tag: "Cipher Lock",
    shell: "#0c4a6e",
    visor: "#7dd3fc",
  },
  "search-omnibar": {
    accent: "#28f5a0",
    glow: "rgba(40, 245, 160, 0.75)",
    tag: "Command Scan",
    shell: "#064e3b",
    visor: "#6ee7b7",
  },
  "button-click": {
    accent: "#ec4899",
    glow: "rgba(236, 72, 153, 0.75)",
    tag: "Action Pulse",
    shell: "#831843",
    visor: "#f9a8d4",
  },
  "dropdown-select": {
    accent: "#f59e0b",
    glow: "rgba(245, 158, 11, 0.75)",
    tag: "Route Select",
    shell: "#78350f",
    visor: "#fde68a",
  },
  "toggles-sliders": {
    accent: "#facc15",
    glow: "rgba(250, 204, 21, 0.75)",
    tag: "Dial Tune",
    shell: "#713f12",
    visor: "#fef08a",
  },
  "file-dropzone": {
    accent: "#a855f7",
    glow: "rgba(168, 85, 247, 0.75)",
    tag: "Packet Beam",
    shell: "#4c1d95",
    visor: "#d8b4fe",
  },
};

/** Stage that the free-flight path lives in (px). Centred on the trigger point. */
const STAGE_W = 560;
const STAGE_H = 340;

/**
 * Curved flight paths in stage coordinates: swoop in from off to one side,
 * linger through the middle while the bot dances, then swoop out the far side.
 * Two mirrored variants so consecutive bots don't all trace the same line.
 */
const PATHS = [
  "M -30 300 C 90 330, 150 150, 262 168 C 300 176, 262 206, 300 172 C 330 146, 372 170, 404 150 C 470 112, 520 60, 600 18",
  "M 590 300 C 470 330, 410 150, 298 168 C 260 176, 298 206, 260 172 C 230 146, 188 170, 156 150 C 90 112, 40 60, -40 18",
];

function WorkerBotSvg({ kind, theme }: { kind: TaskWorkerKind; theme: WorkerTheme }) {
  return (
    <svg width="68" height="68" viewBox="0 0 44 44" aria-hidden="true" className="block overflow-visible">
      <defs>
        <radialGradient id={"twb-halo-" + kind} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={theme.accent} stopOpacity="0.6" />
          <stop offset="100%" stopColor={theme.accent} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={"twb-jet-" + kind} cx="50%" cy="0%" r="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="45%" stopColor={theme.accent} stopOpacity="0.8" />
          <stop offset="100%" stopColor={theme.accent} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="22" cy="22" r="21" fill={"url(#twb-halo-" + kind + ")"} />
      {/* Flickering thruster flame */}
      <path className="mc-twb-flame" d="M17.5 32 Q22 44 26.5 32 Z" fill={"url(#twb-jet-" + kind + ")"} />
      {kind === "toggles-sliders" ? (
        <>
          <path d="M5 17 L13 21 L9 26 Z" fill={theme.accent} opacity="0.95" />
          <path d="M39 17 L31 21 L35 26 Z" fill={theme.accent} opacity="0.95" />
        </>
      ) : kind === "button-click" ? (
        <>
          <path d="M12 31 Q10 38 14 39" stroke={theme.accent} strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <path d="M22 32 Q22 39 22 40" stroke={theme.accent} strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <path d="M32 31 Q34 38 30 39" stroke={theme.accent} strokeWidth="2.4" fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <line x1="22" y1="5" x2="22" y2="11" stroke={theme.accent} strokeWidth="2" strokeLinecap="round" />
          <circle cx="22" cy="4.5" r="2.2" fill={theme.visor} />
        </>
      )}
      <rect x="11" y="11" width="22" height="19" rx="8" fill={theme.shell} stroke={theme.accent} strokeWidth="2" />
      <rect x="14.5" y="15.5" width="15" height="8" rx="4" fill="#020617" />
      <circle cx="19" cy="19.5" r="2" fill={theme.visor} />
      <circle cx="25" cy="19.5" r="2" fill={theme.visor} />
      <ellipse cx="22" cy="33.5" rx="5.5" ry="2.2" fill={theme.accent} opacity="0.85" />
    </svg>
  );
}

function TaskGlyph({ kind, accent }: { kind: TaskWorkerKind; accent: string }) {
  const common = { fill: "none", stroke: accent, strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg width="13" height="13" viewBox="0 0 20 20" aria-hidden="true" className="shrink-0">
      {kind === "password-overlay" && (
        <>
          <path d="M6.5 9V6.5a3.5 3.5 0 0 1 7 0V9" {...common} />
          <rect x="4.5" y="9" width="11" height="8" rx="2" {...common} />
        </>
      )}
      {kind === "search-omnibar" && (
        <>
          <circle cx="9" cy="9" r="5" {...common} />
          <line x1="12.8" y1="12.8" x2="17" y2="17" {...common} />
        </>
      )}
      {kind === "button-click" && (
        <>
          <circle cx="10" cy="10" r="6.5" {...common} strokeDasharray="3 2" />
          <circle cx="10" cy="10" r="2.5" fill={accent} />
        </>
      )}
      {kind === "dropdown-select" && (
        <>
          <polygon points="10,2.5 17.5,10 10,17.5 2.5,10" {...common} />
          <path d="M7 9l3 3 3-3" {...common} />
        </>
      )}
      {kind === "toggles-sliders" && (
        <>
          <line x1="3" y1="7" x2="17" y2="7" {...common} />
          <circle cx="13" cy="7" r="2.5" fill={accent} />
          <line x1="3" y1="13.5" x2="17" y2="13.5" {...common} />
          <circle cx="7" cy="13.5" r="2.5" fill={accent} />
        </>
      )}
      {kind === "file-dropzone" && (
        <>
          <path d="M10 13V4M6.5 7.5 10 4l3.5 3.5" {...common} />
          <path d="M4 13.5v2a1.5 1.5 0 0 0 1.5 1.5h9a1.5 1.5 0 0 0 1.5-1.5v-2" {...common} />
        </>
      )}
    </svg>
  );
}

const SPARK_COUNT = 9;

export interface TaskWorkerBotOverlayProps {
  reducedMotion: boolean;
}

/**
 * Frameless free-flying worker bots: each triggered bot swoops through open viewport
 * space, does a little celebratory dance, and swoops away, streaming a luminous
 * ribbon + sparkle trail. No card, pill, border, or background anywhere.
 */
export function TaskWorkerBotOverlay({ reducedMotion }: TaskWorkerBotOverlayProps) {
  const [bursts, setBursts] = useState<readonly TaskWorkerBurst[]>([]);

  useEffect(() => {
    return subscribeTaskWorkerBots(setBursts);
  }, []);

  if (bursts.length === 0) return null;

  return (
    <div
      data-task-worker-overlay="true"
      data-task-worker-frameless="true"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[110] overflow-hidden"
    >
      {bursts.map((burst, bi) => {
        const theme = THEMES[burst.kind];
        const seqNum = Number(burst.id.split("-")[1] ?? bi);
        const d = PATHS[(Number.isFinite(seqNum) ? seqNum : bi) % PATHS.length];
        // Keep the mid-flight dance inside the open viewport even when the trigger sits near an edge.
        const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
        const vh = typeof window !== "undefined" ? window.innerHeight : 800;
        const halfW = Math.min(STAGE_W / 2, vw / 2);
        const cx = Math.max(halfW - 40, Math.min(vw - halfW + 40, burst.x));
        const cy = Math.max(STAGE_H / 2 - 60, Math.min(vh - STAGE_H / 2 + 40, burst.y - 40));
        const mode = reducedMotion ? "reduced" : "flight";
        return (
          <div
            key={burst.id}
            data-task-bot-kind={burst.kind}
            data-task-bot-source={burst.source}
            data-task-bot-frameless="true"
            className={"pointer-events-none absolute mc-twb-stage mc-twb-" + mode}
            style={
              {
                left: cx - STAGE_W / 2 + "px",
                top: cy - STAGE_H / 2 + "px",
                width: STAGE_W + "px",
                height: STAGE_H + "px",
                "--twb-accent": theme.accent,
                "--twb-glow": theme.glow,
                "--twb-path": 'path("' + d + '")',
              } as React.CSSProperties
            }
          >
            {/* Luminous ribbon trail */}
            <svg
              className="mc-twb-trail pointer-events-none absolute inset-0 overflow-visible"
              width={STAGE_W}
              height={STAGE_H}
              viewBox={"0 0 " + STAGE_W + " " + STAGE_H}
              aria-hidden="true"
            >
              <path
                className="mc-twb-ribbon mc-twb-ribbon-wide"
                d={d}
                pathLength={100}
                fill="none"
                stroke={theme.accent}
                strokeOpacity="0.55"
                strokeWidth="16"
                strokeLinecap="round"
              />
              <path
                className="mc-twb-ribbon mc-twb-ribbon-core"
                d={d}
                pathLength={100}
                fill="none"
                stroke={theme.accent}
                strokeOpacity="0.95"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <path
                className="mc-twb-ribbon mc-twb-ribbon-hot"
                d={d}
                pathLength={100}
                fill="none"
                stroke="#ffffff"
                strokeOpacity="0.85"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>

            {/* Sparkles shed along the flight path */}
            {Array.from({ length: SPARK_COUNT }).map((_, i) => (
              <span
                key={i}
                className="mc-twb-spark pointer-events-none absolute left-0 top-0 rounded-full"
                style={
                  {
                    width: 4 + (i % 3) * 2 + "px",
                    height: 4 + (i % 3) * 2 + "px",
                    background: i % 3 === 0 ? "#ffffff" : theme.accent,
                    boxShadow: "0 0 8px 2px " + theme.glow,
                    "--twb-spark-delay": 120 + i * 150 + "ms",
                    "--twb-spark-drift": (i % 2 === 0 ? -1 : 1) * (8 + (i % 4) * 5) + "px",
                  } as React.CSSProperties
                }
              />
            ))}

            {/* The free-flying bot */}
            <div className="mc-twb-flyer pointer-events-none absolute left-0 top-0">
              <div className="mc-twb-dance relative flex flex-col items-center">
                <WorkerBotSvg kind={burst.kind} theme={theme} />
                <div
                  className="mc-twb-caption pointer-events-none -mt-1 flex items-center gap-1 whitespace-nowrap text-[10px] font-extrabold uppercase tracking-[0.14em]"
                  style={{
                    color: theme.accent,
                    textShadow: "0 0 6px " + theme.glow + ", 0 0 14px " + theme.glow + ", 0 1px 2px rgba(0,0,0,0.9)",
                  }}
                >
                  <TaskGlyph kind={burst.kind} accent={theme.accent} />
                  <span>{theme.tag}</span>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
