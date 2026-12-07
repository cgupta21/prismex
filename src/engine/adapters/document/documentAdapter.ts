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
  let listType: 'ul' | 'ol' | null = null;

  const closeList = () => {
    if (listType) {
      out.push(`</${listType}>`);
      listType = null;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line.trim()) {
      closeList();
      continue;
    }

    const h3 = line.match(/^###\s+(.*)$/);
    const h2 = line.match(/^##\s+(.*)$/);
    const h1 = line.match(/^#\s+(.*)$/);
    if (h1 || h2 || h3) {
      closeList();
      const level = h1 ? 1 : h2 ? 2 : 3;
      const content = (h1 ?? h2 ?? h3)?.[1] ?? '';
      out.push(`<h${level}>${escapeHtml(content)}</h${level}>`);
      continue;
    }

    const unordered = line.match(/^\s*[-*+]\s+(.*)$/);
    if (unordered) {
      if (listType !== 'ul') {
        closeList();
        out.push('<ul>');
        listType = 'ul';
      }
      out.push(`<li>${escapeHtml(unordered[1])}</li>`);
      continue;
    }

    const ordered = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (ordered) {
      if (listType !== 'ol') {
        closeList();
        out.push('<ol>');
        listType = 'ol';
      }
      out.push(`<li>${escapeHtml(ordered[1])}</li>`);
      continue;
    }

    closeList();
    if (/^>\s?/.test(line)) {
      out.push(
        `<blockquote>${escapeHtml(line.replace(/^>\s?/, ''))}</blockquote>`
      );
    } else {
      out.push(`<p>${escapeHtml(line)}</p>`);
    }
  }
  closeList();

  return `<!doctype html><html><head><meta charset="utf-8"></head><body>\n${out.join('\n')}\n</body></html>`;
}

const BLOCK_TAGS = new Set([
  'ADDRESS',
  'ARTICLE',
  'ASIDE',
  'BLOCKQUOTE',
  'DD',
  'DIV',
  'DL',
  'DT',
  'FIGCAPTION',
  'FIGURE',
  'FOOTER',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'HEADER',
  'LI',
  'MAIN',
  'NAV',
  'OL',
  'P',
  'PRE',
  'SECTION',
  'TABLE',
  'TBODY',
  'TD',
  'TFOOT',
  'TH',
  'THEAD',
  'TR',
  'UL',
]);

function textFromNode(node: Node): string {
  if (node.nodeType === 3) return node.textContent ?? '';
  if (node.nodeType !== 1) return '';
  const element = node as Element;
  const tag = element.tagName.toUpperCase();
  if (tag === 'BR') return '\n';
  if (tag === 'SCRIPT' || tag === 'STYLE') return '';
  const inner = Array.from(element.childNodes).map(textFromNode).join('');
  if (BLOCK_TAGS.has(tag)) return `\n${inner}\n`;
  return inner;
}

function normalizeExtractedText(raw: string): string {
  return raw
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
    .trim();
}

function inlineHtmlToMarkdown(node: Node): string {
  if (node.nodeType === 3) return node.textContent ?? '';
  if (node.nodeType !== 1) return '';
  const element = node as Element;
  const tag = element.tagName.toUpperCase();
  if (tag === 'BR') return '\n';
  if (tag === 'SCRIPT' || tag === 'STYLE') return '';
  const inner = Array.from(element.childNodes)
    .map(inlineHtmlToMarkdown)
    .join('');
  if (tag === 'STRONG' || tag === 'B') return `**${inner}**`;
  if (tag === 'EM' || tag === 'I') return `*${inner}*`;
  if (tag === 'CODE') return `\`${inner}\``;
  if (tag === 'A') {
    const href = element.getAttribute('href') ?? '';
    return href ? `[${inner}](${href})` : inner;
  }
  if (tag === 'IMG') {
    const alt = element.getAttribute('alt') ?? '';
    const src = element.getAttribute('src') ?? '';
    return `![${alt}](${src})`;
  }
  return inner;
}

function normalizeInlineMarkdown(text: string): string {
  return text
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function blockHtmlToMarkdown(node: Node): string {
  if (node.nodeType === 3)
    return normalizeInlineMarkdown(node.textContent ?? '');
  if (node.nodeType !== 1) return '';
  const element = node as Element;
  const tag = element.tagName.toUpperCase();
  if (tag === 'SCRIPT' || tag === 'STYLE') return '';
  if (/^H[1-6]$/.test(tag)) {
    const level = Number(tag.slice(1));
    return `${'#'.repeat(level)} ${normalizeInlineMarkdown(
      inlineHtmlToMarkdown(element)
    )}`;
  }
  if (tag === 'UL' || tag === 'OL') {
    const items = Array.from(element.children)
      .filter((child) => child.tagName.toUpperCase() === 'LI')
      .map((child, index) => {
        const marker = tag === 'OL' ? `${index + 1}.` : '-';
        return `${marker} ${normalizeInlineMarkdown(
          inlineHtmlToMarkdown(child)
        )}`;
      });
    return items.join('\n');
  }
  if (tag === 'BLOCKQUOTE') {
    return normalizeInlineMarkdown(inlineHtmlToMarkdown(element))
      .split('\n')
      .map((line) => `> ${line}`)
      .join('\n');
  }
  if (tag === 'PRE') {
    return `\`\`\`\n${element.textContent ?? ''}\n\`\`\``;
  }
  if (tag === 'HR') return '---';
  if (BLOCK_TAGS.has(tag)) {
    return normalizeInlineMarkdown(inlineHtmlToMarkdown(element));
  }
  return normalizeInlineMarkdown(inlineHtmlToMarkdown(element));
}

export function htmlToMarkdown(html: string): string {
  const safe = sanitizeHtmlContent(html);
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(safe, 'text/html');
    const blocks = Array.from(doc.body.childNodes)
      .map(blockHtmlToMarkdown)
      .filter(Boolean);
    return blocks.join('\n\n').trim();
  }
  return normalizeExtractedText(
    safe.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  );
}

export function htmlToText(html: string): string {
  const safe = sanitizeHtmlContent(html);
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(safe, 'text/html');
    return normalizeExtractedText(textFromNode(doc.body));
  }
  return normalizeExtractedText(
    safe.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  );
}

const WIN_ANSI_SPECIAL: Record<number, number> = {
  0x0152: 0x8c,
  0x0153: 0x9c,
  0x0160: 0x8a,
  0x0161: 0x9a,
  0x0178: 0x9f,
  0x017d: 0x8e,
  0x017e: 0x9e,
  0x0192: 0x83,
  0x02c6: 0x88,
  0x02dc: 0x98,
  0x2013: 0x96,
  0x2014: 0x97,
  0x2018: 0x91,
  0x2019: 0x92,
  0x201a: 0x82,
  0x201c: 0x93,
  0x201d: 0x94,
  0x201e: 0x84,
  0x2020: 0x86,
  0x2021: 0x87,
  0x2022: 0x95,
  0x2026: 0x85,
  0x2030: 0x89,
  0x2039: 0x8b,
  0x203a: 0x9b,
  0x20ac: 0x80,
  0x2122: 0x99,
};

function isWinAnsiRepresentable(codePoint: number): boolean {
  return (
    (codePoint >= 0x20 && codePoint <= 0x7e) ||
    (codePoint >= 0xa0 && codePoint <= 0xff) ||
    WIN_ANSI_SPECIAL[codePoint] !== undefined
  );
}

export function findUnsupportedPdfCharacters(text: string): string[] {
  const unsupported = new Set<string>();
  for (const character of text) {
    const codePoint = character.codePointAt(0) ?? 0;
    if (codePoint === 0x0a || codePoint === 0x0d) continue;
    if (!isWinAnsiRepresentable(codePoint)) {
      unsupported.add(character);
    }
  }
  return Array.from(unsupported);
}

function toWinAnsiString(text: string): string {
  let out = '';
  for (const ch of text) {
    const codePoint = ch.codePointAt(0) ?? 0x3f;
    let byte = 0x3f;
    if (codePoint >= 0x20 && codePoint <= 0x7e) {
      byte = codePoint;
    } else if (codePoint >= 0xa0 && codePoint <= 0xff) {
      byte = codePoint;
    } else if (WIN_ANSI_SPECIAL[codePoint] !== undefined) {
      byte = WIN_ANSI_SPECIAL[codePoint];
    }
    out += String.fromCharCode(byte);
  }
  return out;
}

export function generateSimplePdf(text: string): ArrayBuffer {
  const lines = text.split(/\r?\n/).slice(0, 200);
  const escaped = lines
    .map((line) =>
      toWinAnsiString(line)
        .replace(/\\/g, '\\\\')
        .replace(/\(/g, '\\(')
        .replace(/\)/g, '\\)')
    )
    .map((line, index) => (index === 0 ? `(${line}) Tj` : `T* (${line}) Tj`))
    .join('\n');

  const streamContent = `BT\n/F1 12 Tf\n14 TL\n50 750 Td\n${escaped}\nET`;
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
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

  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i += 1) {
    bytes[i] = pdf.charCodeAt(i) & 0xff;
  }
  return bytes.buffer;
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
    let sourceHtml = '';
    if (src === 'DOCX') {
      text = await parseDocxToText(request.buffer, request.itemId);
    } else if (src === 'PDF') {
      text = await extractPdfText(request.buffer, request.itemId);
    } else {
      const raw = new TextDecoder('utf-8', { fatal: true }).decode(
        request.buffer
      );
      if (src === 'HTML') {
        sourceHtml = raw;
        text = htmlToText(raw);
      } else {
        text = raw;
      }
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
      const unsupported = findUnsupportedPdfCharacters(text);
      if (unsupported.length > 0) {
        throw createEngineError(
          'UNSUPPORTED_CONVERSION',
          `PDF export supports WinAnsi characters only. Unsupported characters: ${unsupported
            .slice(0, 12)
            .join(
              ' '
            )}. Choose TXT, DOCX, or HTML for full Unicode preservation.`,
          request.itemId
        );
      }
      outputBuffer = generateSimplePdf(text);
    } else if (dst === 'DOCX') {
      outputBuffer = await buildDocxFromText(text);
    } else if (dst === 'HTML') {
      let bodyHtml: string;
      if (src === 'MD') {
        bodyHtml = markdownToHtml(text);
      } else if (src === 'DOCX') {
        bodyHtml = text
          .split(/\n{2,}/)
          .filter((paragraph) => paragraph.trim())
          .map(
            (paragraph) =>
              `<p>${escapeHtml(paragraph).replace(/\n/g, '<br>')}</p>`
          )
          .join('');
      } else {
        bodyHtml = `<pre>${escapeHtml(text)}</pre>`;
      }
      const html =
        src === 'MD'
          ? bodyHtml
          : `<!doctype html><html><head><meta charset="utf-8"></head><body>${bodyHtml}</body></html>`;
      outputBuffer = new TextEncoder().encode(html).buffer;
    } else if (dst === 'MD' && src === 'HTML') {
      outputBuffer = new TextEncoder().encode(
        htmlToMarkdown(sourceHtml)
      ).buffer;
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
