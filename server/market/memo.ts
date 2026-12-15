// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Short-lived memo for upstream requests inside one provider. "Latest value" and "history" are
// read from the same upstream response, and a snapshot asks for both at once: the memo makes
// that one request instead of two (CAISO OASIS throttles to about one request every 5 seconds).
// Keys are logical names such as 'retail:TX:IND', never URLs, so no API key ends up in a key.

interface Slot {
  at: number;
  promise: Promise<unknown>;
}

export class ShortMemo {
  private readonly slots = new Map<string, Slot>();
  private readonly now: () => number;
  private readonly ttlMs: number;

  constructor(now: () => number, ttlMs = 60_000) {
    this.now = now;
    this.ttlMs = ttlMs;
  }

  /** Runs `load` unless the same key was loaded (or is still loading) within the TTL. Failures are not kept. */
  get<T>(key: string, load: () => Promise<T>): Promise<T> {
    const t = this.now();
    for (const [k, slot] of this.slots) if (t - slot.at >= this.ttlMs) this.slots.delete(k);
    const hit = this.slots.get(key);
    if (hit) return hit.promise as Promise<T>;
    const promise = load();
    const slot: Slot = { at: t, promise };
    this.slots.set(key, slot);
    promise.catch(() => {
      if (this.slots.get(key) === slot) this.slots.delete(key);
    });
    return promise;
  }
}
