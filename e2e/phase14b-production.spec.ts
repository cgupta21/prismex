import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { IMAGE_FIXTURES, TAR_NESTED } from './phase13f-fixtures';

const LIVE = process.env.PRISMEX_PHASE14B_URL ?? 'https://prismex.pages.dev';
const LIVE_HOST = new URL(LIVE).host;
const VALIDATOR = path.join(process.cwd(), 'scripts', 'phase13f_validate.py');
const VALIDATOR_MEDIA = path.join(
  process.cwd(),
  'scripts',
  'phase13g_validate.py'
);
const RESULT_ROOT = path.join(
  process.cwd(),
  'test-results',
  'phase-14b-priority'
);

type Category = 'Images' | 'Audio' | 'Archives';

function makeWav(seconds: number, sampleRate = 44100): Buffer {
  const frames = Math.round(seconds * sampleRate);
  const buffer = Buffer.alloc(44 + frames * 2);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + frames * 2, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(frames * 2, 40);
  for (let i = 0; i < frames; i += 1) {
    const sample = Math.round(
      Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 16000
    );
    buffer.writeInt16LE(sample, 44 + i * 2);
  }
  return buffer;
}

function validate(kind: string, filePath: string): Record<string, unknown> {
  const output = execFileSync('python', [VALIDATOR, kind, filePath], {
    encoding: 'utf-8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return JSON.parse(output) as Record<string, unknown>;
}

function validateMedia(filePath: string): Record<string, unknown> {
  const output = execFileSync('python', [VALIDATOR_MEDIA, filePath], {
    encoding: 'utf-8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return JSON.parse(output) as Record<string, unknown>;
}

async function convert(
  page: import('@playwright/test').Page,
  category: Category,
  file: { name: string; mime: string; buffer: Buffer },
  to: string
): Promise<{ filePath: string; suggestedFilename: string }> {
  await page.goto(LIVE, { waitUntil: 'load' });
  await page.getByRole('button', { name: category, exact: true }).click();
  await page.setInputFiles('#file-input', {
    name: file.name,
    mimeType: file.mime,
    buffer: file.buffer,
  });
  await expect(page.locator('#queue .file')).toHaveCount(1, {
    timeout: 10_000,
  });

  const select = page.locator('#queue .file select');
  await expect(select.locator(`option[value="${to}"]`)).toHaveCount(1, {
    timeout: 10_000,
  });
  await select.selectOption(to);
  await page.locator('#convert').click();

  const link = page.locator('#queue a.download-btn[download]');
  await expect(link).toBeVisible({ timeout: 60_000 });
  const suggestedFilename =
    (await link.getAttribute('download')) ?? `output.${to.toLowerCase()}`;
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

  const slam = path.join(RESULT_ROOT, 'downloads');
  fs.mkdirSync(slam, { recursive: true });
  const filePath = path.join(
    slam,
    `${suggestedFilename.replace(/[^a-z0-9._-]+/gi, '-')}-${Date.now()}`
  );
  fs.writeFileSync(filePath, buffer);
  return { filePath, suggestedFilename };
}

function record(
  browserName: string,
  entry: Record<string, unknown>,
  caseId: string
): void {
  const dir = path.join(RESULT_ROOT, browserName);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, `${caseId.replace(/[^a-z0-9._-]+/gi, '-')}.json`),
    `${JSON.stringify(entry, null, 2)}\n`
  );
}

test('live surface has an empty queue, no external transfers, and a Gravipress link', async ({
  page,
}) => {
  const external: string[] = [];
  const consoleErrors: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (
      (url.protocol === 'https:' || url.protocol === 'http:') &&
      url.host !== LIVE_HOST
    ) {
      external.push(url.href);
    }
  });
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });

  await page.goto(LIVE, { waitUntil: 'load' });
  await expect(page.locator('#count')).toHaveText('0 FILES IN QUEUE');
  await expect(page.locator('#convert')).toBeDisabled();

  await page.getByRole('button', { name: /More Tools/i }).click();
  const gravipress = page.getByRole('link', { name: /Gravipress/i });
  await expect(gravipress).toHaveAttribute(
    'href',
    'https://gravipress.pages.dev/'
  );
  await expect(
    page.getByText('Prismex', { exact: false }).last()
  ).toBeVisible();

  expect(
    external,
    `unexpected external requests: ${external.join(', ')}`
  ).toEqual([]);
  const cspErrors = consoleErrors.filter((message) =>
    /content security policy|refused to/i.test(message)
  );
  expect(cspErrors, cspErrors.join('\n')).toEqual([]);
});

