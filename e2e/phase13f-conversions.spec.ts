import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  CANONICAL_DATA,
  CSV_RICH,
  FLAT_ROWS,
  IMAGE_FIXTURES,
  JSON_RICH,
  MALFORMED_TAR,
  MALFORMED_ZIP,
  PLAIN_GZIP_TEXT,
  TAR_ENTRIES,
  TAR_GZ_NESTED,
  TAR_NESTED,
  TOML_RICH,
  TSV_RICH,
  TRAVERSAL_ZIP,
  WOFF_CFF,
  WOFF_TRUE_TYPE,
  XML_EXPECTED,
  XML_RICH,
  YAML_RICH,
  flattenCanonical,
  makeEntryLimitZip,
  makeOversizedZip,
  stringifyLeaves,
  OTF_FIXTURE,
} from './phase13f-fixtures';

type Category = 'Images' | 'Data' | 'Archives' | 'Fonts';
type Status = 'PASS' | 'FAIL' | 'UNSUPPORTED';

interface DownloadInfo {
  path: string;
  suggestedFilename: string;
}

interface Outcome {
  ok: boolean;
  error?: string;
}

interface PairResult {
  category: Category;
  from: string;
  to: string;
  browser: string;
  target: 'local';
  status: Status;
  error?: string;
  edge?: string;
}

interface SourceFixture {
  name: string;
  mime: string;
  buffer: Buffer;
}

interface PairCase {
  category: Category;
  from: string;
  to: string;
  fixture: SourceFixture;
  validate: (
    download: DownloadInfo,
    page: import('@playwright/test').Page
  ) => Promise<void>;
}

interface EdgeCase {
  category: Category;
  from: string;
  to: string;
  fixture: SourceFixture;
  expectError: RegExp;
}

const LOCAL_URL = process.env.PRISMEX_PHASE13F_URL ?? 'http://127.0.0.1:4174';
const VALIDATOR = path.join(process.cwd(), 'scripts', 'phase13f_validate.py');
const RESULT_ROOT = path.join(process.cwd(), 'test-results', 'phase-13f');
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
  fs.writeFileSync(
    path.join(dir, `${safeSlug(caseId)}.json`),
    `${JSON.stringify(result, null, 2)}\n`
  );
}

