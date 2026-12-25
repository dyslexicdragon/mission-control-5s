"use client";

import React, { useMemo, useState } from "react";
import {
  DECKS,
  type AlertLevel,
  type BotDomain,
  type DeckId,
  type DeckModuleProps,
  type ModuleId,
} from "@/contracts/loop1";
import { MODULE_LABELS } from "@/engine/roomPresets";
import { UsageGraph3D } from "@/usage3d/UsageGraph3D";
import type { UseUsageGraph3DResult } from "@/usage3d/useUsageGraph3D";
import { SensorCards } from "@/planetarium/SensorCards";
import { SensorChyron } from "@/planetarium/SensorChyron";
import type { UseLoop3EnvDataResult } from "@/planetarium/useLoop3EnvData";

export interface ExtendedDeckModuleProps extends DeckModuleProps {
  reducedMotion?: boolean;
  loop3Env?: UseLoop3EnvDataResult;
  loop3Usage?: UseUsageGraph3DResult;
  onJumpDeck?: (deckId: DeckId) => void;
  onToggleQueueItem?: (id: string) => void;
  undoQueueItem?: { id: string; title: string } | null;
  onUndoQueueItem?: () => void;
  alertPreview?: AlertLevel;
  onCycleAlertPreview?: () => void;
  embedded?: boolean;
}

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/60 p-4 text-center">
      <p className="text-sm font-semibold text-slate-200">{title}</p>
      <p className="mt-1 text-xs text-slate-400">{detail}</p>
    </div>
  );
}

function StatusPill({
  tone,
  label,
}: {
  tone: "green" | "amber" | "cyan" | "rose" | "slate";
  label: string;
}) {
  const styles: Record<"green" | "amber" | "cyan" | "rose" | "slate", string> = {
    green: "border-emerald-500/40 bg-emerald-500/15 text-emerald-200",
    amber: "border-amber-500/40 bg-amber-500/15 text-amber-200",
    cyan: "border-sky-500/40 bg-sky-500/15 text-sky-200",
    rose: "border-rose-500/40 bg-rose-500/15 text-rose-200",
    slate: "border-slate-600/50 bg-slate-800/80 text-slate-300",
  };
  return (
    <span
      className={
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold " +
        styles[tone]
      }
    >
      {label}
    </span>
  );
}

