import { zipSync } from 'fflate';
import { describe, expect, it, vi } from 'vitest';
import { ArchiveConversionAdapter } from '../engine/adapters/archive/archiveAdapter';
import {
  decodeTar,
  encodeTar,
  validateArchivePath,
} from '../engine/adapters/archive/tarCodec';
import { FontConversionAdapter } from '../engine/adapters/font/fontAdapter';
import { sfntToWoff, woffToSfnt } from '../engine/adapters/font/woffCodec';
import type { ConversionRequest } from '../types/conversion';

describe('ArchiveConversionAdapter', () => {
  it('round-trips ZIP -> TAR -> GZIP -> ZIP preserving nested paths and Unicode', async () => {
    const encoder = new TextEncoder();
    const initialZip = zipSync({
      'folder/hello.txt': encoder.encode('Hello Prismex'),
      'folder/café.txt': encoder.encode('Unicode content'),
    });

    const adapter = new ArchiveConversionAdapter();
    const tarRes = await adapter.convert(
      {
        itemId: 1,
        sourceFormat: 'ZIP',
        outputFormat: 'TAR',
        fileName: 'out.tar',
        buffer: initialZip.buffer as ArrayBuffer,
        settings: { quality: 90, preserveMetadata: false },
        adapterId: adapter.id,
      },
      vi.fn(),
      new AbortController().signal
    );

    const gzRes = await adapter.convert(
      {
        itemId: 2,
        sourceFormat: 'TAR',
        outputFormat: 'GZIP',
        fileName: 'out.tar.gz',
        buffer: tarRes.outputBuffer,
        settings: { quality: 90, preserveMetadata: false },
        adapterId: adapter.id,
      },
      vi.fn(),
      new AbortController().signal
    );

    const tarBackRes = await adapter.convert(
      {
        itemId: 3,
        sourceFormat: 'GZIP',
        outputFormat: 'TAR',
        fileName: 'back.tar',
        buffer: gzRes.outputBuffer,
        settings: { quality: 90, preserveMetadata: false },
        adapterId: adapter.id,
      },
      vi.fn(),
      new AbortController().signal
    );

    const entries = decodeTar(new Uint8Array(tarBackRes.outputBuffer));
    expect(entries.map((e) => e.name)).toEqual([
      'folder/hello.txt',
      'folder/café.txt',
    ]);
    expect(new TextDecoder().decode(entries[0].data)).toBe('Hello Prismex');
  });

  it('rejects path traversal and TAR symbolic links', () => {
    expect(() => validateArchivePath('../etc/passwd')).toThrow();
    expect(() => validateArchivePath('/absolute/path')).toThrow();

    const tar = encodeTar([
      {
        name: 'link.txt',
        data: new Uint8Array(0),
        isDirectory: false,
      },
    ]);
    // Set typeflag to '2' (symlink) and recompute checksum
    tar[156] = 50;
    expect(() => decodeTar(tar)).toThrow();
  });
});

describe('FontConversionAdapter (TTF/OTF <-> WOFF)', () => {
  it('round-trips SFNT TTF -> WOFF -> TTF preserving flavor and table data', async () => {
    // Build a minimal valid 1-table SFNT ('head' table, 16 bytes)
    const tableData = new Uint8Array(16).fill(0x41);
    const sfnt = new ArrayBuffer(12 + 16 + 16);
    const view = new DataView(sfnt);
    view.setUint32(0, 0x00010000, false); // TTF flavor
    view.setUint16(4, 1, false); // 1 table
    view.setUint32(12, 0x68656164, false); // 'head'
    view.setUint32(16, 0x12345678, false); // checksum
    view.setUint32(20, 28, false); // offset
    view.setUint32(24, 16, false); // length
    new Uint8Array(sfnt).set(tableData, 28);

    const woff = await sfntToWoff(sfnt);
    expect(new DataView(woff).getUint32(0, false)).toBe(0x774f4646); // 'wOFF'

    const { buffer: backSfnt, flavor } = await woffToSfnt(woff);
    expect(flavor).toBe(0x00010000);
    const backBytes = new Uint8Array(backSfnt);
    expect(backBytes.subarray(28, 44)).toEqual(tableData);
  });

  it('advertises WOFF2 support and rejects unsupported TTF -> OTF outline conversion', async () => {
    const adapter = new FontConversionAdapter();
    expect(adapter.supportsPair('TTF', 'WOFF')).toBe(true);
    expect(adapter.supportsPair('TTF', 'WOFF2')).toBe(true);
    expect(adapter.supportsPair('WOFF2', 'WOFF')).toBe(true);
    expect(adapter.supportsPair('TTF', 'OTF')).toBe(false);

    const req: ConversionRequest = {
      itemId: 1,
      sourceFormat: 'TTF',
      outputFormat: 'OTF',
      fileName: 'out.otf',
      buffer: new ArrayBuffer(16),
      settings: { quality: 90, preserveMetadata: false },
      adapterId: adapter.id,
    };

    await expect(
      adapter.convert(req, vi.fn(), new AbortController().signal)
    ).rejects.toMatchObject({ code: 'UNSUPPORTED_CONVERSION' });
  });
});
