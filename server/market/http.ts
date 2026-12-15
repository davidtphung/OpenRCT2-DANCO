// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Upstream HTTP helpers for providers: injectable fetch, hard timeout (AbortController) covering
// both the request and the body read, and every failure mapped to ProviderUnavailable with a
// detail that is safe to show to a browser. Request URLs and upstream bodies are never copied
// into errors: EIA and FRED carry the API key in the query string, so an echoed URL would leak it.

import { ProviderUnavailable } from './errors.js';

export const DEFAULT_TIMEOUT_MS = 15_000;

export interface HttpDeps {
  fetch: typeof fetch;
  timeoutMs: number;
}

/** A short, secret-free description of a thrown value: at most the Node error code. */
function describeFailure(err: unknown): string {
  const cause: unknown = err instanceof Error ? err.cause : undefined;
  const code = typeof cause === 'object' && cause !== null && 'code' in cause && typeof cause.code === 'string' ? cause.code : '';
  return /^[A-Z0-9_]{2,40}$/.test(code) ? `network error (${code})` : 'network error';
}

async function request<T>(
  providerId: string,
  deps: HttpDeps,
  url: string,
  init: RequestInit | undefined,
  read: (res: Response) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Raced as well as aborted, so a fetch implementation that ignores the signal cannot hang us.
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new ProviderUnavailable(providerId, 'timeout', `timed out after ${deps.timeoutMs} ms`));
    }, deps.timeoutMs);
  });
  const attempt = (async (): Promise<T> => {
    let res: Response;
    try {
      res = await deps.fetch(url, { ...init, signal: controller.signal });
    } catch (err) {
      throw new ProviderUnavailable(providerId, 'network', describeFailure(err));
    }
    if (!res.ok) {
      // Release the connection; the body is deliberately not read into the error.
      void res.body?.cancel().catch(() => undefined);
      throw new ProviderUnavailable(providerId, 'http', `HTTP ${res.status}`);
    }
    return read(res);
  })();
  attempt.catch(() => undefined); // if the timeout wins, the aborted attempt must not reject unhandled
  try {
    return await Promise.race([attempt, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export function requestJson(providerId: string, deps: HttpDeps, url: string, init?: RequestInit): Promise<unknown> {
  return request(providerId, deps, url, init, async (res): Promise<unknown> => {
    try {
      return await res.json();
    } catch {
      throw new ProviderUnavailable(providerId, 'malformed', 'response was not valid JSON');
    }
  });
}

export function requestBytes(providerId: string, deps: HttpDeps, url: string, init?: RequestInit): Promise<Uint8Array> {
  return request(providerId, deps, url, init, async (res): Promise<Uint8Array> => {
    try {
      return new Uint8Array(await res.arrayBuffer());
    } catch {
      throw new ProviderUnavailable(providerId, 'network', 'response body could not be read');
    }
  });
}
