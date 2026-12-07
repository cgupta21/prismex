# PRISMEX — Phase 13B: Core Conversion Reliability Repairs Report

## Fixed Defects

1. **Single Source of Truth for Output Options (`src/utils/file.ts`)**:
   - Filtered `getOutputOptions(category, filename)` using `isConversionImplemented(ext, fmt)` so unimplemented pairs (`PNG → AVIF`, `TTF → OTF`, etc.) are never advertised in the UI dropdown.
2. **SVG Rasterization (`src/engine/adapters/image/canvasImageAdapter.ts`)**:
   - Added `HTMLImageElement` + `URL.createObjectURL` + `img.decode()` + `createImageBitmap(img)` rasterization for `SVG` inputs, revoking the object URL in `finally`.
3. **CSV & TSV in Spreadsheets (`src/engine/fileValidator.ts`)**:
   - Allowed `CSV` and `TSV` inputs when `expectedCategory === 'Spreadsheets'` so `CSV → XLSX` and `TSV → XLSX` work cleanly.
4. **TAR Signature Detection (`src/engine/fileValidator.ts`, `src/engine/signatureDetector.ts`)**:
   - Increased header slice to `512` bytes and added USTAR `ustar` magic detection at offset `257` so `.tar` inputs validate cleanly.
5. **Reliability Matrix Synchronization (`e2e/reliability-matrix.spec.ts`)**:
   - Updated wait strategy to `waitUntil: 'load'` and explicit category-button readiness.

## Remaining Items (Deferred to Phase 13C / 13D)

- Production CSP `connect-src` for `wasm-media-encoders` (`WAV → MP3`, `WAV → OGG`) and `wawoff2` (`TTF → WOFF2`) were intentionally not modified in Phase 13B per phase restrictions.

## Verification Results

- `npm run format:check`: Passed
- `npm run typecheck`: Passed (`tsc --noEmit`)
- `npm run lint`: Passed (`eslint .`)
- `npm run test:run`: Passed (`62/62` tests across 12 files)
- `npm run build`: Passed (`dist/` built in 4.03s)
- `npx playwright test e2e/prismex.spec.ts --reporter=list`: Passed (`27/27` across `chromium`, `firefox`, and `webkit`)
