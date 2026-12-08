# Changelog

## [1.0.2] - 2026-12-08

### Added

- **Phase 15B.2 DOCX -> PDF**: Enabled `DOCX -> PDF` using local `docx-preview` layout rendering, `html2canvas` page rasterization, and `jspdf` assembly. The adapter reads `w:pgSz`/`w:pgMar`, preserves A4/Letter and portrait/landscape geometry, paginates long paragraphs and tables at line/row boundaries, honors explicit page breaks, and re-applies headers/footers plus `Page N of M` footers. The enabled matrix now contains 158 pairs per browser (Documents 14).

### Limitations

- DOCX -> PDF output is rasterized: text is not selectable/searchable, hyperlinks are not clickable, and exact Word pagination can differ because of font substitution, line breaking, and floating objects. PAGE/NUMPAGES fields are updated from cached field text only when the header/footer uses a standard `Page X of Y` layout.

## [1.0.1] - 2026-12-07

### Added

- **Phase 13H Reliability Gate**: Covered the missing `WAV -> AIFF` conversion and all 22 compressed-audio input pairs, with independent container validation and browser playback checks.
- **Runtime Capability Detection**: Probes AVIF decode, compressed audio decode, H.264/VP9/Opus/AAC encoding, and gates the UI so unavailable conversions are hidden or rejected with a format-specific message.
- **Audio/Video Integration Checks**: Verified batch ZIP download, individual downloads, cancellation, settings-change invalidation, offline audio WASM encoding, and service-worker cache replacement.
- **Reliability Matrix**: Recorded 157 enabled conversions per browser, plus three explicitly disabled pairs, in `docs/CONVERSION-RELIABILITY-MATRIX.md` and the `docs/reliability-*.json` files.
- **Local Audio WASM Encoding**: The MP3 (LAME) and OGG Vorbis codecs are now served from `public/wasm/` on the same origin, so audio encoding works under the production Content Security Policy both online and offline.

### Changed

- Reclassified `PNG -> AVIF`, `TTF -> WOFF2`, and `TTF -> OTF` from `FAIL` to `DISABLED`; these pairs are not selectable in the UI.
- Service-worker cache version is now `prismex-v2`; navigation and `/wasm/` requests use network-first replacement with an offline cache fallback.
- Compressed audio decode failures now surface `UNSUPPORTED_CONVERSION` with a format-specific message instead of a generic browser exception.
- Improved M4A/AAC signature detection and ISO BMFF audio container validation.
- Output options are filtered through the conversion matrix so unimplemented pairs are never advertised in the UI.

### Fixed

- **Images**: SVG inputs now rasterize through `HTMLImageElement` / `createImageBitmap`; animated GIF/WebP and multi-resolution ICO inputs are rejected with clear messages; AVIF input is gated on browser decode support.
- **Documents**: PDF text extraction and the WinAnsi-only PDF writer reject non-WinAnsi characters explicitly instead of emitting replacement glyphs; HTML is sanitized before conversion.
- **Spreadsheets**: CSV and TSV inputs are accepted in the Spreadsheets category so CSV/TSV to XLSX works; multi-sheet XLSX workbooks are rejected for single-sheet export.
- **Ebooks**: EPUB conversion preserves OPF spine order, extracts readable chapters only, and rejects DRM-protected containers.
- **Archives**: TAR signature detection uses the full 512-byte USTAR header and `ustar` magic, fixing false validation failures; TAR.GZ path traversal and symlink entries remain rejected.
- **Fonts**: TTF, OTF, and WOFF container conversion preserves font tables, glyphs, metrics, and `cmap`; WOFF2 and TrueType-to-CFF retargeting are disabled rather than partially implemented.
- **Video**: EBML containers validate WEBM and Matroska with the shared magic bytes; a missing WebCodecs encoder returns `UNSUPPORTED_CONVERSION`; only container remux targets are offered when no video encoder exists.
- **Audio**: Decode failures for compressed inputs surface `UNSUPPORTED_CONVERSION` with a format-specific message; `WAV` to `AIFF` and the compressed-audio input pairs are covered.
- Documented the WebKit limitation that leaves compressed audio and transcode-only video pairs `UNSUPPORTED` while compatible remux and PCM pairs still pass.
- Corrected phase reporting so production entries remain `UNVERIFIED` until an actual deployment is verified.

### Limitations

- `PNG` to `AVIF`, `TTF` to `WOFF2`, and `TTF` to `OTF` are disabled and not selectable.
- Playwright WebKit lacks `AudioContext`, AVIF decode, and WebCodecs media codecs in this environment, so 53 capability-gated pairs are recorded as `UNSUPPORTED` rather than failures.
- AIFF output is valid PCM but is not playable in Chromium or Firefox.
- PDF export is text-only and limited to WinAnsi; spreadsheet export is single-sheet; EPUB support extracts readable spine chapters without full visual formatting.
- Production matrix rows remain `UNVERIFIED` until a deployment is verified against the live site.

## [1.0.0] - 2026-12-05

### Added

- **Production Frontend Foundation**: React 19, TypeScript (strict), Vite, ESLint, Prettier, Vitest, and Playwright with preserved Carbon Black dark theme, light theme, and Prismatic Transmutation animation.
- **Conversion Engine**: Format registry, compatibility matrix, magic-byte file signature validation, module Web Worker protocol, and resource-aware `JobScheduler`.
- **Image Conversion**: `PNG`, `JPG`, `WEBP`, `AVIF` (decode), `BMP`, `ICO` (single-image), `GIF` (static), `SVG` (DOM-sanitized) to `PNG`, `JPG`, `WEBP`, `BMP`, `ICO`.
- **Data & Spreadsheets**: `JSON`, `CSV`, `TSV`, `XML`, `YAML`, `TOML`, and `XLSX` to `CSV`, `TSV`, `JSON` (with ZIP-bomb, XXE, prototype pollution, and formula injection protections).
- **Documents & Ebooks**: `TXT`, `MD`, `HTML`, `DOCX`, `PDF` (text extraction via `pdfjs-dist`), and `EPUB` (spine-ordered, DRM-rejecting).
- **Audio & Video**: `WAV`, `MP3`, `FLAC`, `OGG`, `M4A`, `AAC` to `WAV`, `AIFF`, `MP3`, `FLAC`, `OGG`; `MP4`, `MOV`, `WEBM`, `MKV` to `MP4`, `WEBM`, `MOV`, `MKV`, `WAV`, `AIFF`, `MP3`, `FLAC`, `OGG`.
- **Archives & Fonts**: `ZIP` / `TAR` / `GZIP` (`TAR.GZ`) and `TTF` / `OTF` / `WOFF` container conversion. `WOFF2` and `TTF -> OTF` were not implemented.
- **Batch Processing & Offline PWA**: Asynchronous batch `prismex-batch.zip` download, failed-job retry, versioned Service Worker (`public/sw.js`), and Cloudflare Pages security headers (`public/_headers`).
