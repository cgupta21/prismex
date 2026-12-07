import type {
  ConversionAudioOptions,
  ConversionVideoOptions,
  MediaCodec,
} from 'mediabunny';
import type {
  ConversionEngineAdapter,
  ConversionRequest,
  ConversionResult,
  SupportedFormat,
} from '../../../types/conversion';
import { createEngineError } from '../../errors';
import { encodeWithWasm } from '../audio/audioAdapter';
import { decodeWavPcm, encodeAiff, encodeFlac } from '../audio/pcmCodecs';
import { MULTIMEDIA_LIMITS } from '../multimedia/multimediaCore';

export const VIDEO_ADAPTER_ID = 'mediabunny-webcodecs-video';

const SUPPORTED_INPUTS: SupportedFormat[] = ['MP4', 'MOV', 'WEBM', 'MKV'];
const SUPPORTED_OUTPUTS: SupportedFormat[] = [
  'MP4',
  'WEBM',
  'MOV',
  'MKV',
  'WAV',
  'AIFF',
  'MP3',
  'FLAC',
  'OGG',
];

const MIME_MAP: Record<SupportedFormat, string> = {
  MP4: 'video/mp4',
  WEBM: 'video/webm',
  MOV: 'video/quicktime',
  MKV: 'video/x-matroska',
  WAV: 'audio/wav',
  AIFF: 'audio/aiff',
  MP3: 'audio/mpeg',
  FLAC: 'audio/flac',
  OGG: 'audio/ogg',
};

const AUDIO_EXTRACT_OUTPUTS = new Set(['WAV', 'AIFF', 'MP3', 'FLAC', 'OGG']);

export class VideoConversionAdapter implements ConversionEngineAdapter {
  public readonly id = VIDEO_ADAPTER_ID;
  public readonly name = 'Mediabunny WebCodecs Video Adapter';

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
        `Output format ${dst} is not supported for video conversion.`,
        request.itemId
      );
    }
    onProgress(5, 'Loading video engine…');
    const mb = await import('mediabunny');

    const input = new mb.Input({
      formats: mb.ALL_FORMATS,
      source: new mb.BufferSource(request.buffer),
    });

    try {
      const duration = await input.computeDuration();
      if (duration > MULTIMEDIA_LIMITS.maxDurationSec) {
        throw createEngineError(
          'FILE_TOO_LARGE',
          `Video duration (${Math.round(duration)}s) exceeds ${MULTIMEDIA_LIMITS.maxDurationSec}s limit.`,
          request.itemId
        );
      }

      const isAudioExtract = AUDIO_EXTRACT_OUTPUTS.has(dst);
      if (
        isAudioExtract &&
        typeof AudioDecoder === 'undefined' &&
        typeof AudioContext === 'undefined'
      ) {
        throw createEngineError(
          'UNSUPPORTED_CONVERSION',
          `Cannot extract audio to ${dst}: this browser cannot decode compressed audio.`,
          request.itemId
        );
      }
      const target = new mb.BufferTarget();
      const format =
        dst === 'WEBM'
          ? new mb.WebMOutputFormat()
          : dst === 'MOV'
            ? new mb.MovOutputFormat()
            : dst === 'MKV'
              ? new mb.MkvOutputFormat()
              : isAudioExtract
                ? new mb.WavOutputFormat()
                : new mb.Mp4OutputFormat();

      const output = new mb.Output({ format, target });
      const primaryAudio = await input.getPrimaryAudioTrack();
      const audioCodec: MediaCodec | null = primaryAudio
        ? await primaryAudio.getCodec()
        : null;

      let videoOptions: ConversionVideoOptions | undefined;
      let audioOptions: ConversionAudioOptions | undefined;
      if (isAudioExtract) {
        videoOptions = { discard: true };
      } else if (dst === 'MP4' || dst === 'MOV') {
        // VP8/VP9/AV1 video is not portable inside QuickTime-style MP4/MOV;
        // request standard H.264 output so the result is playable outside the
        // browser that produced it. Opus may remain if the browser has no AAC
        // encoder; Opus-in-ISOBMFF is standardized and plays in Chromium and
        // Firefox.
        videoOptions = { codec: 'avc' };
        if (primaryAudio && (await mb.canEncodeAudio('aac'))) {
          audioOptions = { codec: 'aac' };
        }
      } else if (dst === 'WEBM') {
        videoOptions = { codec: 'vp9' };
        if (primaryAudio) audioOptions = { codec: 'opus' };
      } else if (dst === 'MKV') {
        // Keep Opus instead of letting the default codec choice transcode it
        // to AAC, which fails on browsers without an audio encoder.
        if (audioCodec === 'opus') audioOptions = { codec: 'opus' };
      }

      const conversion = await mb.Conversion.init({
        input,
        output,
        video: videoOptions,
        audio: audioOptions,
      });

      if (!conversion.isValid) {
        const reason =
          conversion.discardedTracks.find(
            (track) => track.reason !== 'discarded_by_user'
          )?.reason ??
          conversion.discardedTracks[0]?.reason ??
          'No compatible codecs available in this browser.';
        throw createEngineError(
          'UNSUPPORTED_CONVERSION',
          `Cannot convert ${request.sourceFormat} to ${dst}: ${reason}`,
          request.itemId
        );
      }

      const lostPrimaryTrack = conversion.discardedTracks.find(
        (item) =>
          item.reason !== 'discarded_by_user' &&
          (item.track.type === 'video' || item.track.type === 'audio')
      );
      if (lostPrimaryTrack) {
        throw createEngineError(
          'UNSUPPORTED_CONVERSION',
          `Cannot convert ${request.sourceFormat} to ${dst}: the ${lostPrimaryTrack.track.type} track cannot be preserved (${lostPrimaryTrack.reason}).`,
          request.itemId
        );
      }

      const onAbort = () => {
        void conversion.cancel();
      };
      signal.addEventListener('abort', onAbort, { once: true });

      conversion.onProgress = (progress: number) => {
        if (!signal.aborted) {
          onProgress(
            Math.min(99, Math.round(progress * 100)),
            'Converting video…'
          );
        }
      };

      try {
        await conversion.execute();
      } finally {
        signal.removeEventListener('abort', onAbort);
      }

      if (signal.aborted || !target.buffer) {
        throw createEngineError(
          'CANCELLED',
          'Conversion cancelled.',
          request.itemId
        );
      }

      let finalBuffer = target.buffer;
      if (dst === 'MP3' || dst === 'OGG' || dst === 'FLAC' || dst === 'AIFF') {
        const pcm = decodeWavPcm(target.buffer);
        if (dst === 'MP3' || dst === 'OGG') {
          finalBuffer = await encodeWithWasm(
            dst,
            pcm.channels,
            pcm.sampleRate,
            request.settings.quality
          );
        } else if (dst === 'FLAC') {
          finalBuffer = encodeFlac(pcm.channels, pcm.sampleRate);
        } else {
          finalBuffer = encodeAiff(pcm.channels, pcm.sampleRate);
        }
      }

      onProgress(100, 'Done');
      return {
        itemId: request.itemId,
        outputFormat: dst,
        outputName: request.fileName,
        outputBuffer: finalBuffer,
        outputMimeType: MIME_MAP[dst] ?? 'video/mp4',
        success: true,
      };
    } finally {
      input.dispose();
    }
  }
}
