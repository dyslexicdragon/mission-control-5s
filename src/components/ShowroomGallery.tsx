"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { DECKS, type DeckId, type ShowroomGalleryProps, type UndoLabel } from "@/contracts/loop1";
import { LOOP3_CONTRACT_VERSION } from "@/contracts/loop3";
import { getAudioBus } from "@/audio/AudioBus";
import { ShowroomDiscoPreview } from "./ShowroomDiscoPreview";

type ViewMode = "both" | "after" | "before";

interface Loop2ShowcaseItem {
  id: string;
  title: string;
  summary: string;
  undo: UndoLabel;
  before: string;
  after: string;
  route: string;
}

const LOOP2_SHOWCASE: readonly Loop2ShowcaseItem[] = [
  {
    id: "l2-bridge-dressed",
    title: "Bridge Dressed: 12 Articulated Walking Crew + Real-State Beacons",
    summary:
      "12 articulated 3D crew figures patrol Bridge station waypoints with Idle, Working, Needs you, and Blocked beacons plus accessible 44px crew quick-picks.",
    undo: "easy-to-undo",
    before: "/showroom/loop2/before-bridge-loop1-390x844.png",
    after: "/showroom/loop2/bridge-dressed-390x844.png",
    route: "/deck/bridge",
  },
  {
    id: "l2-point-chat",
    title: "Click-a-Bot Point & Chat Window Pane",
    summary:
      "Tap any 3D Bridge crew figure or crew badge to open an animated window pane with status, task, quick actions, and honest 'saved, not delivered' compose.",
    undo: "easy-to-undo",
    before: "/showroom/loop2/before-bridge-loop1-390x844.png",
    after: "/showroom/loop2/bridge-point-chat-390x844.png",
    route: "/deck/bridge",
  },
  {
    id: "l2-needs-you",
    title: "Needs-You 5s Glance Queue + Full-Content Approval Gate",
    summary:
      "Priority-sorted Bridge glance with 5-second deferred-commit Undo toast for reversible actions and a separate two-step confirm gate for hard-to-undo approvals.",
    undo: "hard-to-undo",
    before: "/showroom/loop2/before-bridge-loop1-390x844.png",
    after: "/showroom/loop2/bridge-needs-you-390x844.png",
    route: "/deck/bridge",
  },
  {
    id: "l2-netdiver",
    title: "One-Tap NetDiver Header Toggle + In-App Ambient Overlay",
    summary:
      "44px+ header toggle turns on a translucent non-blocking NetDiver overlay showing live crew pulse and Loop 3 desktop companion hook status.",
    undo: "easy-to-undo",
    before: "/showroom/loop2/before-bridge-loop1-390x844.png",
    after: "/showroom/loop2/bridge-netdiver-390x844.png",
    route: "/deck/bridge",
  },
];

