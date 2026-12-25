"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLiveBackgroundRefresh } from "@/shell/useLiveBackgroundRefresh";
import { useSearchParams } from "next/navigation";
import { MODE_QUERY_PARAM, resolveDataMode, type DataMode } from "@/contracts/loop1";
import {
  LOOP2_CONTRACT_VERSION,
  MOCK_BRIDGE_CREW,
  MOCK_CREW_CHAT,
  MOCK_NEEDS_YOU,
  MOCK_NETDIVER,
  UNDO_WINDOW_MS,
  type BridgeCrewMember,
  type BridgeCrewResponse,
  type CrewChatMessage,
  type CrewChatResponse,
  type CrewChatSendRequest,
  type NeedsYouActRequest,
  type NeedsYouActResponse,
  type NeedsYouCard,
  type NeedsYouResponse,
  type NeedsYouUndoRequest,
  type NeedsYouUndoResponse,
  type NetDiverToggleState,
} from "@/contracts/loop2";
import {
  LOOP3_CONTRACT_VERSION,
  MOCK_CHAT_DELIVERY,
  MOCK_COMPANION_OVERLAY,
  type ChatDeliveryRecord,
  type ChatDeliveryState,
  type ChatDeliveryStatusResponse,
  type ChatRetryResponse,
  type CompanionOverlayState,
  type Loop3ChatMessage,
  type Loop3CrewChatResponse,
  type Loop3CrewChatSendResponse,
} from "@/contracts/loop3";
import {
  NETDIVER_COMPANION_EVENTS_SSE,
  readNetDiverSprites,
  readSpritesFromSseData,
  type NetDiverSprite,
} from "@/netdiver/netdiverSprites";
import { emitTaskWorkerBot, extractExternalTaskEvents } from "@/netdiver/taskWorkerBus";

export interface Loop3CrewChatThread extends Omit<CrewChatResponse, "messages" | "sendCapability"> {
  messages: Loop3ChatMessage[];
  sendCapability: "live" | "queue-only";
}

