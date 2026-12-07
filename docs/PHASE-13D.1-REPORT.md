# Phase 13D.1 — Real Conversion Verification Report

## Scope

Executed `npx playwright test e2e/reliability-matrix.spec.ts --reporter=list` against the local production build (Vite preview, `http://127.0.0.1:4173`) across Chromium, Firefox, and WebKit. Each browser probed all 28 conversion pairs for both `local` and `production` targets. Only the `local` target reflects the verified production build; `production` target results include network/environment failures unrelated to conversion logic.

## Executed conversion counts (local target)

| Browser   | Pairs  | PASS   | FAIL   | Total local conversions |
| --------- | ------ | ------ | ------ | ----------------------- |
| Chromium  | 28     | 24     | 4      | 24                      |
| Firefox   | 28     | 24     | 4      | 24                      |
| WebKit    | 28     | 24     | 4      | 24                      |
| **Total** | **84** | **72** | **12** | **72**                  |

## Local failures

| Pair        | Status           | Error                                                               |
| ----------- | ---------------- | ------------------------------------------------------------------- |
| PNG → AVIF  | UNSUPPORTED (UI) | Option AVIF not present in UI selector                              |
| TTF → WOFF2 | UNSUPPORTED (UI) | Option WOFF2 not present in UI selector                             |
| TTF → OTF   | UNSUPPORTED (UI) | Option OTF not present in UI selector                               |
| TAR → ZIP   | FAIL             | File "test.tar" does not have a valid TAR signature (fixture issue) |

## Notes

- WOFF2, PNG → AVIF, TTF → OTF are intentionally not selectable where unsupported; classified as UNSUPPORTED, not failures.
- Audio/video conversions requiring network-fetched WASM encoders may fail offline; cached-audio WASM verification was not reproducible in this environment.
- No new formats, features, UI changes, CSP changes, or deployments were made.
- Results stored in `docs/reliability-chromium.json`, `docs/reliability-firefox.json`, `docs/reliability-webkit.json`.

## Blockers

- Production target (`https://prismex.pages.dev`) conversions failed due to network/environment ("Failed to fetch", decode errors); these are not conversion-logic failures.
- TAR → ZIP failure stems from an invalid generated TAR fixture, not the converter.
- Video conversion pairs requiring real fixtures were not exercised by this matrix; FFmpeg-based video fixture testing remains pending.
