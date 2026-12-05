import { describe, expect, it, vi } from 'vitest';
import { AudioConversionAdapter } from '../engine/adapters/audio/audioAdapter';
import {
  encodeAiff,
  encodeFlac,
  encodeWav,
} from '../engine/adapters/audio/pcmCodecs';
import type { ConversionRequest } from '../types/conversion';

describe('Audio PCM Codecs & Adapter', () => {
  it('encodes mono sine-wave Float32Array to 16-bit WAV with valid RIFF header', () => {
    const sampleRate = 44100;
    const samples = new Float32Array(441);
    for (let i = 0; i < samples.length; i += 1) {
      samples[i] = Math.sin((2 * Math.PI * 440 * i) / sampleRate);
    }

    const wav = encodeWav([samples], sampleRate);
    const view = new DataView(wav);
    const header = new TextDecoder('ascii').decode(new Uint8Array(wav, 0, 12));
    expect(header).toBe('RIFF' + header.slice(4, 8) + 'WAVE');
    expect(view.getUint16(22, true)).toBe(1); // mono
    expect(view.getUint32(24, true)).toBe(44100);
    expect(wav.byteLength).toBe(44 + 441 * 2);
  });

  it('clamps out-of-range PCM samples to prevent overflow clipping', () => {
    const samples = new Float32Array([2.5, -2.5, Number.NaN]);
    const wav = encodeWav([samples], 44100);
    const view = new DataView(wav);
    expect(view.getInt16(44, true)).toBe(0x7fff);
    expect(view.getInt16(46, true)).toBe(-0x8000);
    expect(view.getInt16(48, true)).toBe(0);
  });

  it('encodes stereo PCM to AIFF with FORM/AIFF header', () => {
    const left = new Float32Array([0.5, -0.5]);
    const right = new Float32Array([-0.5, 0.5]);
    const aiff = encodeAiff([left, right], 48000);
    const header = new TextDecoder('ascii').decode(new Uint8Array(aiff, 0, 12));
    expect(header.startsWith('FORM')).toBe(true);
    expect(header.endsWith('AIFF')).toBe(true);
  });

  it('encodes PCM to FLAC with fLaC header and STREAMINFO', () => {
    const samples = new Float32Array([0, 0.25, -0.25, 0]);
    const flac = encodeFlac([samples], 44100);
    const bytes = new Uint8Array(flac);
    const magic = new TextDecoder('ascii').decode(bytes.slice(0, 4));
    expect(magic).toBe('fLaC');
    expect(bytes[4]).toBe(0x80); // last metadata block, type STREAMINFO
    expect(bytes[7]).toBe(34); // STREAMINFO length
  });

  it('advertises supported pairs and rejects unimplemented encoders', async () => {
    const adapter = new AudioConversionAdapter();
    expect(adapter.supportsPair('MP3', 'WAV')).toBe(true);
    expect(adapter.supportsPair('WAV', 'MP3')).toBe(true);
    expect(adapter.supportsPair('WAV', 'FLAC')).toBe(true);
    expect(adapter.supportsPair('FLAC', 'WAV')).toBe(true);
    expect(adapter.supportsPair('WAV', 'OGG')).toBe(true);
    expect(adapter.supportsPair('WAV', 'AAC')).toBe(false);

    const req: ConversionRequest = {
      itemId: 1,
      sourceFormat: 'WAV',
      outputFormat: 'AAC',
      fileName: 'out.aac',
      buffer: new ArrayBuffer(16),
      settings: { quality: 90, preserveMetadata: false },
      adapterId: adapter.id,
    };

    await expect(
      adapter.convert(req, vi.fn(), new AbortController().signal)
    ).rejects.toMatchObject({ code: 'UNSUPPORTED_CONVERSION' });
  });
});
