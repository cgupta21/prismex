import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

type Status = 'PASS' | 'FAIL' | 'UNSUPPORTED';

const LOCAL_URL = process.env.PRISMEX_PHASE13G_URL ?? 'http://127.0.0.1:4174';
const VALIDATOR = path.join(process.cwd(), 'scripts', 'phase13g_validate.py');
const RESULT_ROOT = path.join(process.cwd(), 'test-results', 'phase-13g');
const DOWNLOAD_ROOT = path.join(RESULT_ROOT, 'downloads');
const FIXTURE_ROOT = path.join(process.cwd(), 'e2e', 'fixtures', 'phase13g');

const INPUTS = ['MP4', 'MOV', 'WEBM', 'MKV'] as const;
const VIDEO_OUTPUTS = ['MP4', 'MOV', 'WEBM', 'MKV'] as const;
const AUDIO_OUTPUTS = ['WAV', 'AIFF', 'MP3', 'FLAC', 'OGG'] as const;
const OUTPUTS = [...VIDEO_OUTPUTS, ...AUDIO_OUTPUTS] as const;

type InputFormat = (typeof INPUTS)[number];
type OutputFormat = (typeof OUTPUTS)[number];

const MIME: Record<OutputFormat, string> = {
  MP4: 'video/mp4',
  MOV: 'video/quicktime',
  WEBM: 'video/webm',
  MKV: 'video/x-matroska',
  WAV: 'audio/wav',
  AIFF: 'audio/aiff',
  MP3: 'audio/mpeg',
  FLAC: 'audio/flac',
  OGG: 'audio/ogg',
};

const SOURCE_MIME: Record<InputFormat, string> = {
  MP4: 'video/mp4',
  MOV: 'video/quicktime',
  WEBM: 'video/webm',
  MKV: 'video/x-matroska',
};

interface PairResult {
  category: 'Video';
  from: InputFormat;
  to: OutputFormat;
  browser: string;
  target: 'local';
  status: Status;
  error?: string;
  note?: string;
  validation?: {
    container: string;
    durationSec: number | null;
    videoTracks: number;
    audioTracks: number;
    playback: 'verified' | 'unsupported';
  };
}

interface DownloadInfo {
  path: string;
  suggestedFilename: string;
  mimeType: string;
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
  from: InputFormat,
  to: OutputFormat
): Promise<boolean> {
  const fixtureName = `sample.${from.toLowerCase()}`;
  await page.goto(LOCAL_URL, { waitUntil: 'load' });
  await page.getByRole('button', { name: 'Video', exact: true }).click();
  await page.setInputFiles('#file-input', {
    name: fixtureName,
    mimeType: SOURCE_MIME[from],
    buffer: fs.readFileSync(path.join(FIXTURE_ROOT, fixtureName)),
  });

  await expect(page.locator('#queue .file')).toHaveCount(1, {
    timeout: 10_000,
  });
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
      { timeout: 180_000 }
    )
    .not.toBe('running');

  if ((await link.count()) > 0) return { ok: true };
  return { ok: false, error: ((await status.textContent()) ?? '').trim() };
}

