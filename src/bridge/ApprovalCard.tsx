"use client";

import React, { useState } from "react";
import type { ApprovalCardProps, NeedsYouActionId } from "@/contracts/loop2";

export interface ExtendedApprovalCardProps extends ApprovalCardProps {
  onReversibleAction?: (cardId: string, action: NeedsYouActionId) => void;
}

export function ApprovalCard({
  card,
  audio,
  renderFullContent,
  onConfirmIrreversible,
  onReversibleAction,
  onCancel,
}: ExtendedApprovalCardProps) {
  const [confirmingAction, setConfirmingAction] = useState<NeedsYouActionId | null>(null);

  // Enforce contract requirement: fullContent must always be rendered in full
  const fullText = renderFullContent ? card.fullContent : card.fullContent;
  const isEasy = card.undo === "easy-to-undo";

  const handleActionTap = (actionId: NeedsYouActionId, actionReversible: boolean) => {
    audio.playUi("ui-click");
    if (!card.reversible || !actionReversible || card.confirmRequired) {
      if (!actionReversible || !card.reversible) {
        // First tap ONLY opens the explicit irreversible confirm gate
        setConfirmingAction(actionId);
        return;
      }
    }
    onReversibleAction?.(card.id, actionId);
  };

  return (
    <article
      data-approval-card={card.id}
      data-reversible={card.reversible ? "true" : "false"}
      className="space-y-3 rounded-2xl border border-slate-700 bg-slate-900/90 p-3.5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
            {card.kind} · {card.requestedBy}
          </p>
          <h3 className="mt-0.5 text-sm font-extrabold text-slate-50">{card.title}</h3>
        </div>
        <span
          data-undo-label={card.undo}
          className={
            "shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold " +
            (isEasy
              ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-200"
              : "border-rose-500/55 bg-rose-500/20 text-rose-100")
          }
        >
          {isEasy ? "Easy to undo" : "Hard to undo"}
        </span>
      </div>

      {/* Complete content — never truncated, never line-clamped */}
      <div
        data-full-content="true"
        className="max-h-56 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/90 p-3 text-xs leading-relaxed text-slate-100 whitespace-pre-wrap break-words"
      >
        {fullText}
      </div>

      {/* Complete structured payload when present */}
      {card.payload && (
        <div className="space-y-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Full Request Payload
          </p>
          <pre
            data-full-payload="true"
            className="max-h-40 overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-2.5 font-mono text-[11px] text-sky-200 whitespace-pre-wrap break-words"
          >
            {JSON.stringify(card.payload, null, 2)}
          </pre>
        </div>
      )}

      {/* Prominent irreversible warning */}
      {!card.reversible && card.irreversibleWarning && (
        <div
          data-irreversible-warning="true"
          className="rounded-xl border border-rose-500/60 bg-rose-950/55 p-3 text-xs font-semibold text-rose-100"
        >
          {card.irreversibleWarning}
        </div>
      )}

      {/* Explicit two-step confirm gate for irreversible actions */}
      {confirmingAction ? (
        <div
          data-confirm-gate={card.id}
          className="space-y-2.5 rounded-xl border border-rose-400 bg-rose-950/80 p-3"
        >
          <p className="text-xs font-bold text-rose-100">
            Confirm hard-to-undo decision ({confirmingAction})? Loop 2 records your approval decision only and does not run destructive backend resets.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              data-action={"confirm-irreversible-" + card.id}
              onClick={() => {
                audio.playUi("ui-confirm");
                onConfirmIrreversible(card.id, confirmingAction);
                setConfirmingAction(null);
              }}
              className="min-h-[44px] flex-1 rounded-xl border border-rose-400 bg-rose-600/85 px-3 text-xs font-extrabold text-white hover:bg-rose-500"
            >
              Confirm {confirmingAction}
            </button>
            <button
              type="button"
              data-action={"cancel-irreversible-" + card.id}
              onClick={() => {
                audio.playUi("ui-click");
                setConfirmingAction(null);
              }}
              className="min-h-[44px] rounded-xl border border-slate-600 bg-slate-900 px-3.5 text-xs font-bold text-slate-200"
            >
              Back
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {card.actions.map((act) => {
            const hard = !card.reversible && !act.reversible;
            return (
              <button
                key={act.id}
                type="button"
                data-action={"approval-act-" + card.id + "-" + act.id}
                onClick={() => handleActionTap(act.id, act.reversible)}
                className={
                  "min-h-[44px] flex-1 rounded-xl border px-3 text-xs font-bold " +
                  (hard
                    ? "border-rose-500/70 bg-rose-950/80 text-rose-100 hover:bg-rose-900/85"
                    : "border-amber-400/55 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30")
                }
              >
                {act.label}
              </button>
            );
          })}
          <button
            type="button"
            data-action={"cancel-approval-" + card.id}
            onClick={() => {
              audio.playUi("ui-click");
              onCancel();
            }}
            className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs font-semibold text-slate-300"
          >
            Close
          </button>
        </div>
      )}
    </article>
  );
}
