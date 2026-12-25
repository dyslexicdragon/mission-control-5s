"use client";

import React from "react";
import type { AudioBus } from "@/contracts/loop1";
import type { BridgeCrewMember } from "@/contracts/loop2";
import { StatusBeacon } from "./StatusBeacon";

export interface BridgeCrewProxiesProps {
  crew: BridgeCrewMember[];
  selectedBotId: string | null;
  reducedMotion: boolean;
  audio: AudioBus;
  onSelectCrew: (botId: string) => void;
}

export function BridgeCrewProxies({
  crew,
  selectedBotId,
  reducedMotion,
  audio,
  onSelectCrew,
}: BridgeCrewProxiesProps) {
  if (crew.length === 0) return null;

  return (
    <section
      aria-label="Bridge Crew Slots"
      data-bridge-crew-strip="true"
      className="pointer-events-auto mx-auto w-full px-1"
    >
      <div data-bridge-crew-list="true" className="mc-crew-strip-list">
        {crew.map((member) => {
          const selected = selectedBotId === member.botId;
          return (
            <button
              key={member.botId}
              type="button"
              data-bot-id={member.botId}
              data-action={"open-crew-" + member.botId}
              aria-pressed={selected}
              onClick={() => {
                audio.playUi("ui-click");
                onSelectCrew(member.botId);
              }}
              className={
                "flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-left text-xs font-semibold shadow-md backdrop-blur-md transition " +
                (selected
                  ? "border-amber-300 bg-amber-500/25 text-amber-50"
                  : "border-slate-700/85 bg-slate-950/82 text-slate-100 hover:border-amber-400/60")
              }
            >
              <span data-crew-tag-name="true" className="mc-crew-tag-name font-bold">{member.displayName}</span>
              <StatusBeacon
                botId={member.botId}
                state={member.beacon}
                reducedMotion={reducedMotion}
                showLabel={false}
              />
            </button>
          );
        })}
      </div>
    </section>
  );
}
