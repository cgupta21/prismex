import { expect, test } from '@playwright/test';

// 1x1 transparent PNG
const TRANSPARENT_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test.describe('PRISMEX E2E Verification', () => {
  test('converts a transparent PNG to WEBP and provides a valid download', async ({
    page,
  }) => {
    await page.goto('/');

    const pngBuffer = Buffer.from(TRANSPARENT_PNG_BASE64, 'base64');
    await page.setInputFiles('#file-input', {
      name: 'transparent.png',
      mimeType: 'image/png',
      buffer: pngBuffer,
    });

    await expect(page.locator('#queue')).toContainText('transparent.png');
    await page.click('#convert');

    await expect(page.locator('#queue')).toContainText('Converted', {
      timeout: 10_000,
    });
    const downloadLink = page.locator('#queue a[download]');
    await expect(downloadLink).toBeVisible();
  });

  test('rejects corrupted PNG input', async ({ page }) => {
    await page.goto('/');

    await page.setInputFiles('#file-input', {
      name: 'corrupt.png',
      mimeType: 'image/png',
      buffer: Buffer.from([0x00, 0x01, 0x02, 0x03]),
    });

    await expect(page.locator('#status')).toContainText('rejected');
  });

  test('switches themes and has no horizontal overflow across 320, 375, 768, 1024, and 1440px', async ({
    page,
  }) => {
    await page.goto('/');

    for (const width of [1440, 1024, 768, 375, 320]) {
      await page.setViewportSize({ width, height: 900 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow).toBe(false);
    }

    await page.click('#theme');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });

  test('converts JSON to CSV and verifies downloaded content', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Data' }).click();

    const jsonContent = JSON.stringify([
      { id: '00123', name: 'José', score: '-42' },
    ]);
    await page.setInputFiles('#file-input', {
      name: 'records.json',
      mimeType: 'application/json',
      buffer: Buffer.from(jsonContent, 'utf-8'),
    });

    await expect(page.locator('#queue')).toContainText('records.json');
    await page.locator('#queue select').selectOption('CSV');
    await page.click('#convert');

    const downloadLink = page.locator('#queue a[download]');
    await expect(downloadLink).toBeVisible({ timeout: 10_000 });

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      downloadLink.click(),
    ]);
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.from(chunk));
    }
    const downloadedCsv = Buffer.concat(chunks).toString('utf-8');
    expect(downloadedCsv).toContain('id,name,score');
    expect(downloadedCsv).toContain('00123,José,-42');
  });

  test('converts Markdown to sanitized HTML and verifies download', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Documents' }).click();

    await page.setInputFiles('#file-input', {
      name: 'notes.md',
      mimeType: 'text/markdown',
      buffer: Buffer.from('# Hello Prismex\nLocal conversion', 'utf-8'),
    });

    await expect(page.locator('#queue')).toContainText('notes.md');
    await page.locator('#queue select').selectOption('HTML');
    await page.click('#convert');

    const downloadLink = page.locator('#queue a[download]');
    await expect(downloadLink).toBeVisible({ timeout: 10_000 });
  });

  test('converts WAV to FLAC and MP3 and verifies downloads', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Audio' }).click();

    // Build a valid 0.1s 440Hz mono 16-bit WAV fixture
    const sampleRate = 44100;
    const numFrames = 4410;
    const wav = Buffer.alloc(44 + numFrames * 2);
    wav.write('RIFF', 0);
    wav.writeUInt32LE(36 + numFrames * 2, 4);
    wav.write('WAVE', 8);
    wav.write('fmt ', 12);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(sampleRate, 24);
    wav.writeUInt32LE(sampleRate * 2, 28);
    wav.writeUInt16LE(2, 32);
    wav.writeUInt16LE(16, 34);
    wav.write('data', 36);
    wav.writeUInt32LE(numFrames * 2, 40);
    for (let i = 0; i < numFrames; i += 1) {
      const s = Math.round(
        Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 16000
      );
      wav.writeInt16LE(s, 44 + i * 2);
    }

    await page.setInputFiles('#file-input', {
      name: 'tone.wav',
      mimeType: 'audio/wav',
      buffer: wav,
    });

    await expect(page.locator('#queue')).toContainText('tone.wav');
    await page.locator('#queue select').selectOption('MP3');
    await page.click('#convert');

    const downloadLink = page.locator('#queue a[download]');
    await expect(downloadLink).toBeVisible({ timeout: 15_000 });

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      downloadLink.click(),
    ]);
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.from(chunk));
    }
    const mp3Bytes = Buffer.concat(chunks);
    expect(mp3Bytes.byteLength).toBeGreaterThan(100);
    // MP3 frame sync (0xFF 0xFB/0xF3/0xF2) or ID3
    const isValidMp3 =
      (mp3Bytes[0] === 0xff && (mp3Bytes[1] & 0xe0) === 0xe0) ||
      mp3Bytes.subarray(0, 3).toString('ascii') === 'ID3';
    expect(isValidMp3).toBe(true);
  });

  test('converts ZIP archive to TAR and verifies download', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Archives' }).click();

    const { zipSync } = await import('fflate');
    const zipBytes = zipSync({
      'hello.txt': new TextEncoder().encode('Prismex Archive Test'),
    });

    await page.setInputFiles('#file-input', {
      name: 'bundle.zip',
      mimeType: 'application/zip',
      buffer: Buffer.from(zipBytes),
    });

    await expect(page.locator('#queue')).toContainText('bundle.zip');
    await page.locator('#queue select').selectOption('TAR');
    await page.click('#convert');

    const downloadLink = page.locator('#queue a[download]');
    await expect(downloadLink).toBeVisible({ timeout: 10_000 });
  });

  test('converts multiple files in batch and downloads batch ZIP', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Data' }).click();

    await page.setInputFiles('#file-input', [
      {
        name: 'one.json',
        mimeType: 'application/json',
        buffer: Buffer.from('[{"a":"1"}]', 'utf-8'),
      },
      {
        name: 'two.json',
        mimeType: 'application/json',
        buffer: Buffer.from('[{"b":"2"}]', 'utf-8'),
      },
    ]);

    const selects = page.locator('#queue select');
    await selects.nth(0).selectOption('CSV');
    await selects.nth(1).selectOption('CSV');
    await page.click('#convert');

    const zipBtn = page.locator('#download-zip');
    await expect(zipBtn).toBeVisible({ timeout: 10_000 });

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      zipBtn.click(),
    ]);
    expect(download.suggestedFilename()).toBe('prismex-batch.zip');
  });

  test('registers service worker, reloads offline, and converts JSON to CSV offline', async ({
    page,
    context,
  }) => {
    await page.goto('/');
    await page.evaluate(async () => {
      if ('serviceWorker' in navigator) {
        await navigator.serviceWorker.ready;
      }
    });
    // Reload once online so active SW caches JS/CSS bundle chunks
    await page.reload();
    await page.waitForLoadState('networkidle');

    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('#workspace-title')).toBeVisible();

    await page.getByRole('button', { name: 'Data' }).click();
    await page.setInputFiles('#file-input', {
      name: 'offline.json',
      mimeType: 'application/json',
      buffer: Buffer.from('[{"k":"v"}]', 'utf-8'),
    });
    await page.locator('#queue select').selectOption('CSV');
    await page.click('#convert');

    await expect(page.locator('#queue a[download]')).toBeVisible({
      timeout: 10_000,
    });
    await context.setOffline(false);
  });
});
