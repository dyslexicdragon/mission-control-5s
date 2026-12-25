"use client";

import React, { useEffect, useState } from "react";
import type { AudioBus, DeckId } from "@/contracts/loop1";
import { PANE_TIMING, type CrewChatSendRequest } from "@/contracts/loop2";
import type {
  ChatDeliveryRecord,
  ChatRetryResponse,
  Loop3ChatMessage,
  Loop3CrewChatSendResponse,
} from "@/contracts/loop3";
import { usePaneState } from "@/panes/usePaneState";
import { WindowPane } from "@/panes/WindowPane";
import { StatusBeacon } from "./StatusBeacon";
import { ChatDeliveryPill } from "./ChatDeliveryPill";
import type { Loop3CrewChatThread } from "./useLoop2Data";

export interface ExtendedCrewChatDrawerProps {
  open: boolean;
  botId: string | null;
  data: Loop3CrewChatThread | null;
  audio: AudioBus;
  reducedMotion: boolean;
  onSend: (botId: string, req: CrewChatSendRequest) => Promise<Loop3CrewChatSendResponse>;
  onRetry: (botId: string, messageId: string) => Promise<ChatRetryResponse>;
  onPollDelivery?: (botId: string) => Promise<ChatDeliveryRecord[]>;
  onClose: () => void;
  onJumpDeck?: (deckId: DeckId) => void;
}

