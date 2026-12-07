# PRISMEX — Phase 13A: Conversion Reliability Investigation Report

## Executive Summary

Real end-to-end probing across Chromium, Firefox, and WebKit against both the local production build and `https://prismex.pages.dev` identified **6 concrete root causes** explaining why conversions were failing for users in production:

1. **Production CSP blocks `wasm-media-encoders` (`WAV → MP3`, `WAV → OGG`)**:
   - `public/_headers` sets `connect-src 'self' blob:`, which blocks Vite-inlined `data:application/wasm;base64,...` fetches on Cloudflare Pages (`Failed to fetch` / `NetworkError`).
2. **`wawoff2` fails in browser & under CSP (`TTF → WOFF2`)**:
   - `wawoff2/compress.js` fails with `c is not a function` (CJS/ESM interop) locally and `call to Function() blocked by CSP` on `https://prismex.pages.dev`.
3. **`SVG → PNG` fails across all browsers**:
   - `createImageBitmap` does not decode `image/svg+xml` Blobs in Chromium/Firefox. Must rasterize via `HTMLImageElement` + `Canvas`.
4. **`TAR` input files are always rejected (`TAR → ZIP`)**:
   - `fileValidator.ts` only passes `file.slice(0, 64)` to `detectSignature`, but USTAR `TAR` magic (`ustar`) is at byte offset `257`.
5. **`CSV` / `TSV` rejected in Spreadsheets tab (`CSV → XLSX`)**:
   - `FORMAT_REGISTRY` assigns `CSV` and `TSV` to `Data`, so `fileValidator.ts` rejects them when uploaded in `Spreadsheets`.
6. **UI advertises unimplemented conversions (`getOutputOptions` in `src/utils/file.ts`)**:
   - `getOutputOptions` lists every format in `CATEGORIES[category]` instead of filtering by `isConversionImplemented(ext, fmt)` in `compatibilityMatrix.ts`.

## Machine-Readable Results

- [docs/reliability-chromium.json](reliability-chromium.json)
- [docs/reliability-firefox.json](reliability-firefox.json)
- [docs/reliability-webkit.json](reliability-webkit.json)
- [docs/CONVERSION-RELIABILITY-MATRIX.md](CONVERSION-RELIABILITY-MATRIX.md)
