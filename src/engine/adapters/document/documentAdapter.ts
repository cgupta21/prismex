import type {
  ConversionEngineAdapter,
  ConversionRequest,
  ConversionResult,
  SupportedFormat,
} from '../../../types/conversion';
import { createEngineError } from '../../errors';

export const DOCUMENT_ADAPTER_ID = 'document-conversion-adapter';
export const MAX_DOC_DECOMPRESSED_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_PDF_PAGES = 200;

const MIME_MAP: Record<SupportedFormat, string> = {
  TXT: 'text/plain;charset=utf-8',
  MD: 'text/markdown;charset=utf-8',
  HTML: 'text/html;charset=utf-8',
  PDF: 'application/pdf',
  DOCX: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function sanitizeHtmlContent(html: string): string {
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const blocked = ['script', 'iframe', 'object', 'embed', 'style', 'link'];
    blocked.forEach((tag) => {
      doc.querySelectorAll(tag).forEach((el) => el.remove());
    });
    doc.querySelectorAll('*').forEach((el) => {
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        const val = attr.value.trim().toLowerCase();
        if (name.startsWith('on')) {
          el.removeAttribute(attr.name);
        } else if (
          (name === 'href' || name === 'src') &&
          (val.startsWith('javascript:') || val.startsWith('data:text/html'))
        ) {
          el.removeAttribute(attr.name);
        }
      }
    });
    return doc.body.innerHTML;
  }
  return html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
}

export function markdownToHtml(md: string): string {
  const lines = md.split(/\r?\n/);
  const out: string[] = [];
  for (const line of lines) {
    const h3 = line.match(/^###\s+(.*)$/);
    const h2 = line.match(/^##\s+(.*)$/);
    const h1 = line.match(/^#\s+(.*)$/);
    if (h1) out.push(`<h1>${escapeHtml(h1[1])}</h1>`);
    else if (h2) out.push(`<h2>${escapeHtml(h2[1])}</h2>`);
    else if (h3) out.push(`<h3>${escapeHtml(h3[1])}</h3>`);
    else if (line.trim()) out.push(`<p>${escapeHtml(line)}</p>`);
  }
  return `<!doctype html><html><head><meta charset="utf-8"></head><body>\n${out.join('\n')}\n</body></html>`;
}

export function htmlToText(html: string): string {
  const safe = sanitizeHtmlContent(html);
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(safe, 'text/html');
    return (doc.body.textContent ?? '').trim();
  }
  return safe
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function generateSimplePdf(text: string): ArrayBuffer {
  const lines = text.split(/\r?\n/).slice(0, 200);
  const escaped = lines
    .map((l) =>
      l
        .replace(/[^\x20-\x7E]/g, '?')
        .replace(/\\/g, '\\\\')
        .replace(/\(/g, '\\(')
        .replace(/\)/g, '\\)')
    )
    .map((l, i) => (i === 0 ? `(${l}) Tj` : `T* (${l}) Tj`))
    .join('\n');

  const streamContent = `BT\n/F1 12 Tf\n14 TL\n50 750 Td\n${escaped}\nET`;
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  return new TextEncoder().encode(pdf).buffer;
}

export async function parseDocxToText(
  buffer: ArrayBuffer,
  itemId?: number
): Promise<string> {
  const { unzipSync } = await import('fflate');
  let total = 0;
  const entries = unzipSync(new Uint8Array(buffer), {
    filter(file) {
      total += file.originalSize;
      if (total > MAX_DOC_DECOMPRESSED_BYTES) {
        throw createEngineError(
          'FILE_TOO_LARGE',
          'DOCX exceeds 50 MB decompressed limit.',
          itemId
        );
      }
      return file.name === 'word/document.xml';
    },
  });

  if (!entries['word/document.xml']) {
    throw createEngineError(
      'VALIDATION_FAILED',
      'Invalid DOCX: missing word/document.xml.',
      itemId
    );
  }

  const xml = new TextDecoder('utf-8').decode(entries['word/document.xml']);
  if (/<!(DOCTYPE|ENTITY)\b/i.test(xml)) {
    throw createEngineError(
      'VALIDATION_FAILED',
      'Unsafe XML declaration in DOCX.',
      itemId
    );
  }

  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const paragraphs = Array.from(doc.getElementsByTagName('w:p')).map((p) =>
    Array.from(p.getElementsByTagName('w:t'))
      .map((t) => t.textContent ?? '')
      .join('')
  );
  return paragraphs.filter(Boolean).join('\n\n');
}

export async function buildDocxFromText(text: string): Promise<ArrayBuffer> {
  const { zipSync } = await import('fflate');
  const paragraphs = text
    .split(/\r?\n/)
    .map(
      (line) =>
        `<w:p><w:r><w:t xml:space="preserve">${escapeHtml(line)}</w:t></w:r></w:p>`
    )
    .join('');

  const encoder = new TextEncoder();
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': encoder.encode(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        '</Types>'
    ),
    '_rels/.rels': encoder.encode(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
        '</Relationships>'
    ),
    'word/document.xml': encoder.encode(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
        `<w:body>${paragraphs}</w:body></w:document>`
    ),
  };

  return zipSync(files, { level: 6 }).buffer as ArrayBuffer;
}

export async function extractPdfText(
  buffer: ArrayBuffer,
  itemId?: number
): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url'))
    .default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    disableAutoFetch: true,
    useSystemFonts: false,
  });

  const pdf = await loadingTask.promise;
  try {
    if (pdf.numPages > MAX_PDF_PAGES) {
      throw createEngineError(
        'FILE_TOO_LARGE',
        `PDF exceeds maximum page limit (${MAX_PDF_PAGES} pages).`,
        itemId
      );
    }

    const pages: string[] = [];
    for (let p = 1; p <= pdf.numPages; p += 1) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      const pageText = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .trim();
      if (pageText) pages.push(pageText);
    }

    if (pages.length === 0) {
      throw createEngineError(
        'UNSUPPORTED_CONVERSION',
        'No extractable text found. Scanned PDFs require OCR, which is not supported.',
        itemId
      );
    }

    return pages.join('\n\n');
  } finally {
    await loadingTask.destroy();
  }
}

