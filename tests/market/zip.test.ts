// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Round trip for the minimal single-entry ZIP reader used by the CAISO provider.
// The archives are built in the test with node:zlib (see buildZip in helpers.ts).

import { describe, expect, it } from 'vitest';
import { readFirstZipEntry } from '../../server/market/zip.js';
import { buildZip } from './helpers.js';

const CSV = 'INTERVALSTARTTIME_GMT,LMP_TYPE,MW\n2026-12-15T08:00:00-00:00,LMP,41.83\n'.repeat(50);
const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

describe('readFirstZipEntry', () => {
  it('reads a deflated entry', () => {
    const zip = buildZip('20261215_PRC_LMP_DAM.csv', CSV);
    expect(zip.length).toBeLessThan(CSV.length); // it really was compressed
    const entry = readFirstZipEntry(zip);
    expect(entry.name).toBe('20261215_PRC_LMP_DAM.csv');
    expect(text(entry.data)).toBe(CSV);
  });

  it('reads a stored (uncompressed) entry', () => {
    const entry = readFirstZipEntry(buildZip('a.csv', CSV, { method: 'stored' }));
    expect(entry.name).toBe('a.csv');
    expect(text(entry.data)).toBe(CSV);
  });

  it('reads a streamed entry whose sizes are only in the central directory (as Java writes them)', () => {
    expect(text(readFirstZipEntry(buildZip('a.csv', CSV, { streamed: true })).data)).toBe(CSV);
    expect(text(readFirstZipEntry(buildZip('a.csv', CSV, { streamed: true, method: 'stored' })).data)).toBe(CSV);
  });

  it('reads a streamed deflate entry even without a central directory', () => {
    expect(text(readFirstZipEntry(buildZip('a.csv', CSV, { streamed: true, centralDirectory: false })).data)).toBe(CSV);
  });

  it('reads an entry without a central directory when the local header has the sizes', () => {
    expect(text(readFirstZipEntry(buildZip('a.csv', CSV, { centralDirectory: false })).data)).toBe(CSV);
  });

  it('handles an empty file and a non-ASCII name', () => {
    const entry = readFirstZipEntry(buildZip('preços.csv', '', { method: 'stored' }));
    expect(entry.name).toBe('preços.csv');
    expect(entry.data).toHaveLength(0);
  });

  it('works on a view into a larger buffer', () => {
    const zip = buildZip('a.csv', CSV);
    const padded = new Uint8Array(zip.length + 20);
    padded.set(zip, 7);
    expect(text(readFirstZipEntry(padded.subarray(7, 7 + zip.length)).data)).toBe(CSV);
  });

  it('rejects input that is not a ZIP', () => {
    expect(() => readFirstZipEntry(new TextEncoder().encode('<html>Service unavailable</html>'))).toThrow(/not a ZIP/);
    expect(() => readFirstZipEntry(new Uint8Array(0))).toThrow(/not a ZIP/);
  });

  it('rejects truncated archives', () => {
    const zip = buildZip('a.csv', CSV, { centralDirectory: false });
    expect(() => readFirstZipEntry(zip.subarray(0, zip.length - 10))).toThrow(/truncated/);
    expect(() => readFirstZipEntry(zip.subarray(0, 32))).toThrow(/truncated/);
  });

  it('rejects corrupt deflate data, unsupported methods and encrypted entries', () => {
    const corrupt = buildZip('a.csv', CSV, { centralDirectory: false });
    corrupt.fill(0xff, 40, 60);
    expect(() => readFirstZipEntry(corrupt)).toThrow(/could not be inflated/);

    const bzip = buildZip('a.csv', CSV, { centralDirectory: false });
    bzip[8] = 12; // compression method 12 = bzip2
    expect(() => readFirstZipEntry(bzip)).toThrow(/unsupported ZIP compression method 12/);

    const encrypted = buildZip('a.csv', CSV, { centralDirectory: false });
    encrypted[6] = 0x01;
    expect(() => readFirstZipEntry(encrypted)).toThrow(/encrypted/);
  });

  it('rejects a streamed stored entry with no size anywhere', () => {
    expect(() => readFirstZipEntry(buildZip('a.csv', CSV, { streamed: true, method: 'stored', centralDirectory: false }))).toThrow(/without a size/);
  });
});
