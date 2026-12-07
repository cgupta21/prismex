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

type OutlineKind = 'truetype' | 'cff' | 'unknown';

function outlineKind(flavor: number): OutlineKind {
  if (flavor === 0x00010000 || flavor === 0x74727565) return 'truetype';
  if (flavor === 0x4f54544f) return 'cff'; // 'OTTO'
  return 'unknown';
}

function assertOutlineMatchesTarget(
  kind: OutlineKind,
  target: 'TTF' | 'OTF',
  itemId?: number
): void {
  const expected: OutlineKind = target === 'TTF' ? 'truetype' : 'cff';
  if (kind === 'unknown') {
    throw createEngineError(
      'UNSUPPORTED_CONVERSION',
      `The font uses an unsupported outline table; cannot export as ${target}.`,
      itemId
    );
  }
  if (kind !== expected) {
    const actual = kind === 'truetype' ? 'TrueType' : 'CFF';
    const wanted = target === 'TTF' ? 'TrueType' : 'CFF';
    throw createEngineError(
      'UNSUPPORTED_CONVERSION',
      `Font contains ${actual} outlines, but ${target} output implies ${wanted} outlines. Convert to the matching outline format instead.`,
      itemId
    );
  }
}

export class FontConversionAdapter implements ConversionEngineAdapter {
  public readonly id = FONT_ADAPTER_ID;
  public readonly name = 'WOFF / WOFF2 / SFNT Font Adapter';

  public supportsPair(from: SupportedFormat, to: SupportedFormat): boolean {
    const src = from.toUpperCase();
    const dst = to.toUpperCase();
    if (src === dst) return false;
    if (['TTF', 'OTF'].includes(src) && dst === 'WOFF') {
      return true;
    }
    if (src === 'WOFF' && ['TTF', 'OTF'].includes(dst)) {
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
    let sourceFlavor: number;
    if (src === 'WOFF') {
      const decoded = await woffToSfnt(request.buffer, request.itemId);
      sfntBuffer = decoded.buffer;
      sourceFlavor = decoded.flavor;
    } else if (src === 'WOFF2') {
      const decoded = await woff2ToSfnt(request.buffer);
      sfntBuffer = decoded.buffer;
      sourceFlavor = decoded.flavor;
    } else {
      sfntBuffer = request.buffer;
      sourceFlavor =
        sfntBuffer.byteLength >= 4
          ? new DataView(sfntBuffer).getUint32(0, false)
          : 0;
    }

    let outputBuffer: ArrayBuffer;
    if (dst === 'WOFF') {
      outputBuffer = await sfntToWoff(sfntBuffer, request.itemId);
    } else if (dst === 'WOFF2') {
      outputBuffer = await sfntToWoff2(sfntBuffer);
    } else {
      // A WOFF container keeps the original outline table. Only export the
      // extension that actually matches the outlines instead of mislabelling
      // TrueType glyphs as CFF (or vice versa).
      assertOutlineMatchesTarget(
        outlineKind(sourceFlavor),
        dst as 'TTF' | 'OTF',
        request.itemId
      );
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