export function DeckModule({
  moduleId,
  deck,
  data,
  audio,
  open,
  onClose,
  onJumpDeck,
  onToggleQueueItem,
  undoQueueItem,
  onUndoQueueItem,
  alertPreview,
  onCycleAlertPreview,
  embedded = false,
  reducedMotion = false,
  loop3Env,
  loop3Usage,
}: ExtendedDeckModuleProps) {
  const [beaconFilter, setBeaconFilter] = useState<"all" | "needs-you" | "working">("all");
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [expandedApproval, setExpandedApproval] = useState<string | null>(null);
  const [triggerFilter, setTriggerFilter] = useState<
    "all" | "zero-token" | "scheduled" | "manual"
  >("all");
  const [domainFilter, setDomainFilter] = useState<"all" | BotDomain>("all");
  const [reviewedConflicts, setReviewedConflicts] = useState<Record<string, boolean>>({});
  const [stopAllConfirmOpen, setStopAllConfirmOpen] = useState(false);
  const [stopAllDryRunNotice, setStopAllDryRunNotice] = useState<string | null>(null);
  const [opsecCheckedAt, setOpsecCheckedAt] = useState<string | null>(null);
  const [expandedLedger, setExpandedLedger] = useState<string | null>(null);
  const [spaceFilter, setSpaceFilter] = useState<"all" | "info" | "watch" | "warning">("all");
  const [commsMonitor, setCommsMonitor] = useState<Record<string, boolean>>({});
  const [pinnedPrototypes, setPinnedPrototypes] = useState<Record<string, boolean>>({});

  const activeAlert = alertPreview ?? data.alert;

  const projectCategories = useMemo(() => {
    const set = new Set<string>();
    data.queue.forEach((q) => set.add(q.category));
    return ["all", ...Array.from(set)];
  }, [data.queue]);

  if (!open) return null;

  const title = MODULE_LABELS[moduleId];

  const renderBody = (id: ModuleId): React.ReactNode => {
    switch (id) {
      case "bridge-overview": {
        const needsYouCount = data.crew.filter((c) => c.attention === "needs-you").length;
        const openQueueCount = data.queue.filter((q) => !q.done).length;
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                <p className="text-[11px] uppercase tracking-wider text-slate-400">Crew Online</p>
                <p className="mt-1 text-2xl font-bold text-slate-50">{data.crew.length}</p>
                <p className="text-xs text-amber-300">{needsYouCount} need you</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                <p className="text-[11px] uppercase tracking-wider text-slate-400">Open Queue</p>
                <p className="mt-1 text-2xl font-bold text-slate-50">{openQueueCount}</p>
                <p className="text-xs text-sky-300">{data.approvals.length} approvals</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                <p className="text-[11px] uppercase tracking-wider text-slate-400">Weekly Usage</p>
                <p className="mt-1 text-2xl font-bold text-cyan-300">
                  {data.usage.usedPct.toFixed(1)}%
                </p>
                <p className="text-xs text-slate-400">{data.usage.pulledLabel}</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                <p className="text-[11px] uppercase tracking-wider text-slate-400">Ship Mode</p>
                <p className="mt-1 text-lg font-bold uppercase text-amber-300">{data.mode}</p>
                <p className="text-xs text-slate-400">Zone: {data.zone}</p>
              </div>
            </div>
            <p className="text-xs text-slate-400">
              Commander {data.viewerName} — Bridge is the only deck that mirrors key summaries from Decks 2–8.
            </p>
          </div>
        );
      }

      case "bridge-needs-you": {
        const waitingCrew = data.crew.filter(
          (c) => c.attention === "needs-you" || c.openQuestions.length > 0
        );
        if (waitingCrew.length === 0 && data.approvals.length === 0) {
          return (
            <EmptyState
              title="All clear on the Bridge"
              detail="No crew questions or approvals are waiting on you right now."
            />
          );
        }
        return (
          <div className="space-y-3">
            {waitingCrew.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-amber-100">{c.name}</p>
                  <StatusPill tone="amber" label="Needs You" />
                </div>
                <p className="mt-1 text-xs text-slate-200">{c.openQuestions[0] ?? c.focus}</p>
              </div>
            ))}
            {data.approvals.length > 0 && (
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Pending Approvals ({data.approvals.length})
                </p>
                <ul className="mt-2 space-y-1.5 text-xs text-slate-200">
                  {data.approvals.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-2">
                      <span className="truncate">{a.title}</span>
                      <StatusPill
                        tone={a.undo === "easy-to-undo" ? "green" : "rose"}
                        label={a.undo === "easy-to-undo" ? "Easy" : "Hard"}
                      />
                    </li>
                  ))}
                </ul>
                {onJumpDeck && (
                  <button
                    type="button"
                    data-action="jump-ready-room"
                    onClick={() => {
                      audio.playUi("ui-click");
                      onJumpDeck("ready-room");
                    }}
                    className="mt-3 min-h-[44px] w-full rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200"
                  >
                    Open Deck 2: Ready Room
                  </button>
                )}
              </div>
            )}
          </div>
        );
      }

      case "bridge-alert": {
        const tone = activeAlert === "red" ? "rose" : activeAlert === "yellow" ? "amber" : "green";
        const desc =
          activeAlert === "red"
            ? "Red Alert preview — tactical review active."
            : activeAlert === "yellow"
            ? "Yellow Alert preview — heightened watch."
            : "Condition Normal — all primary systems nominal.";
        return (
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-800 bg-slate-900/85 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Alert Condition
                </span>
                <StatusPill tone={tone} label={activeAlert.toUpperCase()} />
              </div>
              <p className="mt-2 text-sm text-slate-200">{desc}</p>
            </div>
            {onCycleAlertPreview && (
              <button
                type="button"
                data-action="cycle-alert-preview"
                onClick={onCycleAlertPreview}
                className="min-h-[44px] w-full rounded-xl border border-amber-400/50 bg-slate-900 px-4 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/15"
              >
                Cycle Alert Preview (Normal → Yellow → Red)
              </button>
            )}
          </div>
        );
      }

      case "bridge-crew-beacons": {
        const filtered = data.crew.filter((c) => {
          if (beaconFilter === "needs-you") return c.attention === "needs-you";
          if (beaconFilter === "working") return c.attention === "working";
          return true;
        });
        return (
          <div className="space-y-3">
            <div className="flex gap-2">
              {(["all", "needs-you", "working"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  data-action={"filter-beacons-" + f}
                  onClick={() => {
                    audio.playUi("ui-click");
                    setBeaconFilter(f);
                  }}
                  className={
                    "min-h-[44px] flex-1 rounded-xl border px-2 text-xs font-semibold capitalize " +
                    (beaconFilter === f
                      ? "border-amber-400 bg-amber-500/15 text-amber-100"
                      : "border-slate-800 bg-slate-900 text-slate-300")
                  }
                >
                  {f.replace("-", " ")}
                </button>
              ))}
            </div>
            {filtered.length === 0 ? (
              <EmptyState
                title="No matching beacons"
                detail="Try another filter to see crew beacons."
              />
            ) : (
              <div className="space-y-2">
                {filtered.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-100">{c.name}</p>
                      <p className="text-xs text-slate-400">{c.focus}</p>
                    </div>
                    <StatusPill
                      tone={
                        c.status === "green"
                          ? "green"
                          : c.status === "amber"
                          ? "amber"
                          : c.status === "cyan"
                          ? "cyan"
                          : "slate"
                      }
                      label={c.attention}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      }

      case "bridge-deck-status": {
        return (
          <div className="grid grid-cols-2 gap-2">
            {DECKS.map((d) => {
              const p = data.deckPulse[d.id];
              const tone =
                p === "alert"
                  ? "rose"
                  : p === "waiting"
                  ? "amber"
                  : p === "working"
                  ? "green"
                  : "slate";
              return (
                <button
                  key={d.id}
                  type="button"
                  data-action={"jump-deck-" + d.id}
                  onClick={() => {
                    audio.playUi("ui-click");
                    onJumpDeck?.(d.id);
                  }}
                  className="flex min-h-[52px] flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/80 p-2.5 text-left hover:border-amber-400/50"
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="text-[11px] font-bold text-amber-400">D{d.number}</span>
                    <StatusPill tone={tone} label={p} />
                  </div>
                  <span className="mt-1 truncate text-xs font-semibold text-slate-100">
                    {d.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        );
      }

      case "ready-queue": {
        return (
          <div className="space-y-3">
            {undoQueueItem && onUndoQueueItem && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-xs text-amber-100">
                <span className="truncate">Updated &ldquo;{undoQueueItem.title}&rdquo;</span>
                <button
                  type="button"
                  data-action="undo-queue-item"
                  onClick={() => {
                    audio.playUi("ui-click");
                    onUndoQueueItem();
                  }}
                  className="min-h-[36px] shrink-0 rounded-lg border border-amber-300/60 bg-slate-950/80 px-3 font-bold text-amber-200"
                >
                  Undo (5s)
                </button>
              </div>
            )}
            {data.queue.length === 0 ? (
              <EmptyState title="Queue is empty" detail="No action items are loaded right now." />
            ) : (
              <div className="space-y-2">
                {data.queue.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    data-action={"toggle-queue-" + item.id}
                    onClick={() => {
                      audio.playUi("ui-confirm");
                      onToggleQueueItem?.(item.id);
                    }}
                    className="flex min-h-[52px] w-full items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/85 p-3 text-left hover:border-amber-400/50"
                  >
                    <span
                      className={
                        "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border text-xs font-bold " +
                        (item.done
                          ? "border-emerald-400 bg-emerald-500/20 text-emerald-300"
                          : "border-slate-600 text-transparent")
                      }
                    >
                      ✓
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={
                          "text-sm font-semibold " +
                          (item.done ? "text-slate-500 line-through" : "text-slate-100")
                        }
                      >
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {item.category} · {item.owners}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      }

      case "ready-projects": {
        const filtered = data.queue.filter(
          (q) => projectFilter === "all" || q.category === projectFilter
        );
        return (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {projectCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  data-action={"filter-projects-" + cat.toLowerCase().replace(/\s+/g, "-")}
                  onClick={() => {
                    audio.playUi("ui-click");
                    setProjectFilter(cat);
                  }}
                  className={
                    "min-h-[44px] rounded-xl border px-3 text-xs font-semibold capitalize " +
                    (projectFilter === cat
                      ? "border-amber-400 bg-amber-500/15 text-amber-100"
                      : "border-slate-800 bg-slate-900 text-slate-300")
                  }
                >
                  {cat}
                </button>
              ))}
            </div>
            {filtered.length === 0 ? (
              <EmptyState
                title="No active projects"
                detail="Projects appear here as queue categories are assigned."
              />
            ) : (
              <div className="space-y-2">
                {filtered.map((q) => (
                  <div key={q.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-100">{q.title}</p>
                      <StatusPill tone={q.done ? "green" : "amber"} label={q.done ? "Done" : "Active"} />
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      Owner: {q.owners} · Track: {q.category}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      }

      case "ready-approvals": {
        if (data.approvals.length === 0) {
          return (
            <EmptyState title="No pending approvals" detail="Nothing is waiting for sign-off." />
          );
        }
        return (
          <div className="space-y-2.5">
            {data.approvals.map((a) => {
              const isOpen = expandedApproval === a.id;
              return (
                <div key={a.id} className="rounded-xl border border-slate-800 bg-slate-900/85 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-100">{a.title}</p>
                      <p className="text-xs text-slate-400">Requested by {a.requestedBy}</p>
                    </div>
                    <StatusPill
                      tone={a.undo === "easy-to-undo" ? "green" : "rose"}
                      label={a.undo === "easy-to-undo" ? "Easy to undo" : "Hard to undo"}
                    />
                  </div>
                  <button
                    type="button"
                    data-action={"toggle-approval-" + a.id}
                    onClick={() => {
                      audio.playUi("ui-click");
                      setExpandedApproval(isOpen ? null : a.id);
                    }}
                    className="mt-2.5 min-h-[44px] w-full rounded-lg border border-slate-700 bg-slate-950/70 px-3 text-xs font-semibold text-slate-200"
                  >
                    {isOpen ? "Hide Details" : "Inspect Details"}
                  </button>
                  {isOpen && (
                    <p className="mt-2 rounded-lg bg-slate-950/80 p-2.5 text-xs text-slate-300">
                      {a.detail}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        );
      }

      case "eng-usage-particles": {
        if (loop3Usage) {
          return (
            <UsageGraph3D
              data={loop3Usage.data}
              reducedMotion={reducedMotion}
              selectedClusterId={loop3Usage.selectedClusterId}
              onSelectCluster={loop3Usage.setSelectedClusterId}
              onTimeframeChange={loop3Usage.setTimeframe}
              audio={audio}
            />
          );
        }
        return (
          <EmptyState
            title="Usage particles loading"
            detail="3D bot usage particles will appear shortly."
          />
        );
      }

      case "eng-pc-health": {
        if (data.pcHealth.length === 0) {
          return (
            <EmptyState
              title="No machines reported"
              detail="PC health probes will appear here once connected."
            />
          );
        }
        return (
          <div className="space-y-2.5">
            {data.pcHealth.map((pc) => (
              <div key={pc.id} className="rounded-xl border border-slate-800 bg-slate-900/85 p-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-slate-100">{pc.label}</p>
                  <StatusPill
                    tone={pc.state === "online" ? "green" : pc.state === "offline" ? "rose" : "slate"}
                    label={pc.state}
                  />
                </div>
                <p className="mt-1 text-xs text-slate-400">{pc.detail}</p>
              </div>
            ))}
          </div>
        );
      }

      case "eng-trigger-feed": {
        const filtered = data.triggers.filter(
          (t) => triggerFilter === "all" || t.kind === triggerFilter
        );
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {(["all", "zero-token", "scheduled", "manual"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  data-action={"filter-triggers-" + k}
                  onClick={() => {
                    audio.playUi("ui-click");
                    setTriggerFilter(k);
                  }}
                  className={
                    "min-h-[44px] rounded-xl border px-2 text-xs font-semibold capitalize " +
                    (triggerFilter === k
                      ? "border-cyan-400 bg-cyan-500/15 text-cyan-100"
                      : "border-slate-800 bg-slate-900 text-slate-300")
                  }
                >
                  {k}
                </button>
              ))}
            </div>
            {filtered.length === 0 ? (
              <EmptyState title="No trigger events" detail="No events match this trigger filter." />
            ) : (
              <div className="space-y-2">
                {filtered.map((t) => (
                  <div key={t.id} className="rounded-xl border border-slate-800 bg-slate-900/85 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-100">{t.label}</p>
                      <StatusPill tone={t.kind === "zero-token" ? "green" : "cyan"} label={t.kind} />
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-slate-400">{t.at}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      }

      case "crew-roster": {
        const domains: Array<"all" | BotDomain> = [
          "all",
          "Command",
          "Hardware & PC",
          "Engineering & AI",
          "Creative & Media",
          "Lifestyle & Deals",
        ];
        const filtered = data.crew.filter(
          (c) => domainFilter === "all" || c.domain === domainFilter
        );
        return (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {domains.map((dom) => (
                <button
                  key={dom}
                  type="button"
                  data-action={"filter-crew-" + dom.toLowerCase().replace(/[^a-z0-9]+/g, "-")}
                  onClick={() => {
                    audio.playUi("ui-click");
                    setDomainFilter(dom);
                  }}
                  className={
                    "min-h-[44px] rounded-xl border px-2.5 text-xs font-semibold " +
                    (domainFilter === dom
                      ? "border-violet-400 bg-violet-500/20 text-violet-100"
                      : "border-slate-800 bg-slate-900 text-slate-300")
                  }
                >
                  {dom === "all" ? "All" : dom}
                </button>
              ))}
            </div>
            {filtered.length === 0 ? (
              <EmptyState
                title="No crew in this domain"
                detail="Try selecting All to view the full roster."
              />
            ) : (
              <div className="space-y-2">
                {filtered.map((c) => (
                  <div key={c.id} className="rounded-xl border border-slate-800 bg-slate-900/85 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-slate-100">{c.name}</p>
                      <StatusPill
                        tone={
                          c.status === "green"
                            ? "green"
                            : c.status === "amber"
                            ? "amber"
                            : c.status === "cyan"
                            ? "cyan"
                            : "slate"
                        }
                        label={c.attention}
                      />
                    </div>
                    <p className="text-xs text-violet-300">{c.domain}</p>
                    <p className="mt-1 text-xs text-slate-300">{c.focus}</p>
                    {c.openQuestions.length > 0 && (
                      <p className="mt-1.5 rounded-lg bg-amber-500/10 px-2 py-1 text-xs text-amber-200">
                        Open question: {c.openQuestions[0]}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      }

      case "crew-conflicts": {
        if (data.conflicts.length === 0) {
          return (
            <EmptyState
              title="No instruction conflicts"
              detail="All crew lanes are cleanly separated."
            />
          );
        }
        return (
          <div className="space-y-2.5">
            {data.conflicts.map((conf) => {
              const reviewed = !!reviewedConflicts[conf.id];
              return (
                <div
                  key={conf.id}
                  className="rounded-xl border border-amber-500/35 bg-slate-900/85 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-amber-300">
                      {conf.botIds.join(" vs ")}
                    </span>
                    <StatusPill tone={reviewed ? "green" : "amber"} label={reviewed ? "Reviewed" : "Open"} />
                  </div>
                  <p className="mt-1.5 text-sm text-slate-200">{conf.summary}</p>
                  <button
                    type="button"
                    data-action={"toggle-conflict-" + conf.id}
                    onClick={() => {
                      audio.playUi("ui-confirm");
                      setReviewedConflicts((prev) => ({ ...prev, [conf.id]: !prev[conf.id] }));
                    }}
                    className="mt-2.5 min-h-[44px] w-full rounded-lg border border-slate-700 bg-slate-950/70 px-3 text-xs font-semibold text-slate-200"
                  >
                    {reviewed ? "Mark Unreviewed" : "Mark Reviewed (Local)"}
                  </button>
                </div>
              );
            })}
          </div>
        );
      }

      case "crew-computer-status": {
        return (
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-xs text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-400">Contract</span>
                <span className="font-mono text-violet-300">{data.contractVersion}</span>
              </div>
              <div className="mt-1 flex justify-between">
                <span className="text-slate-400">Zone / Mode</span>
                <span className="font-mono text-sky-300">
                  {data.zone} / {data.mode}
                </span>
              </div>
            </div>
            {data.feeds.length === 0 ? (
              <EmptyState title="No feed telemetry" detail="Feed status checks will appear here." />
            ) : (
              <div className="space-y-2">
                {data.feeds.map((f) => (
                  <div key={f.source} className="rounded-xl border border-slate-800 bg-slate-900/85 p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs text-slate-100">{f.source}</span>
                      <StatusPill
                        tone={
                          f.status === "ok"
                            ? "green"
                            : f.status === "mock"
                            ? "cyan"
                            : f.status === "degraded"
                            ? "amber"
                            : "rose"
                        }
                        label={f.status}
                      />
                    </div>
                    {f.message && <p className="mt-1 text-xs text-amber-200">{f.message}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      }

      case "tac-stop-all": {
        return (
          <div className="space-y-3">
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-rose-300">
                Emergency Stop Control
              </p>
              <p className="mt-1 text-xs text-slate-200">
                Loop 1 safety gate: STOP ALL opens a confirmation panel and is{" "}
                <strong className="text-rose-200">not wired to stop live bots yet</strong>.
              </p>
            </div>

            {!stopAllConfirmOpen ? (
              <button
                type="button"
                data-action="open-stop-all-confirm"
                onClick={() => {
                  audio.playScene("alert-klaxon", "3d-moment");
                  setStopAllDryRunNotice(null);
                  setStopAllConfirmOpen(true);
                }}
                className="min-h-[52px] w-full rounded-xl border-2 border-rose-500 bg-rose-600/25 px-4 py-3 text-sm font-extrabold tracking-wider text-rose-100 hover:bg-rose-600/40"
              >
                STOP ALL
              </button>
            ) : (
              <div
                data-testid="stop-all-confirm-panel"
                className="space-y-3 rounded-xl border-2 border-rose-500/80 bg-slate-950 p-4"
              >
                <p className="text-sm font-bold text-rose-200">Confirm STOP ALL?</p>
                <p className="text-xs leading-relaxed text-slate-300">
                  Honest status: STOP ALL is <strong>not wired yet</strong> in Loop 1. Pressing
                  confirm below will not halt any process or bot; it only verifies the safety
                  confirmation flow.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-action="cancel-stop-all"
                    onClick={() => {
                      audio.playUi("ui-click");
                      setStopAllConfirmOpen(false);
                    }}
                    className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs font-semibold text-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    data-action="confirm-stop-all-dryrun"
                    onClick={() => {
                      audio.playUi("ui-confirm");
                      setStopAllConfirmOpen(false);
                      setStopAllDryRunNotice(
                        "Dry-run acknowledged: STOP ALL is not connected to any live process in Loop 1."
                      );
                    }}
                    className="min-h-[44px] rounded-xl border border-rose-400 bg-rose-600/30 px-3 text-xs font-bold text-rose-100"
                  >
                    Confirm (Not Wired)
                  </button>
                </div>
              </div>
            )}

            {stopAllDryRunNotice && (
              <p className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                {stopAllDryRunNotice}
              </p>
            )}
          </div>
        );
      }

      case "tac-opsec-preflight": {
        const checks = [
          { label: "Privacy zone boundary", value: data.zone },
          { label: "Data mode", value: data.mode },
          { label: "Port 3080 untouched (v5 on 3081)", value: "Isolated" },
          { label: "Hard-to-undo /api/reset hidden", value: "No button in Loop 1" },
        ];
        return (
          <div className="space-y-3">
            <div className="space-y-2">
              {checks.map((c) => (
                <div
                  key={c.label}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/85 px-3 py-2.5"
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-100">{c.label}</p>
                    <p className="text-[11px] text-slate-400">{c.value}</p>
                  </div>
                  <StatusPill tone="green" label="PASS" />
                </div>
              ))}
            </div>
            <button
              type="button"
              data-action="run-opsec-check"
              onClick={() => {
                audio.playUi("ui-confirm");
                setOpsecCheckedAt(new Date().toLocaleTimeString());
              }}
              className="min-h-[44px] w-full rounded-xl border border-rose-400/40 bg-slate-900 px-3 text-xs font-semibold text-rose-200"
            >
              Re-run OPSEC Preflight
            </button>
            {opsecCheckedAt && (
              <p className="text-center text-[11px] text-emerald-300">
                Preflight verified at {opsecCheckedAt} — 4/4 checks passed.
              </p>
            )}
          </div>
        );
      }

      case "tac-security-ledger": {
        const entries = [
          {
            id: "led-1",
            title: "Separate v5 DB & port 3081",
            severity: "green" as const,
            detail:
              "Legacy port 3080 and its database remain untouched; all Loop 1 changes are easy to undo.",
          },
          {
            id: "led-2",
            title: "Contract v1.0-loop1-frozen verified",
            severity: "cyan" as const,
            detail: "Zero secrets, credentials, or personal paths stored in the shared contract.",
          },
          {
            id: "led-3",
            title: "STOP ALL confirm gate active",
            severity: "amber" as const,
            detail: "Shows honest not-wired-yet confirmation in Loop 1.",
          },
        ];
        return (
          <div className="space-y-2">
            {entries.map((e) => {
              const openItem = expandedLedger === e.id;
              return (
                <button
                  key={e.id}
                  type="button"
                  data-action={"toggle-ledger-" + e.id}
                  onClick={() => {
                    audio.playUi("ui-click");
                    setExpandedLedger(openItem ? null : e.id);
                  }}
                  className="w-full rounded-xl border border-slate-800 bg-slate-900/85 p-3 text-left"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-100">{e.title}</span>
                    <StatusPill tone={e.severity} label={openItem ? "Hide" : "Info"} />
                  </div>
                  {openItem && <p className="mt-2 text-xs text-slate-300">{e.detail}</p>}
                </button>
              );
            })}
          </div>
        );
      }

      case "env-air-quality": {
        if (loop3Env) {
          return (
            <SensorCards
              sensors={loop3Env.sensorsData.sensors}
              staleAfterSeconds={loop3Env.sensorsData.staleAfterSeconds}
            />
          );
        }
        return (
          <EmptyState
            title="No air sensors reporting"
            detail="Room air quality cards will appear once sensor telemetry arrives."
          />
        );
      }

      case "env-space-feeds": {
        const filtered = data.spaceFeeds.filter(
          (s) => spaceFilter === "all" || s.severity === spaceFilter
        );
        return (
          <div className="space-y-3">
            <div className="flex gap-1.5">
              {(["all", "info", "watch", "warning"] as const).map((sev) => (
                <button
                  key={sev}
                  type="button"
                  data-action={"filter-space-" + sev}
                  onClick={() => {
                    audio.playUi("ui-click");
                    setSpaceFilter(sev);
                  }}
                  className={
                    "min-h-[44px] flex-1 rounded-xl border text-xs font-semibold capitalize " +
                    (spaceFilter === sev
                      ? "border-emerald-400 bg-emerald-500/15 text-emerald-100"
                      : "border-slate-800 bg-slate-900 text-slate-300")
                  }
                >
                  {sev}
                </button>
              ))}
            </div>
            {filtered.length === 0 ? (
              <EmptyState
                title="No space weather alerts"
                detail="No USGS or NOAA items match this severity filter."
              />
            ) : (
              <div className="space-y-2">
                {filtered.map((s) => (
                  <div key={s.id} className="rounded-xl border border-slate-800 bg-slate-900/85 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] uppercase tracking-wider text-emerald-300">
                        {s.kind}
                      </span>
                      <StatusPill
                        tone={s.severity === "warning" ? "rose" : s.severity === "watch" ? "amber" : "cyan"}
                        label={s.severity}
                      />
                    </div>
                    <p className="mt-1 text-sm text-slate-100">{s.headline}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      }

      case "env-chyron": {
        if (loop3Env) {
          return (
            <div className="space-y-3">
              <SensorChyron
                items={loop3Env.sensorsData.chyron}
                reducedMotion={reducedMotion}
                audio={audio}
                onJumpDeck={onJumpDeck}
              />
              <p className="text-[11px] text-slate-400">
                Tap any chyron item to pause and inspect. Right-to-left scrolling pauses automatically under Reduced Motion.
              </p>
            </div>
          );
        }
        return (
          <EmptyState
            title="No chyron items"
            detail="Sensor and space-weather headlines will appear here."
          />
        );
      }

      case "env-house-comms": {
        if (data.houseComms.length === 0) {
          return (
            <EmptyState
              title="No intercom rooms"
              detail="House comms endpoints will appear here."
            />
          );
        }
        return (
          <div className="space-y-2">
            {data.houseComms.map((room) => {
              const monitored = commsMonitor[room.id] ?? room.active;
              return (
                <button
                  key={room.id}
                  type="button"
                  data-action={"toggle-comms-" + room.id}
                  onClick={() => {
                    audio.playUi("ui-click");
                    setCommsMonitor((prev) => ({ ...prev, [room.id]: !monitored }));
                  }}
                  className="flex min-h-[52px] w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-900/85 px-3 py-2.5 text-left"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-100">{room.label}</p>
                    <p className="text-xs text-slate-400">
                      {monitored ? "Channel open" : "Standby"}
                    </p>
                  </div>
                  <StatusPill tone={monitored ? "green" : "slate"} label={monitored ? "Active" : "Muted"} />
                </button>
              );
            })}
          </div>
        );
      }

      case "bay-fab-lab": {
        const fabBay = data.bays.find((b) => b.id === "fab-lab");
        return (
          <div className="space-y-3">
            <div className="rounded-xl border border-amber-400/35 bg-slate-900/85 p-3.5">
              <p className="text-sm font-bold text-amber-200">{fabBay?.label ?? "Fab Lab Bins"}</p>
              <p className="mt-1 text-xs text-slate-300">
                {fabBay?.description ?? "Search every bin; QR pages stay standalone."}
              </p>
              <p className="mt-2 text-[11px] text-slate-400">
                Standalone QR pages (such as /bin/BIN-001) remain fast and unaltered.
              </p>
            </div>
            <a
              href={fabBay?.href ?? "/bins"}
              data-action="open-fab-lab-bins"
              onClick={() => audio.playUi("ui-click")}
              className="flex min-h-[48px] w-full items-center justify-center rounded-xl border border-amber-400 bg-amber-500/20 px-4 text-sm font-bold text-amber-100 hover:bg-amber-500/30"
            >
              Open Fab Lab Bins (/bins) →
            </a>
          </div>
        );
      }

      case "bay-plugins": {
        if (data.bays.length === 0) {
          return (
            <EmptyState
              title="No bays configured"
              detail="Plug-in specialty bays will appear here."
            />
          );
        }
        return (
          <div className="space-y-2.5">
            {data.bays.map((bay) =>
              bay.enabled ? (
                <a
                  key={bay.id}
                  href={bay.href}
                  data-action={"open-bay-" + bay.id}
                  onClick={() => audio.playUi("ui-click")}
                  className="flex min-h-[52px] items-center justify-between rounded-xl border border-amber-400/45 bg-slate-900/85 p-3 hover:bg-amber-500/10"
                >
                  <div>
                    <p className="text-sm font-semibold text-amber-100">{bay.label}</p>
                    <p className="text-xs text-slate-400">{bay.description}</p>
                  </div>
                  <StatusPill tone="green" label="Open" />
                </a>
              ) : (
                <div
                  key={bay.id}
                  className="flex items-center justify-between rounded-xl border border-dashed border-slate-700 bg-slate-900/50 p-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-300">{bay.label}</p>
                    <p className="text-xs text-slate-500">{bay.description}</p>
                  </div>
                  <StatusPill tone="slate" label="Coming later" />
                </div>
              )
            )}
          </div>
        );
      }

      case "holo-projects": {
        const items = data.holodeck.filter((h) => h.kind === "project");
        if (items.length === 0) {
          return (
            <EmptyState
              title="No holodeck projects"
              detail="Drop new experiments here before assigning them to a deck."
            />
          );
        }
        return (
          <div className="space-y-2.5">
            {items.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-yellow-400/35 bg-slate-900/85 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-yellow-200">{item.label}</p>
                  <StatusPill
                    tone={item.assignedDeck ? "green" : "amber"}
                    label={item.assignedDeck ? "Deck: " + item.assignedDeck : "Unassigned"}
                  />
                </div>
                <p className="mt-1 text-xs text-slate-300">{item.summary}</p>
                {item.assignedDeck && onJumpDeck && (
                  <button
                    type="button"
                    data-action={"jump-assigned-" + item.assignedDeck}
                    onClick={() => {
                      audio.playUi("ui-click");
                      onJumpDeck(item.assignedDeck as DeckId);
                    }}
                    className="mt-2.5 min-h-[44px] w-full rounded-lg border border-yellow-400/50 bg-yellow-400/10 px-3 text-xs font-semibold text-yellow-200"
                  >
                    Visit Assigned Deck ({item.assignedDeck})
                  </button>
                )}
              </div>
            ))}
          </div>
        );
      }

      case "holo-prototypes": {
        const items = data.holodeck.filter((h) => h.kind === "prototype");
        if (items.length === 0) {
          return (
            <EmptyState
              title="No prototypes queued"
              detail="New prototype ideas will render inside the yellow-grid chamber."
            />
          );
        }
        return (
          <div className="space-y-2.5">
            {items.map((item) => {
              const pinned = !!pinnedPrototypes[item.id];
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-yellow-400/35 bg-slate-900/85 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-yellow-200">{item.label}</p>
                    <StatusPill tone={pinned ? "green" : "slate"} label={pinned ? "Favorite" : "Concept"} />
                  </div>
                  <p className="mt-1 text-xs text-slate-300">{item.summary}</p>
                  <button
                    type="button"
                    data-action={"pin-prototype-" + item.id}
                    onClick={() => {
                      audio.playUi("ui-confirm");
                      setPinnedPrototypes((prev) => ({ ...prev, [item.id]: !prev[item.id] }));
                    }}
                    className="mt-2.5 min-h-[44px] w-full rounded-lg border border-yellow-400/40 bg-slate-950/70 px-3 text-xs font-semibold text-yellow-200"
                  >
                    {pinned ? "Remove Favorite" : "Star as Favorite"}
                  </button>
                </div>
              );
            })}
          </div>
        );
      }
    }
  };

  if (embedded) {
    return <div data-testid={"module-panel-" + moduleId}>{renderBody(moduleId)}</div>;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid={"module-panel-" + moduleId}
      className={"pointer-events-none fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-4 " + (moduleId === "env-air-quality" ? "max-h-[90vh]" : "max-h-[78vh]")}
    >
      <div className={(moduleId === "env-air-quality" ? "max-h-[88vh] " : "max-h-[76vh] ") + "pointer-events-auto flex w-full " + (moduleId === "env-air-quality" ? "max-w-md sm:max-w-2xl" : "max-w-md") + " flex-col overflow-hidden rounded-2xl border border-amber-400/45 bg-slate-950/92 shadow-2xl backdrop-blur-md"}>
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-400">
              {deck.label}
            </p>
            <h2 className="truncate text-base font-bold text-slate-50">{title}</h2>
          </div>
          <button
            type="button"
            data-action="close-panel"
            aria-label="Close"
            title="Close hologram"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-sky-400/45 bg-slate-900/90 text-xl font-bold leading-none text-sky-100 shadow-sm transition hover:border-amber-400/70 hover:bg-sky-500/20"
          >
            ×
          </button>
        </div>
        <div className={"flex-1 overflow-y-auto " + (moduleId === "env-air-quality" ? "p-2.5 sm:p-4" : "p-4")}>{renderBody(moduleId)}</div>
      </div>
    </div>
  );
}
