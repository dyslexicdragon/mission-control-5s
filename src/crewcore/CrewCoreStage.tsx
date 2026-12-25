"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { DECKS, type BotStatus, type CrewCard, type DeckId } from "@/contracts/loop1";
import { PANE_TIMING, type BridgeCrewMember } from "@/contracts/loop2";
import type { ExtendedAudioBus } from "@/audio/AudioBus";
import { WindowPane } from "@/panes/WindowPane";
import { usePaneState } from "@/panes/usePaneState";

export interface CoreBotSettings {
  displayName: string;
  roleSummary: string;
  voiceMode: "Text Only" | "Concise Brief" | "Detailed Log" | "Voice Relay";
  status: BotStatus;
  assignedDeck: DeckId;
  routines: {
    onDemandWake: boolean;
    showroomProof: boolean;
    silentTelemetry: boolean;
    escalationGuard: boolean;
  };
  routingScope: "Isolated Lane" | "Read-Only Audit" | "Crew Handoff" | "Bridge Escalation";
  maxFixRounds: 1 | 2 | 3;
  briefLength: "Compact" | "Standard";
  routingNote: string;
}

const STORAGE_KEY = "mc-core-bot-settings-v1";

function readStoredSettings(): Record<string, CoreBotSettings> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, CoreBotSettings>) : {};
  } catch {
    return {};
  }
}

function writeStoredSettings(map: Record<string, CoreBotSettings>): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    /* ignore quota errors */
  }
}

function defaultSettingsFor(member: BridgeCrewMember, botMeta?: CrewCard): CoreBotSettings {
  return {
    displayName: member.displayName,
    roleSummary: botMeta?.focus ?? member.currentTask ?? "Crew Station Specialist",
    voiceMode: "Text Only",
    status: member.status,
    assignedDeck: "bridge",
    routines: {
      onDemandWake: true,
      showroomProof: true,
      silentTelemetry: false,
      escalationGuard: true,
    },
    routingScope: "Isolated Lane",
    maxFixRounds: 2,
    briefLength: "Compact",
    routingNote: botMeta?.note ?? "Operating within isolated lane guardrails.",
  };
}

export interface CrewCoreStageProps {
  crew: BridgeCrewMember[];
  bots: CrewCard[];
  selectedBotId: string | null;
  onSelectBot: (botId: string | null) => void;
  reducedMotion: boolean;
  audio: ExtendedAudioBus;
}

const STATUS_BADGE_CLASS: Record<BotStatus, string> = {
  green: "border-emerald-400/60 bg-emerald-500/20 text-emerald-200",
  amber: "border-amber-400/60 bg-amber-500/20 text-amber-200",
  cyan: "border-sky-400/60 bg-sky-500/20 text-sky-200",
  slate: "border-slate-500/60 bg-slate-700/40 text-slate-200",
};

