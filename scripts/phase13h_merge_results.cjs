#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const BROWSERS = ['chromium', 'firefox', 'webkit'];
const RESULTS_ROOT = path.join(process.cwd(), 'test-results', 'phase-13h');
const DOCS_ROOT = path.join(process.cwd(), 'docs');
const EXPECTED_PAIRS = 23;
const EXPECTED_LOCAL = {
  chromium: { PASS: 23 },
  firefox: { PASS: 23 },
  webkit: { PASS: 1, UNSUPPORTED: 22 },
};
const PRODUCTION_NOTE =
  'Not deployed. Phase 13H verification ran against the local CSP server only; production remains unverified.';

const DISABLED = [
  {
    category: 'Images',
    from: 'PNG',
    to: 'AVIF',
    note: 'Disabled: no tested browser provides a canvas AVIF encoder. The pair is not selectable in the UI.',
  },
  {
    category: 'Fonts',
    from: 'TTF',
    to: 'WOFF2',
    note: 'Disabled: the WOFF2 encoder requires dynamic code generation that the production CSP blocks. The pair is not selectable in the UI.',
  },
  {
    category: 'Fonts',
    from: 'TTF',
    to: 'OTF',
    note: 'Disabled: retargeting TrueType outlines to CFF outlines is not implemented. The pair is not selectable in the UI.',
  },
];

function readPairResults(browser) {
  const dir = path.join(RESULTS_ROOT, browser);
  if (!fs.existsSync(dir)) {
    throw new Error(`Missing Phase 13H results for ${browser}: ${dir}`);
  }
  return fs
    .readdirSync(dir)
    .filter((file) => file.endsWith('.json'))
    .map((file) => JSON.parse(fs.readFileSync(path.join(dir, file), 'utf-8')))
    .filter((result) => result.category === 'Audio');
}

function keyOf(entry) {
  return `${entry.category}|${entry.from}|${entry.to}|${entry.browser}|${entry.target}`;
}

function mergeEntry(entries, entry) {
  entries.set(keyOf(entry), entry);
}

for (const browser of BROWSERS) {
  const results = readPairResults(browser);
  if (results.length !== EXPECTED_PAIRS) {
    throw new Error(
      `Expected ${EXPECTED_PAIRS} Phase 13H pair results for ${browser}, found ${results.length}`
    );
  }

  const actual = {};
  for (const result of results) {
    actual[result.status] = (actual[result.status] || 0) + 1;
  }
  const expected = EXPECTED_LOCAL[browser];
  for (const status of new Set([
    ...Object.keys(expected),
    ...Object.keys(actual),
  ])) {
    if ((expected[status] || 0) !== (actual[status] || 0)) {
      throw new Error(
        `${browser} ${status}: expected ${expected[status] || 0}, got ${
          actual[status] || 0
        }`
      );
    }
  }

  const jsonPath = path.join(DOCS_ROOT, `reliability-${browser}.json`);
  const existing = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
  const entries = new Map(existing.map((entry) => [keyOf(entry), entry]));

  for (const result of results) {
    mergeEntry(entries, {
      category: 'Audio',
      from: result.from,
      to: result.to,
      browser,
      target: 'local',
      status: result.status,
      ...(result.error ? { error: result.error } : {}),
      ...(result.note ? { note: result.note } : {}),
      ...(result.validation ? { validation: result.validation } : {}),
    });

    mergeEntry(entries, {
      category: 'Audio',
      from: result.from,
      to: result.to,
      browser,
      target: 'production',
      status: 'UNVERIFIED',
      error: PRODUCTION_NOTE,
    });
  }

  for (const pair of DISABLED) {
    for (const target of ['local', 'production']) {
      mergeEntry(entries, {
        category: pair.category,
        from: pair.from,
        to: pair.to,
        browser,
        target,
        status: 'DISABLED',
        error: pair.note,
      });
    }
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
