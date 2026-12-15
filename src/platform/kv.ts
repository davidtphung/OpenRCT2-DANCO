// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * A minimal synchronous key-value abstraction over `localStorage`. Every platform module that needs
 * small persistent state (session, profile, dev mailbox, dev cloud, leaderboard) takes one of these
 * by injection, so tests run in Node with `memoryStore()` and the browser build uses
 * `browserStore()`. The browser store resolves `localStorage` on first use, never at import time,
 * and silently degrades to an in-memory store when storage is blocked (private mode, sandboxed
 * iframes, Node).
 */

export interface KeyValueStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
  keys(): string[];
}

export function memoryStore(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
    keys: () => [...data.keys()],
  };
}

function usableLocalStorage(): Storage | null {
  try {
    const candidate = (globalThis as { localStorage?: Storage }).localStorage;
    if (!candidate) return null;
    const probe = 'plt.__probe__';
    candidate.setItem(probe, '1');
    candidate.removeItem(probe);
    return candidate;
  } catch {
    return null; // SecurityError (blocked storage) or QuotaExceededError (Safari private mode)
  }
}

export function browserStore(): KeyValueStore {
  let resolved: KeyValueStore | null = null;
  const backing = (): KeyValueStore => {
    if (resolved) return resolved;
    const ls = usableLocalStorage();
    resolved = ls
      ? {
          getItem: (k) => ls.getItem(k),
          setItem: (k, v) => {
            ls.setItem(k, v);
          },
          removeItem: (k) => {
            ls.removeItem(k);
          },
          keys: () => {
            const out: string[] = [];
            for (let i = 0; i < ls.length; i++) {
              const key = ls.key(i);
              if (key !== null) out.push(key);
            }
            return out;
          },
        }
      : memoryStore();
    return resolved;
  };
  return {
    getItem: (k) => backing().getItem(k),
    setItem: (k, v) => backing().setItem(k, v),
    removeItem: (k) => backing().removeItem(k),
    keys: () => backing().keys(),
  };
}