export class DocumentConversionAdapter implements ConversionEngineAdapter {
  public readonly id = DOCUMENT_ADAPTER_ID;
  public readonly name = 'Document Conversion Adapter';

  public supportsPair(from: SupportedFormat, to: SupportedFormat): boolean {
    const src = from.toUpperCase();
    const dst = to.toUpperCase();
    if (src === dst) return false;
    if (['TXT', 'MD'].includes(src)) {
      return ['TXT', 'MD', 'HTML', 'PDF', 'DOCX'].includes(dst);
    }
    if (src === 'HTML') return ['TXT', 'MD'].includes(dst);
    if (src === 'DOCX') return ['TXT', 'HTML'].includes(dst);
    if (src === 'PDF') return dst === 'TXT';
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
    onProgress(30, 'Extracting document content…');

    let text = '';
    if (src === 'DOCX') {
      text = await parseDocxToText(request.buffer, request.itemId);
    } else if (src === 'PDF') {
      text = await extractPdfText(request.buffer, request.itemId);
    } else {
      const raw = new TextDecoder('utf-8', { fatal: true }).decode(
        request.buffer
      );
      text = src === 'HTML' ? htmlToText(raw) : raw;
    }

    if (signal.aborted) {
      throw createEngineError(
        'CANCELLED',
        'Conversion cancelled.',
        request.itemId
      );
    }

    onProgress(75, 'Generating output document…');
    let outputBuffer: ArrayBuffer;

    if (dst === 'PDF') {
      outputBuffer = generateSimplePdf(text);
    } else if (dst === 'DOCX') {
      outputBuffer = await buildDocxFromText(text);
    } else if (dst === 'HTML') {
      const html =
        src === 'MD'
          ? markdownToHtml(text)
          : `<!doctype html><html><head><meta charset="utf-8"></head><body><pre>${escapeHtml(text)}</pre></body></html>`;
      outputBuffer = new TextEncoder().encode(html).buffer;
    } else {
      outputBuffer = new TextEncoder().encode(text).buffer;
    }

    onProgress(100, 'Done');
    return {
      itemId: request.itemId,
      outputFormat: dst,
      outputName: request.fileName,
      outputBuffer,
      outputMimeType: MIME_MAP[dst] ?? 'text/plain',
      success: true,
    };
  }
}
