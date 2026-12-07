import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

type Status = 'PASS' | 'FAIL' | 'UNSUPPORTED';

const LOCAL_URL = process.env.PRISMEX_PHASE13H_URL ?? 'http://127.0.0.1:4174';
const VALIDATOR = path.join(process.cwd(), 'scripts', 'phase13g_validate.py');
const RESULT_ROOT = path.join(process.cwd(), 'test-results', 'phase-13h');
const DOWNLOAD_ROOT = path.join(RESULT_ROOT, 'downloads');
const FIXTURE_ROOT = path.join(process.cwd(), 'e2e', 'fixtures', 'phase13h');

const MIME: Record<string, string> = {
  WAV: 'audio/wav',
  AIFF: 'audio/aiff',
  MP3: 'audio/mpeg',
  FLAC: 'audio/flac',
  OGG: 'audio/ogg',
};

const SOURCE_MIME: Record<string, string> = {
  WAV: 'audio/wav',
  MP3: 'audio/mpeg',
  FLAC: 'audio/flac',
  OGG: 'audio/ogg',
  M4A: 'audio/mp4',
  AAC: 'audio/aac',
};

// Pairs not covered by earlier phases: the missing WAV -> AIFF conversion plus
// every output for compressed audio inputs.
const PAIRS: Array<[string, string]> = [
  ['WAV', 'AIFF'],
  ['MP3', 'WAV'],
  ['MP3', 'AIFF'],
  ['MP3', 'FLAC'],
  ['MP3', 'OGG'],
  ['FLAC', 'WAV'],
  ['FLAC', 'AIFF'],
  ['FLAC', 'MP3'],
  ['FLAC', 'OGG'],
  ['OGG', 'WAV'],
  ['OGG', 'AIFF'],
  ['OGG', 'MP3'],
  ['OGG', 'FLAC'],
  ['M4A', 'WAV'],
  ['M4A', 'AIFF'],
  ['M4A', 'MP3'],
  ['M4A', 'FLAC'],
  ['M4A', 'OGG'],
  ['AAC', 'WAV'],
  ['AAC', 'AIFF'],
  ['AAC', 'MP3'],
  ['AAC', 'FLAC'],
  ['AAC', 'OGG'],
];

interface PairResult {
  category: 'Audio';
  from: string;
  to: string;
  browser: string;
  target: 'local';
  status: Status;
  error?: string;
  note?: string;
  validation?: {
    container: string;
    durationSec: number | null;
    channels: number | null;
    sampleRate: number | null;
    playback: 'verified' | 'unsupported';
  };
}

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

