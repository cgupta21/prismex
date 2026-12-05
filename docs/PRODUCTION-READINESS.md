# PRISMEX Production Readiness

## Dependency & License Audit

`npm audit --omit=dev` reported **0 vulnerabilities** across all production dependencies:

- `react`, `react-dom`: MIT
- `fflate`: MIT (lazy-loaded)
- `pdfjs-dist`: Apache-2.0 (lazy-loaded)
- `wasm-media-encoders`: MIT (lazy-loaded)
- `mediabunny`: MPL-2.0 (lazy-loaded)
- `wawoff2`: MIT (lazy-loaded)

## Privacy Verification

- Zero external uploads, zero analytics, zero external CDNs.
- Theme preference (`dark` / `light`) is the only value stored in `localStorage`.

## Cloudflare Pages Asset Limit

Every generated asset in `dist/` is well below Cloudflare Pages' `25 MiB` individual static asset limit (largest single file is `pdf.worker.min.mjs` at `1.27 MB`).
