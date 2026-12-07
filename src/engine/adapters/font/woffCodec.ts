import { createEngineError } from '../../errors';

export const MAX_SFNT_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

function pad4(length: number): number {
  return (length + 3) & ~3;
}

export async function sfntToWoff(
  buffer: ArrayBuffer,
  itemId?: number
): Promise<ArrayBuffer> {
  if (buffer.byteLength < 12) {
    throw createEngineError(
      'VALIDATION_FAILED',
      'Invalid SFNT font header.',
      itemId
    );
  }

  const { zlibSync } = await import('fflate');
  const view = new DataView(buffer);
  const srcBytes = new Uint8Array(buffer);
  const flavor = view.getUint32(0, false);
  const numTables = view.getUint16(4, false);

  if (buffer.byteLength < 12 + numTables * 16) {
    throw createEngineError(
      'VALIDATION_FAILED',
      'Truncated SFNT table directory.',
      itemId
    );
  }

  interface TableEntry {
    tag: number;
    checksum: number;
    origLength: number;
    compData: Uint8Array;
  }

  const tables: TableEntry[] = [];
  let totalSfntSize = pad4(12 + numTables * 16);

  for (let i = 0; i < numTables; i += 1) {
    const dirOffset = 12 + i * 16;
    const tag = view.getUint32(dirOffset, false);
    const checksum = view.getUint32(dirOffset + 4, false);
    const offset = view.getUint32(dirOffset + 8, false);
    const origLength = view.getUint32(dirOffset + 12, false);

    if (offset + origLength > buffer.byteLength) {
      throw createEngineError(
        'VALIDATION_FAILED',
        'SFNT table out of bounds.',
        itemId
      );
    }

    const raw = srcBytes.subarray(offset, offset + origLength);
    const compressed = zlibSync(raw, { level: 6 });
    const compData = compressed.length < raw.length ? compressed : raw;

    tables.push({ tag, checksum, origLength, compData });
    totalSfntSize += pad4(origLength);
  }

  const woffHeaderSize = 44;
  const woffDirSize = numTables * 20;
  let dataOffset = woffHeaderSize + woffDirSize;
  const totalWoffSize = tables.reduce(
    (acc, t) => acc + pad4(t.compData.length),
    dataOffset
  );

  const out = new ArrayBuffer(totalWoffSize);
  const outView = new DataView(out);
  const outBytes = new Uint8Array(out);

  // WOFFHeader (44 bytes)
  outView.setUint32(0, 0x774f4646, false); // 'wOFF'
  outView.setUint32(4, flavor, false);
  outView.setUint32(8, totalWoffSize, false);
  outView.setUint16(12, numTables, false);
  outView.setUint16(14, 0, false); // reserved
  outView.setUint32(16, totalSfntSize, false);
  outView.setUint16(20, 1, false); // majorVersion
  outView.setUint16(22, 0, false); // minorVersion

  for (let i = 0; i < numTables; i += 1) {
    const t = tables[i];
    const dirPos = woffHeaderSize + i * 20;
    outView.setUint32(dirPos, t.tag, false);
    outView.setUint32(dirPos + 4, dataOffset, false);
    outView.setUint32(dirPos + 8, t.compData.length, false);
    outView.setUint32(dirPos + 12, t.origLength, false);
    outView.setUint32(dirPos + 16, t.checksum, false);

    outBytes.set(t.compData, dataOffset);
    dataOffset += pad4(t.compData.length);
  }

  return out;
}

