"use client";

import React, { useState } from "react";
import type { AudioBus } from "@/contracts/loop1";
import type { ChatDeliveryPillProps } from "@/contracts/loop3";

export interface ExtendedChatDeliveryPillProps extends ChatDeliveryPillProps {
  audio?: AudioBus;
}

export function ChatDeliveryPill({
  record,
  onRetry,
  audio,
}: ExtendedChatDeliveryPillProps) {
  const [retrying, setRetrying] = useState(false);

  const handleRetry = async () => {
    if (retrying) return;
    audio?.playUi("ui-click");
    setRetrying(true);
    try {
      await onRetry(record.messageId);
    } finally {
      setRetrying(false);
    }
  };

  // Never show Delivered unless state === "delivered" AND !stubbed
  const isDelivered = record.state === "delivered" && !record.stubbed;
  const isStubbedQueued = record.state === "queued" && record.stubbed;

  let label: string;
  let pillClass: string;

  if (isDelivered) {
    label = "Delivered";
    pillClass = "border-emerald-400/50 bg-emerald-500/15 text-emerald-200";
  } else if (record.state === "dispatched") {
    label = "Sending";
    pillClass = "border-sky-400/50 bg-sky-500/15 text-sky-200";
  } else if (record.state === "failed") {
    label = "Failed";
    pillClass = "border-rose-400/60 bg-rose-500/20 text-rose-200";
  } else if (isStubbedQueued) {
    label = "Queued (not delivered)";
    pillClass = "border-amber-400/50 bg-amber-500/15 text-amber-200";
  } else {
    label = "Queued";
    pillClass = "border-slate-600 bg-slate-800/80 text-slate-200";
  }

  return (
    <div
      data-delivery-state={record.state}
      data-delivery-stubbed={record.stubbed ? "true" : "false"}
      className="mt-1.5 flex flex-wrap items-center justify-between gap-2"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <span
          className={
            "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider " +
            pillClass
          }
        >
          {label}
        </span>
        {record.state === "failed" && record.lastError && (
          <span className="text-[10px] text-rose-300">{record.lastError}</span>
        )}
      </div>

      {record.state === "failed" && record.retryable && (
        <button
          type="button"
          data-action={"retry-chat-" + record.messageId}
          disabled={retrying}
          onClick={handleRetry}
          className="min-h-[44px] min-w-[68px] shrink-0 rounded-xl border border-rose-400/70 bg-rose-500/20 px-3 text-[11px] font-extrabold text-rose-100 hover:bg-rose-500/30 disabled:opacity-50"
        >
          {retrying ? "Retrying…" : "Retry"}
        </button>
      )}
    </div>
  );
}
