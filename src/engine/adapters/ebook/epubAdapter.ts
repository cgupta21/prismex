import type {
  ConversionEngineAdapter,
  ConversionRequest,
  ConversionResult,
  SupportedFormat,
} from '../../../types/conversion';
import { createEngineError } from '../../errors';
import {
  htmlToText,
  markdownToHtml,
  sanitizeHtmlContent,
} from '../document/documentAdapter';

export const EBOOK_ADAPTER_ID = 'epub-ebook-adapter';
export const MAX_EPUB_DECOMPRESSED_BYTES = 50 * 1024 * 1024; // 50 MB

function escapeXmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function htmlFragmentToXhtml(html: string): string {
  if (
    typeof DOMParser === 'undefined' ||
    typeof XMLSerializer === 'undefined'
  ) {
    return html;
  }
  const doc = new DOMParser().parseFromString(
    `<body>${html}</body>`,
    'text/html'
  );
  const serializer = new XMLSerializer();
  return Array.from(doc.body.childNodes)
    .map((node) => serializer.serializeToString(node))
    .join('');
}

export async function parseEpubChapters(
  buffer: ArrayBuffer,
  itemId?: number
): Promise<string[]> {
  const { unzipSync } = await import('fflate');
  let total = 0;
  const entries = unzipSync(new Uint8Array(buffer), {
    filter(file) {
      total += file.originalSize;
      if (total > MAX_EPUB_DECOMPRESSED_BYTES) {
        throw createEngineError(
          'FILE_TOO_LARGE',
          'EPUB exceeds 50 MB decompressed limit.',
          itemId
        );
      }
      return true;
    },
  });

  if (entries['META-INF/encryption.xml']) {
    throw createEngineError(
      'UNSUPPORTED_CONVERSION',
      'DRM-protected EPUB detected. DRM bypass is not supported.',
      itemId
    );
  }

  const decoder = new TextDecoder('utf-8');
  const containerEntry = entries['META-INF/container.xml'];
  if (!containerEntry) {
    throw createEngineError(
      'VALIDATION_FAILED',
      'Invalid EPUB: missing META-INF/container.xml.',
      itemId
    );
  }

  const containerDoc = new DOMParser().parseFromString(
    decoder.decode(containerEntry),
    'application/xml'
  );
  const rootfilePath = containerDoc
    .querySelector('rootfile')
    ?.getAttribute('full-path');

  if (!rootfilePath || !entries[rootfilePath]) {
    throw createEngineError(
      'VALIDATION_FAILED',
      'Invalid EPUB: missing OPF package document.',
      itemId
    );
  }

  const opfDir = rootfilePath.includes('/')
    ? rootfilePath.slice(0, rootfilePath.lastIndexOf('/') + 1)
    : '';
  const opfDoc = new DOMParser().parseFromString(
    decoder.decode(entries[rootfilePath]),
    'application/xml'
  );

  const manifest = new Map<string, string>();
  for (const item of Array.from(opfDoc.querySelectorAll('manifest > item'))) {
    const id = item.getAttribute('id');
    const href = item.getAttribute('href');
    if (id && href) manifest.set(id, `${opfDir}${href}`);
  }

  const chapters: string[] = [];
  for (const itemref of Array.from(
    opfDoc.querySelectorAll('spine > itemref')
  )) {
    const idref = itemref.getAttribute('idref');
    if (!idref) continue;
    const path = manifest.get(idref);
    if (path && entries[path]) {
      chapters.push(sanitizeHtmlContent(decoder.decode(entries[path])));
    }
  }

  if (chapters.length === 0) {
    throw createEngineError(
      'VALIDATION_FAILED',
      'Invalid EPUB: no readable chapters found in spine.',
      itemId
    );
  }

  return chapters;
}

export async function buildEpubFromHtml(
  title: string,
  bodyHtml: string
): Promise<ArrayBuffer> {
  const { zipSync } = await import('fflate');
  const encoder = new TextEncoder();
  const safeTitle = escapeXmlText(title || 'Prismex Document');
  const xhtmlBody = htmlFragmentToXhtml(bodyHtml);

  const xhtml =
    '<?xml version="1.0" encoding="utf-8"?>' +
    '<!DOCTYPE html>' +
    '<html xmlns="http://www.w3.org/1999/xhtml"><head>' +
    `<title>${safeTitle}</title></head><body>${xhtmlBody}</body></html>`;

  const files: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {
    // EPUB requires the mimetype entry to be first and stored uncompressed.
    mimetype: [encoder.encode('application/epub+zip'), { level: 0 }],
    'META-INF/container.xml': encoder.encode(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">' +
        '<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>' +
        '</container>'
    ),
    'OEBPS/content.opf': encoder.encode(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">' +
        '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">' +
        `<dc:identifier id="uid">urn:uuid:prismex-${Date.now()}</dc:identifier>` +
        `<dc:title>${safeTitle}</dc:title><dc:language>en</dc:language></metadata>` +
        '<manifest><item id="ch1" href="chapter1.xhtml" media-type="application/xhtml+xml"/></manifest>' +
        '<spine><itemref idref="ch1"/></spine></package>'
    ),
    'OEBPS/chapter1.xhtml': encoder.encode(xhtml),
  };

  return zipSync(files, { level: 6 }).buffer as ArrayBuffer;
}

export class EpubEbookAdapter implements ConversionEngineAdapter {
  public readonly id = EBOOK_ADAPTER_ID;
  public readonly name = 'EPUB Ebook Adapter';

  public supportsPair(from: SupportedFormat, to: SupportedFormat): boolean {
    const src = from.toUpperCase();
    const dst = to.toUpperCase();
    if (src === 'EPUB') return ['TXT', 'HTML'].includes(dst);
    if (dst === 'EPUB') return ['TXT', 'MD', 'HTML'].includes(src);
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
    onProgress(35, 'Processing ebook…');

    if (src === 'EPUB') {
      const chapters = await parseEpubChapters(request.buffer, request.itemId);
      const combinedHtml = chapters.join('\n<hr/>\n');
      const outputText =
        dst === 'TXT'
          ? htmlToText(combinedHtml)
          : `<!doctype html><html><head><meta charset="utf-8"></head><body>${combinedHtml}</body></html>`;

      onProgress(100, 'Done');
      return {
        itemId: request.itemId,
        outputFormat: dst,
        outputName: request.fileName,
        outputBuffer: new TextEncoder().encode(outputText).buffer,
        outputMimeType:
          dst === 'TXT'
            ? 'text/plain;charset=utf-8'
            : 'text/html;charset=utf-8',
        success: true,
      };
    }

    const raw = new TextDecoder('utf-8', { fatal: true }).decode(
      request.buffer
    );
    const bodyHtml =
      src === 'MD'
        ? sanitizeHtmlContent(markdownToHtml(raw))
        : src === 'HTML'
          ? sanitizeHtmlContent(raw)
          : `<pre>${escapeXmlText(raw)}</pre>`;

    const epubBuffer = await buildEpubFromHtml(request.fileName, bodyHtml);
    onProgress(100, 'Done');

    return {
      itemId: request.itemId,
      outputFormat: 'EPUB',
      outputName: request.fileName,
      outputBuffer: epubBuffer,
      outputMimeType: 'application/epub+zip',
      success: true,
    };
  }
}
