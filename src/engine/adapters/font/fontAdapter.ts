import type {
  ConversionEngineAdapter,
  ConversionRequest,
  ConversionResult,
  SupportedFormat,
} from '../../../types/conversion';
import { createEngineError } from '../../errors';
import { sfntToWoff, sfntToWoff2, woff2ToSfnt, woffToSfnt } from './woffCodec';

export const FONT_ADAPTER_ID = 'font-woff-sfnt-adapter';

const MIME_MAP: Record<SupportedFormat, string> = {
  TTF: 'font/ttf',
  OTF: 'font/otf',
  WOFF: 'font/woff',
  WOFF2: 'font/woff2',
};

export class FontConversionAdapter implements ConversionEngineAdapter {
  public readonly id = FONT_ADAPTER_ID;
  public readonly name = 'WOFF / WOFF2 / SFNT Font Adapter';

  public supportsPair(from: SupportedFormat, to: SupportedFormat): boolean {
    const src = from.toUpperCase();
    const dst = to.toUpperCase();
    if (src === dst) return false;
    if (['TTF', 'OTF'].includes(src) && ['WOFF', 'WOFF2'].includes(dst)) {
      return true;
    }
    if (src === 'WOFF' && ['TTF', 'OTF', 'WOFF2'].includes(dst)) {
      return true;
    }
    if (src === 'WOFF2' && ['TTF', 'OTF', 'WOFF'].includes(dst)) {
      return true;
    }
    return false;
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

    const src = request.sourceFormat.toUpperCase();
    const dst = request.outputFormat.toUpperCase();

    if (!this.supportsPair(src, dst)) {
      throw createEngineError(
        'UNSUPPORTED_CONVERSION',
        `${src} → ${dst} font conversion is not supported.`,
        request.itemId
      );
    }

    onProgress(40, `Converting ${src} to ${dst}…`);
    let sfntBuffer: ArrayBuffer;
    if (src === 'WOFF') {
      sfntBuffer = (await woffToSfnt(request.buffer, request.itemId)).buffer;
    } else if (src === 'WOFF2') {
      sfntBuffer = (await woff2ToSfnt(request.buffer)).buffer;
    } else {
      sfntBuffer = request.buffer;
    }

    let outputBuffer: ArrayBuffer;
    if (dst === 'WOFF') {
      outputBuffer = await sfntToWoff(sfntBuffer, request.itemId);
    } else if (dst === 'WOFF2') {
      outputBuffer = await sfntToWoff2(sfntBuffer);
    } else {
      outputBuffer = sfntBuffer;
    }

    onProgress(100, 'Done');
    return {
      itemId: request.itemId,
      outputFormat: dst,
      outputName: request.fileName,
      outputBuffer,
      outputMimeType: MIME_MAP[dst] ?? 'application/octet-stream',
      success: true,
    };
  }
}
