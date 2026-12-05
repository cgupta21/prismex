import { describe, expect, it } from 'vitest';
import {
  MULTIMEDIA_LIMITS,
  mixChannels,
} from '../engine/adapters/multimedia/multimediaCore';

describe('Multimedia Core', () => {
  it('mixes stereo to mono and duplicates mono to stereo', () => {
    const left = new Float32Array([1, 0]);
    const right = new Float32Array([0, -1]);
    const mono = mixChannels([left, right], 1);
    expect(mono.length).toBe(1);
    expect(mono[0][0]).toBeCloseTo(0.5);
    expect(mono[0][1]).toBeCloseTo(-0.5);

    const stereo = mixChannels(mono, 2);
    expect(stereo.length).toBe(2);
    expect(stereo[0][0]).toBeCloseTo(0.5);
    expect(stereo[1][0]).toBeCloseTo(0.5);
  });

  it('enforces Cloudflare Pages 25 MiB asset limit constant', () => {
    expect(MULTIMEDIA_LIMITS.maxCloudflareAssetBytes).toBe(25 * 1024 * 1024);
  });
});
