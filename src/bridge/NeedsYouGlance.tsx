"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  UNDO_WINDOW_MS,
  type NeedsYouActionId,
  type NeedsYouCard,
  type NeedsYouGlanceProps,
} from "@/contracts/loop2";

export interface ExtendedNeedsYouGlanceProps extends NeedsYouGlanceProps {
  onSeeAll: () => void;
  onOpenBotChat?: (botId: string) => void;
}

interface ActiveUndoToast {
  cardId: string;
  title: string;
  undoToken: string;
  expiresAtMs: number;
  secondsLeft: number;
}

export function NeedsYouGlance({
  data,
  audio,
  onAct,
  onUndo,
  onOpenCard,
  onSeeAll,
  onOpenBotChat,
}: ExtendedNeedsYouGlanceProps) {
  const [toast, setToast] = useState<ActiveUndoToast | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const toastToken = toast?.undoToken ?? null;
  const toastExpiresAtMs = toast?.expiresAtMs ?? 0;

  useEffect(() => {
    if (!toastToken) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }
    intervalRef.current = setInterval(() => {
      const remaining = toastExpiresAtMs - Date.now();
      if (remaining <= 0) {
        setToast(null);
      } else {
        setToast((cur) =>
          cur ? { ...cur, secondsLeft: Math.ceil(remaining / 1000) } : null
        );
      }
    }, 250);
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [toastToken, toastExpiresAtMs]);

  const handleQuickAction = async (card: NeedsYouCard, actionId: NeedsYouActionId) => {
    audio.playUi("ui-click");
    if (actionId === "open" && card.requestedByBotId && onOpenBotChat) {
      onOpenBotChat(card.requestedByBotId);
      return;
    }
    const actDef = card.actions.find((a) => a.id === actionId);
    if (!card.reversible || (actDef && !actDef.reversible) || card.confirmRequired) {
      // Irreversible cards always open the full-content approval card with confirm gate
      onOpenCard(card.id);
      return;
    }
    setBusyId(card.id);
    try {
      const res = await onAct(card.id, { action: actionId });
      if (res.undoToken) {
        const expiresAtMs = res.undoExpiresAt
          ? new Date(res.undoExpiresAt).getTime()
          : Date.now() + UNDO_WINDOW_MS;
        setToast({
          cardId: card.id,
          title: card.title,
          undoToken: res.undoToken,
          expiresAtMs,
          secondsLeft: Math.ceil(UNDO_WINDOW_MS / 1000),
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleUndoClick = async () => {
    if (!toast) return;
    audio.playUi("ui-confirm");
    const current = toast;
    setToast(null);
    try {
      await onUndo(current.cardId, { undoToken: current.undoToken });
    } catch {
      // Expired or already committed
    }
  };

  const allCards = data.cards;
  const listRef = useRef<HTMLDivElement | null>(null);
  const [canScrollMore, setCanScrollMore] = useState(false);
  const checkScroll = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    setCanScrollMore(el.scrollHeight - el.clientHeight - el.scrollTop > 4);
  }, []);
  useEffect(() => {
    checkScroll();
    const el = listRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(checkScroll);
    ro.observe(el);
    return () => ro.disconnect();
  }, [checkScroll, allCards.length]);

  return (
    <section
      aria-label="Needs You Glance"
      data-needs-you-glance="true"
      className="pointer-events-auto mx-auto w-full max-w-lg space-y-1.5 px-2"
    >
      {/* 5-second Undo Toast */}
      {toast && (
        <div
          role="status"
          data-undo-toast="true"
          className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/70 bg-slate-950/95 px-3 py-1.5 text-xs text-amber-100 shadow-xl backdrop-blur-md"
        >
          <span className="min-w-0 truncate">
            Updated &ldquo;{toast.title}&rdquo; ({toast.secondsLeft}s)
          </span>
          <button
            type="button"
            data-action="undo-needs-you"
            onClick={handleUndoClick}
            className="min-h-[44px] shrink-0 rounded-lg border border-amber-300 bg-amber-500/25 px-3 text-xs font-extrabold text-amber-50 hover:bg-amber-500/40"
          >
            Undo
          </button>
        </div>
      )}

      {/* Compact 5-second glance card bar */}
      <div className="rounded-2xl border border-amber-400/35 bg-slate-950/84 p-2 shadow-xl backdrop-blur-md">
        <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-1.5">
            <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-500/25 px-1.5 text-[11px] font-extrabold text-amber-300">
              {data.cards.length}
            </span>
            <span className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-amber-300">
              Needs You
            </span>
          </div>
          <button
            type="button"
            data-action="open-needs-you-all"
            onClick={() => {
              audio.playUi("ui-click");
              onSeeAll();
            }}
            className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-900/90 px-3 text-[11px] font-bold text-sky-200 hover:border-sky-400/60"
          >
            See all ({data.cards.length})
          </button>
        </div>

        {allCards.length === 0 ? (
          <p className="px-1 py-1 text-xs text-emerald-300">
            All clear — nothing waiting on you right now.
          </p>
        ) : (
          <div className="relative">
          <div
            ref={listRef}
            data-needs-you-scroll="true"
            onScroll={checkScroll}
            tabIndex={0}
            aria-label={"Needs You list, " + allCards.length + " items"}
            className="mc-needs-you-scroll space-y-1.5"
          >
            {allCards.map((card) => {
              const primaryAct = card.actions[0];
              const isHard = !card.reversible;
              return (
                <div
                  key={card.id}
                  data-needs-you-card={card.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-800/95 bg-slate-900/85 px-2.5 py-1.5"
                >
                  <button
                    type="button"
                    data-action={"inspect-needs-you-" + card.id}
                    onClick={() => {
                      audio.playUi("ui-click");
                      onOpenCard(card.id);
                    }}
                    className="min-h-[44px] min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-xs font-bold text-slate-50">{card.title}</p>
                    <p className="truncate text-[10px] text-slate-400">
                      {card.requestedBy} · P{card.priority} ·{" "}
                      <span className={isHard ? "text-rose-300 font-semibold" : "text-emerald-300"}>
                        {isHard ? "Hard to undo" : "Easy to undo"}
                      </span>
                    </p>
                  </button>

                  {primaryAct && (
                    <button
                      type="button"
                      disabled={busyId === card.id}
                      data-action={"quick-act-" + card.id + "-" + primaryAct.id}
                      onClick={() => handleQuickAction(card, primaryAct.id)}
                      className={
                        "min-h-[44px] shrink-0 rounded-xl border px-3 text-xs font-bold " +
                        (isHard
                          ? "border-rose-500/70 bg-rose-950/85 text-rose-100"
                          : "border-amber-400/55 bg-amber-500/20 text-amber-100")
                      }
                    >
                      {isHard ? "Review" : primaryAct.label}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {canScrollMore && (
            <div data-needs-you-scroll-cue="true" aria-hidden="true" className="mc-needs-you-scroll-cue">
              ↓ Scroll for all {allCards.length}
            </div>
          )}
          </div>
        )}
      </div>
    </section>
  );
}
