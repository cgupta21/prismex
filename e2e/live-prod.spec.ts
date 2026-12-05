import { expect, test } from '@playwright/test';
import { zipSync } from 'fflate';

const PROD_URL = 'https://prismex.pages.dev';
const TRANSPARENT_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test.describe('PRISMEX Live Production Verification', () => {
  test('verifies empty queue, conversions, downloads, CSP, and screenshots on prismex.pages.dev', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(PROD_URL, { waitUntil: 'networkidle' });

    // 1. Empty queue on initial load
    await expect(page.locator('#count')).toHaveText('0 FILES IN QUEUE');
    await expect(page.locator('#convert')).toBeDisabled();
    await expect(page.locator('#clear')).toHaveCount(0);

    await page.screenshot({
      path: 'C:/Users/gupta/.gemini/antigravity/brain/a36722ba-16f2-4dac-8d02-f7ace2497683/live-empty-queue.png',
    });

    // 2. PNG -> WEBP
    await page.setInputFiles('#file-input', {
      name: 'prod-test.png',
      mimeType: 'image/png',
      buffer: Buffer.from(TRANSPARENT_PNG_BASE64, 'base64'),
    });
    await page.click('#convert');
    const dlLink = page.locator('#queue a.download-btn[download]');
    await expect(dlLink).toBeVisible({ timeout: 15_000 });

    await page.screenshot({
      path: 'C:/Users/gupta/.gemini/antigravity/brain/a36722ba-16f2-4dac-8d02-f7ace2497683/live-completed-download.png',
    });

    // 3. JSON -> CSV
    await page.getByRole('button', { name: 'Data' }).click();
    await page.setInputFiles('#file-input', {
      name: 'data.json',
      mimeType: 'application/json',
      buffer: Buffer.from('[{"id":"001","val":"ok"}]', 'utf-8'),
    });
    await page.locator('#queue select').selectOption('CSV');
    await page.click('#convert');
    await expect(page.locator('#queue a.download-btn[download]')).toBeVisible({
      timeout: 10_000,
    });

    // 4. ZIP -> TAR
    await page.getByRole('button', { name: 'Archives' }).click();
    const zipBytes = zipSync({ 'a.txt': new TextEncoder().encode('hello') });
    await page.setInputFiles('#file-input', {
      name: 'test.zip',
      mimeType: 'application/zip',
      buffer: Buffer.from(zipBytes),
    });
    await page.locator('#queue select').selectOption('TAR');
    await page.click('#convert');
    await expect(page.locator('#queue a.download-btn[download]')).toBeVisible({
      timeout: 10_000,
    });

    // 5. Mobile overflow & theme toggle
    await page.setViewportSize({ width: 375, height: 812 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow).toBe(false);
    await page.click('#theme');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    expect(consoleErrors).toEqual([]);
  });
});