export function CrewCoreStage({
  crew,
  bots,
  selectedBotId,
  onSelectBot,
  reducedMotion,
  audio,
}: CrewCoreStageProps) {
  const leftPane = usePaneState({ reducedMotion });
  const rightPane = usePaneState({ reducedMotion });

  // Retain last active bot during close animation so WindowPane folds out smoothly before unmounting
  const [renderedBotId, setRenderedBotId] = useState<string | null>(selectedBotId);
  const [savedMap, setSavedMap] = useState<Record<string, CoreBotSettings>>({});
  const [draft, setDraft] = useState<CoreBotSettings | null>(null);
  const [savedNotice, setSavedNotice] = useState<"left" | "right" | null>(null);

  useEffect(() => {
    setSavedMap(readStoredSettings());
  }, []);

  const botMetaById = useMemo(() => {
    const map = new Map<string, CrewCard>();
    for (const b of bots) map.set(b.id, b);
    return map;
  }, [bots]);

  const activeMember = useMemo(
    () => (renderedBotId ? crew.find((c) => c.botId === renderedBotId) ?? null : null),
    [crew, renderedBotId]
  );

  // Sync WindowPane open/close state machine with selectedBotId
  useEffect(() => {
    if (selectedBotId) {
      setRenderedBotId(selectedBotId);
      const member = crew.find((c) => c.botId === selectedBotId);
      if (member) {
        const stored = savedMap[selectedBotId];
        setDraft(stored ?? defaultSettingsFor(member, botMetaById.get(selectedBotId)));
      }
      if (!leftPane.isOpenOrOpening) leftPane.open();
      if (!rightPane.isOpenOrOpening) rightPane.open();
    } else {
      if (leftPane.isOpenOrOpening) leftPane.close();
      if (rightPane.isOpenOrOpening) rightPane.close();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBotId]);

  // Clear renderedBotId once both panes finish closing
  useEffect(() => {
    if (!selectedBotId && leftPane.state === "closed" && rightPane.state === "closed") {
      setRenderedBotId(null);
      setDraft(null);
    }
  }, [selectedBotId, leftPane.state, rightPane.state]);

  const handlePickBot = useCallback(
    (botId: string) => {
      audio.unlock();
      audio.playUi("ui-click");
      if (selectedBotId === botId) {
        audio.playScene("panel-close-3d", "3d-moment");
        onSelectBot(null);
        return;
      }
      audio.playScene("panel-open-3d", "3d-moment");
      onSelectBot(botId);
    },
    [audio, selectedBotId, onSelectBot]
  );

  const handleDeselect = useCallback(() => {
    onSelectBot(null);
  }, [onSelectBot]);

  const handleSave = (side: "left" | "right") => {
    if (!activeMember || !draft) return;
    audio.playUi("ui-confirm");
    const next = { ...savedMap, [activeMember.botId]: draft };
    setSavedMap(next);
    writeStoredSettings(next);
    setSavedNotice(side);
    setTimeout(() => setSavedNotice((cur) => (cur === side ? null : cur)), 1800);
  };

  const handleReset = () => {
    if (!activeMember) return;
    audio.playUi("ui-click");
    const fresh = defaultSettingsFor(activeMember, botMetaById.get(activeMember.botId));
    setDraft(fresh);
    const next = { ...savedMap };
    delete next[activeMember.botId];
    setSavedMap(next);
    writeStoredSettings(next);
  };

  return (
    <div data-crew-core-stage className="pointer-events-none fixed inset-0 z-20">
      {/* Left Flanking Pillar WindowPane (unmounted completely when no bot is selected) */}
      {activeMember && draft && (
        <WindowPane
          paneId="core-pillar-left"
          moduleId="crew-roster"
          deckId="crew-computer"
          title={draft.displayName}
          subtitle="Left Pillar · Identity"
          defaultOpen={false}
          state={leftPane.state}
          reducedMotion={reducedMotion}
          animationAsset={null}
          openMs={PANE_TIMING.openMs}
          closeMs={PANE_TIMING.closeMs}
          onToggle={leftPane.toggle}
          onClose={handleDeselect}
          onAnimationEnd={leftPane.onAnimationEnd}
          audio={audio}
          placement="pillar-left"
          handleEscape={true}
        >
          <div className="space-y-2.5 text-xs">
            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Display Name
              </label>
              <input
                type="text"
                value={draft.displayName}
                onChange={(e) => setDraft({ ...draft, displayName: e.target.value })}
                className="min-h-[44px] w-full min-w-0 rounded-xl border border-slate-700 bg-slate-900 px-2.5 text-xs font-semibold text-slate-100 focus:border-violet-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Role Summary
              </label>
              <input
                type="text"
                value={draft.roleSummary}
                onChange={(e) => setDraft({ ...draft, roleSummary: e.target.value })}
                className="min-h-[44px] w-full min-w-0 rounded-xl border border-slate-700 bg-slate-900 px-2.5 text-xs font-semibold text-slate-100 focus:border-violet-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Voice / Mode
              </label>
              <select
                value={draft.voiceMode}
                onChange={(e) =>
                  setDraft({ ...draft, voiceMode: e.target.value as CoreBotSettings["voiceMode"] })
                }
                className="min-h-[44px] w-full min-w-0 rounded-xl border border-slate-700 bg-slate-900 px-2.5 text-xs font-semibold text-slate-100 focus:border-violet-400 focus:outline-none"
              >
                <option value="Text Only">Text Only</option>
                <option value="Concise Brief">Concise Brief</option>
                <option value="Detailed Log">Detailed Log</option>
                <option value="Voice Relay">Voice Relay</option>
              </select>
            </div>

            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Status
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {(["green", "amber", "cyan", "slate"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setDraft({ ...draft, status: st })}
                    className={
                      "min-h-[44px] rounded-xl border px-2 text-[11px] font-extrabold uppercase transition " +
                      (draft.status === st
                        ? STATUS_BADGE_CLASS[st]
                        : "border-slate-800 bg-slate-900/80 text-slate-400 hover:border-slate-600")
                    }
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Assigned Deck
              </label>
              <select
                value={draft.assignedDeck}
                onChange={(e) => setDraft({ ...draft, assignedDeck: e.target.value as DeckId })}
                className="min-h-[44px] w-full min-w-0 rounded-xl border border-slate-700 bg-slate-900 px-2.5 text-xs font-semibold text-slate-100 focus:border-violet-400 focus:outline-none"
              >
                {DECKS.map((d) => (
                  <option key={d.id} value={d.id}>
                    Deck {d.number}: {d.shortLabel}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 pt-1">
              <button
                type="button"
                data-action="core-save-left"
                onClick={() => handleSave("left")}
                className="min-h-[44px] flex-1 rounded-xl border border-violet-300/70 bg-violet-500/25 px-2.5 text-xs font-extrabold text-violet-50 hover:bg-violet-500/35"
              >
                {savedNotice === "left" ? "Saved ✓" : "Save"}
              </button>
              <button
                type="button"
                data-action="core-reset-left"
                onClick={handleReset}
                className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-900 px-2.5 text-xs font-bold text-slate-300 hover:border-slate-500"
              >
                Reset
              </button>
            </div>
          </div>
        </WindowPane>
      )}

      {/* Right Flanking Pillar WindowPane (unmounted completely when no bot is selected) */}
      {activeMember && draft && (
        <WindowPane
          paneId="core-pillar-right"
          moduleId="crew-computer-status"
          deckId="crew-computer"
          title="Routines & Routing"
          subtitle="Right Pillar · Controls"
          defaultOpen={false}
          state={rightPane.state}
          reducedMotion={reducedMotion}
          animationAsset={null}
          openMs={PANE_TIMING.openMs}
          closeMs={PANE_TIMING.closeMs}
          onToggle={rightPane.toggle}
          onClose={handleDeselect}
          onAnimationEnd={rightPane.onAnimationEnd}
          audio={audio}
          placement="pillar-right"
          handleEscape={false}
        >
          <div className="space-y-2.5 text-xs">
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Active Routines
              </p>
              <div className="space-y-1.5">
                {(
                  [
                    ["onDemandWake", "On-Demand Wake"],
                    ["showroomProof", "Showroom Visual Proof"],
                    ["silentTelemetry", "Silent Telemetry"],
                    ["escalationGuard", "Escalation Guard"],
                  ] as const
                ).map(([key, label]) => {
                  const on = draft.routines[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={on}
                      onClick={() =>
                        setDraft({
                          ...draft,
                          routines: { ...draft.routines, [key]: !on },
                        })
                      }
                      className={
                        "flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border px-2.5 text-left text-[11px] font-bold transition " +
                        (on
                          ? "border-sky-300/60 bg-sky-500/20 text-sky-100"
                          : "border-slate-800 bg-slate-900/80 text-slate-400")
                      }
                    >
                      <span className="truncate">{label}</span>
                      <span className="shrink-0 text-[10px] font-extrabold uppercase">
                        {on ? "ON" : "OFF"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Routing Scope
              </label>
              <select
                value={draft.routingScope}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    routingScope: e.target.value as CoreBotSettings["routingScope"],
                  })
                }
                className="min-h-[44px] w-full min-w-0 rounded-xl border border-slate-700 bg-slate-900 px-2.5 text-xs font-semibold text-slate-100 focus:border-sky-400 focus:outline-none"
              >
                <option value="Isolated Lane">Isolated Lane</option>
                <option value="Read-Only Audit">Read-Only Audit</option>
                <option value="Crew Handoff">Crew Handoff</option>
                <option value="Bridge Escalation">Bridge Escalation</option>
              </select>
            </div>

            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Max Fix Rounds
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {([1, 2, 3] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setDraft({ ...draft, maxFixRounds: n })}
                    className={
                      "min-h-[44px] rounded-xl border text-xs font-extrabold transition " +
                      (draft.maxFixRounds === n
                        ? "border-violet-300 bg-violet-500/25 text-violet-50"
                        : "border-slate-800 bg-slate-900/80 text-slate-400")
                    }
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Routing Note
              </label>
              <textarea
                rows={2}
                value={draft.routingNote}
                onChange={(e) => setDraft({ ...draft, routingNote: e.target.value })}
                className="w-full min-w-0 rounded-xl border border-slate-700 bg-slate-900 p-2 text-xs text-slate-100 focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5 pt-1">
              <button
                type="button"
                data-action="core-save-right"
                onClick={() => handleSave("right")}
                className="min-h-[44px] flex-1 rounded-xl border border-sky-300/70 bg-sky-500/25 px-2.5 text-xs font-extrabold text-sky-50 hover:bg-sky-500/35"
              >
                {savedNotice === "right" ? "Saved ✓" : "Save"}
              </button>
              <button
                type="button"
                data-action="core-reset-right"
                onClick={handleReset}
                className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-900 px-2.5 text-xs font-bold text-slate-300 hover:border-slate-500"
              >
                Reset
              </button>
            </div>
          </div>
        </WindowPane>
      )}

      {/* Compact Crew Selector Strip (sits cleanly above the bottom deck module bar) */}
      <div className="pointer-events-auto fixed inset-x-0 bottom-[60px] z-20 mx-auto w-[calc(100%-1rem)] max-w-2xl">
        <div className="flex items-center gap-1.5 rounded-2xl border border-violet-400/40 bg-slate-950/86 p-1.5 shadow-xl backdrop-blur-md">
          <div className="mc-pane-scroll flex flex-1 items-center gap-1.5 overflow-x-auto">
            {crew.map((m) => {
              const isSelected = m.botId === selectedBotId;
              return (
                <button
                  key={m.botId}
                  type="button"
                  data-core-crew-select={m.botId}
                  aria-pressed={isSelected}
                  onClick={() => handlePickBot(m.botId)}
                  className={
                    "flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold transition " +
                    (isSelected
                      ? "border-violet-300 bg-violet-500/30 text-violet-50 shadow shadow-violet-500/25"
                      : "border-slate-800 bg-slate-900/90 text-slate-200 hover:border-violet-400/50")
                  }
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{
                      backgroundColor:
                        m.status === "green"
                          ? "#34d399"
                          : m.status === "amber"
                          ? "#fbbf24"
                          : m.status === "cyan"
                          ? "#38bdf8"
                          : "#94a3b8",
                    }}
                  />
                  <span>{savedMap[m.botId]?.displayName ?? m.displayName}</span>
                </button>
              );
            })}
          </div>

          {selectedBotId && (
            <button
              type="button"
              data-action="core-deselect-bot"
              onClick={() => {
                audio.playUi("ui-click");
                audio.playScene("panel-close-3d", "3d-moment");
                onSelectBot(null);
              }}
              className="flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-rose-400/50 bg-rose-500/20 px-3 text-xs font-extrabold text-rose-100 hover:bg-rose-500/30"
            >
              Clear
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
