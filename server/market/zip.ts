// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Minimal ZIP reader for CAISO OASIS "SingleZip" downloads: returns the FIRST entry of an archive.
// Supports the stored (0) and deflate (8) methods via node:zlib. Not supported, by design:
// encryption, ZIP64, multi-disk archives. No dependency.

import { Buffer } from 'node:buffer';
import { inflateRawSync } from 'node:zlib';

const LOCAL_HEADER_SIG = 0x04034b50;
const CENTRAL_HEADER_SIG = 0x02014b50;
const END_OF_CENTRAL_DIR_SIG = 0x06054b50;
const LOCAL_HEADER_LEN = 30;
const END_OF_CENTRAL_DIR_LEN = 22;
const FLAG_ENCRYPTED = 0x0001;
/** Sizes follow the data in a "data descriptor" and are zero in the local header (streamed zips, e.g. Java's ZipOutputStream). */
const FLAG_DATA_DESCRIPTOR = 0x0008;
const METHOD_STORED = 0;
const METHOD_DEFLATE = 8;
const ZIP64_MARKER = 0xffffffff;
/** Refuse to inflate more than this (a day of LMP rows is a few kB). */
const MAX_UNCOMPRESSED_BYTES = 32 * 1024 * 1024;

export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

/** Compressed size of the first entry according to the central directory, or null if there is none. */
function sizeFromCentralDirectory(buf: Buffer): number | null {
  const lowest = Math.max(0, buf.length - END_OF_CENTRAL_DIR_LEN - 0xffff); // the trailing comment is at most 65535 bytes
  for (let pos = buf.length - END_OF_CENTRAL_DIR_LEN; pos >= lowest; pos--) {
    if (buf.readUInt32LE(pos) !== END_OF_CENTRAL_DIR_SIG) continue;
    const dirOffset = buf.readUInt32LE(pos + 16);
    if (dirOffset + 46 > buf.length || buf.readUInt32LE(dirOffset) !== CENTRAL_HEADER_SIG) return null;
    if (buf.readUInt32LE(dirOffset + 42) !== 0) return null; // the first central entry must describe the entry at offset 0
    return buf.readUInt32LE(dirOffset + 20);
  }
  return null;
}

/** Reads the first entry of a ZIP archive. Throws Error on anything that is not a readable ZIP. */
export function readFirstZipEntry(bytes: Uint8Array): ZipEntry {
  const buf = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (buf.length < LOCAL_HEADER_LEN || buf.readUInt32LE(0) !== LOCAL_HEADER_SIG) throw new Error('not a ZIP archive (no local file header)');
  const flags = buf.readUInt16LE(6);
  const method = buf.readUInt16LE(8);
  let compressedSize = buf.readUInt32LE(18);
  const nameLength = buf.readUInt16LE(26);
  const extraLength = buf.readUInt16LE(28);
  const dataStart = LOCAL_HEADER_LEN + nameLength + extraLength;
  if (dataStart > buf.length) throw new Error('truncated ZIP local file header');
  if (flags & FLAG_ENCRYPTED) throw new Error('encrypted ZIP entries are not supported');
  const name = buf.toString('utf8', LOCAL_HEADER_LEN, LOCAL_HEADER_LEN + nameLength);

  let sizeKnown = true;
  if (flags & FLAG_DATA_DESCRIPTOR || compressedSize === 0) {
    const fromDirectory = sizeFromCentralDirectory(buf);
    if (fromDirectory !== null) compressedSize = fromDirectory;
    else sizeKnown = !(flags & FLAG_DATA_DESCRIPTOR);
  }
  if (compressedSize === ZIP64_MARKER) throw new Error('ZIP64 archives are not supported');
  if (sizeKnown && dataStart + compressedSize > buf.length) throw new Error('truncated ZIP entry data');
  // Without a size (streamed entry, no central directory) hand zlib everything after the header:
  // a raw deflate stream is self-terminating and trailing bytes are ignored.
  const payload = sizeKnown ? buf.subarray(dataStart, dataStart + compressedSize) : buf.subarray(dataStart);

  if (method === METHOD_STORED) {
    if (!sizeKnown) throw new Error('stored ZIP entry without a size');
    return { name, data: new Uint8Array(payload) };
  }
  if (method === METHOD_DEFLATE) {
    try {
      return { name, data: new Uint8Array(inflateRawSync(payload, { maxOutputLength: MAX_UNCOMPRESSED_BYTES })) };
    } catch {
      throw new Error('ZIP entry could not be inflated');
    }
  }
  throw new Error(`unsupported ZIP compression method ${method}`);
}
