# Phase 14B Report — Live Production Verification

## Status

Pending completion of the full live reliability matrix run.

## Production Identity

| Artifact              | Live SHA-256                                                       | Matches local build |
| --------------------- | ------------------------------------------------------------------ | ------------------- |
| `/` (`index.html`)    | `5dd68dddc9a7f6595d3ba14ed3e458e9c6f6bb1c824b68bc881e785081023db9` | Yes                 |
| `/sw.js`              | `bd5cef007ceedc925ae978ff21379b4ca54611febf7fb09f23390cca6002c1e5` | Yes                 |
| `/assets/index-*.js`  | `3d1083b926fa95249acf34f7af1fda239bda283651745df2649aba0551350673` | Yes                 |
| `/assets/index-*.css` | `6dd4af3d58893926e2d0c73b779a0b48521c1af5c9643e4f77d3726caa049102` | Yes                 |
| `/wasm/mp3.wasm`      | `85e81719250b9a667b1258143f689dda70e3e57a7e7c29ab0b4cef65c8f6eb9a` | Yes                 |
| `/wasm/ogg.wasm`      | `cd1f50349e58e650e33e3f0b850a785ed612c4abaa4756e520e50b2583cf07ed` | Yes                 |

- Production URL: `https://prismex.pages.dev`
- Published commit: `9aecdf21ca6800ddcee38ceec9b7f3c3ea5a141c`
- Live response: HTTP 200 through Cloudflare; asset hashes match the Phase 14A build exactly.
- `sw.js` serves cache version `prismex-v2`.
- Production CSP is present and matches `public/_headers`, including `script-src 'self' 'wasm-unsafe-eval'`.

## Priority Rechecks (Previously Failing Pairs)

All four historically failing conversions were re-run first against the live site and their downloaded outputs were validated with the existing Python validators.

| Pair      | Chromium | Firefox | WebKit | Validation                                                          |
| --------- | -------- | ------- | ------ | ------------------------------------------------------------------- |
| SVG → PNG | PASS     | PASS    | PASS   | PNG signature, chunk CRCs, 8×8 IHDR dimensions                      |
| WAV → MP3 | PASS     | PASS    | PASS   | MP3 frames, one audio track, no video, non-zero duration            |
| WAV → OGG | PASS     | PASS    | PASS   | OGG pages/Vorbis identification, one audio track, non-zero duration |
| TAR → ZIP | PASS     | PASS    | PASS   | ZIP CRC check, nested entries include `docs/readme.txt`             |

Surface checks also passed in all three browsers: empty initial queue, disabled convert button, Gravipress link (`https://gravipress.pages.dev/`), no unexpected external requests, and no CSP console violations.

## Full Live Matrix

_Pending._

## Integration Checks

_Pending._

## CSP and Console

- No `Content-Security-Policy` or `Refused to` console errors during the priority surface check.
- No cross-origin HTTP requests were observed from the application during the surface check (same-origin assets only).

## Remaining Limitations

_Pending._

## Recommendation

_Pending._
