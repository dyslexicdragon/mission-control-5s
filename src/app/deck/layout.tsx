"use client";

import React, { Suspense, useCallback, useMemo } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  deckById,
  isDeckId,
  MODE_QUERY_PARAM,
  type DeckId,
} from "@/contracts/loop1";
import { getAudioBus } from "@/audio/AudioBus";
import { DeckShell } from "@/shell/DeckShell";
import { useLoop1Data } from "@/shell/useLoop1Data";
import { useLoop2Data } from "@/bridge/useLoop2Data";
import { useLoop3EnvData } from "@/planetarium/useLoop3EnvData";
import { useUsageGraph3D } from "@/usage3d/useUsageGraph3D";

function PersistentDeckLayoutInner({ children }: { children: React.ReactNode }) {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawDeckId = typeof params?.deckId === "string" ? params.deckId : "bridge";
  const activeDeckId: DeckId = isDeckId(rawDeckId) ? rawDeckId : "bridge";
  const deck = deckById(activeDeckId);

  const audio = useMemo(() => getAudioBus(), []);
  const { data, toggleQueueItem, undoQueueItem, undoLastQueueChange } = useLoop1Data();
  const loop2 = useLoop2Data();
  const loop3Env = useLoop3EnvData();
  const loop3Usage = useUsageGraph3D();

  const handleJump = useCallback(
    (targetDeck: DeckId) => {
      const mode = searchParams.get(MODE_QUERY_PARAM);
      const query = mode ? "?" + MODE_QUERY_PARAM + "=" + encodeURIComponent(mode) : "";
      router.push("/deck/" + targetDeck + query);
    },
    [router, searchParams]
  );

  return (
    <>
      <DeckShell
        deck={deck}
        data={data}
        audio={audio}
        onJump={handleJump}
        onToggleQueueItem={toggleQueueItem}
        undoQueueItem={undoQueueItem}
        onUndoQueueItem={undoLastQueueChange}
        loop2={loop2}
        loop3Env={loop3Env}
        loop3Usage={loop3Usage}
      />
      {children}
    </>
  );
}

export default function DeckLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex h-[100dvh] w-full items-center justify-center bg-slate-950 text-xs font-semibold uppercase tracking-widest text-amber-300">
          Initializing Shared 3D Room…
        </div>
      }
    >
      <PersistentDeckLayoutInner>{children}</PersistentDeckLayoutInner>
    </Suspense>
  );
}
