import { createEngineError } from '../../errors';

export const MULTIMEDIA_LIMITS = {
  maxDurationSec: 600, // 10 minutes
  maxDecodedPcmBytes: 128 * 1024 * 1024, // 128 MB
  mediaTimeoutMs: 120_000, // 2 minutes
  maxCloudflareAssetBytes: 25 * 1024 * 1024, // 25 MiB
} as const;

export interface DecodedPcmAudio {
  channels: Float32Array[];
  sampleRate: number;
  durationSec: number;
}

export function mixChannels(
  channels: Float32Array[],
  targetChannels: 1 | 2
): Float32Array[] {
  if (channels.length === targetChannels) return channels;
  const length = channels[0]?.length ?? 0;

  if (targetChannels === 1) {
    const mono = new Float32Array(length);
    for (let i = 0; i < length; i += 1) {
      let sum = 0;
      for (let ch = 0; ch < channels.length; ch += 1) {
        sum += channels[ch][i];
      }
      mono[i] = sum / Math.max(1, channels.length);
    }
    return [mono];
  }

  // Mono -> Stereo
  const src = channels[0] ?? new Float32Array(0);
  return [new Float32Array(src), new Float32Array(src)];
}

export async function decodeAudioToPcm(
  buffer: ArrayBuffer,
  signal: AbortSignal,
  itemId?: number
): Promise<DecodedPcmAudio> {
  if (typeof AudioContext === 'undefined') {
    throw createEngineError(
      'UNSUPPORTED_CONVERSION',
      'Web Audio API is not available in this environment.',
      itemId
    );
  }

  const ctx = new AudioContext();
  try {
    const audioBuffer = await ctx.decodeAudioData(buffer.slice(0));
    if (signal.aborted) {
      throw createEngineError('CANCELLED', 'Conversion cancelled.', itemId);
    }

    if (audioBuffer.duration > MULTIMEDIA_LIMITS.maxDurationSec) {
      throw createEngineError(
        'FILE_TOO_LARGE',
        `Media duration (${Math.round(audioBuffer.duration)}s) exceeds ${MULTIMEDIA_LIMITS.maxDurationSec}s limit.`,
        itemId
      );
    }

    const pcmBytes = audioBuffer.length * audioBuffer.numberOfChannels * 4;
    if (pcmBytes > MULTIMEDIA_LIMITS.maxDecodedPcmBytes) {
      throw createEngineError(
        'FILE_TOO_LARGE',
        'Decoded PCM buffer exceeds 128 MB memory budget.',
        itemId
      );
    }

    const channels: Float32Array[] = [];
    for (let ch = 0; ch < audioBuffer.numberOfChannels; ch += 1) {
      channels.push(new Float32Array(audioBuffer.getChannelData(ch)));
    }

    return {
      channels,
      sampleRate: audioBuffer.sampleRate,
      durationSec: audioBuffer.duration,
    };
  } finally {
    await ctx.close();
  }
}
