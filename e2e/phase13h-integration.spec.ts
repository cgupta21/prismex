import { expect, test } from '@playwright/test';

const URL_ROOT = process.env.PRISMEX_PHASE13H_URL ?? 'http://127.0.0.1:4174';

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

async function addWav(
  page: import('@playwright/test').Page,
  name = 'tone.wav',
  seconds = 2
): Promise<void> {
  await page.goto(URL_ROOT, { waitUntil: 'load' });
  await page.getByRole('button', { name: 'Audio', exact: true }).click();
  await page.setInputFiles('#file-input', {
    name,
    mimeType: 'audio/wav',
    buffer: makeWav(seconds),
  });
  await expect(page.locator('#queue .file')).toHaveCount(1, {
    timeout: 10_000,
  });
}

async function convertTo(
  page: import('@playwright/test').Page,
  target: string
): Promise<void> {
  await page.locator('#queue .file select').selectOption(target);
  await page.locator('#convert').click();
  await expect(page.locator('#queue a.download-btn[download]')).toBeVisible({
    timeout: 60_000,
  });
}

test('settings changes invalidate an existing download', async ({ page }) => {
  await addWav(page);
  await convertTo(page, 'MP3');

  await expect(page.locator('#queue a.download-btn[download]')).toHaveCount(1);
  await page.locator('#quality').fill('50');

  await expect(page.locator('#queue a.download-btn[download]')).toHaveCount(0);
  await expect(page.locator('#queue .file small')).toContainText('Ready');
});

test('removing a running job cancels it and clears the download', async ({
  page,
}) => {
  await addWav(page, 'long.wav', 120);
  await page.locator('#queue .file select').selectOption('MP3');
  await page.locator('#convert').click();
  await page.locator('#queue .file .remove').click();

  await expect(page.locator('#queue .file')).toHaveCount(0);
  await expect(page.locator('#queue a.download-btn[download]')).toHaveCount(0);
});

test('audio WASM encoders work online and offline from the service worker cache', async ({
  page,
  context,
}) => {
  test.setTimeout(180_000);
  await addWav(page);
  await convertTo(page, 'MP3');
  await page.locator('#queue .file .remove').click();

  await addWav(page);
  await convertTo(page, 'OGG');

  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await page.reload();
  await page.waitForLoadState('networkidle');

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#workspace-title')).toBeVisible();

  await page.getByRole('button', { name: 'Audio', exact: true }).click();
  await page.setInputFiles('#file-input', {
    name: 'offline.wav',
    mimeType: 'audio/wav',
    buffer: makeWav(2),
  });
  await expect(page.locator('#queue .file')).toHaveCount(1, {
    timeout: 10_000,
  });
  await page.locator('#queue .file select').selectOption('MP3');
  await page.locator('#convert').click();
  await expect(page.locator('#queue a.download-btn[download]')).toBeVisible({
    timeout: 60_000,
  });
  await context.setOffline(false);
});

test('service worker replaces stale cache versions and codec assets', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.goto(URL_ROOT, { waitUntil: 'load' });
  const keys = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return [] as string[];
    await navigator.serviceWorker.ready;
    const stale = await caches.open('prismex-v1');
    await stale.put('/stale-app.txt', new Response('old deployment'));
    const changed = new Promise<void>((resolve) => {
      navigator.serviceWorker.addEventListener(
        'controllerchange',
        () => resolve(),
        { once: true }
      );
      setTimeout(resolve, 5_000);
    });
    await navigator.serviceWorker.register('/sw.js?phase13h=upgrade');
    await changed;
    await navigator.serviceWorker.ready;
    for (let attempt = 0; attempt < 50; attempt += 1) {
      const keys = await caches.keys();
      if (!keys.includes('prismex-v1')) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return caches.keys();
  });

  expect(keys).toContain('prismex-v2');
  expect(keys).not.toContain('prismex-v1');
});
