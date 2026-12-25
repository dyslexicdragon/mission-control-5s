"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { getAudioBus } from "@/audio/AudioBus";
import { getDiscoAudio } from "@/audio/discoAudio";

/** Showroom preview card for the Bridge Disco / Party Mode easter egg (generic groove only). */
export function ShowroomDiscoPreview() {
  const [on, setOn] = useState(false);

  useEffect(() => {
    return () => {
      getDiscoAudio().stop();
    };
  }, []);

  const toggle = () => {
    const audio = getAudioBus();
    audio.unlock();
    const next = !on;
    const disco = getDiscoAudio();
    if (next) disco.start(audio, { mode: "mock" });
    else disco.stop();
    audio.playUi("ui-click");
    setOn(next);
  };

  return (
    <section
      data-showroom-disco={on ? "on" : "off"}
      className={
        "rounded-2xl border p-3.5 shadow-lg transition " +
        (on
          ? "border-fuchsia-300/70 bg-gradient-to-br from-fuchsia-950/70 via-slate-950 to-sky-950/70 shadow-fuchsia-500/20"
          : "border-slate-800 bg-slate-900/70")
      }
    >
      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-fuchsia-300">Bridge Easter Egg</p>
      <h2 className="mt-0.5 text-sm font-extrabold text-slate-50">Bridge Disco Mode Preview</h2>
      <p className="mt-1 text-xs leading-relaxed text-slate-300">
        Flip the Bridge switch to Party Mode: a faceted mirror ball drops from the ceiling, colored
        lights sweep the floor, the crew leaves their stations to dance in the center, and a generic
        disco groove plays. Flip it back and everyone returns to work.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-action="toggle-showroom-disco"
          data-showroom-disco-toggle={on ? "on" : "off"}
          aria-pressed={on}
          aria-label={on ? "Stop disco preview" : "Play disco preview"}
          onClick={toggle}
          className={
            "flex min-h-[44px] items-center gap-2 rounded-xl border px-3 text-xs font-extrabold transition " +
            (on
              ? "border-fuchsia-300 bg-fuchsia-500/25 text-fuchsia-50 shadow-[0_0_14px_rgba(232,121,249,0.5)]"
              : "border-slate-600 bg-slate-950 text-slate-200 hover:border-fuchsia-400/60")
          }
        >
          <span aria-hidden="true">🪩</span>
          <span>{on ? "Party Mode Preview · ON" : "Party Mode Preview · OFF"}</span>
        </button>
        <Link
          href="/deck/bridge?mode=mock&disco=1"
          data-action="showroom-try-bridge-disco"
          onClick={() => getAudioBus().playUi("ui-click")}
          className="flex min-h-[44px] items-center rounded-xl border border-amber-400/60 bg-amber-500/15 px-3 text-xs font-bold text-amber-100 hover:bg-amber-500/25"
        >
          Try Disco on Bridge →
        </Link>
      </div>
    </section>
  );
}
