# PRISMEX Security Threat Model

## Scope

All file processing runs locally in the user's browser. No files, metadata, or analytics are transmitted to external servers. The production build is served with a restrictive Content Security Policy and a same-origin service worker.

## Mitigated Threats

| Threat                                              | Component                                                                     | Mitigation                                                                                                                                                             | Status   |
| --------------------------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| ZIP / GZIP / XLSX / DOCX / EPUB decompression bombs | `archiveAdapter.ts`, `xlsxAdapter.ts`, `documentAdapter.ts`, `epubAdapter.ts` | Streaming `Gunzip` & `unzipSync` `filter` enforce `50 MB` decompressed limit during extraction.                                                                        | Verified |
| Archive path traversal & symlinks                   | `tarCodec.ts`, `archiveAdapter.ts`                                            | `validateArchivePath` rejects `..`, `/`, and drive prefixes; `decodeTar` rejects `typeflag` `1` & `2`.                                                                 | Verified |
| Malicious SVG & HTML active content                 | `canvasImageAdapter.ts`, `documentAdapter.ts`                                 | `DOMParser` sanitization strips `<script>`, `<foreignObject>`, `<iframe>`, `<object>`, `<embed>`, `on*`, and `javascript:` / external URLs.                            | Verified |
| XML External Entities (XXE) & DTD                   | `structuredDataAdapter.ts`, `documentAdapter.ts`                              | Rejects `<!DOCTYPE` and `<!ENTITY` declarations before parsing.                                                                                                        | Verified |
| Prototype pollution                                 | `structuredDataAdapter.ts`                                                    | `sanitizeObject` strips `__proto__`, `constructor`, and `prototype` keys.                                                                                              | Verified |
| Spreadsheet formula injection                       | `structuredDataAdapter.ts`, `xlsxAdapter.ts`                                  | `sanitizeFormulaCell` prefixes `=`, `+`, `@`, `\t`, `\r`, and non-numeric `-` with `'`.                                                                                | Verified |
| Oversized decoded images                            | `canvasImageAdapter.ts`                                                       | Enforces `8192 px` max dimension and `32 MP` max decoded pixels; closes `ImageBitmap` in `finally`.                                                                    | Verified |
| Oversized font tables                               | `woffCodec.ts`                                                                | Enforces `numTables <= 128` and `50 MB` max SFNT size before allocation.                                                                                               | Verified |
| Unavailable codec selected in the UI                | `capabilities.ts`, `file.ts`, `useConversionEngine.ts`                        | Runtime probes gate output options, accepted input types, and upload validation. Unsupported inputs receive a format-specific error.                                   | Verified |
| Dynamic code generation in WASM modules             | `fontAdapter.ts`, `woffCodec.ts`, production CSP                              | WOFF2 conversion is disabled. The CSP allows `'wasm-unsafe-eval'` but not `'unsafe-eval'`, so modules that require `Function()` are not loaded into a conversion path. | Verified |
| Stale application or codec assets after deployment  | `public/sw.js`                                                                | Cache version `prismex-v2`; old cache keys are deleted on activation; navigation and `/wasm/` use network-first with an offline fallback.                              | Verified |
| Cross-origin or non-GET service-worker fetches      | `public/sw.js`                                                                | The fetch handler returns for non-GET requests and for URLs outside the service-worker origin.                                                                         | Verified |
| MIME confusion / active content                     | `scripts/csp-server.cjs`, `public/_headers`                                   | `X-Content-Type-Options: nosniff`, explicit MIME types, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, and `object-src 'none'`.                                    | Verified |

## Content Security Policy

Production responses set:

```text
default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self' blob: data:; worker-src 'self' blob:; connect-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'
```

The `'wasm-unsafe-eval'` allowance is limited to compiling the locally served MP3 and OGG WASM encoders. It does not permit JavaScript `eval()` or `new Function()`. WOFF2 remains disabled because `wawoff2` requires that broader capability.

## Local Codec Assets

- MP3 and OGG codec binaries are served from `public/wasm/` on the same origin; no CDN or third-party runtime fetch is used.
- The service worker replaces `/wasm/` assets network-first so a new deployment cannot leave an old codec binary paired with new application code.
- Codec binaries are only invoked after a user selects an applicable conversion. The browser still enforces its own WebCodecs and Web Audio capability checks.
- `wasm-media-encoders` bundles LAME and libVorbis. Their notices and source links are recorded in `THIRD-PARTY-NOTICES.md`.

## Residual Risks

- Browser codec implementations remain part of the trusted computing base. A browser decoder vulnerability is outside PRISMEX's control.
- Decompression and row/size limits reduce denial-of-service risk but do not make untrusted files safe for other applications.
- PDF output is text-only and limited to WinAnsi; it is not a signed or encrypted document format.
- The service worker caches only same-origin application and codec assets. Offline behavior depends on the browser retaining that cache.
- No production deployment was performed in Phase 13H, so production security headers and cache replacement remain `UNVERIFIED` until deployed.
