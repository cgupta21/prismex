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

export interface DocxPdfRenderOptions {
  itemId?: number;
  signal?: AbortSignal;
  onProgress?: (percentage: number, message?: string) => void;
}

function assertNotAborted(
  signal: AbortSignal | undefined,
  itemId?: number
): void {
  if (signal?.aborted) {
    throw createEngineError('CANCELLED', 'Conversion cancelled.', itemId);
  }
}

async function yieldToMain(): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

const MAX_DOCX_RENDER_PAGES = MAX_PDF_PAGES;
const MAX_CANVAS_PIXELS = 24_000_000; // ~24MP safety cap per page
const MAX_PDF_OUTPUT_BYTES = 150 * 1024 * 1024;

function hasUnsafeExternalTarget(value: string): boolean {
  const v = value.trim().toLowerCase();
  return (
    v.startsWith('http:') ||
    v.startsWith('https:') ||
    v.startsWith('//') ||
    v.startsWith('file:') ||
    v.startsWith('ftp:')
  );
}

async function validateDocxPackageForRender(
  buffer: ArrayBuffer,
  itemId?: number
): Promise<void> {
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
      // Inspect core content and relationship files; skip large media binaries.
      return /\.xml$|\.rels$/i.test(file.name);
    },
  });

  const names = Object.keys(entries);
  if (!names.some((n) => n === 'word/document.xml')) {
    throw createEngineError(
      'VALIDATION_FAILED',
      'Invalid DOCX: missing word/document.xml.',
      itemId
    );
  }

  for (const name of names) {
    const xml = new TextDecoder('utf-8').decode(entries[name]);
    if (/<!(DOCTYPE|ENTITY)\b/i.test(xml)) {
      throw createEngineError(
        'VALIDATION_FAILED',
        'Unsafe XML declaration in DOCX.',
        itemId
      );
    }
    // Block external relationships (remote images/fonts/templates/altChunks etc.).
    if (name.endsWith('.rels')) {
      const relDoc = new DOMParser().parseFromString(xml, 'application/xml');
      const rels = Array.from(relDoc.getElementsByTagName('Relationship'));
      for (const rel of rels) {
        const mode = (rel.getAttribute('TargetMode') ?? '').toLowerCase();
        const target = rel.getAttribute('Target') ?? '';
        const type = (rel.getAttribute('Type') ?? '').toLowerCase();
        const isHyperlink = type.endsWith('/hyperlink');
        if (mode === 'external' || hasUnsafeExternalTarget(target)) {
          // Allow ordinary hyperlinks (not fetched during rendering; anchors are sanitized).
          // Block external media/fonts/templates/altChunks/ole/etc.
          if (isHyperlink) {
            const lower = target.trim().toLowerCase();
            if (
              lower.startsWith('javascript:') ||
              lower.startsWith('vbscript:') ||
              lower.startsWith('file:')
            ) {
              throw createEngineError(
                'VALIDATION_FAILED',
                'DOCX contains unsafe hyperlink target.',
                itemId
              );
            }
            // safe hyperlink metadata - do not reject document
            continue;
          }
          throw createEngineError(
            'VALIDATION_FAILED',
            'DOCX contains external relationships/resources, which are blocked for security.',
            itemId
          );
        }
      }
    }
    // Block altChunk external references.
    if (name.endsWith('.xml')) {
      const doc = new DOMParser().parseFromString(xml, 'application/xml');
      const altChunks = Array.from(doc.getElementsByTagNameNS('*', 'altChunk'));
      for (const node of altChunks) {
        // any explicit relationship reference is suspicious in our no-altChunks policy; keep conservative.
        const relId =
          node.getAttribute('r:id') ||
          node.getAttributeNS(
            'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
            'id'
          );
        if (relId) {
          throw createEngineError(
            'VALIDATION_FAILED',
            'DOCX contains altChunk embedded/external HTML parts, which are blocked for security.',
            itemId
          );
        }
      }
    }
  }
}

