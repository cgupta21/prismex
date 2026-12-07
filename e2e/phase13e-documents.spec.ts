import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  CSV_TEXT,
  DOC_TEXT,
  DOC_MARKERS,
  DOCX_PARAGRAPHS,
  EBOOK_MARKERS,
  EBOOK_TEXT,
  EPUB_CHAPTERS,
  HTML_MARKERS,
  HTML_TEXT,
  JSON_ROWS,
  MD_MARKERS,
  MD_PDF_MARKERS,
  MD_PDF_TEXT,
  MD_TEXT,
  PDF_DOC_MARKERS,
  PDF_DOC_TEXT,
  SHEET_HEADERS,
  TSV_TEXT,
  makeDocx,
  makeDrmEpubFixture,
  makeEpubFixture,
  makeMalformedEpubFixture,
  makePdfFixture,
  makeXlsxFixture,
  normalizeText,
} from './phase13e-fixtures';

type Category = 'Documents' | 'Spreadsheets' | 'Ebooks';
type Status = 'PASS' | 'FAIL' | 'UNSUPPORTED' | 'UNVERIFIED';

interface DownloadInfo {
  path: string;
  suggestedFilename: string;
}

interface PairCase {
  category: Category;
  from: string;
  to: string;
  fileName: string;
  mimeType: string;
  buffer: Buffer;
  validate: (download: DownloadInfo) => Promise<void>;
}

interface EdgeCase {
  category: Category;
  from: string;
  to: string;
  fileName: string;
  mimeType: string;
  buffer: Buffer;
  expectError: RegExp;
  validate?: (download: DownloadInfo) => Promise<void>;
}

interface PairResult {
  category: string;
  from: string;
  to: string;
  browser: string;
  target: 'local';
  status: Status;
  error?: string;
  edge?: string;
}

const LOCAL_URL = process.env.PRISMEX_PHASE13E_URL ?? 'http://127.0.0.1:4174';
const VALIDATOR = path.join(process.cwd(), 'scripts', 'phase13e_validate.py');
const RESULT_ROOT = path.join(process.cwd(), 'test-results', 'phase-13e');
const DOWNLOAD_ROOT = path.join(RESULT_ROOT, 'downloads');