function pythonValidate(
  kind: string,
  filePath: string
): Record<string, unknown> {
  const output = execFileSync('python', [VALIDATOR, kind, filePath], {
    encoding: 'utf-8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return JSON.parse(output) as Record<string, unknown>;
}

async function uploadAndSelect(
  page: import('@playwright/test').Page,
  pair: { category: Category; fixture: SourceFixture; to: string }
): Promise<void> {
  await page.goto(LOCAL_URL, { waitUntil: 'load' });
  await page.getByRole('button', { name: pair.category, exact: true }).click();
  await page.setInputFiles('#file-input', {
    name: pair.fixture.name,
    mimeType: pair.fixture.mime,
    buffer: pair.fixture.buffer,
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

async function waitForOutcome(
  page: import('@playwright/test').Page,
  timeout = 60_000
): Promise<Outcome> {
  const link = page.locator('#queue a.download-btn[download]');
  const status = page.locator('#queue .file small');
  await expect
    .poll(
      async () => {
        if ((await link.count()) > 0) return 'done';
        const text = (await status.textContent()) ?? '';
        return text.includes('Converted') || !text.includes('Processing')
          ? 'settled'
          : 'running';
      },
      { timeout }
    )
    .not.toBe('running');

  if ((await link.count()) > 0) return { ok: true };
  const text = ((await status.textContent()) ?? '').trim();
  return { ok: false, error: text };
}

async function saveDownload(
  page: import('@playwright/test').Page,
  pair: { category: Category; from: string; to: string },
  browserName: string
): Promise<DownloadInfo> {
  const link = page.locator('#queue a.download-btn[download]');
  await expect(link).toBeVisible({ timeout: 30_000 });

  // Read the produced blob directly instead of relying on the browser's
  // download event. Firefox downloads `.webp` blobs and then opens the saved
  // file in a popup, so no page `download` event is emitted even though the
  // conversion succeeded. Reading the blob still validates the exact bytes
  // the app offers, and the `download` attribute gives the offered filename.
  const suggestedFilename =
    (await link.getAttribute('download')) ||
    `${pair.from.toLowerCase()}.${pair.to.toLowerCase()}`;
  const base64 = await link.evaluate(async (element) => {
    const href = element.getAttribute('href');
    if (!href) throw new Error('Download link has no href.');
    const response = await fetch(href);
    const bytes = new Uint8Array(await response.arrayBuffer());
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  });
  const buffer = Buffer.from(base64, 'base64');
  expect(buffer.length).toBeGreaterThan(0);

  fs.mkdirSync(DOWNLOAD_ROOT, { recursive: true });
  const extension =
    path.extname(suggestedFilename) || `.${pair.to.toLowerCase()}`;
  const filePath = path.join(
    DOWNLOAD_ROOT,
    `${safeSlug(browserName)}-${safeSlug(pair.category)}-${safeSlug(
      pair.from
    )}-${safeSlug(pair.to)}-${Date.now()}${extension}`
  );
  fs.writeFileSync(filePath, buffer);
  expect(fs.statSync(filePath).size).toBeGreaterThan(0);
  return { path: filePath, suggestedFilename };
}

async function sampleImageInBrowser(
  page: import('@playwright/test').Page,
  filePath: string,
  mime: string
): Promise<{
  width: number;
  height: number;
  samples: Record<string, number[]>;
}> {
  const base64 = fs.readFileSync(filePath).toString('base64');
  return page.evaluate(
    async ({ base64, mime }) => {
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1)
        bytes[i] = binary.charCodeAt(i);
      const bitmap = await createImageBitmap(new Blob([bytes], { type: mime }));
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('No 2D context');
      ctx.drawImage(bitmap, 0, 0);
      const points = {
        tl: [
          Math.max(0, Math.floor(bitmap.width / 4)),
          Math.max(0, Math.floor(bitmap.height / 4)),
        ],
        tr: [
          Math.max(0, Math.floor((3 * bitmap.width) / 4)),
          Math.max(0, Math.floor(bitmap.height / 4)),
        ],
        bl: [
          Math.max(0, Math.floor(bitmap.width / 4)),
          Math.max(0, Math.floor((3 * bitmap.height) / 4)),
        ],
        br: [
          Math.max(0, Math.floor((3 * bitmap.width) / 4)),
          Math.max(0, Math.floor((3 * bitmap.height) / 4)),
        ],
      } as const;
      const samples: Record<string, number[]> = {};
      for (const [key, point] of Object.entries(points)) {
        const data = ctx.getImageData(point[0], point[1], 1, 1).data;
        samples[key] = [data[0], data[1], data[2], data[3]];
      }
      const result = { width: bitmap.width, height: bitmap.height, samples };
      bitmap.close();
      return result;
    },
    { base64, mime }
  );
}

function expectPixelClose(
  actual: number[],
  expected: number[],
  tolerance: number,
  label: string
): void {
  const delta = Math.max(
    ...actual
      .slice(0, 3)
      .map((value, index) => Math.abs(value - expected[index])),
    Math.abs(actual[3] - expected[3])
  );
  expect(
    delta,
    `${label}: expected ${expected.join(',')} but got ${actual.join(',')}`
  ).toBeLessThanOrEqual(tolerance);
}

const IMAGE_PAIRS: Array<[keyof typeof IMAGE_FIXTURES, string]> = [
  ['JPG', 'PNG'],
  ['JPG', 'WEBP'],
  ['JPG', 'BMP'],
  ['JPG', 'ICO'],
  ['WEBP', 'PNG'],
  ['WEBP', 'JPG'],
  ['WEBP', 'BMP'],
  ['WEBP', 'ICO'],
  ['AVIF', 'PNG'],
  ['AVIF', 'JPG'],
  ['AVIF', 'WEBP'],
  ['AVIF', 'BMP'],
  ['AVIF', 'ICO'],
  ['BMP', 'JPG'],
  ['BMP', 'WEBP'],
  ['BMP', 'ICO'],
  ['ICO', 'PNG'],
  ['ICO', 'JPG'],
  ['ICO', 'WEBP'],
  ['ICO', 'BMP'],
  ['GIF', 'PNG'],
  ['GIF', 'JPG'],
  ['GIF', 'WEBP'],
  ['GIF', 'BMP'],
  ['GIF', 'ICO'],
  ['SVG', 'JPG'],
  ['SVG', 'WEBP'],
  ['SVG', 'BMP'],
  ['SVG', 'ICO'],
];

const SOURCE_TRANSPARENT = new Set(['WEBP', 'ICO']);

function expectedImageSamples(source: string, target: string): number[][] {
  const opaque = [
    [255, 0, 0, 255],
    [0, 255, 0, 255],
    [0, 0, 255, 255],
    [255, 255, 0, 255],
  ];
  if (source === 'AVIF') {
    return Array.from({ length: 4 }, () => [255, 255, 255, 255]);
  }
  if (!SOURCE_TRANSPARENT.has(source)) {
    return opaque;
  }
  const corner = target === 'JPG' ? [255, 255, 255, 255] : [0, 0, 0, 0];
  return [...opaque.slice(0, 3), corner];
}

function imageTolerance(source: string, target: string): number {
  if (source === 'JPG' || target === 'JPG' || target === 'WEBP') return 80;
  if (source === 'WEBP') return 50;
  if (source === 'AVIF') return 12;
  return 12;
}

async function validateImagePair(
  page: import('@playwright/test').Page,
  download: DownloadInfo,
  source: string,
  target: string
): Promise<void> {
  const fixture = IMAGE_FIXTURES[source as keyof typeof IMAGE_FIXTURES];
  const expectedWidth = fixture.width;
  const expectedHeight = fixture.height;
  const expected = expectedImageSamples(source, target);
  const tolerance = imageTolerance(source, target);

  if (target === 'PNG' || target === 'BMP' || target === 'ICO') {
    const kind = target === 'PNG' ? 'png' : target === 'BMP' ? 'bmp' : 'ico';
    const result = pythonValidate(kind, download.path);
    if (target === 'ICO') {
      expect(result.count).toBe(1);
      expect(result.payload).toBe('png');
      const inner = result.inner as Record<string, unknown>;
      expect(inner.width).toBe(expectedWidth);
      expect(inner.height).toBe(expectedHeight);
      const samples = inner.samples as Record<string, number[]>;
      for (const [index, key] of ['tl', 'tr', 'bl', 'br'].entries()) {
        expectPixelClose(
          samples[key],
          expected[index],
          tolerance,
          `${target} ${key}`
        );
      }
      return;
    }
    expect(result.width).toBe(expectedWidth);
    expect(result.height).toBe(expectedHeight);
    const samples = result.samples as Record<string, number[]>;
    for (const [index, key] of ['tl', 'tr', 'bl', 'br'].entries()) {
      expectPixelClose(
        samples[key],
        expected[index],
        tolerance,
        `${target} ${key}`
      );
    }
    return;
  }

  if (target === 'JPG') {
    const result = pythonValidate('jpeg', download.path);
    expect(result.width).toBe(expectedWidth);
    expect(result.height).toBe(expectedHeight);
  } else {
    const result = pythonValidate('webp', download.path);
    expect(result.width).toBe(expectedWidth);
    expect(result.height).toBe(expectedHeight);
    if (SOURCE_TRANSPARENT.has(source)) {
      expect(result.hasAlpha).toBe(true);
    }
  }

  const mime = target === 'JPG' ? 'image/jpeg' : 'image/webp';
  const sampled = await sampleImageInBrowser(page, download.path, mime);
  expect(sampled.width).toBe(expectedWidth);
  expect(sampled.height).toBe(expectedHeight);
  for (const [index, key] of ['tl', 'tr', 'bl', 'br'].entries()) {
    expectPixelClose(
      sampled.samples[key],
      expected[index],
      tolerance,
      `${target} ${key}`
    );
  }
}

function makeImageCases(): PairCase[] {
  return IMAGE_PAIRS.map(([from, to]) => ({
    category: 'Images' as const,
    from,
    to,
    fixture: {
      name: IMAGE_FIXTURES[from].name,
      mime: IMAGE_FIXTURES[from].mime,
      buffer: IMAGE_FIXTURES[from].buffer,
    },
    validate: (download, page) => validateImagePair(page, download, from, to),
  }));
}

// ---------------------------------------------------------------------------
// Structured data
// ---------------------------------------------------------------------------

const DATA_PAIRS: Array<[string, string]> = [
  ['JSON', 'TSV'],
  ['CSV', 'TSV'],
  ['CSV', 'XML'],
  ['CSV', 'YAML'],
  ['CSV', 'TOML'],
  ['TSV', 'JSON'],
  ['TSV', 'CSV'],
  ['TSV', 'XML'],
  ['TSV', 'YAML'],
  ['TSV', 'TOML'],
  ['XML', 'JSON'],
  ['XML', 'CSV'],
  ['XML', 'TSV'],
  ['XML', 'YAML'],
  ['XML', 'TOML'],
  ['YAML', 'JSON'],
  ['YAML', 'CSV'],
  ['YAML', 'TSV'],
  ['YAML', 'XML'],
  ['YAML', 'TOML'],
  ['TOML', 'JSON'],
  ['TOML', 'CSV'],
  ['TOML', 'TSV'],
  ['TOML', 'XML'],
  ['TOML', 'YAML'],
];

const DATA_SOURCES: Record<string, SourceFixture> = {
  JSON: { name: 'record.json', mime: 'application/json', buffer: JSON_RICH },
  CSV: { name: 'record.csv', mime: 'text/csv', buffer: CSV_RICH },
  TSV: {
    name: 'record.tsv',
    mime: 'text/tab-separated-values',
    buffer: TSV_RICH,
  },
  XML: { name: 'record.xml', mime: 'application/xml', buffer: XML_RICH },
  YAML: { name: 'record.yaml', mime: 'application/yaml', buffer: YAML_RICH },
  TOML: { name: 'record.toml', mime: 'application/toml', buffer: TOML_RICH },
};

function expectedBase(source: string): Array<Record<string, unknown>> {
  if (source === 'JSON') {
    return JSON.parse(JSON_RICH.toString('utf-8')) as Array<
      Record<string, unknown>
    >;
  }
  if (source === 'CSV' || source === 'TSV') {
    return FLAT_ROWS as unknown as Array<Record<string, unknown>>;
  }
  if (source === 'XML') {
    return XML_EXPECTED;
  }
  return CANONICAL_DATA as unknown as Array<Record<string, unknown>>;
}

function sanitizeDelimitedCell(value: string): string {
  if (/^-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value)) {
    return value;
  }
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function expectedDelimitedRows(source: string): string[][] {
  const base = expectedBase(source);
  const flat = base.map((row) => flattenCanonical(row));
  const headers = Array.from(new Set(flat.flatMap((row) => Object.keys(row))));
  return [
    headers,
    ...flat.map((row) =>
      headers.map((header) => sanitizeDelimitedCell(row[header] ?? ''))
    ),
  ];
}

function expectedForTarget(source: string, target: string): unknown {
  const base = expectedBase(source);
  if (target === 'XML') {
    return base.map((row) => stringifyLeaves(row));
  }
  return base;
}

async function validateDataPair(
  download: DownloadInfo,
  source: string,
  target: string
): Promise<void> {
  if (target === 'CSV' || target === 'TSV') {
    const result = pythonValidate(
      target === 'CSV' ? 'csv' : 'tsv',
      download.path
    );
    expect(result.rows).toEqual(expectedDelimitedRows(source));
    return;
  }
  const kind =
    target === 'JSON'
      ? 'json'
      : target === 'YAML'
        ? 'yaml'
        : target === 'TOML'
          ? 'toml'
          : 'xml';
  const result = pythonValidate(kind, download.path);
  if (target === 'XML') {
    expect(result.rows).toEqual(expectedForTarget(source, target));
    return;
  }
  expect(result.data).toEqual(expectedForTarget(source, target));
}

function makeDataCases(): PairCase[] {
  return DATA_PAIRS.map(([from, to]) => ({
    category: 'Data' as const,
    from,
    to,
    fixture: DATA_SOURCES[from],
    validate: (download) => validateDataPair(download, from, to),
  }));
}

// ---------------------------------------------------------------------------
// Archives
// ---------------------------------------------------------------------------

function tarEntrySummary(
  entries: unknown
): Array<{ name: string; size: number; sha256: string }> {
  return (entries as Array<{ name: string; size: number; sha256: string }>).map(
    ({ name, size, sha256 }) => ({ name, size, sha256 })
  );
}

function expectedTarSummary(): Array<{
  name: string;
  size: number;
  sha256: string;
}> {
  return TAR_ENTRIES.map((entry) => ({
    name: entry.name,
    size: entry.data.length,
    sha256: createHash('sha256').update(entry.data).digest('hex'),
  }));
}

const ARCHIVE_CASES: PairCase[] = [
  {
    category: 'Archives',
    from: 'GZIP',
    to: 'ZIP',
    fixture: {
      name: 'notes.txt.gz',
      mime: 'application/gzip',
      buffer: PLAIN_GZIP_TEXT,
    },
    validate: (download) => {
      expect(download.suggestedFilename).toMatch(/\.zip$/i);
      const result = pythonValidate('zip', download.path);
      const entries = result.entries as Array<Record<string, unknown>>;
      expect(entries).toHaveLength(1);
      expect(entries[0].name).toBe('notes.txt');
      expect(entries[0].text).toBe('plain gzip payload — café 日本語\n');
      expect(entries[0].unsafe).toBe(false);
    },
  },
  {
    category: 'Archives',
    from: 'GZIP',
    to: 'TAR',
    fixture: {
      name: 'bundle.tar.gz',
      mime: 'application/gzip',
      buffer: TAR_GZ_NESTED,
    },
    validate: (download) => {
      expect(download.suggestedFilename).toMatch(/\.tar$/i);
      const result = pythonValidate('tar', download.path);
      expect(tarEntrySummary(result.entries)).toEqual(expectedTarSummary());
    },
  },
  {
    category: 'Archives',
    from: 'TAR',
    to: 'GZIP',
    fixture: {
      name: 'bundle.tar',
      mime: 'application/x-tar',
      buffer: TAR_NESTED,
    },
    validate: (download) => {
      expect(download.suggestedFilename).toMatch(/\.tar\.gz$/i);
      const result = pythonValidate('gzip', download.path);
      expect(result.isTar).toBe(true);
      expect(result.decompressedSize).toBe(TAR_NESTED.length);
      expect(tarEntrySummary(result.entries)).toEqual(expectedTarSummary());
    },
  },
];

// ---------------------------------------------------------------------------
// Fonts
// ---------------------------------------------------------------------------

async function expectFontLoads(
  page: import('@playwright/test').Page,
  filePath: string,
  format: string,
  family: string
): Promise<void> {
  const base64 = fs.readFileSync(filePath).toString('base64');
  const loaded = await page.evaluate(
    async ({ base64, format, family }) => {
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1)
        bytes[i] = binary.charCodeAt(i);
      const face = new FontFace(family, bytes.buffer, { format });
      await face.load();
      document.fonts.add(face);
      return { status: face.status, family: face.family };
    },
    { base64, format, family }
  );
  expect(loaded.status).toBe('loaded');
  expect(loaded.family).toContain(family);
}

const FONT_CASES: PairCase[] = [
  {
    category: 'Fonts',
    from: 'OTF',
    to: 'WOFF',
    fixture: {
      name: 'SourceCodePro-Regular.otf',
      mime: 'font/otf',
      buffer: OTF_FIXTURE,
    },
    validate: async (download, page) => {
      expect(download.suggestedFilename).toMatch(/\.woff$/i);
      const result = pythonValidate('woff', download.path);
      expect(result.flavor).toBe('4f54544f');
      expect(result.outline).toBe('cff');
      expect(result.checksumErrors).toEqual([]);
      const tags = (result.tables as Array<{ tag: string }>).map(
        (table) => table.tag
      );
      expect(tags).toEqual(
        expect.arrayContaining(['CFF ', 'head', 'cmap', 'maxp'])
      );
      await expectFontLoads(page, download.path, 'woff', 'PrismexOtfWoff');
    },
  },
  {
    category: 'Fonts',
    from: 'WOFF',
    to: 'TTF',
    fixture: {
      name: 'liberation.woff',
      mime: 'font/woff',
      buffer: WOFF_TRUE_TYPE,
    },
    validate: async (download, page) => {
      expect(download.suggestedFilename).toMatch(/\.ttf$/i);
      const result = pythonValidate('sfnt', download.path);
      expect(result.flavor).toBe('00010000');
      expect(result.outline).toBe('truetype');
      expect(result.checksumErrors).toEqual([]);
      expect(result.wholeChecksumOk).toBe(true);
      const tags = (result.tables as Array<{ tag: string }>).map(
        (table) => table.tag
      );
      expect(tags).toEqual(
        expect.arrayContaining(['glyf', 'head', 'cmap', 'maxp'])
      );
      await expectFontLoads(page, download.path, 'truetype', 'PrismexWoffTtf');
    },
  },
  {
    category: 'Fonts',
    from: 'WOFF',
    to: 'OTF',
    fixture: {
      name: 'source-code-pro.woff',
      mime: 'font/woff',
      buffer: WOFF_CFF,
    },
    validate: async (download, page) => {
      expect(download.suggestedFilename).toMatch(/\.otf$/i);
      const result = pythonValidate('sfnt', download.path);
      expect(result.flavor).toBe('4f54544f');
      expect(result.outline).toBe('cff');
      expect(result.checksumErrors).toEqual([]);
      expect(result.wholeChecksumOk).toBe(true);
      const tags = (result.tables as Array<{ tag: string }>).map(
        (table) => table.tag
      );
      expect(tags).toEqual(
        expect.arrayContaining(['CFF ', 'head', 'cmap', 'maxp'])
      );
      await expectFontLoads(page, download.path, 'opentype', 'PrismexWoffOtf');
    },
  },
];

// ---------------------------------------------------------------------------
// Edge cases
// ---------------------------------------------------------------------------

const EDGE_CASES: EdgeCase[] = [
  {
    category: 'Data',
    from: 'JSON',
    to: 'TOML',
    fixture: {
      name: 'null-value.json',
      mime: 'application/json',
      buffer: Buffer.from('[{"id":1,"empty":null}]', 'utf-8'),
    },
    expectError: /TOML cannot represent null/i,
  },
  {
    category: 'Data',
    from: 'JSON',
    to: 'TOML',
    fixture: {
      name: 'array-of-objects.json',
      mime: 'application/json',
      buffer: Buffer.from('[{"id":1,"nested":[{"a":1}]}]', 'utf-8'),
    },
    expectError: /array of objects/i,
  },
  {
    category: 'Data',
    from: 'YAML',
    to: 'JSON',
    fixture: {
      name: 'block-scalar.yaml',
      mime: 'application/yaml',
      buffer: Buffer.from('message: |\n  line one\n  line two\n', 'utf-8'),
    },
    expectError: /block scalars are not supported/i,
  },
  {
    category: 'Data',
    from: 'XML',
    to: 'JSON',
    fixture: {
      name: 'attributes.xml',
      mime: 'application/xml',
      buffer: Buffer.from('<root><item id="1"><a>x</a></item></root>', 'utf-8'),
    },
    expectError: /XML attributes are not supported/i,
  },
  {
    category: 'Data',
    from: 'CSV',
    to: 'XML',
    fixture: {
      name: 'bad-header.csv',
      mime: 'text/csv',
      buffer: Buffer.from('bad name,value\nx,y\n', 'utf-8'),
    },
    expectError: /cannot be represented as an XML element name/i,
  },
  {
    category: 'Archives',
    from: 'ZIP',
    to: 'TAR',
    fixture: {
      name: 'traversal.zip',
      mime: 'application/zip',
      buffer: TRAVERSAL_ZIP,
    },
    expectError: /Unsafe archive path rejected/i,
  },
  {
    category: 'Archives',
    from: 'TAR',
    to: 'ZIP',
    fixture: {
      name: 'broken.tar',
      mime: 'application/x-tar',
      buffer: MALFORMED_TAR,
    },
    expectError: /Invalid TAR|Malformed or unsupported TAR/i,
  },
  {
    category: 'Archives',
    from: 'ZIP',
    to: 'TAR',
    fixture: {
      name: 'broken.zip',
      mime: 'application/zip',
      buffer: MALFORMED_ZIP,
    },
    expectError: /Malformed or unsupported ZIP/i,
  },
  {
    category: 'Archives',
    from: 'ZIP',
    to: 'TAR',
    fixture: {
      name: 'too-many.zip',
      mime: 'application/zip',
      buffer: makeEntryLimitZip(),
    },
    expectError: /entries limit/i,
  },
  {
    category: 'Archives',
    from: 'ZIP',
    to: 'TAR',
    fixture: {
      name: 'too-big.zip',
      mime: 'application/zip',
      buffer: makeOversizedZip(),
    },
    expectError: /50 MB decompressed limit/i,
  },
  {
    category: 'Fonts',
    from: 'WOFF',
    to: 'OTF',
    fixture: {
      name: 'liberation.woff',
      mime: 'font/woff',
      buffer: WOFF_TRUE_TYPE,
    },
    expectError: /Font contains TrueType outlines.*OTF output implies CFF/i,
  },
  {
    category: 'Fonts',
    from: 'WOFF',
    to: 'TTF',
    fixture: {
      name: 'source-code-pro.woff',
      mime: 'font/woff',
      buffer: WOFF_CFF,
    },
    expectError: /Font contains CFF outlines.*TTF output implies TrueType/i,
  },
];

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

const ALL_CASES: PairCase[] = [
  ...makeImageCases(),
  ...makeDataCases(),
  ...ARCHIVE_CASES,
  ...FONT_CASES,
];

for (const pair of ALL_CASES) {
  test(`${pair.category}: ${pair.from} -> ${pair.to}`, async ({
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
      const outcome = await waitForOutcome(page);
      if (!outcome.ok) {
        const unsupportedWebKitAvif =
          browserName === 'webkit' &&
          pair.category === 'Images' &&
          pair.from === 'AVIF' &&
          /decode|InvalidStateError|EncodingError|Unable to decode/i.test(
            outcome.error ?? ''
          );
        if (unsupportedWebKitAvif) {
          result.status = 'UNSUPPORTED';
          result.error =
            'Playwright WebKit cannot decode AVIF input; Chromium and Firefox can.';
          return;
        }
        throw new Error(`Conversion failed: ${outcome.error}`);
      }
      const download = await saveDownload(page, pair, browserName);
      await pair.validate(download, page);
      result.status = 'PASS';
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (
        pair.category === 'Images' &&
        pair.from === 'AVIF' &&
        /cannot decode AVIF|AVIF input is unavailable|decode AVIF/i.test(
          message
        )
      ) {
        result.status = 'UNSUPPORTED';
        result.error =
          'This browser cannot decode AVIF input; Chromium and Firefox can.';
        return;
      }
      result.status = 'FAIL';
      result.error = message;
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
  test(`Error handling: ${edge.category} ${edge.from} -> ${edge.to} (${edge.fixture.name})`, async ({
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
      edge: edge.fixture.name,
    };
    try {
      await uploadAndSelect(page, edge);
      const outcome = await waitForOutcome(page);
      if (outcome.ok) {
        throw new Error(
          'Conversion unexpectedly succeeded and offered a download.'
        );
      }
      expect(outcome.error ?? '').toMatch(edge.expectError);
      await expect(page.locator('#queue a.download-btn[download]')).toHaveCount(
        0
      );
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