test('priority Images: SVG -> PNG', async ({ page, browserName }) => {
  const entry: Record<string, unknown> = {
    category: 'Images',
    from: 'SVG',
    to: 'PNG',
    browser: browserName,
    target: 'production',
    status: 'FAIL',
  };
  try {
    const download = await convert(
      page,
      'Images',
      {
        name: IMAGE_FIXTURES.SVG.name,
        mime: IMAGE_FIXTURES.SVG.mime,
        buffer: IMAGE_FIXTURES.SVG.buffer,
      },
      'PNG'
    );
    const info = validate('png', download.filePath);
    expect(info.kind).toBe('png');
    expect(info.width).toBe(8);
    expect(info.height).toBe(8);
    entry.validation = info;
    entry.status = 'PASS';
  } catch (error) {
    entry.error = error instanceof Error ? error.message : String(error);
    throw error;
  } finally {
    record(browserName, entry, 'Images-SVG-PNG');
  }
});

for (const to of ['MP3', 'OGG'] as const) {
  test(`priority Audio: WAV -> ${to}`, async ({ page, browserName }) => {
    const entry: Record<string, unknown> = {
      category: 'Audio',
      from: 'WAV',
      to,
      browser: browserName,
      target: 'production',
      status: 'FAIL',
    };
    try {
      const download = await convert(
        page,
        'Audio',
        { name: 'tone.wav', mime: 'audio/wav', buffer: makeWav(2) },
        to
      );
      expect(download.suggestedFilename.toLowerCase()).toMatch(
        new RegExp(`\\.${to.toLowerCase()}$`)
      );
      const info = validateMedia(download.filePath);
      expect(info.kind).toBe(to.toLowerCase());
      expect(info.videoTracks).toBe(0);
      expect(info.audioTracks).toBe(1);
      const duration = info.durationSec as number | null;
      expect(duration, 'missing duration').not.toBeNull();
      expect(duration as number).toBeGreaterThan(1.75);
      expect(duration as number).toBeLessThan(2.5);
      const tracks = (info.tracks as Array<Record<string, unknown>>) ?? [];
      const track = tracks.find((item) => item.kind === 'audio');
      expect(track, 'missing audio track').toBeDefined();
      expect(Number(track?.channels)).toBeGreaterThanOrEqual(1);
      expect(Number(track?.sampleRate)).toBeGreaterThan(0);
      entry.validation = info;
      entry.status = 'PASS';
    } catch (error) {
      entry.error = error instanceof Error ? error.message : String(error);
      throw error;
    } finally {
      record(browserName, entry, `Audio-WAV-${to}`);
    }
  });
}

test('priority Archives: TAR -> ZIP', async ({ page, browserName }) => {
  const entry: Record<string, unknown> = {
    category: 'Archives',
    from: 'TAR',
    to: 'ZIP',
    browser: browserName,
    target: 'production',
    status: 'FAIL',
  };
  try {
    const download = await convert(
      page,
      'Archives',
      {
        name: 'nested.tar',
        mime: 'application/x-tar',
        buffer: TAR_NESTED,
      },
      'ZIP'
    );
    const info = validate('zip', download.filePath);
    expect(info.kind).toBe('zip');
    const entries = (info.entries as Array<Record<string, unknown>>) ?? [];
    const names = entries.map((item) => String(item.name));
    expect(names).toContain('docs/readme.txt');
    expect(names).toContain('empty.txt');
    entry.validation = info;
    entry.status = 'PASS';
  } catch (error) {
    entry.error = error instanceof Error ? error.message : String(error);
    throw error;
  } finally {
    record(browserName, entry, 'Archives-TAR-ZIP');
  }
});