function safeSlug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function writeResult(
  browserName: string,
  result: PairResult,
  caseId: string
): void {
  const dir = path.join(RESULT_ROOT, browserName);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${safeSlug(caseId)}.json`);
  fs.writeFileSync(file, `${JSON.stringify(result, null, 2)}\n`);
}

function pythonValidate(
  kind: 'docx' | 'xlsx' | 'epub' | 'csv' | 'tsv' | 'text' | 'json' | 'html',
  filePath: string
): Record<string, unknown> {
  const output = execFileSync('python', [VALIDATOR, kind, filePath], {
    encoding: 'utf-8',
    maxBuffer: 20 * 1024 * 1024,
  });
  return JSON.parse(output) as Record<string, unknown>;
}

function expectContainsAll(text: string, markers: string[]): void {
  const normalized = normalizeText(text);
  for (const marker of markers) {
    expect(
      normalized.includes(normalizeText(marker)),
      `Missing marker after normalization: ${JSON.stringify(marker)}\nOutput: ${normalized.slice(
        0,
        800
      )}`
    ).toBe(true);
  }
}

function expectTextOrder(text: string, first: string, second: string): void {
  const normalized = normalizeText(text);
  expect(normalized.indexOf(first)).toBeGreaterThanOrEqual(0);
  expect(normalized.indexOf(second)).toBeGreaterThan(normalized.indexOf(first));
}

async function extractPdfText(filePath: string): Promise<string> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const data = new Uint8Array(fs.readFileSync(filePath));
  const loadingTask = pdfjs.getDocument({
    data,
    disableAutoFetch: true,
    useSystemFonts: false,
    verbosity: 0,
  });
  const pdf = await loadingTask.promise;
  try {
    const pages: string[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const pageText = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .trim();
      if (pageText) pages.push(pageText);
    }
    return pages.join('\n\n');
  } finally {
    await loadingTask.destroy();
  }
}

function expectValidPdfStructure(filePath: string): void {
  const raw = fs.readFileSync(filePath).toString('latin1');
  expect(raw.startsWith('%PDF-1.4')).toBe(true);
  expect(raw.endsWith('%%EOF')).toBe(true);
  expect(raw).toContain('/Type /Catalog');
  expect(raw).toContain('/Type /Page');
  expect(raw).toContain('/BaseFont /Helvetica');
  expect(raw).toContain('/Encoding /WinAnsiEncoding');
  expect(raw).toContain('startxref');

  const startxrefMatch = raw.match(/startxref\s+(\d+)\s+%%EOF$/);
  expect(startxrefMatch).not.toBeNull();
  const startxref = Number(startxrefMatch?.[1]);
  expect(raw.slice(startxref, startxref + 4)).toBe('xref');

  const offsetMatches = Array.from(raw.matchAll(/^(\d{10}) 00000 n /gm));
  expect(offsetMatches.length).toBeGreaterThan(0);
  offsetMatches.forEach((match, index) => {
    const offset = Number(match[1]);
    expect(raw.slice(offset, offset + 20)).toContain(`${index + 1} 0 obj`);
  });
}

async function uploadAndSelect(
  page: import('@playwright/test').Page,
  pair: Pick<PairCase, 'category' | 'fileName' | 'mimeType' | 'buffer' | 'to'>
): Promise<void> {
  await page.goto(LOCAL_URL, { waitUntil: 'load' });
  await page.getByRole('button', { name: pair.category, exact: true }).click();
  await page.setInputFiles('#file-input', {
    name: pair.fileName,
    mimeType: pair.mimeType,
    buffer: pair.buffer,
  });

  try {
    await expect(page.locator('#queue .file')).toHaveCount(1, {
      timeout: 8_000,
    });
  } catch {
    const statusText = (await page.locator('#status').textContent()) ?? '';
    throw new Error(
      `Upload rejected before conversion. UI status: ${statusText.trim()}`
    );
  }

  const select = page.locator('#queue .file select');
  await expect(select.locator(`option[value="${pair.to}"]`)).toHaveCount(1, {
    timeout: 8_000,
  });
  await select.selectOption(pair.to);
  await expect(page.locator('#convert')).toBeEnabled();
  await page.locator('#convert').click();
}

async function saveDownload(
  page: import('@playwright/test').Page,
  pair: Pick<PairCase, 'category' | 'fileName' | 'to' | 'from'>,
  browserName: string
): Promise<DownloadInfo> {
  const link = page.locator('#queue a.download-btn[download]');
  await expect(link).toBeVisible({ timeout: 30_000 });

  const downloadPromise = page.waitForEvent('download', { timeout: 15_000 });
  await link.click();
  const download = await downloadPromise;

  fs.mkdirSync(DOWNLOAD_ROOT, { recursive: true });
  const extension =
    path.extname(download.suggestedFilename()) || `.${pair.to.toLowerCase()}`;
  const filePath = path.join(
    DOWNLOAD_ROOT,
    `${safeSlug(browserName)}-${safeSlug(pair.from)}-${safeSlug(
      pair.to
    )}-${Date.now()}${extension}`
  );
  await download.saveAs(filePath);
  expect(fs.statSync(filePath).size).toBeGreaterThan(0);
  return { path: filePath, suggestedFilename: download.suggestedFilename() };
}

function makeDocumentCases(): PairCase[] {
  const txtFull = Buffer.from(DOC_TEXT, 'utf-8');
  const txtPdfSafe = Buffer.from(PDF_DOC_TEXT, 'utf-8');
  const mdFull = Buffer.from(MD_TEXT, 'utf-8');
  const mdPdfSafe = Buffer.from(MD_PDF_TEXT, 'utf-8');
  const htmlFull = Buffer.from(HTML_TEXT, 'utf-8');
  const docxFull = makeDocx(DOCX_PARAGRAPHS);
  const pdfFull = makePdfFixture(PDF_DOC_TEXT);

  return [
    {
      category: 'Documents',
      from: 'TXT',
      to: 'MD',
      fileName: 'unicode.txt',
      mimeType: 'text/plain',
      buffer: txtFull,
      validate: async (download) => {
        const result = pythonValidate('text', download.path);
        expect(result.text).toBe(DOC_TEXT);
      },
    },
    {
      category: 'Documents',
      from: 'TXT',
      to: 'HTML',
      fileName: 'unicode.txt',
      mimeType: 'text/plain',
      buffer: txtFull,
      validate: async (download) => {
        const result = pythonValidate('html', download.path);
        expect(result.tags).toContain('pre');
        expect(result.blocked).toEqual([]);
        expectContainsAll(String(result.text), DOC_MARKERS);
      },
    },
    {
      category: 'Documents',
      from: 'TXT',
      to: 'PDF',
      fileName: 'unicode-pdf.txt',
      mimeType: 'text/plain',
      buffer: txtPdfSafe,
      validate: async (download) => {
        expectValidPdfStructure(download.path);
        const text = await extractPdfText(download.path);
        expectContainsAll(text, PDF_DOC_MARKERS);
      },
    },
    {
      category: 'Documents',
      from: 'TXT',
      to: 'DOCX',
      fileName: 'unicode.txt',
      mimeType: 'text/plain',
      buffer: txtFull,
      validate: async (download) => {
        const result = pythonValidate('docx', download.path);
        expect(result.missing).toEqual([]);
        expect(result.xmlErrors).toEqual([]);
        expect(result.paragraphs).toEqual(DOC_TEXT.split('\n'));
      },
    },
    {
      category: 'Documents',
      from: 'MD',
      to: 'TXT',
      fileName: 'unicode.md',
      mimeType: 'text/markdown',
      buffer: mdFull,
      validate: async (download) => {
        const result = pythonValidate('text', download.path);
        expectContainsAll(String(result.text), MD_MARKERS);
      },
    },
    {
      category: 'Documents',
      from: 'MD',
      to: 'HTML',
      fileName: 'unicode.md',
      mimeType: 'text/markdown',
      buffer: mdFull,
      validate: async (download) => {
        const result = pythonValidate('html', download.path);
        expect(result.tags).toEqual(
          expect.arrayContaining(['h1', 'h2', 'ul', 'ol', 'li', 'p'])
        );
        expect(result.tags).not.toContain('script');
        expectContainsAll(String(result.text), MD_MARKERS);
      },
    },
    {
      category: 'Documents',
      from: 'MD',
      to: 'PDF',
      fileName: 'unicode-pdf.md',
      mimeType: 'text/markdown',
      buffer: mdPdfSafe,
      validate: async (download) => {
        expectValidPdfStructure(download.path);
        const text = await extractPdfText(download.path);
        expectContainsAll(text, MD_PDF_MARKERS);
      },
    },
    {
      category: 'Documents',
      from: 'MD',
      to: 'DOCX',
      fileName: 'unicode.md',
      mimeType: 'text/markdown',
      buffer: mdFull,
      validate: async (download) => {
        const result = pythonValidate('docx', download.path);
        expect(result.missing).toEqual([]);
        expect(result.xmlErrors).toEqual([]);
        expectContainsAll(
          (result.paragraphs as string[]).join('\n'),
          MD_MARKERS
        );
      },
    },
    {
      category: 'Documents',
      from: 'HTML',
      to: 'TXT',
      fileName: 'unicode.html',
      mimeType: 'text/html',
      buffer: htmlFull,
      validate: async (download) => {
        const result = pythonValidate('text', download.path);
        const text = String(result.text);
        expectContainsAll(text, HTML_MARKERS);
        expect(text).not.toContain('<script');
      },
    },
    {
      category: 'Documents',
      from: 'HTML',
      to: 'MD',
      fileName: 'unicode.html',
      mimeType: 'text/html',
      buffer: htmlFull,
      validate: async (download) => {
        const result = pythonValidate('text', download.path);
        const text = String(result.text);
        expect(text).toContain('# Main Heading 日本語');
        expect(text).toContain('## Subheading');
        expect(text).toContain('- Item one');
        expect(text).toContain('- Item two');
        expect(text).toContain('1. First');
        expect(text).toContain('2. Second');
        expect(text).toContain('> Quoted text — “quotes”.');
        expect(text).not.toContain('<h1>');
      },
    },
    {
      category: 'Documents',
      from: 'DOCX',
      to: 'TXT',
      fileName: 'unicode.docx',
      mimeType:
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: docxFull,
      validate: async (download) => {
        const result = pythonValidate('text', download.path);
        expect(result.text).toBe(DOCX_PARAGRAPHS.join('\n\n'));
      },
    },
    {
      category: 'Documents',
      from: 'DOCX',
      to: 'HTML',
      fileName: 'unicode.docx',
      mimeType:
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: docxFull,
      validate: async (download) => {
        const result = pythonValidate('html', download.path);
        expect(result.tags).not.toContain('pre');
        expect(result.tags.filter((tag) => tag === 'p')).toHaveLength(
          DOCX_PARAGRAPHS.length
        );
        expectContainsAll(String(result.text), DOCX_PARAGRAPHS);
      },
    },
    {
      category: 'Documents',
      from: 'PDF',
      to: 'TXT',
      fileName: 'unicode.pdf',
      mimeType: 'application/pdf',
      buffer: pdfFull,
      validate: async (download) => {
        expect(download.suggestedFilename).toMatch(/\.txt$/i);
        const result = pythonValidate('text', download.path);
        expectContainsAll(String(result.text), PDF_DOC_MARKERS);
      },
    },
  ];
}

function makeSpreadsheetCases(): PairCase[] {
  const csvBuffer = Buffer.from(CSV_TEXT, 'utf-8');
  const tsvBuffer = Buffer.from(TSV_TEXT, 'utf-8');
  const jsonBuffer = Buffer.from(JSON.stringify(JSON_ROWS), 'utf-8');
  const xlsxBuffer = makeXlsxFixture();

  const validateWorkbook = async (
    download: DownloadInfo,
    expectedMultilineNotes = 'line one\nline two'
  ): Promise<void> => {
    const result = pythonValidate('xlsx', download.path);
    const rows = result.rows as string[][];
    expect(result.missing).toEqual([]);
    expect(result.xmlErrors).toEqual([]);
    expect(result.formulaCells).toEqual([]);
    expect(rows).toHaveLength(5);
    expect(rows[0]).toEqual(SHEET_HEADERS);
    expect(rows[1]).toEqual([
      '1',
      'José',
      '42',
      'quoted, value',
      '00123',
      '=1+1',
      '',
    ]);
    expect(rows[2][0]).toBe('2');
    expect(rows[2][1]).toBe('日本語');
    expect(rows[2][2]).toBe('-42.5');
    expect(rows[2][3]).toBe(expectedMultilineNotes);
    expect(rows[2][4]).toBe('0007');
    expect(rows[2][5]).toBe('+SUM(A1:A2)');
    expect(rows[3][0]).toBe('3');
    expect(rows[3][1]).toBe('emoji 😀');
    expect(rows[3][2]).toBe('-0.5');
    expect(rows[3][3]).toBe('say "hi"');
    expect(rows[3][4]).toBe('00001');
    expect(rows[3][5]).toBe('@cmd');
    expect(rows[4][0]).toBe('4');
    expect(rows[4][1]).toBe('Negative exponent');
    expect(rows[4][2]).toBe('-1e3');
    expect(rows[4][4]).toBe('0000');
    expect(rows[4][5]).toBe('-2+3');
  };

  return [
    {
      category: 'Spreadsheets',
      from: 'CSV',
      to: 'XLSX',
      fileName: 'unicode.csv',
      mimeType: 'text/csv',
      buffer: csvBuffer,
      validate: (download) => validateWorkbook(download),
    },
    {
      category: 'Spreadsheets',
      from: 'TSV',
      to: 'XLSX',
      fileName: 'unicode.tsv',
      mimeType: 'text/tab-separated-values',
      buffer: tsvBuffer,
      validate: async (download) => {
        const result = pythonValidate('xlsx', download.path);
        const rows = result.rows as string[][];
        expect(result.missing).toEqual([]);
        expect(result.xmlErrors).toEqual([]);
        expect(result.formulaCells).toEqual([]);
        expect(rows[0]).toEqual(SHEET_HEADERS);
        expect(rows[1][3]).toBe('quoted tab\tvalue');
        expect(rows[2][3]).toBe('line one\nline two');
        expect(rows[3][3]).toBe('say "hi"');
        expect(rows[3][5]).toBe('@cmd');
        expect(rows[4][2]).toBe('-1e3');
      },
    },
    {
      category: 'Spreadsheets',
      from: 'JSON',
      to: 'XLSX',
      fileName: 'unicode.json',
      mimeType: 'application/json',
      buffer: jsonBuffer,
      validate: async (download) => {
        const result = pythonValidate('xlsx', download.path);
        const rows = result.rows as string[][];
        expect(result.missing).toEqual([]);
        expect(result.xmlErrors).toEqual([]);
        expect(result.formulaCells).toEqual([]);
        expect(rows).toHaveLength(5);
        expect(rows[1]).toEqual([
          '1',
          'José',
          '42',
          'quoted, value',
          '00123',
          '=1+1',
          '',
        ]);
        expect(rows[2][1]).toBe('日本語');
        expect(rows[2][2]).toBe('-42.5');
        expect(rows[2][3]).toBe('line one\nline two');
        expect(rows[3][0]).toBe('3');
        expect(rows[3][1]).toBe('emoji 😀');
        expect(rows[3][5]).toBe('@cmd');
        expect(rows[4][2]).toBe('-1e3');
        expect(rows[4][5]).toBe('-2+3');
      },
    },
    {
      category: 'Spreadsheets',
      from: 'XLSX',
      to: 'CSV',
      fileName: 'unicode.xlsx',
      mimeType:
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: xlsxBuffer,
      validate: async (download) => {
        const result = pythonValidate('csv', download.path);
        const rows = result.rows as string[][];
        expect(rows).toHaveLength(5);
        expect(rows[0]).toEqual(SHEET_HEADERS);
        expect(rows[1]).toEqual([
          '1',
          'José',
          '42',
          'quoted, value',
          '00123',
          "'=1+1",
          '',
        ]);
        expect(rows[2]).toEqual([
          '2',
          '日本語',
          '-42.5',
          'line one\nline two',
          '0007',
          "'+SUM(A1:A2)",
          '',
        ]);
        expect(rows[3][0]).toBe('003');
        expect(rows[3][1]).toBe('emoji 😀');
        expect(rows[3][3]).toBe('say "hi"');
        expect(rows[3][4]).toBe('00001');
        expect(rows[3][5]).toBe("'@cmd");
        expect(rows[4]).toEqual([
          '4',
          'Negative exponent',
          '-1000',
          '',
          '0000',
          "'-2+3",
          '',
        ]);
      },
    },
    {
      category: 'Spreadsheets',
      from: 'XLSX',
      to: 'TSV',
      fileName: 'unicode.xlsx',
      mimeType:
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: xlsxBuffer,
      validate: async (download) => {
        const result = pythonValidate('tsv', download.path);
        const rows = result.rows as string[][];
        expect(rows).toHaveLength(5);
        expect(rows[0]).toEqual(SHEET_HEADERS);
        expect(rows[1][3]).toBe('quoted, value');
        expect(rows[1][4]).toBe('00123');
        expect(rows[1][5]).toBe("'=1+1");
        expect(rows[2][3]).toBe('line one\nline two');
        expect(rows[2][5]).toBe("'+SUM(A1:A2)");
        expect(rows[3][3]).toBe('say "hi"');
        expect(rows[4][2]).toBe('-1000');
        expect(rows[4][5]).toBe("'-2+3");
      },
    },
    {
      category: 'Spreadsheets',
      from: 'XLSX',
      to: 'JSON',
      fileName: 'unicode.xlsx',
      mimeType:
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: xlsxBuffer,
      validate: async (download) => {
        const result = pythonValidate('json', download.path);
        const data = result.data as Array<Record<string, unknown>>;
        expect(Array.isArray(data)).toBe(true);
        expect(data).toHaveLength(4);
        expect(Object.keys(data[0])).toEqual(SHEET_HEADERS);
        expect(data[0]).toMatchObject({
          id: 1,
          name: 'José',
          balance: 42,
          notes: 'quoted, value',
          code: '00123',
          formula: '=1+1',
          empty: '',
        });
        expect(data[1]).toMatchObject({
          id: 2,
          name: '日本語',
          balance: -42.5,
          notes: 'line one\nline two',
          code: '0007',
          formula: '+SUM(A1:A2)',
        });
        expect(data[2]).toMatchObject({
          id: '003',
          name: 'emoji 😀',
          balance: -0.5,
          notes: 'say "hi"',
          code: '00001',
          formula: '@cmd',
        });
        expect(data[3]).toMatchObject({
          id: 4,
          name: 'Negative exponent',
          balance: -1000,
          notes: '',
          code: '0000',
          formula: '-2+3',
        });
      },
    },
  ];
}

function validateEpubStructure(
  result: Record<string, unknown>,
  expectedTags: string[] = []
): string[] {
  const mimetype = result.mimetype as {
    name: unknown;
    first: boolean;
    stored: boolean;
    content: string;
  };
  expect(mimetype).toEqual({
    name: 'mimetype',
    first: true,
    stored: true,
    content: 'application/epub+zip',
  });
  expect(result.hasContainer).toBe(true);
  expect(result.rootfile).toBe('OEBPS/content.opf');
  expect(result.xmlErrors).toEqual([]);
  expect(result.spine).toEqual(['ch1']);

  const manifest = result.manifest as Array<{
    id: string;
    href: string;
    mediaType: string;
  }>;
  expect(manifest).toHaveLength(1);
  expect(manifest[0]).toMatchObject({
    id: 'ch1',
    href: 'chapter1.xhtml',
    mediaType: 'application/xhtml+xml',
  });

  const tags = (result.chapterTags as string[][])[0] ?? [];
  if (expectedTags.length > 0) {
    expect(tags).toEqual(expect.arrayContaining(expectedTags));
  }
  return result.chapterTexts as string[];
}

function makeEbookCases(): PairCase[] {
  const epubBuffer = makeEpubFixture();
  const txtBuffer = Buffer.from(EBOOK_TEXT, 'utf-8');
  const mdBuffer = Buffer.from(MD_TEXT, 'utf-8');
  const htmlBuffer = Buffer.from(HTML_TEXT, 'utf-8');

  return [
    {
      category: 'Ebooks',
      from: 'EPUB',
      to: 'TXT',
      fileName: 'chapters.epub',
      mimeType: 'application/epub+zip',
      buffer: epubBuffer,
      validate: async (download) => {
        const result = pythonValidate('text', download.path);
        const text = String(result.text);
        expectContainsAll(text, [
          EPUB_CHAPTERS[0].heading,
          EPUB_CHAPTERS[0].body,
          EPUB_CHAPTERS[1].heading,
          EPUB_CHAPTERS[1].body,
        ]);
        expectTextOrder(
          text,
          EPUB_CHAPTERS[0].heading,
          EPUB_CHAPTERS[1].heading
        );
        expect(text).not.toContain('<h1>');
      },
    },
    {
      category: 'Ebooks',
      from: 'EPUB',
      to: 'HTML',
      fileName: 'chapters.epub',
      mimeType: 'application/epub+zip',
      buffer: epubBuffer,
      validate: async (download) => {
        const result = pythonValidate('html', download.path);
        expect(result.tags).toEqual(expect.arrayContaining(['h1', 'p']));
        expect(result.blocked).toEqual([]);
        const text = String(result.text);
        expectContainsAll(text, [
          EPUB_CHAPTERS[0].heading,
          EPUB_CHAPTERS[0].body,
          EPUB_CHAPTERS[1].heading,
          EPUB_CHAPTERS[1].body,
        ]);
        expectTextOrder(
          text,
          EPUB_CHAPTERS[0].heading,
          EPUB_CHAPTERS[1].heading
        );
      },
    },
    {
      category: 'Ebooks',
      from: 'TXT',
      to: 'EPUB',
      fileName: 'unicode.txt',
      mimeType: 'text/plain',
      buffer: txtBuffer,
      validate: async (download) => {
        expect(download.suggestedFilename).toMatch(/\.epub$/i);
        const result = pythonValidate('epub', download.path);
        const chapters = validateEpubStructure(result, ['pre']);
        expectContainsAll(chapters[0], EBOOK_MARKERS);
      },
    },
    {
      category: 'Ebooks',
      from: 'MD',
      to: 'EPUB',
      fileName: 'unicode.md',
      mimeType: 'text/markdown',
      buffer: mdBuffer,
      validate: async (download) => {
        const result = pythonValidate('epub', download.path);
        const chapters = validateEpubStructure(result, [
          'h1',
          'h2',
          'ul',
          'ol',
          'li',
          'p',
        ]);
        expectContainsAll(chapters[0], MD_MARKERS);
      },
    },
    {
      category: 'Ebooks',
      from: 'HTML',
      to: 'EPUB',
      fileName: 'unicode.html',
      mimeType: 'text/html',
      buffer: htmlBuffer,
      validate: async (download) => {
        const result = pythonValidate('epub', download.path);
        const chapters = validateEpubStructure(result, [
          'h1',
          'h2',
          'ul',
          'ol',
          'blockquote',
          'p',
        ]);
        expectContainsAll(chapters[0], HTML_MARKERS);
      },
    },
  ];
}

const EDGE_CASES: EdgeCase[] = [
  {
    category: 'Ebooks',
    from: 'EPUB',
    to: 'TXT',
    fileName: 'drm.epub',
    mimeType: 'application/epub+zip',
    buffer: makeDrmEpubFixture(),
    expectError: /DRM-protected EPUB detected/i,
  },
  {
    category: 'Ebooks',
    from: 'EPUB',
    to: 'TXT',
    fileName: 'malformed.epub',
    mimeType: 'application/epub+zip',
    buffer: makeMalformedEpubFixture(),
    expectError: /missing META-INF\/container\.xml|Invalid EPUB/i,
  },
  {
    category: 'Documents',
    from: 'TXT',
    to: 'PDF',
    fileName: 'non-winansi.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('日本語 🚀 — full Unicode', 'utf-8'),
    expectError: /PDF export supports WinAnsi characters only/i,
  },
];

for (const pair of makeDocumentCases()) {
  test(`Documents: ${pair.from} -> ${pair.to}`, async ({
    page,
    browserName,
  }) => {
    const result: PairResult = {
      category: pair.category,
      from: pair.from,
      to: pair.to,
      browser: browserName,
      target: 'local',
      status: 'FAIL',
    };
    try {
      await uploadAndSelect(page, pair);
      const download = await saveDownload(page, pair, browserName);
      await pair.validate(download);
      result.status = 'PASS';
    } catch (error) {
      result.status = 'FAIL';
      result.error = error instanceof Error ? error.message : String(error);
      throw error;
    } finally {
      writeResult(
        browserName,
        result,
        `${pair.category}-${pair.from}-${pair.to}`
      );
    }
  });
}

for (const pair of makeSpreadsheetCases()) {
  test(`Spreadsheets: ${pair.from} -> ${pair.to}`, async ({
    page,
    browserName,
  }) => {
    const result: PairResult = {
      category: pair.category,
      from: pair.from,
      to: pair.to,
      browser: browserName,
      target: 'local',
      status: 'FAIL',
    };
    try {
      await uploadAndSelect(page, pair);
      const download = await saveDownload(page, pair, browserName);
      await pair.validate(download);
      result.status = 'PASS';
    } catch (error) {
      result.status = 'FAIL';
      result.error = error instanceof Error ? error.message : String(error);
      throw error;
    } finally {
      writeResult(
        browserName,
        result,
        `${pair.category}-${pair.from}-${pair.to}`
      );
    }
  });
}

for (const pair of makeEbookCases()) {
  test(`Ebooks: ${pair.from} -> ${pair.to}`, async ({ page, browserName }) => {
    const result: PairResult = {
      category: pair.category,
      from: pair.from,
      to: pair.to,
      browser: browserName,
      target: 'local',
      status: 'FAIL',
    };
    try {
      await uploadAndSelect(page, pair);
      const download = await saveDownload(page, pair, browserName);
      await pair.validate(download);
      result.status = 'PASS';
    } catch (error) {
      result.status = 'FAIL';
      result.error = error instanceof Error ? error.message : String(error);
      throw error;
    } finally {
      writeResult(
        browserName,
        result,
        `${pair.category}-${pair.from}-${pair.to}`
      );
    }
  });
}

EDGE_CASES.forEach((edge, index) => {
  test(`Error handling: ${edge.from} -> ${edge.to} (${edge.fileName})`, async ({
    page,
    browserName,
  }) => {
    const result: PairResult = {
      category: edge.category,
      from: edge.from,
      to: edge.to,
      browser: browserName,
      target: 'local',
      status: 'FAIL',
      edge: edge.fileName,
    };
    try {
      await uploadAndSelect(page, edge);
      const errorText = page.locator('#queue .file small');
      await expect(errorText).toContainText(edge.expectError, {
        timeout: 30_000,
      });
      await expect(page.locator('#queue a.download-btn[download]')).toHaveCount(
        0
      );
      if (edge.validate) {
        const download = await saveDownload(page, edge, browserName);
        await edge.validate(download);
      }
      result.status = 'PASS';
    } catch (error) {
      result.status = 'FAIL';
      result.error = error instanceof Error ? error.message : String(error);
      throw error;
    } finally {
      writeResult(
        browserName,
        result,
        `edge-${index}-${edge.category}-${edge.from}-${edge.to}`
      );
    }
  });
});