function isSafeRenderedUrl(value: string): boolean {
  const v = value.trim().toLowerCase();
  if (!v) return true;
  if (v.startsWith('#')) return true;
  if (v.startsWith('data:image/')) return true;
  if (v.startsWith('data:font/')) return true;
  if (v.startsWith('data:application/font')) return true;
  if (v.startsWith('blob:')) return true;
  // Block remote/network and dangerous schemes.
  if (v.startsWith('http:') || v.startsWith('https:') || v.startsWith('//'))
    return false;
  if (
    v.startsWith('file:') ||
    v.startsWith('javascript:') ||
    v.startsWith('vbscript:')
  )
    return false;
  if (v.startsWith('data:text/html')) return false;
  // Allow relative/internal docx-preview refs; html2canvas runs locally.
  return !v.includes('://');
}

function normalizeEmbeddedImageDataUrl(src: string): string {
  // docx-preview creates untyped blobs which become data:application/octet-stream.
  // Browsers refuse to decode those as images; restore the real image MIME type
  // from the base64 signature so embedded DOCX/EMF-free raster images render.
  if (
    !src.startsWith('data:application/octet-stream;base64,') &&
    !src.startsWith('data:;base64,')
  ) {
    return src;
  }
  const comma = src.indexOf(',');
  if (comma === -1) return src;
  const base64 = src.slice(comma + 1);
  const head = base64.slice(0, 16);
  if (head.startsWith('iVBORw0KGgo')) return 'data:image/png;base64,' + base64;
  if (head.startsWith('/9j/')) return 'data:image/jpeg;base64,' + base64;
  if (head.startsWith('R0lGOD')) return 'data:image/gif;base64,' + base64;
  if (head.startsWith('UklGR')) return 'data:image/webp;base64,' + base64;
  if (head.startsWith('Qk')) return 'data:image/bmp;base64,' + base64;
  return src;
}

