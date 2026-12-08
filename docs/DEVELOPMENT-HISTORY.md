# PRISMEX Development History

Current stable release: **v1.0.2** (2026-12-08). This page consolidates the historical phase reports that were previously kept as separate documents. Release-level details remain in [CHANGELOG.md](../CHANGELOG.md), and verification evidence remains in [CONVERSION-RELIABILITY-MATRIX.md](CONVERSION-RELIABILITY-MATRIX.md).

## Release Milestones

| Release | Date       | Summary                                                                                                                                 |
| ------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| v1.0.2  | 2026-12-08 | Added layout-preserving `DOCX → PDF` conversion (158 enabled pairs); live-verified in Chromium, Firefox, and WebKit.                    |
| v1.0.1  | 2026-12-07 | Final reliability gate, runtime capability gating, compressed-audio coverage, and `WAV → AIFF`; live production verification completed. |
| v1.0.0  | 2026-12-05 | Initial production release: local conversion engine, batch workflow, offline PWA, and browser reliability checks.                       |

## Phase Timeline

- **Phase 01**: React/TypeScript/Vite foundation, Carbon Black theme, Prismatic Transmutation, and the approved UI.
- **Phase 02**: Conversion engine foundation with format registry, compatibility matrix, signature detection, validation, Web Worker protocol, and bounded-concurrency scheduling.
- **Phase 03**: Image conversion for PNG, JPG, WEBP, BMP, ICO, GIF, and sanitized SVG inputs, including decoded-pixel limits and cleanup.
- **Phase 04**: Structured data conversion for JSON, CSV, TSV, XML, YAML, and TOML, with XXE, prototype-pollution, and formula-injection protections.
- **Phase 05**: Document and ebook conversion for TXT, MD, HTML, DOCX, PDF, and EPUB, including sanitization, decompression limits, and DRM rejection.
- **Phase 06**: Audio conversion to WAV, AIFF, MP3, FLAC, and OGG with native decode and local WASM encoders.
- **Phase 07**: Video conversion for MP4, MOV, WEBM, and MKV through WebCodecs and mediabunny.
- **Phase 08**: Archive conversion for ZIP, TAR, and GZIP, plus SFNT ↔ WOFF font conversion with container safety checks.
- **Phase 09**: Batch ZIP download, retry-failed workflows, and batch progress summaries.
- **Phase 10**: Security hardening, streaming decompression limits, resource-aware scheduling, offline PWA support, production CSP, and responsive verification.
- **Phase 11**: Final production verification and the v1.0.0 release.
- **Phase 13**: Reliability investigation and repairs across documents, conversions, media, and fonts; the full browser reliability matrix was recorded.
- **Phase 14**: Production deployment verification for v1.0.1, including the four historically failing conversion pairs.
- **Phase 15**: DOCX → PDF layout rendering, page-geometry and pagination fixes, cross-browser verification, v1.0.2 deployment, and live production layout checks.

## Retained Verification Infrastructure

- `e2e/` contains the active application, reliability, production, and DOCX → PDF test suites with their reusable fixtures.
- `playwright.phase13e.config.ts` through `playwright.phase15a.config.ts` are retained verification configurations.
- `scripts/` retains the CSP server, fixture generators, result-merging scripts, and independent Python validators.
- `docs/reliability-*.json` retains the per-browser local and production results used by the reliability matrix.
