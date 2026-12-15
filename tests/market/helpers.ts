// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Shared test helpers for the market-data layer: a fixed clock, a small self-contained seed
// (so provider contract tests do not depend on edits to data/*.json), a recording fake fetch,
// and a ZIP builder for the CAISO reader tests.

import { crc32, deflateRawSync } from 'node:zlib';
import type { ProviderDeps } from '../../server/market/providers/base.js';
import { findRegion, parseSeedData } from '../../src/market/seeded.js';
import type { RegionSeed, SeedData } from '../../src/market/seeded.js';

/** "Now" for every test that needs a clock: 2026-12-15 18:00 UTC (12:00 Central, 13:00 Eastern, 10:00 Pacific). */
export const NOW = Date.parse('2026-12-15T18:00:00Z');
export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

const mix = { gas: 0.5, coal: 0.1, nuclear: 0.1, solar: 0.1, wind: 0.1, hydro: 0.05, geothermal: 0, other: 0.05 };
const market = { retailIndustrialCents: 6.6, retailCommercialCents: 8.9, wholesaleUsdMWh: 33, demandChargeUsdKwMonth: 6, capacityMarket: false };

/** A four-region, three-commodity seed in the same shape as data/regions.json + data/commodities.json. */
export const TEST_SEED: SeedData = parseSeedData(
  {
    _meta: { seedDate: '2026-12-15' },
    regions: [
      { id: 'texas', name: 'Texas (ERCOT)', state: 'TX', utility: 'Oncor', iso: 'ERCOT', isoZone: 'HB_NORTH', hubLabel: 'ERCOT North Hub', balancingAuthority: 'ERCO', market, gridMix: mix },
      { id: 'nova', name: 'Northern Virginia', state: 'VA', utility: 'Dominion', iso: 'PJM', isoZone: 'DOM', hubLabel: 'PJM Dominion zone', balancingAuthority: 'PJM', market: { ...market, wholesaleUsdMWh: 42, capacityMarket: true }, gridMix: mix },
      { id: 'california', name: 'California', state: 'CA', utility: 'PG&E', iso: 'CAISO', isoZone: 'TH_NP15_GEN-APND', hubLabel: 'CAISO NP15 hub', balancingAuthority: 'CISO', market: { ...market, wholesaleUsdMWh: 52 }, gridMix: mix },
      { id: 'arizona', name: 'Arizona', state: 'AZ', utility: 'APS / SRP', iso: 'NONE', isoZone: 'PALOVERDE', hubLabel: 'Palo Verde hub (proxy, simulated)', balancingAuthority: 'AZPS', caisoRtNode: 'ELAP_AZPS-APND', market: { ...market, wholesaleUsdMWh: 46 }, gridMix: mix },
    ],
  },
  {
    _meta: { seedDate: '2026-12-15' },
    commodities: [
      { symbol: 'gas', name: 'Natural gas (Henry Hub)', unit: '$/MMBtu', basePrice: 3.2, volatility: 0.035, reversion: 0.012, live: { provider: 'eia', route: 'natural-gas/pri/fut', series: 'RNGWHHD', frequency: 'daily' } },
      { symbol: 'coal', name: 'Thermal coal', unit: '$/short ton', basePrice: 68, volatility: 0.015, reversion: 0.006, live: { provider: 'fred', series: 'PCOALAUUSDM', frequency: 'monthly', proxy: 'Australian thermal coal, $/metric ton (global benchmark, not a US delivered price)' } },
      { symbol: 'lithium', name: 'Lithium carbonate', unit: '$/t', basePrice: 12500, volatility: 0.025, reversion: 0.005, live: null },
    ],
  },
);

export function testRegion(id: string): RegionSeed {
  const region = findRegion(TEST_SEED, id);
  if (!region) throw new Error(`test seed has no region ${id}`);
  return region;
}

export interface FetchCall {
  url: URL;
  method: string;
  headers: Headers;
  body: string;
}

type Responder = (call: FetchCall) => Response | Promise<Response>;

/** A `fetch` that records every call and answers from `respond`. Relative URLs resolve against http://localhost. */
export function fakeFetch(respond: Responder): { fetch: typeof fetch; calls: FetchCall[] } {
  const calls: FetchCall[] = [];
  const fetchFn: typeof fetch = async (input, init) => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const call: FetchCall = {
      url: new URL(raw, 'http://localhost'),
      method: init?.method ?? 'GET',
      headers: new Headers(init?.headers),
      body: typeof init?.body === 'string' ? init.body : '',
    };
    calls.push(call);
    return respond(call);
  };
  return { fetch: fetchFn, calls };
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

/** A fetch that never answers (and ignores the abort signal): for timeout tests. */
export const hangingFetch: typeof fetch = () => new Promise<Response>(() => undefined);

export function providerDeps(fetchFn: typeof fetch, overrides: Partial<ProviderDeps> = {}): ProviderDeps {
  return { fetch: fetchFn, now: () => NOW, timeoutMs: 1000, seed: () => TEST_SEED, ...overrides };
}

export interface ZipOptions {
  method?: 'deflate' | 'stored';
  /** Streamed entry: sizes and CRC are zero in the local header and follow the data (flag bit 3), as Java writes them. */
  streamed?: boolean;
  /** Set false to omit the central directory and end record. */
  centralDirectory?: boolean;
}

/** Builds a single-entry ZIP archive byte by byte (PKWARE APPNOTE layout). */
export function buildZip(name: string, content: string | Uint8Array, options: ZipOptions = {}): Uint8Array<ArrayBuffer> {
  const { method = 'deflate', streamed = false, centralDirectory = true } = options;
  const raw = Buffer.from(content);
  const data = method === 'deflate' ? deflateRawSync(raw) : raw;
  const nameBytes = Buffer.from(name, 'utf8');
  const methodCode = method === 'deflate' ? 8 : 0;
  const flags = streamed ? 0x0008 : 0;
  const crc = crc32(raw);

  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4); // version needed
  local.writeUInt16LE(flags, 6);
  local.writeUInt16LE(methodCode, 8);
  local.writeUInt16LE(0, 10); // time
  local.writeUInt16LE(0x21, 12); // date
  local.writeUInt32LE(streamed ? 0 : crc, 14);
  local.writeUInt32LE(streamed ? 0 : data.length, 18);
  local.writeUInt32LE(streamed ? 0 : raw.length, 22);
  local.writeUInt16LE(nameBytes.length, 26);
  local.writeUInt16LE(0, 28); // extra length

  const parts: Buffer[] = [local, nameBytes, data];
  if (streamed) {
    const descriptor = Buffer.alloc(16);
    descriptor.writeUInt32LE(0x08074b50, 0);
    descriptor.writeUInt32LE(crc, 4);
    descriptor.writeUInt32LE(data.length, 8);
    descriptor.writeUInt32LE(raw.length, 12);
    parts.push(descriptor);
  }
  if (centralDirectory) {
    const directoryOffset = parts.reduce((n, p) => n + p.length, 0);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4); // version made by
    central.writeUInt16LE(20, 6); // version needed
    central.writeUInt16LE(flags, 8);
    central.writeUInt16LE(methodCode, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x21, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(0, 42); // local header offset
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(1, 8); // entries on this disk
    end.writeUInt16LE(1, 10); // entries in total
    end.writeUInt32LE(central.length + nameBytes.length, 12);
    end.writeUInt32LE(directoryOffset, 16);
    parts.push(central, nameBytes, end);
  }
  return new Uint8Array(Buffer.concat(parts));
}
