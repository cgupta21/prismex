import type {
  ConversionEngineAdapter,
  ConversionRequest,
  ConversionResult,
  SupportedFormat,
} from '../../../types/conversion';
import { createEngineError } from '../../errors';
import { encodeBmp, encodePngAsIco, extractIcoImage } from './bmpIcoCodec';

export const IMAGE_ADAPTER_ID = 'native-canvas-image';
export const MAX_IMAGE_DIMENSION = 8192;
export const MAX_DECODED_PIXELS = 33_554_432; // ~32 MP

const SUPPORTED_INPUTS: SupportedFormat[] = [
  'PNG',
  'JPG',
  'WEBP',
  'AVIF',
  'BMP',
  'ICO',
  'GIF',
  'SVG',
];

const SUPPORTED_OUTPUTS: Record<SupportedFormat, string> = {
  PNG: 'image/png',
  JPG: 'image/jpeg',
  WEBP: 'image/webp',
  BMP: 'image/bmp',
  ICO: 'image/x-icon',
};

export function isAnimatedGif(buffer: ArrayBuffer): boolean {
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 14) return false;
  let imageCount = 0;
  for (let i = 0; i < bytes.length - 2; i += 1) {
    if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9 && bytes[i + 2] === 0x04) {
      imageCount += 1;
      if (imageCount > 1) return true;
    }
  }
  return false;
}

export function isAnimatedWebp(buffer: ArrayBuffer): boolean {
  const bytes = new Uint8Array(buffer.slice(0, 64));
  if (bytes.length < 16) return false;
  const text = new TextDecoder('ascii').decode(bytes);
  return text.includes('ANIM') || text.includes('ANMF');
}