function pythonValidate(filePath: string): Record<string, unknown> {
  const output = execFileSync('python', [VALIDATOR, filePath], {
    encoding: 'utf-8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return JSON.parse(output) as Record<string, unknown>;
}

async function uploadAndConvert(
  page: import('@playwright/test').Page,
  from: string,
  to: string
): Promise<boolean> {
  const fixtureName = `sample.${from.toLowerCase()}`;
  await page.goto(LOCAL_URL, { waitUntil: 'load' });
  await page.getByRole('button', { name: 'Audio', exact: true }).click();
  await page.setInputFiles('#file-input', {
    name: fixtureName,
    mimeType: SOURCE_MIME[from],
    buffer: fs.readFileSync(path.join(FIXTURE_ROOT, fixtureName)),
  });

  await expect
    .poll(
      async () => {
        if ((await page.locator('#queue .file').count()) > 0) return 'queued';
        const status = (await page.locator('#status').textContent()) ?? '';
        return /rejected|invalid|unsupported/i.test(status) ? 'rejected' : '';
      },
      { timeout: 10_000 }
    )
    .not.toBe('');

  if ((await page.locator('#queue .file').count()) === 0) return false;

  const select = page.locator('#queue .file select');
  const option = select.locator(`option[value="${to}"]`);
  if ((await option.count()) === 0) return false;
  await select.selectOption(to);
  await expect(page.locator('#convert')).toBeEnabled();
  await page.locator('#convert').click();
  return true;
}

async function waitForOutcome(
  page: import('@playwright/test').Page
): Promise<{ ok: boolean; error?: string }> {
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
      { timeout: 120_000 }
    )
    .not.toBe('running');

  if ((await link.count()) > 0) return { ok: true };
  return { ok: false, error: ((await status.textContent()) ?? '').trim() };
}

async function saveDownload(
  page: import('@playwright/test').Page,
  from: string,
  to: string,
  browserName: string
): Promise<{ path: string; suggestedFilename: string; mimeType: string }> {
  const link = page.locator('#queue a.download-btn[download]');
  await expect(link).toBeVisible({ timeout: 30_000 });
  const suggestedFilename =
    (await link.getAttribute('download')) ||
    `${from.toLowerCase()}.${to.toLowerCase()}`;
  const encoded = await link.evaluate(async (element) => {
    const href = element.getAttribute('href');
    if (!href) throw new Error('Download link has no href.');
    const response = await fetch(href);
    const bytes = new Uint8Array(await response.arrayBuffer());
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return {
      base64: btoa(binary),
      mimeType: response.headers.get('content-type') || '',
    };
  });
  const buffer = Buffer.from(encoded.base64, 'base64');
  expect(buffer.length).toBeGreaterThan(0);

  fs.mkdirSync(DOWNLOAD_ROOT, { recursive: true });
  const extension = path.extname(suggestedFilename) || `.${to.toLowerCase()}`;
  const filePath = path.join(
    DOWNLOAD_ROOT,
    `${safeSlug(browserName)}-${safeSlug(from)}-${safeSlug(to)}-${Date.now()}${extension}`
  );
  fs.writeFileSync(filePath, buffer);
  return {
    path: filePath,
    suggestedFilename,
    mimeType: encoded.mimeType,
  };
}

async function verifyAudioDecode(
  page: import('@playwright/test').Page,
  filePath: string,
  mime: string
): Promise<{ duration: number; channels: number; rms: number }> {
  const base64 = fs.readFileSync(filePath).toString('base64');
  return page.evaluate(
    async ({ base64, mime }) => {
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      if (typeof AudioContext === 'undefined') {
        throw new Error('AudioContext is not available');
      }
      const ctx = new AudioContext();
      try {
        const arrayBuffer = await new Blob([bytes], {
          type: mime,
        }).arrayBuffer();
        const buffer = await ctx.decodeAudioData(arrayBuffer);
        const channel = buffer.getChannelData(0);
        let total = 0;
        let count = 0;
        for (let i = 0; i < channel.length; i += 64) {
          total += channel[i] * channel[i];
          count += 1;
        }
        return {
          duration: buffer.duration,
          channels: buffer.numberOfChannels,
          rms: Math.sqrt(total / Math.max(1, count)),
        };
      } finally {
        await ctx.close();
      }
    },
    { base64, mime }
  );
}

function isCapabilityError(message: string): boolean {
  return /cannot decode|undecodable|no_encodable|Web Audio API is not available|not offered|no supported output/i.test(
    message
  );
}

for (const [from, to] of PAIRS) {
  test(`Audio: ${from} -> ${to}`, async ({ page, browserName }) => {
    const result: PairResult = {
      category: 'Audio',
      from,
      to,
      browser: browserName,
      target: 'local',
      status: 'FAIL',
    };

    try {
      const offered = await uploadAndConvert(page, from, to);
      if (!offered) {
        const status = (
          (await page.locator('#status').textContent()) ?? ''
        ).trim();
        result.status = 'UNSUPPORTED';
        result.error =
          status ||
          `This browser does not offer ${from} -> ${to}; the required audio capability is unavailable.`;
        result.note =
          'Hidden or rejected by runtime capability detection. The pair remains enabled in the matrix but cannot be selected in this browser.';
        return;
      }

      const outcome = await waitForOutcome(page);
      if (!outcome.ok) {
        if (isCapabilityError(outcome.error ?? '')) {
          result.status = 'UNSUPPORTED';
          result.error = outcome.error;
          result.note =
            'The browser reported that it cannot decode this audio format.';
          return;
        }
        throw new Error(`Conversion failed: ${outcome.error}`);
      }

      const download = await saveDownload(page, from, to, browserName);
      expect(download.suggestedFilename.toLowerCase()).toMatch(
        new RegExp(`\\.${to.toLowerCase()}$`)
      );
      expect(download.mimeType).toBe(MIME[to]);

      const info = pythonValidate(download.path);
      expect(info.kind).toBe(to.toLowerCase());
      expect(info.bytes as number).toBeGreaterThan(1_000);
      const duration = info.durationSec as number | null;
      expect(duration, 'missing duration').not.toBeNull();
      expect(duration as number).toBeGreaterThan(1.75);
      expect(duration as number).toBeLessThan(2.5);
      expect(info.videoTracks).toBe(0);
      expect(info.audioTracks).toBe(1);
      const tracks = (info.tracks as Array<Record<string, unknown>>) ?? [];
      const track = tracks.find((entry) => entry.kind === 'audio');
      expect(track, 'missing audio track').toBeDefined();
      expect(track?.channels).toBe(2);
      expect(Number(track?.sampleRate)).toBe(48000);
      if (to === 'WAV' || to === 'AIFF') {
        expect(info.nonSilent).toBe(true);
      }

      let playback: 'verified' | 'unsupported' = 'unsupported';
      if (to === 'AIFF') {
        result.note =
          'AIFF is validated as 16-bit PCM with non-silent samples; Chromium and Firefox do not implement AIFF playback.';
      } else if (browserName === 'webkit') {
        result.note =
          'Structural validation passed; Playwright WebKit has no audio decode support in this environment.';
      } else {
        const decoded = await verifyAudioDecode(page, download.path, MIME[to]);
        expect(Math.abs(decoded.duration - 2)).toBeLessThan(0.5);
        expect(decoded.channels).toBe(2);
        expect(decoded.rms, 'decoded audio is silent').toBeGreaterThan(0.0005);
        playback = 'verified';
      }

      result.validation = {
        container: String(info.kind),
        durationSec: duration,
        channels: (track?.channels as number) ?? null,
        sampleRate: (track?.sampleRate as number) ?? null,
        playback,
      };
      result.status = 'PASS';
    } catch (error) {
      result.status = 'FAIL';
      result.error = error instanceof Error ? error.message : String(error);
      throw error;
    } finally {
      writeResult(browserName, result, `Audio-${from}-${to}`);
    }
  });
}