export function ShowroomGallery({ manifest }: ShowroomGalleryProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("both");
  const [selectedDeck, setSelectedDeck] = useState<"all" | DeckId>("all");
  const audio = useMemo(() => getAudioBus(), []);

  const visibleShots = useMemo(() => {
    if (selectedDeck === "all") return manifest.shots;
    return manifest.shots.filter((s) => s.deckId === selectedDeck);
  }, [manifest.shots, selectedDeck]);

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-30 border-b border-amber-500/30 bg-slate-950/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-3 py-2.5">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-400">
              Mission Control 5S · Loop 3
            </p>
            <h1 className="truncate text-base font-extrabold text-slate-50">
              Phone Showroom
            </h1>
          </div>
          <Link
            href="/deck/bridge"
            data-action="open-live-demo"
            onClick={() => audio.playUi("ui-click")}
            className="flex min-h-[44px] shrink-0 items-center rounded-xl border border-amber-400 bg-amber-500/20 px-3.5 text-xs font-bold text-amber-100 hover:bg-amber-500/30"
          >
            Enter Bridge →
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-6 px-3 py-4 pb-12">
        <ShowroomDiscoPreview />
        {/* Demo Link & Contract Card */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Phone Demo URL (Port 3081)
              </p>
              <a
                href={manifest.demoUrl}
                target="_blank"
                rel="noreferrer"
                data-action="open-lan-demo-url"
                onClick={() => audio.playUi("ui-click")}
                className="mt-0.5 inline-flex min-h-[44px] items-center font-mono text-sm font-bold text-sky-300 underline decoration-sky-500/50 underline-offset-4"
              >
                {manifest.demoUrl}
              </a>
            </div>
            <span className="rounded-full border border-amber-500/40 bg-slate-950 px-2.5 py-1 font-mono text-[11px] text-amber-300">
              {LOOP3_CONTRACT_VERSION}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Legacy port 3080 stays untouched. Compare Loop 2 Bridge Dressing and all 8 decks below at 390×844 phone size.
          </p>
        </section>

        {/* View Mode Switcher */}
        <section className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-amber-400">
            Compare Mode (390×844)
          </h2>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ["both", "Before + After"],
                ["after", "After Only"],
                ["before", "Before Only"],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                data-action={"showroom-view-" + mode}
                onClick={() => {
                  audio.playUi("ui-click");
                  setViewMode(mode);
                }}
                className={
                  "min-h-[44px] rounded-xl border px-2 text-xs font-semibold " +
                  (viewMode === mode
                    ? "border-amber-400 bg-amber-500/15 text-amber-100"
                    : "border-slate-800 bg-slate-900 text-slate-300")
                }
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        {/* Loop 3 Upgrades Showcase (Deck 6 Planetarium, Deck 3 3D Usage Particles, Bridge Live + Delivery) */}
        <section data-showroom-section="loop3" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-sky-400">
              Loop 3 · 3D Planetarium, 3D Usage Particles &amp; Live Bridge
            </h2>
          </div>

          {[
            {
              id: "l3-deck6-planetarium",
              title: "Deck 6: True 3D Holographic Planetarium Ceiling Dome + Sensors & Chyron",
              summary:
                "Real 3D instanced depth stars and glowing 3D constellation lines/tubes above Deck 6 (no skybox), upward pitch unlocked to +85° (+1.48 rad) via drag, scroll, or Look Up button, plus UNVR UP-AirQuality freshness cards and right-to-left scrolling chyron.",
              undo: "easy-to-undo" as UndoLabel,
              liveRoute: "/deck/env-comms",
              mockRoute: "/deck/env-comms?mode=mock",
              cta: "Try Deck 6 Live →",
            },
            {
              id: "l3-deck3-usage3d",
              title: "Deck 3: Interactive 3D Particle Usage Graph",
              summary:
                "Glowing 3D bot usage particle clusters with Today / Week / Month selector, 50% cutoff ring, and tap/hover cluster inspection.",
              undo: "easy-to-undo" as UndoLabel,
              liveRoute: "/deck/engineering",
              mockRoute: "/deck/engineering?mode=mock",
              cta: "Try Deck 3 Live →",
            },
            {
              id: "l3-bridge-live-delivery",
              title: "Bridge: Default Live Mode, Phone Crew Framing & Click-a-Bot Delivery Pills",
              summary:
                "/deck/bridge defaults to live mode (?mode=mock still supported), 12 crew heads & beacons sit cleanly above the phone dock at 390×844, and Click-a-Bot shows honest Queued / Sending / Delivered / Failed + Retry states.",
              undo: "easy-to-undo" as UndoLabel,
              liveRoute: "/deck/bridge",
              mockRoute: "/deck/bridge?mode=mock",
              cta: "Try Bridge Live →",
            },
          ].map((item) => (
            <article
              key={item.id}
              className="rounded-2xl border border-sky-500/35 bg-slate-900/85 p-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-50">{item.title}</h3>
                <span className="shrink-0 rounded-full border border-emerald-500/45 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200">
                  Easy to undo
                </span>
              </div>
              <p className="mt-1.5 text-xs text-slate-300">{item.summary}</p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <Link
                  href={item.liveRoute}
                  data-action={"open-loop3-live-" + item.id}
                  onClick={() => audio.playUi("ui-click")}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-sky-400/60 bg-sky-500/15 px-3 text-xs font-bold text-sky-100"
                >
                  {item.cta}
                </Link>
                <Link
                  href={item.mockRoute}
                  data-action={"open-loop3-mock-" + item.id}
                  onClick={() => audio.playUi("ui-click")}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs font-semibold text-slate-200"
                >
                  Mock Preview
                </Link>
              </div>
            </article>
          ))}
        </section>

        {/* Loop 2 Bridge Dressing Showcase */}
        <section data-showroom-section="loop2" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-400">
              Loop 2 · Bridge Dressing (Before Loop 1 → After Loop 2)
            </h2>
          </div>

          {LOOP2_SHOWCASE.map((item) => {
            const easy = item.undo === "easy-to-undo";
            return (
              <article
                key={item.id}
                className="overflow-hidden rounded-2xl border border-emerald-500/30 bg-slate-900/85"
              >
                <div className="space-y-1.5 border-b border-slate-800 px-3.5 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-50">{item.title}</h3>
                    <span
                      className={
                        "shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold " +
                        (easy
                          ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-200"
                          : "border-rose-500/50 bg-rose-500/20 text-rose-200")
                      }
                    >
                      {easy ? "Easy to undo" : "Hard to undo"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">{item.summary}</p>
                  <div className="pt-1">
                    <Link
                      href={item.route}
                      data-action={"open-loop2-shot-" + item.id}
                      onClick={() => audio.playUi("ui-click")}
                      className="inline-flex min-h-[44px] items-center rounded-xl border border-amber-400/50 bg-slate-950 px-3 text-xs font-semibold text-amber-200"
                    >
                      Try Live on Bridge →
                    </Link>
                  </div>
                </div>

                <div
                  className={
                    "grid gap-2.5 p-3 " +
                    (viewMode === "both" ? "grid-cols-2" : "grid-cols-1")
                  }
                >
                  {(viewMode === "both" || viewMode === "before") && (
                    <figure className="space-y-1.5">
                      <figcaption className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Before (Loop 1 Bridge)
                      </figcaption>
                      <img
                        src={item.before}
                        alt={"Before Loop 1 Bridge for " + item.title}
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 object-cover"
                      />
                    </figure>
                  )}

                  {(viewMode === "both" || viewMode === "after") && (
                    <figure className="space-y-1.5">
                      <figcaption className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                        After (Loop 2 Dressed)
                      </figcaption>
                      <img
                        src={item.after}
                        alt={"After Loop 2 screenshot for " + item.title}
                        className="w-full rounded-xl border border-emerald-500/35 bg-slate-950 object-cover"
                      />
                    </figure>
                  )}
                </div>
              </article>
            );
          })}
        </section>

        {/* Loop 1 Baseline Changes & 8-Deck Gallery */}
        <section className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-amber-400">
            Loop 1 Baseline · 8-Deck Gallery
          </h2>

          <div className="space-y-2">
            {manifest.changes.map((chg) => {
              const easy = chg.undo === "easy-to-undo";
              return (
                <div
                  key={chg.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/85 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-slate-100">{chg.summary}</p>
                    <span
                      className={
                        "shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold " +
                        (easy
                          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                          : "border-rose-500/40 bg-rose-500/15 text-rose-200")
                      }
                    >
                      {easy ? "Easy to undo" : "Hard to undo"}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] uppercase tracking-wider text-slate-500">
                    Lane: {chg.lane}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1">
            <button
              type="button"
              data-action="filter-showroom-all"
              onClick={() => {
                audio.playUi("ui-click");
                setSelectedDeck("all");
              }}
              className={
                "min-h-[44px] rounded-xl border px-3 text-xs font-semibold " +
                (selectedDeck === "all"
                  ? "border-sky-400 bg-sky-500/20 text-sky-100"
                  : "border-slate-800 bg-slate-900 text-slate-300")
              }
            >
              All 8
            </button>
            {DECKS.map((d) => (
              <button
                key={d.id}
                type="button"
                data-action={"filter-showroom-" + d.id}
                onClick={() => {
                  audio.playUi("ui-click");
                  setSelectedDeck(d.id);
                }}
                className={
                  "min-h-[44px] rounded-xl border px-2.5 text-xs font-semibold " +
                  (selectedDeck === d.id
                    ? "border-sky-400 bg-sky-500/20 text-sky-100"
                    : "border-slate-800 bg-slate-900 text-slate-300")
                }
              >
                D{d.number}
              </button>
            ))}
          </div>
        </section>

        {/* Deck Before/After Cards */}
        <section className="space-y-4">
          {visibleShots.map((shot) => {
            const deckRoute =
              shot.deckId === "showroom"
                ? "/showroom"
                : shot.deckId === "bins"
                ? "/bins"
                : shot.deckId === "bin-detail"
                ? "/bin/BIN-001"
                : "/deck/" + shot.deckId;

            return (
              <article
                key={shot.id}
                className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/80"
              >
                <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3.5 py-2.5">
                  <div>
                    <h3 className="text-sm font-bold text-slate-50">{shot.caption}</h3>
                    <p className="text-[11px] font-mono text-slate-400">{shot.viewport}</p>
                  </div>
                  <Link
                    href={deckRoute}
                    data-action={"visit-deck-" + shot.deckId}
                    onClick={() => audio.playUi("ui-click")}
                    className="flex min-h-[44px] items-center rounded-xl border border-amber-400/50 bg-slate-950 px-3 text-xs font-semibold text-amber-200"
                  >
                    Open Deck →
                  </Link>
                </div>

                <div
                  className={
                    "grid gap-2.5 p-3 " +
                    (viewMode === "both" ? "grid-cols-2" : "grid-cols-1")
                  }
                >
                  {(viewMode === "both" || viewMode === "before") && shot.before && (
                    <figure className="space-y-1.5">
                      <figcaption className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Before (Legacy 3080)
                      </figcaption>
                      <img
                        src={shot.before}
                        alt={"Before screenshot of " + shot.caption}
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 object-cover"
                      />
                    </figure>
                  )}

                  {(viewMode === "both" || viewMode === "after") && (
                    <figure className="space-y-1.5">
                      <figcaption className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                        After (v5 Shared 3D)
                      </figcaption>
                      <img
                        src={shot.after}
                        alt={"After screenshot of " + shot.caption}
                        className="w-full rounded-xl border border-emerald-500/35 bg-slate-950 object-cover"
                      />
                    </figure>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      </main>
    </div>
  );
}
