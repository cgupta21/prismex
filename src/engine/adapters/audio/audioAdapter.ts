import type {
  ConversionEngineAdapter,
  ConversionRequest,
  ConversionResult,
  SupportedFormat,
} from '../../../types/conversion';
import { createEngineError } from '../../errors';
import { decodeAudioToPcm, mixChannels } from '../multimedia/multimediaCore';
import { decodeWavPcm, encodeAiff, encodeFlac, encodeWav } from './pcmCodecs';

export const AUDIO_ADAPTER_ID = 'web-audio-pcm-adapter';

const SUPPORTED_INPUTS: SupportedFormat[] = [
  'WAV',
  'MP3',
  'FLAC',
  'OGG',
  'M4A',
  'AAC',
];

const SUPPORTED_OUTPUTS: SupportedFormat[] = [
  'WAV',
  'AIFF',
  'MP3',
  'FLAC',
  'OGG',
];

function qualityToBitrate(quality: number): 128 | 192 | 256 | 320 {
  if (quality >= 90) return 320;
  if (quality >= 75) return 256;
  if (quality >= 50) return 192;
  return 128;
}

export async function encodeWithWasm(
  dst: 'MP3' | 'OGG',
  channels: Float32Array[],
  sampleRate: number,
  quality: number
): Promise<ArrayBuffer> {
  const { createEncoder } = await import('wasm-media-encoders');
  const channelCount = (channels.length >= 2 ? 2 : 1) as 1 | 2;
  const mixed = mixChannels(channels, channelCount);

  const encoder =
    dst === 'MP3'
      ? await createEncoder('audio/mpeg', '/wasm/mp3.wasm')
      : await createEncoder('audio/ogg', '/wasm/ogg.wasm');

  if (dst === 'MP3') {
    (
      encoder as Awaited<ReturnType<typeof createEncoder<'audio/mpeg'>>>
    ).configure({
      channels: channelCount,
      sampleRate,
      bitrate: qualityToBitrate(quality),
    });
  } else {
    const vbrQuality = Math.min(10, Math.max(1, Math.round(quality / 10)));
    (
      encoder as Awaited<ReturnType<typeof createEncoder<'audio/ogg'>>>
    ).configure({
      channels: channelCount,
      sampleRate,
      vbrQuality,
    });
  }

  const chunkSize = 1152 * 16;
  const totalFrames = mixed[0]?.length ?? 0;
  const chunks: Uint8Array[] = [];

  for (let offset = 0; offset < totalFrames; offset += chunkSize) {
    const end = Math.min(totalFrames, offset + chunkSize);
    const slice = mixed.map((ch) => ch.subarray(offset, end));
    const encoded = encoder.encode(slice);
    if (encoded.byteLength > 0) chunks.push(new Uint8Array(encoded));
  }

  const tail = encoder.finalize();
  if (tail.byteLength > 0) chunks.push(new Uint8Array(tail));

  const totalBytes = chunks.reduce((acc, c) => acc + c.byteLength, 0);
  const out = new Uint8Array(totalBytes);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.byteLength;
  }
  return out.buffer;
}

export class AudioConversionAdapter implements ConversionEngineAdapter {
  public readonly id = AUDIO_ADAPTER_ID;
  public readonly name = 'Prismex Audio Conversion Adapter';

  public supportsPair(from: SupportedFormat, to: SupportedFormat): boolean {
    const src = from.toUpperCase();
    const dst = to.toUpperCase();
    return (
      src !== dst &&
      SUPPORTED_INPUTS.includes(src) &&
      SUPPORTED_OUTPUTS.includes(dst)
    );
  }

  public async convert(
    request: ConversionRequest,
    onProgress: (percentage: number, message?: string) => void,
    signal: AbortSignal
  ): Promise<ConversionResult> {
    if (signal.aborted) {
      throw createEngineError(
        'CANCELLED',
        'Conversion cancelled.',
        request.itemId
      );
    }

    const dst = request.outputFormat.toUpperCase();
    if (!SUPPORTED_OUTPUTS.includes(dst)) {
      throw createEngineError(
        'UNSUPPORTED_CONVERSION',
        `Encoding to ${dst} is not yet supported.`,
        request.itemId
      );
    }

    onProgress(25, 'Decoding audio…');
    const src = request.sourceFormat.toUpperCase();
    let decoded: { channels: Float32Array[]; sampleRate: number };
    try {
      decoded =
        src === 'WAV'
          ? decodeWavPcm(request.buffer)
          : await decodeAudioToPcm(request.buffer, signal, request.itemId);
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        'message' in error
      ) {
        throw error;
      }
      throw createEngineError(
        'UNSUPPORTED_CONVERSION',
        `This browser cannot decode ${src} audio. Try WAV input or a different browser.`,
        request.itemId
      );
    }

    if (signal.aborted) {
      throw createEngineError(
        'CANCELLED',
        'Conversion cancelled.',
        request.itemId
      );
    }

    onProgress(65, `Encoding ${dst}…`);
    let outputBuffer: ArrayBuffer;
    let outputMimeType = 'audio/wav';

    if (dst === 'MP3') {
      outputBuffer = await encodeWithWasm(
        'MP3',
        decoded.channels,
        decoded.sampleRate,
        request.settings.quality
      );
      outputMimeType = 'audio/mpeg';
    } else if (dst === 'OGG') {
      outputBuffer = await encodeWithWasm(
        'OGG',
        decoded.channels,
        decoded.sampleRate,
        request.settings.quality
      );
      outputMimeType = 'audio/ogg';
    } else if (dst === 'FLAC') {
      outputBuffer = encodeFlac(decoded.channels, decoded.sampleRate);
      outputMimeType = 'audio/flac';
    } else if (dst === 'AIFF') {
      outputBuffer = encodeAiff(decoded.channels, decoded.sampleRate);
      outputMimeType = 'audio/aiff';
    } else {
      outputBuffer = encodeWav(decoded.channels, decoded.sampleRate);
      outputMimeType = 'audio/wav';
    }

    onProgress(100, 'Done');
    return {
      itemId: request.itemId,
      outputFormat: dst,
      outputName: request.fileName,
      outputBuffer,
      outputMimeType,
      success: true,
    };
  }
}
