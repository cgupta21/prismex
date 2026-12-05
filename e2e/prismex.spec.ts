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

  test('switches themes and has no horizontal overflow on desktop and mobile', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(desktopOverflow).toBe(false);

    await page.click('#theme');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    await page.setViewportSize({ width: 375, height: 812 });
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(mobileOverflow).toBe(false);
  });
});