function sortNeedsYouCards(cards: NeedsYouCard[]): NeedsYouCard[] {
  return [...cards].sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

function normalizeMessage(msg: CrewChatMessage | Loop3ChatMessage): Loop3ChatMessage {
  if ("deliveryDetail" in msg && msg.deliveryDetail) {
    return msg;
  }
  const legacyState = msg.delivery;
  const isStub = legacyState === "stub";
  const mappedState: ChatDeliveryState = isStub
    ? "queued"
    : legacyState === "delivered"
    ? "delivered"
    : legacyState === "failed"
    ? "failed"
    : "queued";

  return {
    ...msg,
    delivery: mappedState,
    deliveryDetail: {
      messageId: msg.id,
      botId: msg.botId,
      state: mappedState,
      attempts: mappedState === "queued" ? 0 : 1,
      maxAttempts: 3,
      stubbed: isStub,
      lastError: mappedState === "failed" ? "Delivery failed." : null,
      retryable: mappedState === "failed",
      updatedAt: msg.at,
    },
  };
}

function buildFallbackCrewChat(member: BridgeCrewMember, mode: DataMode): Loop3CrewChatThread {
  const baseMessages: Loop3ChatMessage[] =
    member.botId === MOCK_CREW_CHAT.botId
      ? MOCK_CREW_CHAT.messages.map(normalizeMessage)
      : [
          {
            id: "seed-" + member.botId,
            botId: member.botId,
            from: "bot",
            text: "Station active: " + member.currentTask + ".",
            at: MOCK_BRIDGE_CREW.generatedAt,
            delivery: "delivered",
            deliveryDetail: {
              messageId: "seed-" + member.botId,
              botId: member.botId,
              state: "delivered",
              attempts: 1,
              maxAttempts: 3,
              stubbed: false,
              lastError: null,
              retryable: false,
              updatedAt: MOCK_BRIDGE_CREW.generatedAt,
            },
          },
        ];

  // In mock mode, include deterministic Loop 3 delivery examples (failed+retryable + stubbed queued)
  if (mode === "mock") {
    const failedRec = MOCK_CHAT_DELIVERY.deliveries.find((d) => d.state === "failed");
    const stubRec = MOCK_CHAT_DELIVERY.deliveries.find((d) => d.stubbed);
    if (failedRec) {
      baseMessages.push({
        id: failedRec.messageId + "-" + member.botId,
        botId: member.botId,
        from: "viewer",
        text: "Run quick diagnostic check when clear.",
        at: failedRec.updatedAt,
        delivery: "failed",
        deliveryDetail: {
          ...failedRec,
          messageId: failedRec.messageId + "-" + member.botId,
          botId: member.botId,
        },
      });
    }
    if (stubRec) {
      baseMessages.push({
        id: stubRec.messageId + "-" + member.botId,
        botId: member.botId,
        from: "viewer",
        text: "Log summary to Bridge notes.",
        at: stubRec.updatedAt,
        delivery: "queued",
        deliveryDetail: {
          ...stubRec,
          messageId: stubRec.messageId + "-" + member.botId,
          botId: member.botId,
        },
      });
    }
  }

  return {
    contractVersion: LOOP2_CONTRACT_VERSION,
    mode,
    botId: member.botId,
    displayName: member.displayName,
    beacon: member.beacon,
    currentTask: member.currentTask,
    summary:
      member.botId === MOCK_CREW_CHAT.botId
        ? MOCK_CREW_CHAT.summary
        : member.displayName + " is stationed at " + member.station.replace(/-/g, " ") + ".",
    messages: baseMessages,
    recentEvents:
      member.botId === MOCK_CREW_CHAT.botId
        ? [...MOCK_CREW_CHAT.recentEvents]
        : [
            {
              id: "ev-" + member.botId,
              label: "Reported status: " + member.currentTask,
              at: MOCK_BRIDGE_CREW.generatedAt,
            },
          ],
    quickActions:
      member.botId === MOCK_CREW_CHAT.botId
        ? [...MOCK_CREW_CHAT.quickActions]
        : [
            { id: "open-home-deck", label: "Open Crew & Computer", targetDeck: "crew-computer" },
            { id: "snooze", label: "Remind later", targetDeck: null },
          ],
    sendCapability: "queue-only",
  };
}

export interface UseLoop2DataResult {
  mode: DataMode;
  crewData: BridgeCrewResponse;
  needsYouData: NeedsYouResponse;
  netDiver: NetDiverToggleState;
  companionOverlay: CompanionOverlayState;
  /** Optional live NetDiver sprites (personal live mode only; [] => generic orbs). */
  netDiverSprites: NetDiverSprite[];
  actNeedsYou: (cardId: string, req: NeedsYouActRequest) => Promise<NeedsYouActResponse>;
  undoNeedsYou: (cardId: string, req: NeedsYouUndoRequest) => Promise<NeedsYouUndoResponse>;
  loadCrewChat: (botId: string) => Promise<Loop3CrewChatThread>;
  sendCrewChat: (botId: string, req: CrewChatSendRequest) => Promise<Loop3CrewChatSendResponse>;
  retryCrewChat: (botId: string, messageId: string) => Promise<ChatRetryResponse>;
  pollCrewChatDelivery: (botId: string) => Promise<ChatDeliveryRecord[]>;
  toggleNetDiver: (enabled: boolean) => Promise<NetDiverToggleState>;
}

export function useLoop2Data(): UseLoop2DataResult {
  const searchParams = useSearchParams();
  const modeParam = searchParams.get(MODE_QUERY_PARAM);
  // Loop 3 H2: default to live when no ?mode=mock is passed
  const mode: DataMode = resolveDataMode(modeParam);

  const [crewData, setCrewData] = useState<BridgeCrewResponse>(() =>
    mode === "mock" ? MOCK_BRIDGE_CREW : { ...MOCK_BRIDGE_CREW, mode: "live" }
  );
  const [needsYouData, setNeedsYouData] = useState<NeedsYouResponse>(() => ({
    ...MOCK_NEEDS_YOU,
    mode,
    cards: sortNeedsYouCards(MOCK_NEEDS_YOU.cards),
  }));
  const [netDiver, setNetDiver] = useState<NetDiverToggleState>(MOCK_NETDIVER);
  const [companionOverlay, setCompanionOverlay] =
    useState<CompanionOverlayState>(MOCK_COMPANION_OVERLAY);
  const [netDiverSprites, setNetDiverSprites] = useState<NetDiverSprite[]>([]);

  const pendingUndoRef = useRef<
    Map<string, { card: NeedsYouCard; token: string; expiresAtMs: number }>
  >(new Map());
  const chatStoreRef = useRef<Map<string, Loop3CrewChatThread>>(new Map());
  const mockTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    return () => {
      mockTimersRef.current.forEach((t) => clearTimeout(t));
      mockTimersRef.current = [];
    };
  }, []);

  useEffect(() => {
    let active = true;
    chatStoreRef.current.clear();

    if (mode !== "live") {
      setCrewData(MOCK_BRIDGE_CREW);
      setNeedsYouData({
        ...MOCK_NEEDS_YOU,
        cards: sortNeedsYouCards(MOCK_NEEDS_YOU.cards),
      });
      setNetDiver(MOCK_NETDIVER);
      setCompanionOverlay(MOCK_COMPANION_OVERLAY);
      setNetDiverSprites([]);
      return () => {
        active = false;
      };
    }

    Promise.all([
      fetch("/api/v5/bridge/crew").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/v5/bridge/needs-you").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/v5/netdiver/toggle").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/v5/netdiver/companion").then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([crewJson, nyJson, ndJson, compJson]) => {
      if (!active) return;
      if (crewJson && Array.isArray(crewJson.crew)) {
        setCrewData(crewJson as BridgeCrewResponse);
      } else {
        setCrewData({ ...MOCK_BRIDGE_CREW, mode: "live" });
      }
      if (nyJson && Array.isArray(nyJson.cards)) {
        setNeedsYouData({
          ...(nyJson as NeedsYouResponse),
          cards: sortNeedsYouCards((nyJson as NeedsYouResponse).cards),
        });
      } else {
        setNeedsYouData({
          ...MOCK_NEEDS_YOU,
          mode: "live",
          cards: sortNeedsYouCards(MOCK_NEEDS_YOU.cards),
        });
      }
      if (ndJson && typeof ndJson.enabled === "boolean") {
        setNetDiver(ndJson as NetDiverToggleState);
      }
      if (compJson && typeof compJson.enabled === "boolean" && compJson.companion) {
        setCompanionOverlay(compJson as CompanionOverlayState);
      }
      // Optional live sprites: present array replaces the list; absent keeps it.
      const sprites = readNetDiverSprites(compJson);
      if (sprites) setNetDiverSprites(sprites);
    });

    return () => {
      active = false;
    };
  }, [mode]);

  // Quiet live refresh of Bridge crew (~12 s, paused while the tab is hidden).
  const lastCrewJsonRef = useRef<string | null>(null);
  const refreshBridgeCrew = useCallback(async (signal: AbortSignal) => {
    try {
      const res = await fetch("/api/v5/bridge/crew", { cache: "no-store", signal });
      const json = res.ok ? ((await res.json()) as BridgeCrewResponse | null) : null;
      if (signal.aborted || !json || !Array.isArray(json.crew)) return;
      const serialized = JSON.stringify(json);
      if (serialized === lastCrewJsonRef.current) return;
      lastCrewJsonRef.current = serialized;
      setCrewData(json);
    } catch {
      // Aborted or offline: keep current crew, no flicker.
    }
  }, []);
  useLiveBackgroundRefresh(mode === "live", refreshBridgeCrew);

  // Live sprite updates over the companion events SSE stream (live mode only).
  useEffect(() => {
    if (mode !== "live" || typeof window === "undefined" || typeof EventSource === "undefined") {
      return;
    }
    let es: EventSource | null = null;
    try {
      es = new EventSource(NETDIVER_COMPANION_EVENTS_SSE);
    } catch {
      return;
    }
    const onFrame = (ev: MessageEvent) => {
      if (typeof ev.data !== "string") return;
      const sprites = readSpritesFromSseData(ev.data);
      if (sprites) setNetDiverSprites(sprites);
      try {
        const parsed: unknown = JSON.parse(ev.data);
        const taskEvents = extractExternalTaskEvents(parsed);
        for (const item of taskEvents) {
          emitTaskWorkerBot({
            kind: item.kind,
            label: item.label,
            source: "out-of-app",
          });
        }
      } catch {
        // Ignore non-JSON keep-alive SSE frames
      }
    };
    es.onmessage = onFrame;
    es.addEventListener("companion-events", onFrame as EventListener);
    es.addEventListener("sprites", onFrame as EventListener);
    // Errors (e.g. stream unavailable) are ignored; the browser retries on its own.
    es.onerror = () => {};
    return () => {
      es?.close();
    };
  }, [mode]);

  const actNeedsYou = useCallback(
    async (cardId: string, req: NeedsYouActRequest): Promise<NeedsYouActResponse> => {
      const target = needsYouData.cards.find((c) => c.id === cardId);
      const actionDef = target?.actions.find((a) => a.id === req.action);
      const isReversible = Boolean(target?.reversible && (actionDef ? actionDef.reversible : true));

      if (!isReversible && !req.confirm) {
        throw new Error("confirm_required");
      }

      if (mode === "live") {
        try {
          const res = await fetch("/api/v5/bridge/needs-you/" + encodeURIComponent(cardId) + "/act", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(req),
          });
          if (res.ok) {
            const json = (await res.json()) as NeedsYouActResponse;
            setNeedsYouData((prev) => ({
              ...prev,
              cards: prev.cards.filter((c) => c.id !== cardId),
            }));
            if (target && json.undoToken) {
              pendingUndoRef.current.set(cardId, {
                card: target,
                token: json.undoToken,
                expiresAtMs: Date.now() + json.undoWindowMs,
              });
            }
            return json;
          }
        } catch {
          // Graceful local fallback when backend isn't running
        }
      }

      setNeedsYouData((prev) => ({
        ...prev,
        cards: prev.cards.filter((c) => c.id !== cardId),
      }));

      if (isReversible && target) {
        const token = "undo-" + cardId + "-" + Date.now();
        const expiresAtMs = Date.now() + UNDO_WINDOW_MS;
        pendingUndoRef.current.set(cardId, { card: target, token, expiresAtMs });
        return {
          ok: true,
          cardId,
          action: req.action,
          committed: false,
          undoToken: token,
          undoExpiresAt: new Date(expiresAtMs).toISOString(),
          undoWindowMs: UNDO_WINDOW_MS,
        };
      }

      return {
        ok: true,
        cardId,
        action: req.action,
        committed: true,
        undoToken: null,
        undoExpiresAt: null,
        undoWindowMs: UNDO_WINDOW_MS,
      };
    },
    [mode, needsYouData.cards]
  );

  const undoNeedsYou = useCallback(
    async (cardId: string, req: NeedsYouUndoRequest): Promise<NeedsYouUndoResponse> => {
      const pending = pendingUndoRef.current.get(cardId);

      if (mode === "live") {
        try {
          const res = await fetch(
            "/api/v5/bridge/needs-you/" + encodeURIComponent(cardId) + "/undo",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(req),
            }
          );
          if (res.ok) {
            const json = (await res.json()) as NeedsYouUndoResponse;
            if (pending) {
              pendingUndoRef.current.delete(cardId);
              setNeedsYouData((prev) => ({
                ...prev,
                cards: sortNeedsYouCards([
                  ...prev.cards.filter((c) => c.id !== cardId),
                  pending.card,
                ]),
              }));
            }
            return json;
          }
        } catch {
          // fall through to local undo
        }
      }

      if (!pending || pending.token !== req.undoToken) {
        throw new Error("conflict");
      }
      if (Date.now() > pending.expiresAtMs) {
        pendingUndoRef.current.delete(cardId);
        throw new Error("undo_expired");
      }
      pendingUndoRef.current.delete(cardId);
      setNeedsYouData((prev) => ({
        ...prev,
        cards: sortNeedsYouCards([
          ...prev.cards.filter((c) => c.id !== cardId),
          pending.card,
        ]),
      }));
      return { ok: true, cardId, restored: true };
    },
    [mode]
  );

  const loadCrewChat = useCallback(
    async (botId: string): Promise<Loop3CrewChatThread> => {
      const member =
        crewData.crew.find((c) => c.botId === botId) ?? MOCK_BRIDGE_CREW.crew[0];

      if (mode === "live") {
        try {
          const res = await fetch("/api/v5/bridge/crew/" + encodeURIComponent(botId) + "/chat");
          if (res.ok) {
            const json = (await res.json()) as Partial<Loop3CrewChatResponse> &
              Partial<CrewChatResponse>;
            const fallback = buildFallbackCrewChat(member, mode);
            const rawMsgs = Array.isArray(json.messages) ? json.messages : fallback.messages;
            const merged: Loop3CrewChatThread = {
              ...fallback,
              botId: json.botId ?? member.botId,
              displayName: json.displayName ?? member.displayName,
              beacon: json.beacon ?? member.beacon,
              currentTask: json.currentTask ?? member.currentTask,
              summary: json.summary ?? fallback.summary,
              recentEvents: Array.isArray(json.recentEvents)
                ? json.recentEvents
                : fallback.recentEvents,
              quickActions: Array.isArray(json.quickActions)
                ? json.quickActions
                : fallback.quickActions,
              messages: rawMsgs.map((m) => normalizeMessage(m as CrewChatMessage | Loop3ChatMessage)),
              sendCapability: json.sendCapability === "live" ? "live" : "queue-only",
            };
            chatStoreRef.current.set(botId, merged);
            return merged;
          }
        } catch {
          // fall through to local queue-only fallback
        }
      }

      const existing = chatStoreRef.current.get(botId);
      if (existing) return existing;

      const built = buildFallbackCrewChat(member, mode);
      chatStoreRef.current.set(botId, built);
      return built;
    },
    [mode, crewData.crew]
  );

  const sendCrewChat = useCallback(
    async (botId: string, req: CrewChatSendRequest): Promise<Loop3CrewChatSendResponse> => {
      const trimmed = req.text.trim();
      if (!trimmed || trimmed.length > 2000) {
        throw new Error("bad_request");
      }

      if (mode === "live") {
        try {
          const res = await fetch("/api/v5/bridge/crew/" + encodeURIComponent(botId) + "/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: trimmed }),
          });
          if (res.ok) {
            const json = (await res.json()) as { ok: true; message: Loop3ChatMessage | CrewChatMessage };
            const normalized = normalizeMessage(json.message);
            const current = chatStoreRef.current.get(botId);
            if (current) {
              chatStoreRef.current.set(botId, {
                ...current,
                messages: [...current.messages, normalized],
              });
            }
            return { ok: true, message: normalized };
          }
        } catch {
          // Honest queue-only fallback (never mark delivered without confirmation!)
        }
      }

      const now = new Date().toISOString();
      const id = "msg-" + Date.now();
      const isMockLifecycle = mode === "mock";

      // In live fallback (no transport), stay queued + stubbed:true. Never fake delivered.
      const msg: Loop3ChatMessage = {
        id,
        botId,
        from: "viewer",
        text: trimmed,
        at: now,
        delivery: "queued",
        deliveryDetail: {
          messageId: id,
          botId,
          state: "queued",
          attempts: 0,
          maxAttempts: 3,
          stubbed: !isMockLifecycle,
          lastError: null,
          retryable: false,
          updatedAt: now,
        },
      };

      const member =
        crewData.crew.find((c) => c.botId === botId) ?? MOCK_BRIDGE_CREW.crew[0];
      const existing = chatStoreRef.current.get(botId) ?? buildFallbackCrewChat(member, mode);
      chatStoreRef.current.set(botId, {
        ...existing,
        messages: [...existing.messages, msg],
      });

      // Mock mode deterministically simulates queued -> dispatched -> delivered
      if (isMockLifecycle) {
        const t1 = setTimeout(() => {
          const thread = chatStoreRef.current.get(botId);
          if (!thread) return;
          const ts = new Date().toISOString();
          chatStoreRef.current.set(botId, {
            ...thread,
            messages: thread.messages.map((m) =>
              m.id === id
                ? {
                    ...m,
                    delivery: "dispatched",
                    deliveryDetail: { ...m.deliveryDetail, state: "dispatched", attempts: 1, updatedAt: ts },
                  }
                : m
            ),
          });
        }, 350);

        const t2 = setTimeout(() => {
          const thread = chatStoreRef.current.get(botId);
          if (!thread) return;
          const ts = new Date().toISOString();
          chatStoreRef.current.set(botId, {
            ...thread,
            messages: thread.messages.map((m) =>
              m.id === id
                ? {
                    ...m,
                    delivery: "delivered",
                    deliveryDetail: { ...m.deliveryDetail, state: "delivered", attempts: 1, updatedAt: ts },
                  }
                : m
            ),
          });
        }, 900);

        mockTimersRef.current.push(t1, t2);
      }

      return { ok: true, message: msg };
    },
    [mode, crewData.crew]
  );

  const retryCrewChat = useCallback(
    async (botId: string, messageId: string): Promise<ChatRetryResponse> => {
      if (mode === "live") {
        try {
          const res = await fetch(
            "/api/v5/bridge/crew/" + encodeURIComponent(botId) + "/chat/retry",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ messageId }),
            }
          );
          if (res.ok) {
            const json = (await res.json()) as ChatRetryResponse;
            const thread = chatStoreRef.current.get(botId);
            if (thread) {
              chatStoreRef.current.set(botId, {
                ...thread,
                messages: thread.messages.map((m) =>
                  m.id === messageId
                    ? { ...m, delivery: json.delivery.state, deliveryDetail: json.delivery }
                    : m
                ),
              });
            }
            return json;
          }
        } catch {
          // fall through to local retry state
        }
      }

      const now = new Date().toISOString();
      const updatedRecord: ChatDeliveryRecord = {
        messageId,
        botId,
        state: "queued",
        attempts: 1,
        maxAttempts: 3,
        stubbed: mode !== "mock",
        lastError: null,
        retryable: false,
        updatedAt: now,
      };

      const thread = chatStoreRef.current.get(botId);
      if (thread) {
        chatStoreRef.current.set(botId, {
          ...thread,
          messages: thread.messages.map((m) =>
            m.id === messageId
              ? { ...m, delivery: updatedRecord.state, deliveryDetail: updatedRecord }
              : m
          ),
        });
      }

      if (mode === "mock") {
        const t = setTimeout(() => {
          const current = chatStoreRef.current.get(botId);
          if (!current) return;
          const ts = new Date().toISOString();
          chatStoreRef.current.set(botId, {
            ...current,
            messages: current.messages.map((m) =>
              m.id === messageId
                ? {
                    ...m,
                    delivery: "delivered",
                    deliveryDetail: {
                      ...m.deliveryDetail,
                      state: "delivered",
                      attempts: 2,
                      lastError: null,
                      retryable: false,
                      updatedAt: ts,
                    },
                  }
                : m
            ),
          });
        }, 450);
        mockTimersRef.current.push(t);
      }

      return { ok: true, delivery: updatedRecord };
    },
    [mode]
  );

  const pollCrewChatDelivery = useCallback(
    async (botId: string): Promise<ChatDeliveryRecord[]> => {
      if (mode === "live") {
        try {
          const res = await fetch(
            "/api/v5/bridge/crew/" + encodeURIComponent(botId) + "/chat/delivery"
          );
          if (res.ok) {
            const json = (await res.json()) as ChatDeliveryStatusResponse;
            if (Array.isArray(json.deliveries)) {
              const map = new Map(json.deliveries.map((d) => [d.messageId, d]));
              const thread = chatStoreRef.current.get(botId);
              if (thread) {
                chatStoreRef.current.set(botId, {
                  ...thread,
                  messages: thread.messages.map((m) => {
                    const next = map.get(m.id);
                    return next ? { ...m, delivery: next.state, deliveryDetail: next } : m;
                  }),
                });
              }
              return json.deliveries;
            }
          }
        } catch {
          // ignore transient poll errors
        }
      }

      const thread = chatStoreRef.current.get(botId);
      return thread ? thread.messages.map((m) => m.deliveryDetail) : [];
    },
    [mode]
  );

  const toggleNetDiver = useCallback(
    async (enabled: boolean): Promise<NetDiverToggleState> => {
      if (mode === "live") {
        try {
          const res = await fetch("/api/v5/netdiver/toggle", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ enabled }),
          });
          if (res.ok) {
            const json = (await res.json()) as NetDiverToggleState;
            setNetDiver(json);
            setCompanionOverlay((prev) => ({
              ...prev,
              contractVersion: LOOP3_CONTRACT_VERSION,
              enabled: json.enabled,
              companion: json.companion,
              updatedAt: json.updatedAt,
            }));
            return json;
          }
        } catch {
          // fall through to local optimistic state
        }
      }

      const now = new Date().toISOString();
      const next: NetDiverToggleState = {
        ...netDiver,
        enabled,
        updatedAt: now,
      };
      setNetDiver(next);
      setCompanionOverlay((prev) => ({
        ...prev,
        enabled,
        updatedAt: now,
      }));
      return next;
    },
    [mode, netDiver]
  );

  return {
    mode,
    crewData,
    needsYouData,
    netDiver,
    companionOverlay,
    netDiverSprites,
    actNeedsYou,
    undoNeedsYou,
    loadCrewChat,
    sendCrewChat,
    retryCrewChat,
    pollCrewChatDelivery,
    toggleNetDiver,
  };
}