export function CrewChatDrawer({
  open,
  botId,
  data,
  audio,
  reducedMotion,
  onSend,
  onRetry,
  onPollDelivery,
  onClose,
  onJumpDeck,
}: ExtendedCrewChatDrawerProps) {
  const pane = usePaneState({ reducedMotion });
  const { isOpenOrOpening, open: openPane, close: closePane } = pane;
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [localMessages, setLocalMessages] = useState<Loop3ChatMessage[]>([]);
  const [quickNotice, setQuickNotice] = useState<string | null>(null);

  useEffect(() => {
    if (open && !isOpenOrOpening) {
      openPane();
    } else if (!open && isOpenOrOpening) {
      closePane();
    }
  }, [open, isOpenOrOpening, openPane, closePane]);

  useEffect(() => {
    setLocalMessages(data?.messages ?? []);
    setQuickNotice(null);
  }, [data]);

  // Poll delivery status while drawer is open and any viewer message is still in flight
  useEffect(() => {
    if (!open || !botId || !onPollDelivery) return;
    const hasInFlight = localMessages.some(
      (m) =>
        m.from === "viewer" &&
        !m.deliveryDetail.stubbed &&
        (m.delivery === "queued" || m.delivery === "dispatched")
    );
    if (!hasInFlight) return;

    const timer = setInterval(() => {
      onPollDelivery(botId)
        .then((records) => {
          if (!records || records.length === 0) return;
          const map = new Map(records.map((r) => [r.messageId, r]));
          setLocalMessages((prev) =>
            prev.map((m) => {
              const rec = map.get(m.id);
              return rec ? { ...m, delivery: rec.state, deliveryDetail: rec } : m;
            })
          );
        })
        .catch(() => {
          // ignore transient poll errors
        });
    }, 500);

    return () => clearInterval(timer);
  }, [open, botId, localMessages, onPollDelivery]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!botId || !text || sending) return;
    audio.playUi("ui-click");
    setSending(true);
    try {
      const res = await onSend(botId, { text });
      setLocalMessages((prev) => [...prev, res.message]);
      setDraft("");
    } finally {
      setSending(false);
    }
  };

  const handleRetryMessage = async (messageId: string): Promise<ChatRetryResponse> => {
    if (!botId) {
      throw new Error("no_bot_selected");
    }
    const res = await onRetry(botId, messageId);
    setLocalMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? { ...m, delivery: res.delivery.state, deliveryDetail: res.delivery }
          : m
      )
    );
    return res;
  };

  return (
    <WindowPane
      paneId="crew-chat"
      moduleId="bridge-crew-beacons"
      deckId="bridge"
      title={data ? data.displayName : "Crew Chat"}
      subtitle={data ? "Point & Chat · " + data.botId : "Point & Chat"}
      defaultOpen={false}
      state={pane.state}
      reducedMotion={reducedMotion}
      animationAsset={null}
      openMs={PANE_TIMING.openMs}
      closeMs={PANE_TIMING.closeMs}
      onToggle={pane.toggle}
      onClose={() => {
        pane.close();
        onClose();
      }}
      onAnimationEnd={pane.onAnimationEnd}
      audio={audio}
    >
      {!data ? (
        <p className="py-4 text-center text-xs text-slate-400">Loading crew status…</p>
      ) : (
        <div data-crew-chat-bot={data.botId} className="space-y-3">
          {/* Status + Task Summary */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/85 p-3">
            <div className="flex items-center justify-between gap-2">
              <StatusBeacon
                botId={data.botId}
                state={data.beacon}
                reducedMotion={reducedMotion}
                showLabel={true}
              />
              <span className="text-[11px] font-semibold text-amber-300">
                {data.currentTask}
              </span>
            </div>
            <p className="mt-2 text-xs text-slate-300">{data.summary}</p>
          </div>

          {/* Honest queue-only notice when no live bot transport is configured */}
          {data.sendCapability === "queue-only" && (
            <div
              data-send-capability="queue-only"
              className="rounded-xl border border-amber-500/45 bg-amber-950/35 px-3 py-2 text-xs text-amber-200"
            >
              Queued here; not delivered to the bot yet.
            </div>
          )}

          {/* Quick Actions */}
          {data.quickActions.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {data.quickActions.map((qa) => (
                <button
                  key={qa.id}
                  type="button"
                  data-action={"crew-quick-" + qa.id}
                  onClick={() => {
                    audio.playUi("ui-click");
                    if (qa.targetDeck && onJumpDeck) {
                      pane.close();
                      onClose();
                      onJumpDeck(qa.targetDeck);
                    } else {
                      setQuickNotice("Reminder noted locally for " + data.displayName + ".");
                    }
                  }}
                  className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs font-semibold text-sky-200 hover:border-sky-400/60"
                >
                  {qa.label}
                </button>
              ))}
            </div>
          )}

          {quickNotice && (
            <p className="rounded-lg border border-sky-500/35 bg-sky-950/40 px-2.5 py-1.5 text-xs text-sky-200">
              {quickNotice}
            </p>
          )}

          {/* Message History with Explicit Loop 3 Delivery Pills */}
          <div className="space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Messages
            </p>
            <div className="max-h-52 space-y-2 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
              {localMessages.map((msg) => {
                const fromViewer = msg.from === "viewer";
                return (
                  <div
                    key={msg.id}
                    data-chat-message-delivery={msg.delivery}
                    className={
                      "rounded-xl px-3 py-2 text-xs " +
                      (fromViewer
                        ? "ml-4 border border-amber-500/40 bg-amber-500/15 text-amber-50"
                        : "mr-4 border border-slate-700 bg-slate-900 text-slate-100")
                    }
                  >
                    <p>{msg.text}</p>
                    {fromViewer ? (
                      <ChatDeliveryPill
                        record={msg.deliveryDetail}
                        onRetry={handleRetryMessage}
                        audio={audio}
                      />
                    ) : (
                      <p className="mt-1 text-[10px] text-slate-400">{data.displayName}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recent Events */}
          {data.recentEvents.length > 0 && (
            <div className="space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Recent Events
              </p>
              <ul className="space-y-1 text-xs text-slate-300">
                {data.recentEvents.map((ev) => (
                  <li
                    key={ev.id}
                    className="rounded-lg border border-slate-800 bg-slate-900/60 px-2.5 py-1.5"
                  >
                    {ev.label}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Compose Form */}
          <form onSubmit={handleSubmit} className="flex items-center gap-2 pt-1">
            <label htmlFor="crew-chat-input" className="sr-only">
              Message {data.displayName}
            </label>
            <input
              id="crew-chat-input"
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={"Message " + data.displayName + "…"}
              maxLength={2000}
              className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              data-action="send-crew-chat"
              className="min-h-[44px] shrink-0 rounded-xl border border-amber-400 bg-amber-500/25 px-4 text-xs font-extrabold text-amber-50 hover:bg-amber-500/35 disabled:opacity-50"
            >
              Send
            </button>
          </form>
        </div>
      )}
    </WindowPane>
  );
}
