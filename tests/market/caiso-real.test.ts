// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Regression test from the first live CAISO response (2026-12-15): the archive streams its entry,
// so the local header carries zero sizes (flag bit 3) and the real sizes live in the central directory.
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readFirstZipEntry } from '../../server/market/zip';

function streamedZip(name: string, text: string): Uint8Array {
  const data = deflateRawSync(Buffer.from(text));
  const nameBuf = Buffer.from(name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0808, 6); local.writeUInt16LE(8, 8);
  local.writeUInt16LE(nameBuf.length, 26);
  const desc = Buffer.alloc(16);
  desc.writeUInt32LE(0x08074b50, 0); desc.writeUInt32LE(data.length, 8); desc.writeUInt32LE(text.length, 12);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(0x0808, 8); central.writeUInt16LE(8, 10);
  central.writeUInt32LE(data.length, 20); central.writeUInt32LE(text.length, 24); central.writeUInt16LE(nameBuf.length, 28); central.writeUInt32LE(0, 42);
  const cdOffset = local.length + nameBuf.length + data.length + desc.length;
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(1, 8); eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(central.length + nameBuf.length, 12); eocd.writeUInt32LE(cdOffset, 16);
  return new Uint8Array(Buffer.concat([local, nameBuf, data, desc, central, nameBuf, eocd]));
}

describe('CAISO streamed ZIP', () => {
  it('reads an entry whose sizes are only in the central directory', () => {
    const csv = 'INTERVALSTARTTIME_GMT,NODE,LMP_TYPE,MW\n2026-12-15T08:00:00-00:00,TH_NP15_GEN-APND,LMP,41.2\n';
    const out = readFirstZipEntry(streamedZip('PRC_LMP_DAM_v12.csv', csv));
    expect(out.name).toBe('PRC_LMP_DAM_v12.csv');
    expect(new TextDecoder().decode(out.data)).toBe(csv);
  });
});
