import { zipSync } from 'fflate';
import { describe, expect, it, vi } from 'vitest';
import {
  DocumentConversionAdapter,
  buildDocxFromText,
  generateSimplePdf,
  parseDocxToText,
  sanitizeHtmlContent,
} from '../engine/adapters/document/documentAdapter';
import {
  EpubEbookAdapter,
  buildEpubFromHtml,
  parseEpubChapters,
} from '../engine/adapters/ebook/epubAdapter';
import type { ConversionRequest } from '../types/conversion';

describe('DocumentConversionAdapter', () => {
  it('sanitizes malicious HTML scripts and event handlers', () => {
    const dirty =
      '<p onclick="evil()">Hello</p><script>alert(1)</script><a href="javascript:alert(2)">link</a>';
    const clean = sanitizeHtmlContent(dirty);
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onclick=');
    expect(clean).not.toContain('javascript:');
    expect(clean).toContain('Hello');
  });

  it('generates valid PDF header and EOF from Markdown', () => {
    const pdf = generateSimplePdf('# Title\nHello world');
    const text = new TextDecoder().decode(pdf);
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text.endsWith('%%EOF')).toBe(true);
  });

  it('round-trips TXT -> DOCX -> TXT', async () => {
    const docx = await buildDocxFromText('Line one\nLine two');
    const extracted = await parseDocxToText(docx);
    expect(extracted).toContain('Line one');
    expect(extracted).toContain('Line two');
  });

  it('converts MD -> HTML via adapter', async () => {
    const adapter = new DocumentConversionAdapter();
    const req: ConversionRequest = {
      itemId: 1,
      sourceFormat: 'MD',
      outputFormat: 'HTML',
      fileName: 'doc.html',
      buffer: new TextEncoder().encode('# Heading\nBody text').buffer,
      settings: { quality: 90, preserveMetadata: false },
      adapterId: adapter.id,
    };
    const res = await adapter.convert(
      req,
      vi.fn(),
      new AbortController().signal
    );
    const html = new TextDecoder().decode(res.outputBuffer);
    expect(html).toContain('<h1>Heading</h1>');
    expect(html).toContain('<p>Body text</p>');
  });

  it('advertises PDF -> TXT support', () => {
    const adapter = new DocumentConversionAdapter();
    expect(adapter.supportsPair('PDF', 'TXT')).toBe(true);
    expect(adapter.supportsPair('PDF', 'DOCX')).toBe(false);
  });
});

describe('EpubEbookAdapter', () => {
  it('round-trips HTML -> EPUB -> TXT', async () => {
    const epub = await buildEpubFromHtml(
      'My Book',
      '<h1>Chapter 1</h1><p>Content</p>'
    );
    const chapters = await parseEpubChapters(epub);
    expect(chapters.length).toBe(1);
    expect(chapters[0]).toContain('Chapter 1');

    const adapter = new EpubEbookAdapter();
    const res = await adapter.convert(
      {
        itemId: 2,
        sourceFormat: 'EPUB',
        outputFormat: 'TXT',
        fileName: 'book.txt',
        buffer: epub,
        settings: { quality: 90, preserveMetadata: false },
        adapterId: adapter.id,
      },
      vi.fn(),
      new AbortController().signal
    );
    const txt = new TextDecoder().decode(res.outputBuffer);
    expect(txt).toContain('Chapter 1');
    expect(txt).toContain('Content');
  });

  it('rejects DRM-protected EPUBs', async () => {
    const encoder = new TextEncoder();
    const drmEpub = zipSync({
      'META-INF/encryption.xml': encoder.encode('<encryption/>'),
    });
    await expect(
      parseEpubChapters(drmEpub.buffer as ArrayBuffer, 1)
    ).rejects.toMatchObject({ code: 'UNSUPPORTED_CONVERSION' });
  });
});