export async function woffToSfnt(
  buffer: ArrayBuffer,
  itemId?: number
): Promise<{ buffer: ArrayBuffer; flavor: number }> {
  if (buffer.byteLength < 44) {
    throw createEngineError(
      'VALIDATION_FAILED',
      'Invalid WOFF header.',
      itemId
    );
  }

  const { unzlibSync } = await import('fflate');
  const view = new DataView(buffer);
  const srcBytes = new Uint8Array(buffer);

  if (view.getUint32(0, false) !== 0x774f4646) {
    throw createEngineError(
      'VALIDATION_FAILED',
      'Invalid WOFF signature.',
      itemId
    );
  }

  const flavor = view.getUint32(4, false);
  const numTables = view.getUint16(12, false);
  const totalSfntSize = view.getUint32(16, false);

  if (numTables === 0 || numTables > 128) {
    throw createEngineError(
      'VALIDATION_FAILED',
      'Invalid WOFF table count.',
      itemId
    );
  }

  if (totalSfntSize > MAX_SFNT_SIZE_BYTES) {
    throw createEngineError(
      'FILE_TOO_LARGE',
      'Decompressed font exceeds 50 MB limit.',
      itemId
    );
  }

  const out = new ArrayBuffer(totalSfntSize);
  const outView = new DataView(out);
  const outBytes = new Uint8Array(out);

  // SFNT OffsetTable (12 bytes)
  outView.setUint32(0, flavor, false);
  outView.setUint16(4, numTables, false);
  const entrySelector = Math.floor(Math.log2(Math.max(1, numTables)));
  const searchRange = Math.pow(2, entrySelector) * 16;
  outView.setUint16(6, searchRange, false);
  outView.setUint16(8, entrySelector, false);
  outView.setUint16(10, numTables * 16 - searchRange, false);

  let dataOffset = pad4(12 + numTables * 16);
  let headOffset = -1;

  for (let i = 0; i < numTables; i += 1) {
    const woffDir = 44 + i * 20;
    const tag = view.getUint32(woffDir, false);
    const offset = view.getUint32(woffDir + 4, false);
    const compLength = view.getUint32(woffDir + 8, false);
    const origLength = view.getUint32(woffDir + 12, false);
    const checksum = view.getUint32(woffDir + 16, false);

    if (offset + compLength > buffer.byteLength) {
      throw createEngineError(
        'VALIDATION_FAILED',
        'WOFF table out of bounds.',
        itemId
      );
    }

    const compressed = srcBytes.subarray(offset, offset + compLength);
    const raw = compLength < origLength ? unzlibSync(compressed) : compressed;

    if (tag === 0x68656164) {
      headOffset = dataOffset;
    }

    const sfntDir = 12 + i * 16;
    outView.setUint32(sfntDir, tag, false);
    outView.setUint32(sfntDir + 4, checksum, false);
    outView.setUint32(sfntDir + 8, dataOffset, false);
    outView.setUint32(sfntDir + 12, origLength, false);

    outBytes.set(raw, dataOffset);
    dataOffset += pad4(origLength);
  }

  // Recompute head.checkSumAdjustment for the new SFNT layout. The WOFF
  // directory only carries per-table checksums; without this the whole-font
  // checksum is stale and strict consumers can reject the font.
  if (headOffset >= 0 && headOffset + 12 <= out.byteLength) {
    outView.setUint32(headOffset + 8, 0, false);
    let sum = 0;
    const limit = outBytes.length - (outBytes.length % 4);
    for (let i = 0; i < limit; i += 4) {
      sum = (sum + outView.getUint32(i, false)) >>> 0;
    }
    outView.setUint32(headOffset + 8, (0xb1b0afba - sum) >>> 0, false);
  }

  return { buffer: out, flavor };
}

export async function sfntToWoff2(buffer: ArrayBuffer): Promise<ArrayBuffer> {
  const { compress } = await import('wawoff2/compress.js');
  const out = await compress(new Uint8Array(buffer));
  return out.buffer.slice(
    out.byteOffset,
    out.byteOffset + out.byteLength
  ) as ArrayBuffer;
}

export async function woff2ToSfnt(
  buffer: ArrayBuffer
): Promise<{ buffer: ArrayBuffer; flavor: number }> {
  const { decompress } = await import('wawoff2/decompress.js');
  const out = await decompress(new Uint8Array(buffer));
  const ab = out.buffer.slice(
    out.byteOffset,
    out.byteOffset + out.byteLength
  ) as ArrayBuffer;
  const flavor = new DataView(ab).getUint32(0, false);
  return { buffer: ab, flavor };
}
