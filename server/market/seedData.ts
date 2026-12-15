// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Supplies the seeded baseline (data/regions.json + data/commodities.json) to server code.
// Two ways in, so the same backend runs on different hosts:
//  - Node hosts (vite dev/preview, Vercel): read lazily from process.cwd()/data. On Vercel the
//    two files ship with the function (vercel.json includeFiles).
//  - Bundled hosts with no file system (Cloudflare): the entry point imports the JSON and calls
//    setSeedData() before the first request.

import { parseSeedData } from '../../src/market/seeded.js';
import type { SeedData } from '../../src/market/seeded.js';

let memo: SeedData | undefined;

/** Provide the seed data directly (hosts without a file system). */
export function setSeedData(regions: unknown, commodities: unknown): void {
  memo = parseSeedData(regions, commodities);
}

interface NodeFs {
  readFileSync(path: string, encoding: 'utf8'): string;
}

function readJson(file: string): unknown {
  // Looked up at call time, not imported, so bundlers for non-Node hosts never see node:fs.
  const proc = (globalThis as { process?: { cwd(): string; getBuiltinModule?(id: string): unknown } }).process;
  const fs = proc?.getBuiltinModule?.('node:fs') as NodeFs | undefined;
  if (!proc || !fs) throw new Error('Seed data was not provided and no file system is available.');
  return JSON.parse(fs.readFileSync(`${proc.cwd()}/data/${file}`, 'utf8')) as unknown;
}

/** Throws if the seed data is missing or malformed: without it there is no honest baseline to serve. */
export function loadSeedData(): SeedData {
  memo ??= parseSeedData(readJson('regions.json'), readJson('commodities.json'));
  return memo;
}
