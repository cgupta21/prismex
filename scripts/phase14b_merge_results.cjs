#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const BROWSERS = ['chromium', 'firefox', 'webkit'];
const RESULT_DIRS = [
  'phase-13e',
  'phase-13f',
  'phase-13g',
  'phase-13h',
  'phase-14b-priority',
];
const DOCS_ROOT = path.join(process.cwd(), 'docs');
const PROD_URL = 'https://prismex.pages.dev';
const PROD_COMMIT = '9aecdf21ca6800ddcee38ceec9b7f3c3ea5a141c';
const VERIFIED_AT = '2026-12-07';
const ALLOWED = new Set(['PASS', 'FAIL', 'UNSUPPORTED']);

function keyOf(category, from, to) {
  return `${category}|${from}|${to}`;
}

function readLiveResults(browser) {
  const results = new Map();
  for (const suite of RESULT_DIRS) {
    const dir = path.join(process.cwd(), 'test-results', suite, browser);
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith('.json') || file.startsWith('edge-')) continue;
      const entry = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf-8'));
      if (!entry.category || !entry.from || !entry.to) continue;
      if (!ALLOWED.has(entry.status)) continue;
      results.set(keyOf(entry.category, entry.from, entry.to), entry);
    }
  }
  return results;
}

for (const browser of BROWSERS) {
  const jsonPath = path.join(DOCS_ROOT, `reliability-${browser}.json`);
  const entries = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
  const live = readLiveResults(browser);
  if (live.size === 0) {
    throw new Error(`No Phase 14B live results found for ${browser}`);
  }

  const byKey = new Map(
    entries.map((entry) => [
      `${keyOf(entry.category, entry.from, entry.to)}|${entry.target}`,
      entry,
    ])
  );

  let updated = 0;
  for (const [key, result] of live) {
    const local = byKey.get(`${key}|local`);
    const production = byKey.get(`${key}|production`);
    if (!local || !production) continue;
    if (production.status === 'DISABLED') continue;
    // Record production evidence when the local matrix row is verified PASS or
    // when the browser is genuinely capability-limited (local UNSUPPORTED) and
    // the live run confirms the same limitation.
    if (local.status !== 'PASS' && local.status !== 'UNSUPPORTED') continue;
    if (result.status === 'UNSUPPORTED' && local.status === 'PASS') continue;

    production.status = result.status;
    production.verifiedAt = VERIFIED_AT;
    production.verifiedCommit = PROD_COMMIT;
    production.verifiedUrl = PROD_URL;
    if (result.status === 'PASS') {
      delete production.error;
      if (result.validation) production.validation = result.validation;
      production.note = 'Phase 14B live production verification.';
    } else {
      production.error = result.error || result.note || result.status;
      if (result.validation) production.validation = result.validation;
    }
    updated += 1;
  }

  fs.writeFileSync(jsonPath, `${JSON.stringify(entries, null, 2)}\n`);

  const counts = {};
  const unverified = [];
  for (const entry of entries) {
    if (entry.target !== 'production') continue;
    counts[entry.status] = (counts[entry.status] || 0) + 1;
    if (entry.status === 'UNVERIFIED') {
      unverified.push(`${entry.category}: ${entry.from} -> ${entry.to}`);
    }
  }
  console.log(
    `${browser}: updated ${updated} production rows; ${JSON.stringify(counts)}`
  );
  if (unverified.length > 0) {
    console.log(`  still UNVERIFIED (${unverified.length}):`);
    for (const pair of unverified) console.log(`    ${pair}`);
  }
}
