"use client";

import { useEffect } from "react";
import { emitTaskWorkerBot, type TaskWorkerKind } from "./taskWorkerBus";

function coordsFromElement(el: Element | null, fallbackX?: number, fallbackY?: number) {
  if (el && typeof el.getBoundingClientRect === "function") {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) {
      return {
        x: rect.left + rect.width / 2,
        y: Math.max(68, rect.top - 14),
      };
    }
  }
  return { x: fallbackX, y: fallbackY };
}

function shortLabel(el: Element | null): string | undefined {
  if (!el) return undefined;
  const aria = el.getAttribute("aria-label")?.trim();
  const txt = (el.textContent ?? "").replace(/\s+/g, " ").trim();
  const picked = aria || txt;
  if (!picked) return undefined;
  return picked.length > 26 ? picked.slice(0, 25) + "…" : picked;
}

function classifyInteractiveClick(el: Element): TaskWorkerKind {
  const tag = el.tagName.toLowerCase();
  const role = (el.getAttribute("role") ?? "").toLowerCase();
  const action = (el.getAttribute("data-action") ?? "").toLowerCase();

  if (tag === "select" || role === "combobox" || role === "listbox") {
    return "dropdown-select";
  }

  if (
    role === "tab" ||
    el.hasAttribute("data-globe-option") ||
    el.hasAttribute("data-deck-id") ||
    el.hasAttribute("data-room-id") ||
    /(select|globe|deck|mount|channel|jump|driver|room|style)/.test(action)
  ) {
    return "dropdown-select";
  }

  if (
    role === "switch" ||
    el.hasAttribute("aria-pressed") ||
    /(toggle|disco|mute|netdiver|audio|slider|switch|labels|clean)/.test(action)
  ) {
    return "toggles-sliders";
  }

  return "button-click";
}

/**
 * Delegated in-app listener that triggers the matching ~1.5s zero-occlusion
 * flying worker bot animation on real Mission Control 5S UI interactions.
 */
export function useInAppTaskWorkerTriggers() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    const onFocusIn = (e: FocusEvent) => {
      const target = e.target;
      if (!(target instanceof HTMLElement)) return;
      if (target instanceof HTMLInputElement) {
        const type = (target.type || "text").toLowerCase();
        if (type === "password") {
          const pos = coordsFromElement(target);
          emitTaskWorkerBot({ kind: "password-overlay", ...pos, label: "Auth Field", source: "in-app" });
          return;
        }
        if (type === "text" || type === "search" || type === "email" || type === "url") {
          const pos = coordsFromElement(target);
          emitTaskWorkerBot({
            kind: "search-omnibar",
            ...pos,
            label: target.placeholder || "Command Input",
            source: "in-app",
          });
          return;
        }
      } else if (target instanceof HTMLTextAreaElement) {
        const pos = coordsFromElement(target);
        emitTaskWorkerBot({
          kind: "search-omnibar",
          ...pos,
          label: target.placeholder || "Crew Comms",
          source: "in-app",
        });
      }
    };

    const onSubmit = (e: SubmitEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      const pos = coordsFromElement(target);
      emitTaskWorkerBot({ kind: "search-omnibar", ...pos, label: "Transmit", source: "in-app" });
    };

    const onChange = (e: Event) => {
      const target = e.target;
      if (!(target instanceof HTMLElement)) return;
      const pos = coordsFromElement(target);
      if (target instanceof HTMLSelectElement) {
        const opt = target.selectedOptions?.[0]?.textContent?.trim();
        emitTaskWorkerBot({
          kind: "dropdown-select",
          ...pos,
          label: opt || "Selection",
          source: "in-app",
        });
        return;
      }
      if (target instanceof HTMLInputElement) {
        const type = (target.type || "").toLowerCase();
        if (type === "file") {
          emitTaskWorkerBot({ kind: "file-dropzone", ...pos, label: "File Upload", source: "in-app" });
          return;
        }
        if (type === "checkbox" || type === "range") {
          emitTaskWorkerBot({
            kind: "toggles-sliders",
            ...pos,
            label: shortLabel(target) || "Control Adjust",
            source: "in-app",
          });
        }
      }
    };

    const onClick = (e: MouseEvent) => {
      const raw = e.target;
      if (!(raw instanceof Element)) return;
      // Ignore native select click (handled cleanly on change) or input clicks (handled on focusin/change)
      if (raw.closest("select, input, textarea")) return;
      const interactive = raw.closest("button, [role='button'], [role='tab'], [role='switch']");
      if (!interactive) return;
      // Skip mascot sprite taps (they have their own dedicated spring-bounce & shockwave burst)
      if (interactive.closest("[data-netdiver-sprite]")) return;

      const kind = classifyInteractiveClick(interactive);
      const pos = coordsFromElement(interactive, e.clientX, e.clientY);
      emitTaskWorkerBot({
        kind,
        ...pos,
        label: shortLabel(interactive),
        source: "in-app",
      });
    };

    const onDragOver = (e: DragEvent) => {
      if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes("Files")) return;
      emitTaskWorkerBot({
        kind: "file-dropzone",
        x: e.clientX,
        y: e.clientY,
        label: "Drop Files",
        source: "in-app",
      });
    };

    const onDrop = (e: DragEvent) => {
      if (!e.dataTransfer?.files?.length) return;
      emitTaskWorkerBot({
        kind: "file-dropzone",
        x: e.clientX,
        y: e.clientY,
        label: "File Drop",
        source: "in-app",
      });
    };

    document.addEventListener("focusin", onFocusIn, true);
    document.addEventListener("submit", onSubmit, true);
    document.addEventListener("change", onChange, true);
    document.addEventListener("click", onClick, true);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("drop", onDrop);

    return () => {
      document.removeEventListener("focusin", onFocusIn, true);
      document.removeEventListener("submit", onSubmit, true);
      document.removeEventListener("change", onChange, true);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("drop", onDrop);
    };
  }, []);
}