function stripUrlCss(css: string): string {
  return css
    .replace(/@import\b[^;]*;?/gi, '')
    .replace(/url\s*\(\s*(['"]?)(.*?)\1\s*\)/gi, (match, _quote, inner) =>
      String(inner).trim().startsWith('#') ? match : ''
    );
}

const BLOCKED_SVG_TAGS = new Set([
  'script',
  'foreignobject',
  'iframe',
  'object',
  'embed',
  'audio',
  'video',
]);

const CSS_URL_ATTRS = new Set([
  'style',
  'fill',
  'stroke',
  'filter',
  'clip-path',
  'mask',
  'marker',
  'marker-start',
  'marker-mid',
  'marker-end',
  'cursor',
]);

function isExternalReference(raw: string): boolean {
  const value = raw.trim().toLowerCase();
  return (
    value.startsWith('http://') ||
    value.startsWith('https://') ||
    value.startsWith('//') ||
    value.startsWith('javascript:') ||
    value.startsWith('vbscript:') ||
    value.startsWith('file:') ||
    value.startsWith('data:text/html')
  );
}

export function sanitizeSvgText(svgText: string): string {
  // Remove any document type or entity declarations before parsing. SVG in an
  // <img> is already rendered in secure static mode, but stripping these avoids
  // relying on that behaviour alone.
  const withoutDoctype = svgText
    .replace(/<!DOCTYPE[\s\S]*?(?:\[[\s\S]*?\]\s*)?>/gi, '')
    .replace(/<!ENTITY[\s\S]*?>/gi, '');

  if (typeof DOMParser !== 'undefined') {
    const parser = new DOMParser();
    const doc = parser.parseFromString(withoutDoctype, 'image/svg+xml');
    const parseError = doc.querySelector('parsererror');
    if (!parseError && doc.documentElement) {
      // Case-insensitive removal of active/embedding elements.
      Array.from(doc.getElementsByTagName('*')).forEach((el) => {
        const local = (el.localName || el.tagName).toLowerCase();
        if (BLOCKED_SVG_TAGS.has(local)) {
          el.remove();
        }
      });

      doc.querySelectorAll('style').forEach((styleEl) => {
        styleEl.textContent = stripUrlCss(styleEl.textContent ?? '');
      });

      doc.querySelectorAll('*').forEach((el) => {
        for (const attr of Array.from(el.attributes)) {
          const name = attr.name.toLowerCase();
          const tag = (el.localName || el.tagName).toLowerCase();
          const value = attr.value;

          if (name.startsWith('on')) {
            el.removeAttribute(attr.name);
            continue;
          }

          // Block <use> of external symbols entirely.
          if (tag === 'use' && isExternalReference(value)) {
            el.removeAttribute(attr.name);
            continue;
          }

          if (isExternalReference(value)) {
            el.removeAttribute(attr.name);
            continue;
          }

          if (name === 'href' || name === 'xlink:href' || name === 'src') {
            const trimmed = value.trim();
            const isFragment = trimmed.startsWith('#');
            const isInlineImage = /^data:image\//i.test(trimmed);
            if (!isFragment && !isInlineImage) {
              el.removeAttribute(attr.name);
            }
            continue;
          }

          if (CSS_URL_ATTRS.has(name) && /url\s*\(|@import/i.test(value)) {
            const cleaned = stripUrlCss(value);
            if (cleaned.trim()) {
              el.setAttribute(attr.name, cleaned);
            } else {
              el.removeAttribute(attr.name);
            }
          }
        }
      });

      return new XMLSerializer().serializeToString(doc.documentElement);
    }
  }

  return withoutDoctype
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(
      /<(foreignobject|iframe|object|embed|audio|video)[\s\S]*?>[\s\S]*?<\/\1>/gi,
      ''
    )
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(
      /(xlink:href|href|src)\s*=\s*("(?:https?:|\/\/|javascript:|file:|data:text\/html)[^"]*"|'(?:https?:|\/\/|javascript:|file:|data:text\/html)[^']*'|(?:https?:|\/\/)[^\s>]+)/gi,
      ''
    )
    .replace(
      /style\s*=\s*("([^"]*)"|'([^']*)')/gi,
      (_match, _full, doubleQuoted, singleQuoted) => {
        const css = stripUrlCss(doubleQuoted ?? singleQuoted ?? '');
        return css.trim() ? `style="${css}"` : '';
      }
    );
}

async function decodeToBitmap(
  srcFormat: string,
  sourceBlob: Blob,
  itemId?: number
): Promise<ImageBitmap> {
  try {
    if (srcFormat === 'SVG' && typeof Image !== 'undefined') {
      const url = URL.createObjectURL(sourceBlob);
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        return await createImageBitmap(img);
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    return await createImageBitmap(sourceBlob);
  } catch (err) {
    throw createEngineError(
      'VALIDATION_FAILED',
      `Unable to decode ${srcFormat} image: ${
        err instanceof Error ? err.message : String(err)
      }`,
      itemId
    );
  }
}

async function encodeCanvas(
  canvas: OffscreenCanvas | HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob> {
  if ('convertToBlob' in canvas) {
    return canvas.convertToBlob({ type: mimeType, quality });
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error(`Browser encoder failed for ${mimeType}.`));
        }
      },
      mimeType,
      quality
    );
  });
}

export class CanvasImageAdapter implements ConversionEngineAdapter {
  public readonly id = IMAGE_ADAPTER_ID;
  public readonly name = 'Native Canvas Image Adapter';