function sanitizeRenderedDocxDom(root: HTMLElement): void {
  // Remove active/embedded content.
  root
    .querySelectorAll('script,iframe,object,embed,link,meta,base,form')
    .forEach((el) => el.remove());
  root.querySelectorAll<HTMLElement>('*').forEach((el) => {
    // Strip inline event handlers.
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const val = attr.value;
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name);
        continue;
      }
      if (
        (name === 'src' ||
          name === 'href' ||
          name === 'xlink:href' ||
          name === 'action') &&
        !isSafeRenderedUrl(val)
      ) {
        el.removeAttribute(attr.name);
        continue;
      }
      if (name === 'srcset') {
        const safe = val
          .split(',')
          .map((p) => p.trim())
          .filter((p) => p && isSafeRenderedUrl(p.split(/\s+/)[0] ?? ''));
        if (safe.length === 0) el.removeAttribute(attr.name);
        else el.setAttribute('srcset', safe.join(', '));
      }
      if (name === 'style' && /url\s*\(/i.test(val)) {
        // Keep only fragment/data-image url() refs.
        const safeStyle = val.replace(/url\s*\(([^)]+)\)/gi, (m, inner) => {
          const raw = String(inner)
            .trim()
            .replace(/^['"]|['"]$/g, '');
          return isSafeRenderedUrl(raw) ? m : 'url("")';
        });
        el.setAttribute('style', safeStyle);
      }
    }
    // Neutralize anchors.
    if (el.tagName.toLowerCase() === 'a') {
      el.setAttribute('tabindex', '-1');
    }
  });

  // Block external images/fonts that slipped through.
  root.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
    const rawSrc = img.getAttribute('src') ?? '';
    const normalized = normalizeEmbeddedImageDataUrl(rawSrc);
    if (normalized !== rawSrc) img.setAttribute('src', normalized);
    if (!isSafeRenderedUrl(normalized)) img.removeAttribute('src');
    img.setAttribute('loading', 'eager');
    img.decoding = 'sync';
  });
  root.querySelectorAll('style').forEach((styleEl) => {
    const css = styleEl.textContent ?? '';
    if (/url\s*\(/i.test(css)) {
      styleEl.textContent = css.replace(/url\s*\(([^)]+)\)/gi, (m, inner) => {
        const raw = String(inner)
          .trim()
          .replace(/^['"]|['"]$/g, '');
        return isSafeRenderedUrl(raw) ? m : 'url("")';
      });
    }
  });
}

const PT_PER_PX = 72 / 96;
const DEFAULT_PAGE_WIDTH_PT = 595.28; // A4 portrait width
const DEFAULT_PAGE_HEIGHT_PT = 841.89; // A4 portrait height
const DEFAULT_DOCX_MARGIN_PT = 72; // Word default 1in margins
const MIN_DOCX_CONTENT_PT = 24;
const MIN_DOCX_SLICE_PX = 48; // keep at least a few text lines before splitting

interface DocxPageGeometry {
  widthPt: number;
  heightPt: number;
  marginTopPt: number;
  marginRightPt: number;
  marginBottomPt: number;
  marginLeftPt: number;
}

function pxToPt(px: number): number {
  return px * PT_PER_PX;
}

function ptToPx(pt: number): number {
  return pt / PT_PER_PX;
}

function parseCssLengthPt(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = /^\s*(-?\d*\.?\d+)\s*(pt|px|cm|mm|in)?\s*$/i.exec(value);
  if (!match) return null;
  const num = Number.parseFloat(match[1]);
  if (!Number.isFinite(num)) return null;
  switch ((match[2] ?? 'px').toLowerCase()) {
    case 'pt':
      return num;
    case 'px':
      return pxToPt(num);
    case 'cm':
      return num * (72 / 2.54);
    case 'mm':
      return num * (72 / 25.4);
    case 'in':
      return num * 72;
    default:
      return num;
  }
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function readDocxPageGeometry(section: HTMLElement): DocxPageGeometry {
  const explicitWidth = parseCssLengthPt(section.style.width);
  const explicitHeight = parseCssLengthPt(section.style.minHeight);

  // When the DOCX has no w:pgSz, docx-preview does not size the section at all
  // and its width collapses to the content width. Never treat that as the page
  // size; fall back to A4 instead.
  const widthPt =
    explicitWidth && explicitWidth > 0 ? explicitWidth : DEFAULT_PAGE_WIDTH_PT;
  const heightPt =
    explicitHeight && explicitHeight > 0
      ? explicitHeight
      : DEFAULT_PAGE_HEIGHT_PT;

  const marginTopPt =
    parseCssLengthPt(section.style.paddingTop) ?? DEFAULT_DOCX_MARGIN_PT;
  const marginRightPt =
    parseCssLengthPt(section.style.paddingRight) ?? DEFAULT_DOCX_MARGIN_PT;
  const marginBottomPt =
    parseCssLengthPt(section.style.paddingBottom) ?? DEFAULT_DOCX_MARGIN_PT;
  const marginLeftPt =
    parseCssLengthPt(section.style.paddingLeft) ?? DEFAULT_DOCX_MARGIN_PT;

  const safeWidth = clampNumber(widthPt, 72, 5000);
  const safeHeight = clampNumber(heightPt, 72, 5000);
  const maxHorizontalMargin = Math.max(0, safeWidth - MIN_DOCX_CONTENT_PT);
  const maxVerticalMargin = Math.max(0, safeHeight - MIN_DOCX_CONTENT_PT);
  const horizontalTotal = marginLeftPt + marginRightPt;
  const verticalTotal = marginTopPt + marginBottomPt;
  const hScale =
    horizontalTotal > maxHorizontalMargin && horizontalTotal > 0
      ? maxHorizontalMargin / horizontalTotal
      : 1;
  const vScale =
    verticalTotal > maxVerticalMargin && verticalTotal > 0
      ? maxVerticalMargin / verticalTotal
      : 1;

  return {
    widthPt: safeWidth,
    heightPt: safeHeight,
    marginTopPt: Math.max(0, marginTopPt * vScale),
    marginRightPt: Math.max(0, marginRightPt * hScale),
    marginBottomPt: Math.max(0, marginBottomPt * vScale),
    marginLeftPt: Math.max(0, marginLeftPt * hScale),
  };
}

function collectDocxFlowNodes(section: HTMLElement): HTMLElement[] {
  const nodes: HTMLElement[] = [];
  for (const child of Array.from(section.children)) {
    const tag = child.tagName.toLowerCase();
    if (tag === 'header' || tag === 'footer') continue;
    if (tag === 'article') {
      for (const inner of Array.from(child.children)) {
        nodes.push(inner as HTMLElement);
      }
      continue;
    }
    nodes.push(child as HTMLElement);
  }
  return nodes;
}

function uniqueSorted(values: number[]): number[] {
  const sorted = values
    .filter((value) => Number.isFinite(value))
    .sort((a, b) => a - b);
  const result: number[] = [];
  for (const value of sorted) {
    if (
      result.length === 0 ||
      Math.abs(value - result[result.length - 1]) > 0.75
    ) {
      result.push(value);
    }
  }
  return result;
}

function collectDocxSliceBoundaries(el: HTMLElement): number[] {
  const rect = el.getBoundingClientRect();
  if (el.tagName.toLowerCase() === 'table') {
    const table = el as HTMLTableElement;
    return uniqueSorted(
      Array.from(table.rows).map(
        (row) => row.getBoundingClientRect().bottom - rect.top
      )
    );
  }
  const range = document.createRange();
  range.selectNodeContents(el);
  return uniqueSorted(
    Array.from(range.getClientRects())
      .filter((line) => line.height > 1)
      .map((line) => line.top - rect.top)
  );
}

function computeDocxSlices(
  totalHeightPx: number,
  contentHeightPx: number,
  boundaries: number[],
  firstLimitPx?: number
): Array<{ top: number; height: number }> {
  const usable = Math.max(24, contentHeightPx);
  const cuts = [0];
  let start = 0;
  let guard = 0;
  let limitPx = Math.max(24, Math.min(usable, firstLimitPx ?? usable));
  while (
    totalHeightPx - start > usable + 0.5 &&
    guard < MAX_DOCX_RENDER_PAGES
  ) {
    const limit = start + limitPx;
    limitPx = usable;
    let cut = start;
    for (const boundary of boundaries) {
      if (boundary > start + 1 && boundary <= limit + 0.25) {
        cut = boundary;
      }
    }
    if (cut <= start + 1) cut = limit;
    cuts.push(cut);
    start = cut;
    guard += 1;
  }
  cuts.push(totalHeightPx);

  const slices: Array<{ top: number; height: number }> = [];
  for (let i = 0; i < cuts.length - 1; i += 1) {
    const top = cuts[i];
    const height = cuts[i + 1] - top;
    if (height > 0.5) {
      slices.push({ top, height: Math.min(height, usable) });
    }
  }
  return slices;
}

function collectDocxTextNodes(root: HTMLElement): Text[] {
  const nodes: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let current = walker.nextNode();
  while (current) {
    if ((current.nodeValue ?? '').length > 0) nodes.push(current as Text);
    current = walker.nextNode();
  }
  return nodes;
}

function charTopForOffset(
  nodes: Text[],
  elTop: number,
  offset: number
): number {
  let accumulated = 0;
  for (const node of nodes) {
    const length = node.nodeValue?.length ?? 0;
    if (offset < accumulated + length) {
      const local = offset - accumulated;
      const range = document.createRange();
      range.setStart(node, local);
      range.setEnd(node, local + 1);
      const rects = range.getClientRects();
      if (rects.length === 0) return Number.NEGATIVE_INFINITY;
      return rects[0].top - elTop;
    }
    accumulated += length;
  }
  return Number.POSITIVE_INFINITY;
}

function findCharOffsetAtTop(
  nodes: Text[],
  elTop: number,
  targetTop: number
): number {
  let total = 0;
  for (const node of nodes) total += node.nodeValue?.length ?? 0;
  let low = 0;
  let high = total;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (charTopForOffset(nodes, elTop, mid) >= targetTop - 0.5) {
      high = mid;
    } else {
      low = mid + 1;
    }
  }
  return low;
}

function makeTextSliceParagraph(
  el: HTMLElement,
  fullText: string,
  start: number,
  end: number
): HTMLElement {
  const paragraph = el.cloneNode(false) as HTMLElement;
  paragraph.textContent = fullText.slice(start, end).replace(/[ \t]+$/g, '');
  return paragraph;
}

interface DocxTextSlices {
  paragraphs: HTMLElement[];
  lastHeightPx: number;
}

function computeDocxTextSlices(
  el: HTMLElement,
  contentHeightPx: number,
  firstLimitPx?: number
): DocxTextSlices | null {
  const textNodes = collectDocxTextNodes(el);
  if (textNodes.length === 0) return null;
  const fullText = textNodes.map((node) => node.nodeValue ?? '').join('');
  if (fullText.trim().length === 0) return null;

  const totalHeight = el.getBoundingClientRect().height;
  const boundaries = collectDocxSliceBoundaries(el);
  if (boundaries.length < 2) return null;
  const elTop = el.getBoundingClientRect().top;
  const slices = computeDocxSlices(
    totalHeight,
    contentHeightPx,
    boundaries,
    firstLimitPx
  );

  const paragraphs: HTMLElement[] = [];
  let cursor = 0;
  for (let index = 0; index < slices.length; index += 1) {
    const slice = slices[index];
    const rawEnd =
      index === slices.length - 1 ||
      slice.top + slice.height >= totalHeight - 0.5
        ? fullText.length
        : findCharOffsetAtTop(textNodes, elTop, slice.top + slice.height);
    const end = Math.min(fullText.length, Math.max(cursor, rawEnd));
    if (end <= cursor) continue;
    paragraphs.push(makeTextSliceParagraph(el, fullText, cursor, end));
    cursor = end;
  }
  if (paragraphs.length === 0) return null;
  return {
    paragraphs,
    lastHeightPx: slices[slices.length - 1]?.height ?? totalHeight,
  };
}

function createDocxSliceNode(
  el: HTMLElement,
  slice: { top: number; height: number }
): HTMLElement {
  const totalHeight = el.getBoundingClientRect().height;
  const needsClip = slice.top > 0.5 || slice.height < totalHeight - 0.5;
  if (!needsClip) return el;

  const wrapper = document.createElement('div');
  wrapper.style.width = '100%';
  wrapper.style.height = `${slice.height.toFixed(2)}px`;
  wrapper.style.overflow = 'hidden';
  wrapper.style.position = 'relative';
  wrapper.style.breakInside = 'avoid';

  const clone = el.cloneNode(true) as HTMLElement;
  clone.style.margin = '0';
  clone.style.transform = `translateY(-${slice.top.toFixed(2)}px)`;
  wrapper.appendChild(clone);
  return wrapper;
}

function paginateDocxSection(
  section: HTMLElement,
  geometry: DocxPageGeometry
): HTMLElement[][] {
  const nodes = collectDocxFlowNodes(section);
  const contentHeightPx = Math.max(
    24,
    ptToPx(geometry.heightPt - geometry.marginTopPt - geometry.marginBottomPt)
  );
  const sectionRect = section.getBoundingClientRect();
  const contentTopPx = sectionRect.top + ptToPx(geometry.marginTopPt);

  const pages: HTMLElement[][] = [[]];
  let pageStartTop: number | null = null;

  for (const node of nodes) {
    const rect = node.getBoundingClientRect();
    const height = rect.height;
    const top = rect.top - contentTopPx;
    const bottom = top + height;

    if (height <= 0.5) {
      pages[pages.length - 1].push(node);
      continue;
    }

    if (height > contentHeightPx + 0.5) {
      // Oversized block: split at real line/row boundaries so text lines and
      // table rows are never cut through. If the current page already holds
      // content, the first slice consumes the remaining space instead of
      // forcing an almost-empty page.
      const hasPageContent = pages[pages.length - 1].length > 0;
      const usedOnPage =
        pageStartTop === null
          ? 0
          : clampNumber(top - pageStartTop, 0, contentHeightPx);
      const remainingPx = contentHeightPx - usedOnPage;
      const isTable = node.tagName.toLowerCase() === 'table';
      const boundaries = collectDocxSliceBoundaries(node);
      let firstLimitPx: number | undefined;
      if (hasPageContent && remainingPx >= MIN_DOCX_SLICE_PX) {
        // A table slice may only advance to a real row boundary; otherwise the
        // first row would be cut in half.
        const rowFits =
          !isTable || boundaries.some((b) => b > 1 && b <= remainingPx + 0.25);
        if (rowFits) firstLimitPx = remainingPx;
      }
      if (hasPageContent && firstLimitPx === undefined) pages.push([]);

      let lastSliceHeightPx: number;
      const textSlices = isTable
        ? null
        : computeDocxTextSlices(node, contentHeightPx, firstLimitPx);
      if (textSlices) {
        textSlices.paragraphs.forEach((paragraph, index) => {
          if (index > 0) pages.push([]);
          pages[pages.length - 1].push(paragraph);
        });
        lastSliceHeightPx = textSlices.lastHeightPx;
      } else {
        const slices = computeDocxSlices(
          height,
          contentHeightPx,
          boundaries,
          firstLimitPx
        );
        slices.forEach((slice, index) => {
          if (index > 0) pages.push([]);
          pages[pages.length - 1].push(createDocxSliceNode(node, slice));
        });
        lastSliceHeightPx = slices[slices.length - 1]?.height ?? 0;
      }
      // Next block may continue on the last split page if it still has room.
      pageStartTop = bottom - lastSliceHeightPx;
      continue;
    }

    if (pageStartTop === null) pageStartTop = top;
    if (
      bottom - pageStartTop > contentHeightPx + 1 &&
      pages[pages.length - 1].length > 0
    ) {
      pages.push([]);
      pageStartTop = top;
    }
    pages[pages.length - 1].push(node);
  }

  if (pages.length > 1 && pages[pages.length - 1].length === 0) {
    pages.pop();
  }
  return pages;
}

function applyPageNumberPlaceholders(
  root: HTMLElement,
  pageNumber: number,
  totalPages: number
): void {
  // docx-preview renders cached PAGE/NUMPAGES field results as static text.
  // Update them per page when the header/footer clearly contains page numbers.
  const text = root.textContent ?? '';
  if (!/\bpage\b/i.test(text)) return;

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const numeric: Text[] = [];
  let node = walker.nextNode();
  while (node) {
    const value = node.nodeValue ?? '';
    if (/^\s*\d+\s*$/.test(value)) numeric.push(node as Text);
    node = walker.nextNode();
  }
  if (numeric.length === 0) return;
  numeric[0].nodeValue = String(pageNumber);
  if (numeric.length > 1) numeric[1].nodeValue = String(totalPages);
}

interface PlannedDocxPage {
  source: HTMLElement;
  geometry: DocxPageGeometry;
  blocks: HTMLElement[];
}

function buildDocxPageElement(
  plan: PlannedDocxPage,
  pageNumber: number,
  totalPages: number
): HTMLElement {
  const page = plan.source.cloneNode(false) as HTMLElement;
  page.removeAttribute('id');
  page.style.width = `${plan.geometry.widthPt.toFixed(2)}pt`;
  page.style.height = `${plan.geometry.heightPt.toFixed(2)}pt`;
  page.style.minHeight = `${plan.geometry.heightPt.toFixed(2)}pt`;
  page.style.overflow = 'hidden';
  page.style.background = '#ffffff';
  page.style.boxShadow = 'none';
  page.style.margin = '0';

  const children = Array.from(plan.source.children);
  const headers = children.filter(
    (child) => child.tagName.toLowerCase() === 'header'
  );
  const footers = children.filter(
    (child) => child.tagName.toLowerCase() === 'footer'
  );
  const articleTemplate = children.find(
    (child) => child.tagName.toLowerCase() === 'article'
  ) as HTMLElement | undefined;

  for (const header of headers) {
    const clone = header.cloneNode(true) as HTMLElement;
    applyPageNumberPlaceholders(clone, pageNumber, totalPages);
    page.appendChild(clone);
  }

  const article = articleTemplate
    ? (articleTemplate.cloneNode(false) as HTMLElement)
    : document.createElement('article');
  for (const block of plan.blocks) article.appendChild(block);
  page.appendChild(article);

  for (const footer of footers) {
    const clone = footer.cloneNode(true) as HTMLElement;
    applyPageNumberPlaceholders(clone, pageNumber, totalPages);
    page.appendChild(clone);
  }

  return page;
}

export async function renderDocxToPdf(
  buffer: ArrayBuffer,
  options: DocxPdfRenderOptions = {}
): Promise<ArrayBuffer> {
  const { itemId, signal, onProgress } = options;
  assertNotAborted(signal, itemId);
  onProgress?.(20, 'Validating DOCX package...');
  await validateDocxPackageForRender(buffer, itemId);
  assertNotAborted(signal, itemId);
  onProgress?.(35, 'Loading DOCX renderer...');

  // Lazy-load heavy rendering deps only for DOCX->PDF.
  const [{ renderAsync }, jspdfMod, html2canvasMod] = await Promise.all([
    import('docx-preview'),
    import('jspdf'),
    import('html2canvas'),
  ]);
  // Some deps touch window globals; keep conversion isolated and avoid leaking refs.
  const jsPDFCtor =
    (jspdfMod as unknown as { jsPDF?: unknown; default?: unknown }).jsPDF ??
    (jspdfMod as unknown as { default?: { jsPDF?: unknown } }).default?.jsPDF ??
    (jspdfMod as unknown as { default?: unknown }).default;
  const html2canvasFn =
    (html2canvasMod as unknown as { default?: unknown }).default ??
    (html2canvasMod as unknown as unknown);

  if (typeof jsPDFCtor !== 'function' || typeof html2canvasFn !== 'function') {
    throw createEngineError(
      'UNKNOWN_ERROR',
      'PDF rendering libraries failed to load.',
      itemId
    );
  }

  const jsPDF = jsPDFCtor as new (options: Record<string, unknown>) => {
    addPage: (format: number[] | string, orientation?: string) => void;
    addImage: (
      img: string,
      format: string,
      x: number,
      y: number,
      w: number,
      h: number,
      alias?: undefined,
      compression?: string
    ) => void;
    internal: { pageSize: { getWidth: () => number; getHeight: () => number } };
    output: (type: 'arraybuffer') => ArrayBuffer;
  };
  const html2canvas = html2canvasFn as (
    element: HTMLElement,
    options?: Record<string, unknown>
  ) => Promise<HTMLCanvasElement>;

  assertNotAborted(signal, itemId);
  onProgress?.(45, 'Rendering DOCX layout...');

  // Offscreen host. Kept inside the viewport but invisible/non-interactive.
  const host = document.createElement('div');
  host.setAttribute('data-prismex-docx-render', 'true');
  host.style.position = 'fixed';
  host.style.left = '-20000px';
  host.style.top = '0';
  host.style.width = '900px';
  host.style.background = '#ffffff';
  host.style.color = '#000000';
  host.style.padding = '0';
  host.style.margin = '0';
  host.style.overflow = 'visible';
  host.style.zIndex = '-1';
  host.style.pointerEvents = 'none';
  host.style.contain = 'layout style paint';
  document.body.appendChild(host);

  try {
    await renderAsync(buffer, host, undefined, {
      className: 'prismex-docx',
      inWrapper: true,
      ignoreWidth: false,
      ignoreHeight: false,
      ignoreFonts: false,
      breakPages: true,
      ignoreLastRenderedPageBreak: true,
      experimental: false,
      trimXmlDeclaration: true,
      useBase64URL: true,
      renderHeaders: true,
      renderFooters: true,
      renderFootnotes: true,
      renderEndnotes: true,
      renderChanges: false,
      renderComments: false,
      renderAltChunks: false, // security: do not render embedded HTML altChunks
      debug: false,
    });

    assertNotAborted(signal, itemId);
    sanitizeRenderedDocxDom(host);
    // docx-preview enables automatic hyphenation by default which splits words
    // across lines (e.g. "sent-ence"). Word does not hyphenate unless the
    // document asks for it, so restore manual hyphenation. This style must be
    // added after renderAsync because docx-preview replaces the container's
    // stylesheet during rendering.
    const hyphenStyle = document.createElement('style');
    hyphenStyle.textContent =
      '.prismex-docx, .prismex-docx * { hyphens: manual; }';
    host.appendChild(hyphenStyle);
    await yieldToMain();

    const sourceSections = Array.from(
      host.querySelectorAll<HTMLElement>(
        '.prismex-docx-wrapper > section.prismex-docx, section.prismex-docx'
      )
    ).filter((section, index, list) => list.indexOf(section) === index);

    if (sourceSections.length === 0) {
      throw createEngineError(
        'VALIDATION_FAILED',
        'DOCX rendered no pages for PDF export.',
        itemId
      );
    }

    // Plan proper pagination from the DOCX page geometry instead of using the
    // rendered content bounding box as a single oversized PDF page.
    const plannedPages: PlannedDocxPage[] = [];
    for (const section of sourceSections) {
      assertNotAborted(signal, itemId);
      const geometry = readDocxPageGeometry(section);
      const sectionPages = paginateDocxSection(section, geometry);
      for (const blocks of sectionPages) {
        plannedPages.push({ source: section, geometry, blocks });
      }
    }

    const total = plannedPages.length;
    if (total < 1) {
      throw createEngineError(
        'VALIDATION_FAILED',
        'DOCX rendered no pages for PDF export.',
        itemId
      );
    }
    if (total > MAX_DOCX_RENDER_PAGES) {
      throw createEngineError(
        'FILE_TOO_LARGE',
        `DOCX exceeds maximum supported page/section limit for PDF export (${MAX_DOCX_RENDER_PAGES}).`,
        itemId
      );
    }

    const renderedPages = plannedPages.map((plan, index) => ({
      geometry: plan.geometry,
      el: buildDocxPageElement(plan, index + 1, total),
    }));

    const wrapper = host.querySelector('.prismex-docx-wrapper');
    if (wrapper) wrapper.remove();
    else sourceSections.forEach((section) => section.remove());
    for (const page of renderedPages) host.appendChild(page.el);
    await yieldToMain();
    assertNotAborted(signal, itemId);

    const firstGeometry = renderedPages[0].geometry;
    const pdf = new jsPDF({
      orientation:
        firstGeometry.widthPt > firstGeometry.heightPt
          ? 'landscape'
          : 'portrait',
      unit: 'pt',
      format: [firstGeometry.widthPt, firstGeometry.heightPt],
      compress: true,
      hotfixes: ['px_scaling'],
    });

    for (let i = 0; i < total; i += 1) {
      assertNotAborted(signal, itemId);
      const { el: pageEl, geometry } = renderedPages[i];
      const wPt = geometry.widthPt;
      const hPt = geometry.heightPt;
      if (i > 0) {
        pdf.addPage([wPt, hPt], wPt > hPt ? 'landscape' : 'portrait');
      }

      const pct = 55 + Math.round(((i + 1) / total) * 35);
      onProgress?.(
        Math.min(95, pct),
        'Rendering PDF page ' + (i + 1) + ' of ' + total + '...'
      );

      const pageRect = pageEl.getBoundingClientRect();
      const pixelWidth = Math.max(1, pageRect.width);
      const pixelHeight = Math.max(1, pageRect.height);

      // Bound raster size to avoid memory exhaustion.
      const baseScale = 2;
      const maxScaleByPixels = Math.sqrt(
        MAX_CANVAS_PIXELS / Math.max(1, pixelWidth * pixelHeight)
      );
      const scale = Math.max(1, Math.min(baseScale, maxScaleByPixels));

      const canvas = await html2canvas(pageEl, {
        backgroundColor: '#ffffff',
        scale,
        useCORS: false,
        allowTaint: false,
        logging: false,
        foreignObjectRendering: false,
        windowWidth: Math.ceil(pixelWidth),
        windowHeight: Math.ceil(pixelHeight),
        onclone: (clonedDoc: Document) => {
          // Ensure cloned document cannot fetch external resources.
          clonedDoc
            .querySelectorAll(
              'script,iframe,object,embed,link[rel="stylesheet"],meta[http-equiv="refresh"]'
            )
            .forEach((n) => n.remove());
        },
      });

      assertNotAborted(signal, itemId);
      const imgData = canvas.toDataURL('image/jpeg', 0.92);
      pdf.addImage(imgData, 'JPEG', 0, 0, wPt, hPt, undefined, 'FAST');

      // Release canvas memory eagerly.
      canvas.width = 0;
      canvas.height = 0;
      await yieldToMain();
    }

    onProgress?.(98, 'Finalizing PDF...');
    const out = pdf.output('arraybuffer') as ArrayBuffer;
    if (out.byteLength > MAX_PDF_OUTPUT_BYTES) {
      throw createEngineError(
        'FILE_TOO_LARGE',
        `Rendered PDF exceeds maximum output size limit (${Math.round(MAX_PDF_OUTPUT_BYTES / (1024 * 1024))} MB).`,
        itemId
      );
    }
    return out;
  } finally {
    // Cleanup rendered DOM.
    host.replaceChildren();
    host.remove();
  }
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
    if (src === 'DOCX') return ['TXT', 'HTML', 'PDF'].includes(dst);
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

    // DOCX -> PDF: high-fidelity visual rendering (layout/images/fonts/tables).
    // This is handled before plain-text extraction to avoid losing formatting.
    if (src === 'DOCX' && dst === 'PDF') {
      const outputBuffer = await renderDocxToPdf(request.buffer, {
        itemId: request.itemId,
        signal,
        onProgress,
      });
      onProgress(100, 'Done');
      return {
        itemId: request.itemId,
        outputFormat: dst,
        outputName: request.fileName,
        outputBuffer,
        outputMimeType: MIME_MAP[dst] ?? 'application/pdf',
        success: true,
      };
    }

    onProgress(30, 'Extracting document content...');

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

    onProgress(75, 'Generating output document...');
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
