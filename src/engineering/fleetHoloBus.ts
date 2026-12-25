"use client";

export type FleetHoloKey = "tasks-output" | "plan-usage" | "bonus-fuel";

type FleetHoloListener = (key: FleetHoloKey) => void;

const listeners = new Set<FleetHoloListener>();

export const fleetHoloBus = {
  toggle(key: FleetHoloKey): void {
    listeners.forEach((fn) => fn(key));
  },
  subscribe(fn: FleetHoloListener): () => void {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
};
