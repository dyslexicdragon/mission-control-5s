"use client";

import React, { useEffect, useState } from "react";
import type { ExtendedAudioBus } from "@/audio/AudioBus";
import { getDiscoAudio, type DiscoTransportState } from "@/audio/discoAudio";

export interface DiscoTransportBarProps {
  audio: ExtendedAudioBus;
  mode: string;
}

function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return String(m) + ":" + String(s).padStart(2, "0");
}

/**
 * Compact Bridge Disco transport bar (Prev, Rewind -10s, Scrub Bar, Fast Forward +10s,
 * Next, Track Selector). Strictly mounted ONLY while Bridge Disco Mode is active.
 */
export function DiscoTransportBar({ audio, mode }: DiscoTransportBarProps) {
  const disco = getDiscoAudio();
  const [state, setState] = useState<DiscoTransportState>(() => disco.getState());

  useEffect(() => {
    setState(disco.getState());
    return disco.subscribe(() => {
      setState(disco.getState());
    });
  }, [disco]);

  const ensureUnlocked = () => {
    audio.unlock();
    if (!disco.isPlaying()) {
      disco.start(audio, { mode });
    }
  };

  const handlePrev = () => {
    ensureUnlocked();
    audio.playUi("ui-click");
    disco.prevTrack(audio);
  };

  const handleRewind = () => {
    ensureUnlocked();
    audio.playUi("ui-click");
    disco.seekBy(-10);
  };

  const handleFastForward = () => {
    ensureUnlocked();
    audio.playUi("ui-click");
    disco.seekBy(10);
  };

  const handleNext = () => {
    ensureUnlocked();
    audio.playUi("ui-click");
    disco.nextTrack(audio);
  };

  const handleSelectTrack = (e: React.ChangeEvent<HTMLSelectElement>) => {
    ensureUnlocked();
    audio.playUi("ui-click");
    disco.selectTrack(e.target.value, audio);
  };

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    ensureUnlocked();
    disco.seekTo(Number(e.target.value));
  };

  const duration = Math.max(1, Math.round(state.durationSec));
  const current = Math.max(0, Math.min(duration, Math.round(state.currentTimeSec)));

  return (
    <div
      data-disco-transport="visible"
      aria-label="Disco Mode transport controls"
      className="pointer-events-auto mx-auto mt-1.5 w-full max-w-lg rounded-2xl border border-fuchsia-400/45 bg-slate-950/88 px-2.5 py-1.5 shadow-[0_0_20px_rgba(217,70,239,0.28)] backdrop-blur-md"
    >
      {/* Row 1: Compact transport buttons + track selector */}
      <div className="flex min-w-0 items-center gap-1">
        <button
          type="button"
          data-disco-control="prev"
          aria-label="Previous disco track"
          title="Previous track"
          onClick={handlePrev}
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-fuchsia-400/35 bg-fuchsia-950/50 text-sm text-fuchsia-100 transition hover:border-fuchsia-300 hover:bg-fuchsia-900/60"
        >
          ⏮
        </button>
        <button
          type="button"
          data-disco-control="rewind"
          aria-label="Rewind 10 seconds"
          title="Rewind 10s"
          onClick={handleRewind}
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-fuchsia-400/35 bg-fuchsia-950/50 text-sm text-fuchsia-100 transition hover:border-fuchsia-300 hover:bg-fuchsia-900/60"
        >
          ⏪
        </button>
        <button
          type="button"
          data-disco-control="fast-forward"
          aria-label="Fast forward 10 seconds"
          title="Fast forward 10s"
          onClick={handleFastForward}
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-fuchsia-400/35 bg-fuchsia-950/50 text-sm text-fuchsia-100 transition hover:border-fuchsia-300 hover:bg-fuchsia-900/60"
        >
          ⏩
        </button>
        <button
          type="button"
          data-disco-control="next"
          aria-label="Next disco track"
          title="Next track"
          onClick={handleNext}
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-fuchsia-400/35 bg-fuchsia-950/50 text-sm text-fuchsia-100 transition hover:border-fuchsia-300 hover:bg-fuchsia-900/60"
        >
          ⏭
        </button>

        <select
          data-disco-control="track-select"
          aria-label="Select disco track"
          value={state.currentTrack.id}
          onChange={handleSelectTrack}
          className="min-h-[44px] min-w-0 flex-1 truncate rounded-xl border border-sky-400/40 bg-slate-900/95 px-2.5 text-xs font-semibold text-sky-100 outline-none transition focus:border-fuchsia-300"
        >
          {state.tracks.map((track) => (
            <option key={track.id} value={track.id} className="bg-slate-950 text-slate-100">
              {track.title} ({track.bpm} BPM)
            </option>
          ))}
        </select>
      </div>

      {/* Row 2: Scrubbable progress bar + elapsed / duration */}
      <div className="mt-1 flex min-w-0 items-center gap-2 px-0.5">
        <span
          data-disco-time="current"
          className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-fuchsia-200"
        >
          {formatTime(current)}
        </span>
        <input
          type="range"
          data-disco-control="scrub"
          aria-label="Scrub disco track position"
          min={0}
          max={duration}
          step={1}
          value={current}
          onChange={handleScrub}
          className="h-2 min-w-0 flex-1 cursor-pointer accent-fuchsia-400"
        />
        <span
          data-disco-time="duration"
          className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-sky-200"
        >
          {formatTime(duration)}
        </span>
      </div>
    </div>
  );
}