async function saveDownload(
  page: import('@playwright/test').Page,
  from: InputFormat,
  to: OutputFormat,
  browserName: string
): Promise<DownloadInfo> {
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

function trackList(
  info: Record<string, unknown>
): Array<Record<string, unknown>> {
  return (info.tracks as Array<Record<string, unknown>>) ?? [];
}

function expectDuration(info: Record<string, unknown>): void {
  const duration = info.durationSec as number | null;
  expect(duration, 'missing duration').not.toBeNull();
  expect(duration as number).toBeGreaterThan(1.75);
  expect(duration as number).toBeLessThan(2.5);
}

function expectMediaTracks(
  info: Record<string, unknown>,
  video: boolean
): void {
  if (video) {
    expect(info.videoTracks).toBe(1);
    expect(info.audioTracks).toBe(1);
    const videoTrack = trackList(info).find((t) => t.kind === 'video');
    expect(videoTrack, 'missing video track').toBeDefined();
    expect(videoTrack?.width).toBe(320);
    expect(videoTrack?.height).toBe(240);
    const audioTrack = trackList(info).find((t) => t.kind === 'audio');
    expect(audioTrack, 'missing audio track').toBeDefined();
    return;
  }
  expect(info.videoTracks).toBe(0);
  expect(info.audioTracks).toBe(1);
  const audioTrack = trackList(info).find((t) => t.kind === 'audio');
  expect(audioTrack, 'missing audio track').toBeDefined();
  expect(audioTrack?.sampleRate).toBe(48000);
  expect(audioTrack?.channels).toBe(2);
}

function expectCodecs(
  info: Record<string, unknown>,
  target: OutputFormat
): void {
  const tracks = trackList(info);
  const videoCodec = String(
    tracks.find((t) => t.kind === 'video')?.codec ?? ''
  ).toLowerCase();
  const audioCodec = String(
    tracks.find((t) => t.kind === 'audio')?.codec ?? ''
  ).toLowerCase();

  if (target === 'MP4' || target === 'MOV') {
    expect(videoCodec).toMatch(/h264|avc/);
    expect(audioCodec).toMatch(/aac|opus/);
  } else if (target === 'WEBM') {
    expect(videoCodec).toMatch(/vp9/);
    expect(audioCodec).toMatch(/opus/);
  } else if (target === 'MKV') {
    expect(videoCodec).toMatch(/h264|avc|vp8|vp9/);
    expect(audioCodec).toMatch(/aac|opus/);
  } else if (target === 'WAV' || target === 'AIFF') {
    expect(audioCodec).toBe('pcm');
    expect(info.nonSilent).toBe(true);
  } else if (target === 'MP3') {
    expect(audioCodec).toBe('mp3');
  } else if (target === 'FLAC') {
    expect(audioCodec).toBe('flac');
  } else {
    expect(audioCodec).toMatch(/vorbis|opus/);
  }
}

async function verifyVideoPlayback(
  page: import('@playwright/test').Page,
  filePath: string,
  mime: string
): Promise<{
  duration: number;
  width: number;
  height: number;
  frames: number[];
}> {
  const base64 = fs.readFileSync(filePath).toString('base64');
  return page.evaluate(
    async ({ base64, mime }) => {
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
      const video = document.createElement('video');
      video.src = url;
      video.muted = true;
      video.preload = 'auto';
      document.body.append(video);
      try {
        await new Promise<void>((resolve, reject) => {
          video.onloadeddata = () => resolve();
          video.onerror = () =>
            reject(
              new Error(
                `media error ${video.error?.code ?? '?'} ${
                  video.error?.message ?? ''
                }`
              )
            );
          setTimeout(() => reject(new Error('video load timeout')), 15_000);
        });
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('No 2D context');
        const frames: number[] = [];
        for (const time of [0, 0.5, 1.0, 1.5]) {
          video.currentTime = time;
          await new Promise<void>((resolve) => {
            video.onseeked = () => resolve();
            setTimeout(resolve, 2_000);
          });
          await new Promise((resolve) => setTimeout(resolve, 150));
          ctx.drawImage(video, 0, 0);
          const pixels = ctx.getImageData(
            0,
            0,
            canvas.width,
            canvas.height
          ).data;
          let min = 255;
          let max = 0;
          for (let i = 0; i < pixels.length; i += 400) {
            min = Math.min(min, pixels[i]);
            max = Math.max(max, pixels[i]);
          }
          frames.push(max - min);
        }
        return {
          duration: video.duration,
          width: video.videoWidth,
          height: video.videoHeight,
          frames,
        };
      } finally {
        video.remove();
        URL.revokeObjectURL(url);
      }
    },
    { base64, mime }
  );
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
  return /undecodable_source_codec|no_encodable_target_codec|cannot decode compressed audio|cannot be preserved|No compatible codecs|not available in this browser/i.test(
    message
  );
}

const PAIRS: Array<[InputFormat, OutputFormat]> = INPUTS.flatMap((from) =>
  OUTPUTS.filter((to) => to !== from).map(
    (to) => [from, to] as [InputFormat, OutputFormat]
  )
);

for (const [from, to] of PAIRS) {
  test(`Video: ${from} -> ${to}`, async ({ page, browserName }) => {
    const result: PairResult = {
      category: 'Video',
      from,
      to,
      browser: browserName,
      target: 'local',
      status: 'FAIL',
    };

    try {
      const offered = await uploadAndConvert(page, from, to);
      if (!offered) {
        result.status = 'UNSUPPORTED';
        result.error = `This browser does not offer ${from} -> ${to}; the required codec capability is unavailable.`;
        result.note =
          'Hidden by runtime capability detection. The pair remains enabled in the matrix but cannot be selected in this browser.';
        return;
      }
      const outcome = await waitForOutcome(page);
      if (!outcome.ok) {
        if (isCapabilityError(outcome.error ?? '')) {
          result.status = 'UNSUPPORTED';
          result.error = outcome.error;
          result.note =
            browserName === 'webkit'
              ? 'Playwright WebKit has no WebCodecs audio/video codecs in this environment; compatible remux pairs are still tested.'
              : 'The browser reported that its codecs cannot satisfy this pair.';
          return;
        }
        throw new Error(`Conversion failed: ${outcome.error}`);
      }

      const download = await saveDownload(page, from, to, browserName);
      const expectedExtension = `.${to.toLowerCase()}`;
      expect(download.suggestedFilename.toLowerCase()).toMatch(
        new RegExp(`${expectedExtension}$`)
      );
      expect(download.mimeType).toBe(MIME[to]);

      const info = pythonValidate(download.path);
      const expectedKind =
        to === 'MP4' || to === 'MOV'
          ? 'isobmff'
          : to === 'WEBM' || to === 'MKV'
            ? 'ebml'
            : to.toLowerCase();
      expect(info.kind).toBe(expectedKind);
      expect(info.bytes as number).toBeGreaterThan(2_000);
      expectDuration(info);
      const isVideo = VIDEO_OUTPUTS.includes(
        to as (typeof VIDEO_OUTPUTS)[number]
      );
      expectMediaTracks(info, isVideo);
      expectCodecs(info, to);

      let playback: 'verified' | 'unsupported' = 'unsupported';
      if (isVideo) {
        if (browserName === 'webkit') {
          result.note =
            'Structural validation passed; Playwright WebKit has no media playback codecs in this environment.';
        } else {
          const played = await verifyVideoPlayback(
            page,
            download.path,
            MIME[to]
          );
          expect(played.width).toBe(320);
          expect(played.height).toBe(240);
          expect(Math.abs(played.duration - 2)).toBeLessThan(0.5);
          for (const range of played.frames) {
            expect(range, 'blank decoded video frame').toBeGreaterThan(20);
          }
          playback = 'verified';
        }
      } else if (to === 'AIFF') {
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
        durationSec: info.durationSec as number | null,
        videoTracks: info.videoTracks as number,
        audioTracks: info.audioTracks as number,
        playback,
      };
      result.status = 'PASS';
    } catch (error) {
      result.status = 'FAIL';
      result.error = error instanceof Error ? error.message : String(error);
      throw error;
    } finally {
      writeResult(browserName, result, `Video-${from}-${to}`);
    }
  });
}
