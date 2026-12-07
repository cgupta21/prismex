import { createEngineError } from '../../errors';

export const MAX_ARCHIVE_DECOMPRESSED_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_ARCHIVE_ENTRIES = 1000;

export interface ArchiveEntry {
  name: string;
  data: Uint8Array;
  isDirectory: boolean;
}

export function validateArchivePath(rawPath: string, itemId?: number): string {
  const normalized = rawPath.replace(/\\/g, '/');
  if (
    normalized.startsWith('/') ||
    /^[a-zA-Z]:/.test(normalized) ||
    normalized.split('/').includes('..')
  ) {
    throw createEngineError(
      'VALIDATION_FAILED',
      `Unsafe archive path rejected: "${rawPath}".`,
      itemId
    );
  }
  return normalized;
}

function writeOctal(
  buf: Uint8Array,
  offset: number,
  length: number,
  value: number
): void {
  const str = value.toString(8).padStart(length - 1, '0');
  for (let i = 0; i < length - 1; i += 1) {
    buf[offset + i] = str.charCodeAt(i);
  }
  buf[offset + length - 1] = 0;
}

function readOctal(buf: Uint8Array, offset: number, length: number): number {
  const slice = new TextDecoder('ascii')
    .decode(buf.subarray(offset, offset + length))
    .replace(/\0.*$/, '')
    .trim();
  return slice ? parseInt(slice, 8) : 0;
}

export function encodeTar(entries: ArchiveEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const blocks: Uint8Array[] = [];

  for (const entry of entries) {
    const header = new Uint8Array(512);
    const nameBytes = encoder.encode(entry.name);
    header.set(nameBytes.subarray(0, 100), 0);
    writeOctal(header, 100, 8, entry.isDirectory ? 0o755 : 0o644);
    writeOctal(header, 108, 8, 0);
    writeOctal(header, 116, 8, 0);
    writeOctal(header, 124, 12, entry.isDirectory ? 0 : entry.data.length);
    writeOctal(header, 136, 12, Math.floor(Date.now() / 1000));
    header.fill(32, 148, 156); // checksum spaces
    header[156] = entry.isDirectory ? 53 : 48; // '5' dir, '0' file
    header.set(encoder.encode('ustar\0'), 257);
    header.set(encoder.encode('00'), 263);

    let checksum = 0;
    for (let i = 0; i < 512; i += 1) checksum += header[i];
    writeOctal(header, 148, 7, checksum);
    header[155] = 32;

    blocks.push(header);

    if (!entry.isDirectory && entry.data.length > 0) {
      const paddedSize = Math.ceil(entry.data.length / 512) * 512;
      const body = new Uint8Array(paddedSize);
      body.set(entry.data, 0);
      blocks.push(body);
    }
  }

  blocks.push(new Uint8Array(1024)); // Two 512-byte EOF blocks

  const total = blocks.reduce((acc, b) => acc + b.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const b of blocks) {
    out.set(b, pos);
    pos += b.length;
  }
  return out;
}

function validateTarChecksum(
  header: Uint8Array,
  rawName: string,
  itemId?: number
): void {
  const stored = readOctal(header, 148, 8);
  let unsigned = 0;
  let signed = 0;
  for (let i = 0; i < 512; i += 1) {
    // Treat the checksum field (148..155) as spaces while summing.
    const byte = i >= 148 && i < 156 ? 0x20 : header[i];
    unsigned += byte;
    signed += byte > 127 ? byte - 256 : byte;
  }
  if (stored !== unsigned && stored !== signed) {
    throw createEngineError(
      'VALIDATION_FAILED',
      `Invalid TAR: header checksum mismatch for "${rawName || 'unknown'}".`,
      itemId
    );
  }
}

export function decodeTar(buffer: Uint8Array, itemId?: number): ArchiveEntry[] {
  if (buffer.length === 0 || buffer.length % 512 !== 0) {
    throw createEngineError(
      'VALIDATION_FAILED',
      'Invalid TAR: size is not a multiple of 512 bytes.',
      itemId
    );
  }

  const entries: ArchiveEntry[] = [];
  const decoder = new TextDecoder('utf-8');
  let offset = 0;
  let totalBytes = 0;
  let sawHeader = false;

  while (offset + 512 <= buffer.length) {
    const header = buffer.subarray(offset, offset + 512);
    const isZero = header.every((b) => b === 0);
    if (isZero) break;

    const rawName = decoder
      .decode(header.subarray(0, 100))
      .replace(/\0.*$/, '');
    validateTarChecksum(header, rawName, itemId);
    sawHeader = true;
    const typeFlag = String.fromCharCode(header[156] || 48);

    if (typeFlag === '1' || typeFlag === '2') {
      throw createEngineError(
        'VALIDATION_FAILED',
        `Unsafe symbolic/hard link rejected in TAR: "${rawName}".`,
        itemId
      );
    }

    const name = validateArchivePath(rawName, itemId);
    const size = readOctal(header, 124, 12);
    offset += 512;

    totalBytes += size;
    if (totalBytes > MAX_ARCHIVE_DECOMPRESSED_BYTES) {
      throw createEngineError(
        'FILE_TOO_LARGE',
        'TAR archive exceeds 50 MB size limit.',
        itemId
      );
    }

    if (entries.length >= MAX_ARCHIVE_ENTRIES) {
      throw createEngineError(
        'FILE_TOO_LARGE',
        `TAR archive exceeds ${MAX_ARCHIVE_ENTRIES} entries limit.`,
        itemId
      );
    }

    const isDirectory = typeFlag === '5' || name.endsWith('/');
    const data = isDirectory
      ? new Uint8Array(0)
      : buffer.slice(offset, offset + size);
    entries.push({ name, data, isDirectory });

    offset += Math.ceil(size / 512) * 512;
  }

  if (!sawHeader) {
    throw createEngineError(
      'VALIDATION_FAILED',
      'Invalid TAR: no archive entries found.',
      itemId
    );
  }

  return entries;
}
