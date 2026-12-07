#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const BROWSERS = ['chromium', 'firefox', 'webkit'];
const RESULTS_ROOT = path.join(process.cwd(), 'test-results', 'phase-13f');
const DOCS_ROOT = path.join(process.cwd(), 'docs');
const EXPECTED_PAIRS = 60;
const PRODUCTION_NOTE =
  'Not deployed. Phase 13F verification ran against the local CSP server only; production remains unverified.';

function readPairResults(browser) {
  const dir = path.join(RESULTS_ROOT, browser);
  if (!fs.existsSync(dir)) {
    throw new Error(`Missing Phase 13F results for ${browser}: ${dir}`);
  }
  return fs
    .readdirSync(dir)
    .filter((file) => file.endsWith('.json'))
    .map((file) => JSON.parse(fs.readFileSync(path.join(dir, file), 'utf-8')))
    .filter((result) => !result.edge);
}

function keyOf(entry) {
  return `${entry.category}|${entry.from}|${entry.to}|${entry.browser}|${entry.target}`;
}

for (const browser of BROWSERS) {
  const results = readPairResults(browser);
  if (results.length !== EXPECTED_PAIRS) {
    throw new Error(
      `Expected ${EXPECTED_PAIRS} Phase 13F pair results for ${browser}, found ${results.length}`
    );
  }

  const jsonPath = path.join(DOCS_ROOT, `reliability-${browser}.json`);
  const existing = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
  const entries = new Map(existing.map((entry) => [keyOf(entry), entry]));

  for (const result of results) {
    const local = {
      category: result.category,
      from: result.from,
      to: result.to,
      browser,
      target: 'local',
      status: result.status,
      ...(result.error ? { error: result.error } : {}),
    };
    entries.set(keyOf(local), local);

    const production = {
      category: result.category,
      from: result.from,
      to: result.to,
      browser,
      target: 'production',
      status: 'UNVERIFIED',
      error: PRODUCTION_NOTE,
    };
    entries.set(keyOf(production), production);
  }

  const merged = Array.from(entries.values());
  fs.writeFileSync(jsonPath, `${JSON.stringify(merged, null, 2)}\n`);

  const localCounts = {};
  const productionCounts = {};
  for (const entry of merged) {
    const target = entry.target === 'local' ? localCounts : productionCounts;
    target[entry.status] = (target[entry.status] || 0) + 1;
  }
  console.log(
    `${browser}: ${merged.length} entries; local ${JSON.stringify(
      localCounts
    )}; production ${JSON.stringify(productionCounts)}`
  );
}
