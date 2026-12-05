import { describe, expect, it, vi } from 'vitest';
import { VideoConversionAdapter } from '../engine/adapters/video/videoAdapter';
import type { ConversionRequest } from '../types/conversion';

describe('VideoConversionAdapter', () => {
  it('supports MP4, MOV, WEBM, MKV to MP4, WEBM, MOV, MKV, WAV, AIFF, MP3, FLAC, OGG', () => {
    const adapter = new VideoConversionAdapter();
    expect(adapter.supportsPair('MP4', 'WEBM')).toBe(true);
    expect(adapter.supportsPair('WEBM', 'MP4')).toBe(true);
    expect(adapter.supportsPair('MOV', 'MP4')).toBe(true);
    expect(adapter.supportsPair('MKV', 'MP4')).toBe(true);
    expect(adapter.supportsPair('MP4', 'WAV')).toBe(true);
    expect(adapter.supportsPair('MP4', 'MP3')).toBe(true);
    expect(adapter.supportsPair('MP4', 'FLAC')).toBe(true);
    expect(adapter.supportsPair('MP4', 'OGG')).toBe(true);
    expect(adapter.supportsPair('MP4', 'AIFF')).toBe(true);
    expect(adapter.supportsPair('MP4', 'MP4')).toBe(false);
    expect(adapter.supportsPair('AVI', 'MP4')).toBe(false);
  });

  it('rejects conversion cleanly when aborted', async () => {
    const adapter = new VideoConversionAdapter();
    const controller = new AbortController();
    controller.abort();

    const req: ConversionRequest = {
      itemId: 1,
      sourceFormat: 'MP4',
      outputFormat: 'WEBM',
      fileName: 'out.webm',
      buffer: new ArrayBuffer(16),
      settings: { quality: 90, preserveMetadata: false },
      adapterId: adapter.id,
    };

    await expect(
      adapter.convert(req, vi.fn(), controller.signal)
    ).rejects.toMatchObject({ code: 'CANCELLED' });
  });

  it('rejects unsupported output formats', async () => {
    const adapter = new VideoConversionAdapter();
    const req: ConversionRequest = {
      itemId: 2,
      sourceFormat: 'MP4',
      outputFormat: 'AVI',
      fileName: 'out.avi',
      buffer: new ArrayBuffer(16),
      settings: { quality: 90, preserveMetadata: false },
      adapterId: adapter.id,
    };

    await expect(
      adapter.convert(req, vi.fn(), new AbortController().signal)
    ).rejects.toMatchObject({ code: 'UNSUPPORTED_CONVERSION' });
  });
});
