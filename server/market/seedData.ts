// SPDX-License-Identifier: GPL-3.0-or-later
// Loads the seeded baseline (data/regions.json + data/commodities.json) for server code.
// Read lazily from process.cwd() and memoised: cwd is the project root under `vite dev` /
// `vite preview`, and on Vercel the two files ship with the function (vercel.json includeFiles).
// JSON is not `import`ed here because the function runs as plain ESM without a bundler.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseSeedData } from '../../src/market/seeded.js';
import type { SeedData } from '../../src/market/seeded.js';

let memo: SeedData | undefined;

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(path.join(process.cwd(), 'data', file), 'utf8')) as unknown;
}

/** Throws if a seed file is missing or malformed: without it there is no honest baseline to serve. */
export function loadSeedData(): SeedData {
  memo ??= parseSeedData(readJson('regions.json'), readJson('commodities.json'));
  return memo;
}
