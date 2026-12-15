// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Typed failure a provider throws when it cannot serve a request, so the fallback chain can move
// on to the next source. Providers never return made-up numbers: they return real data or throw.

export type UnavailableReason =
  | 'missing-key' // the env var(s) this provider needs are not set
  | 'unsupported' // this provider does not serve that region / symbol / kind (not a failure)
  | 'http' // upstream answered with a non-2xx status
  | 'network' // the request never completed
  | 'timeout' // the request or the whole provider call exceeded the time budget
  | 'malformed'; // upstream answered, but not in the documented shape

export class ProviderUnavailable extends Error {
  readonly providerId: string;
  readonly reason: UnavailableReason;

  /**
   * `detail` ends up in DataPoint notes sent to browsers: it must never contain a key, a token,
   * a request URL (EIA and FRED carry the key in the query string) or an upstream response body.
   */
  constructor(providerId: string, reason: UnavailableReason, detail: string) {
    super(`${providerId}: ${detail}`);
    this.name = 'ProviderUnavailable';
    this.providerId = providerId;
    this.reason = reason;
  }

  /** True for failures worth retrying soon (as opposed to "not configured" / "not applicable"). */
  get transient(): boolean {
    return this.reason !== 'missing-key' && this.reason !== 'unsupported';
  }
}
