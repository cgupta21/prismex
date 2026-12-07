import { build } from 'esbuild';
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const BUNDLE = path.join(ROOT, 'dist', 'phase13g-fixtures.js');
const OUT_DIR = path.join(ROOT, 'e2e', 'fixtures', 'phase13g');
const URL = process.env.PRISMEX_PHASE13G_URL ?? 'http://127.0.0.1:4174';

await build({
  entryPoints: [path.join(ROOT, 'scripts', 'phase13g_fixture_entry.ts')],
  bundle: true,
  format: 'iife',
  globalName: 'Phase13GFixtureBundle',
  platform: 'browser',
  target: 'es2022',
  outfile: BUNDLE,
  logLevel: 'warning',
});

fs.mkdirSync(OUT_DIR, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(URL, { waitUntil: 'load' });
await page.addScriptTag({ url: '/phase13g-fixtures.js' });
const generated = await page.evaluate(() =>
  window.Phase13GFixtures.generateAll()
);

for (const [name, data] of Object.entries(generated)) {
  const filePath = path.join(OUT_DIR, `sample.${name}`);
  fs.writeFileSync(filePath, Buffer.from(data.base64, 'base64'));
  console.log(`${name}: ${data.bytes} bytes -> ${filePath}`);
}
await browser.close();
fs.rmSync(BUNDLE, { force: true });
