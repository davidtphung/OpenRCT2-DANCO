// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Live GPU rental price board from the Vast.ai marketplace (public listing search, no key):
// median on-demand asking price per GPU-hour for each model, data-centre and consumer cards.
// Verified live 2026-12-15: B300 $9.39, B200 $8.44, H200 $4.71, H100 SXM $3.33, A100 SXM4 $0.84, RTX 4090 $0.46.

import { VAST_API } from './providers/vast.js';

export const GPU_MODELS = [
  { id: 'B300', label: 'NVIDIA B300', tier: 'frontier' },
  { id: 'B200', label: 'NVIDIA B200', tier: 'frontier' },
  { id: 'H200', label: 'NVIDIA H200', tier: 'frontier' },
  { id: 'H100 SXM', label: 'NVIDIA H100 SXM', tier: 'frontier' },
  { id: 'A100 SXM4', label: 'NVIDIA A100 SXM4', tier: 'datacenter' },
  { id: 'L40S', label: 'NVIDIA L40S', tier: 'datacenter' },
  { id: 'RTX 5090', label: 'GeForce RTX 5090', tier: 'consumer' },
  { id: 'RTX 4090', label: 'GeForce RTX 4090', tier: 'consumer' },
  { id: 'RTX 3090', label: 'GeForce RTX 3090', tier: 'consumer' },
] as const;

export interface GpuQuote {
  id: string;
  label: string;
  tier: string;
  usdPerGpuHour: number;
  low: number;
  high: number;
  offers: number;
}

export interface GpuBoard {
  quotes: GpuQuote[];
  asOf: string;
  source: string;
  sourceUrl: string;
  isLive: boolean;
  note: string;
}

const TTL_MS = 20 * 60 * 1000;
let cached: { at: number; board: GpuBoard } | null = null;

const quantile = (sorted: number[], q: number): number => {
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (i - lo);
};
const r3 = (v: number) => Math.round(v * 1000) / 1000;

async function quote(fetchFn: typeof fetch, m: (typeof GPU_MODELS)[number]): Promise<GpuQuote | null> {
  const q = { gpu_name: { eq: m.id }, rentable: { eq: true }, type: 'on-demand', limit: VAST_API.limit };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12_000);
  try {
    const res = await fetchFn(`${VAST_API.endpoint}?q=${encodeURIComponent(JSON.stringify(q))}`, { headers: { accept: 'application/json' }, signal: ctrl.signal });
    if (!res.ok) return null;
    const body = (await res.json()) as { offers?: unknown };
    if (!Array.isArray(body.offers)) return null;
    const per: number[] = [];
    for (const o of body.offers as Record<string, unknown>[]) {
      const total = Number(o?.['dph_total']);
      const n = Number(o?.['num_gpus']);
      if (Number.isFinite(total) && Number.isFinite(n) && total > 0 && n > 0) per.push(total / n);
    }
    if (per.length < VAST_API.minOffers) return null;
    per.sort((a, b) => a - b);
    return { id: m.id, label: m.label, tier: m.tier, usdPerGpuHour: r3(quantile(per, 0.5)), low: r3(quantile(per, 0.1)), high: r3(quantile(per, 0.9)), offers: per.length };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function getGpuBoard(fetchFn: typeof fetch, now: () => number): Promise<GpuBoard> {
  if (cached && now() - cached.at < TTL_MS) return cached.board;
  const quotes = (await Promise.all(GPU_MODELS.map((m) => quote(fetchFn, m)))).filter((q): q is GpuQuote => q !== null);
  const board: GpuBoard = {
    quotes,
    asOf: new Date(now()).toISOString(),
    source: 'Vast.ai marketplace, on-demand offers',
    sourceUrl: VAST_API.pageUrl,
    isLive: quotes.length > 0,
    note: 'Median asking price per GPU-hour (10th to 90th percentile range) across rentable offers right now. A marketplace snapshot, not an index or contract price.',
  };
  if (board.isLive) cached = { at: now(), board };
  return board;
}
