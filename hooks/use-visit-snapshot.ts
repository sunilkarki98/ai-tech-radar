"use client";

import { useSyncExternalStore } from "react";

/**
 * One-shot browser-local snapshot via an external store: computed once
 * per key on the client (localStorage read + visit recording), null on
 * the server, so hydration matches and no setState-in-effect is needed.
 */
const cache = new Map<string, unknown>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useVisitSnapshot<T>(key: string, compute: () => T): T | null {
  return useSyncExternalStore(
    subscribe,
    () => {
      if (!cache.has(key)) cache.set(key, compute());
      return cache.get(key) as T;
    },
    () => null,
  );
}