  public supportsPair(from: SupportedFormat, to: SupportedFormat): boolean {
    const src = from.toUpperCase();
    const dst = to.toUpperCase();
    return (
      src !== dst &&
      SUPPORTED_INPUTS.includes(src) &&
      Object.prototype.hasOwnProperty.call(SUPPORTED_OUTPUTS, dst)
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

    const outputMime = SUPPORTED_OUTPUTS[request.outputFormat.toUpperCase()];
    if (!outputMime) {
      throw createEngineError(
        'UNSUPPORTED_CONVERSION',
        `Output format ${request.outputFormat} is not supported by ${this.name}.`,
        request.itemId
      );
    }

    const srcFormat = request.sourceFormat.toUpperCase();
    if (srcFormat === 'GIF' && isAnimatedGif(request.buffer)) {
      throw createEngineError(
        'UNSUPPORTED_CONVERSION',
        'Animated GIF detected. Multi-frame animation is not supported.',
        request.itemId
      );
    }
    if (srcFormat === 'WEBP' && isAnimatedWebp(request.buffer)) {
      throw createEngineError(
        'UNSUPPORTED_CONVERSION',
        'Animated WebP detected. Multi-frame animation is not supported.',
        request.itemId
      );
    }

    onProgress(15, 'Decoding image…');

    let sourceBlob: Blob;
    if (srcFormat === 'SVG') {
      const rawText = new TextDecoder().decode(request.buffer);
      const safeSvg = sanitizeSvgText(rawText);
      sourceBlob = new Blob([safeSvg], { type: 'image/svg+xml' });
    } else if (srcFormat === 'ICO') {
      sourceBlob = extractIcoImage(request.buffer, request.itemId);
    } else {
      sourceBlob = new Blob([request.buffer]);
    }

    const bitmap = await decodeToBitmap(srcFormat, sourceBlob, request.itemId);
    try {
      if (signal.aborted) {
        throw createEngineError(
          'CANCELLED',
          'Conversion cancelled.',
          request.itemId
        );
      }

      if (
        bitmap.width > MAX_IMAGE_DIMENSION ||
        bitmap.height > MAX_IMAGE_DIMENSION ||
        bitmap.width * bitmap.height > MAX_DECODED_PIXELS
      ) {
        throw createEngineError(
          'FILE_TOO_LARGE',
          `Decoded image (${bitmap.width}×${bitmap.height}) exceeds safety limits.`,
          request.itemId
        );
      }

      onProgress(55, 'Encoding output…');

      const canvas =
        typeof OffscreenCanvas !== 'undefined'
          ? new OffscreenCanvas(bitmap.width, bitmap.height)
          : Object.assign(document.createElement('canvas'), {
              width: bitmap.width,
              height: bitmap.height,
            });

      const ctx = canvas.getContext('2d') as
        OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null;

      if (!ctx) {
        throw createEngineError(
          'UNKNOWN_ERROR',
          'Could not acquire 2D canvas context.',
          request.itemId
        );
      }

      if (request.outputFormat.toUpperCase() === 'JPG') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, bitmap.width, bitmap.height);
      }

      ctx.drawImage(bitmap, 0, 0);

      const dstFormat = request.outputFormat.toUpperCase();
      if (dstFormat === 'BMP') {
        const imgData = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
        const bmpBuffer = encodeBmp(bitmap.width, bitmap.height, imgData.data);
        onProgress(100, 'Done');
        return {
          itemId: request.itemId,
          outputFormat: request.outputFormat,
          outputName: request.fileName,
          outputBuffer: bmpBuffer,
          outputMimeType: 'image/bmp',
          success: true,
        };
      }

      if (dstFormat === 'ICO') {
        const pngBlob = await encodeCanvas(canvas, 'image/png', 1);
        const pngBuffer = await pngBlob.arrayBuffer();
        const icoBuffer = encodePngAsIco(
          pngBuffer,
          bitmap.width,
          bitmap.height
        );
        onProgress(100, 'Done');
        return {
          itemId: request.itemId,
          outputFormat: request.outputFormat,
          outputName: request.fileName,
          outputBuffer: icoBuffer,
          outputMimeType: 'image/x-icon',
          success: true,
        };
      }

      const normalizedQuality = Math.min(
        1,
        Math.max(0.1, request.settings.quality / 100)
      );
      const outBlob = await encodeCanvas(canvas, outputMime, normalizedQuality);

      if (outBlob.type && outBlob.type !== outputMime) {
        throw createEngineError(
          'OUTPUT_INVALID',
          `Browser encoder fell back to ${outBlob.type} instead of ${outputMime}.`,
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

      const outputBuffer = await outBlob.arrayBuffer();
      onProgress(100, 'Done');

      return {
        itemId: request.itemId,
        outputFormat: request.outputFormat,
        outputName: request.fileName,
        outputBuffer,
        outputMimeType: outBlob.type || outputMime,
        success: true,
      };
    } finally {
      bitmap.close();
    }
  }
}
