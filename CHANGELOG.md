# Changelog

## [1.0.0] - 2026-12-05

### Added

- **Production Frontend Foundation**: React 19, TypeScript (strict), Vite, ESLint, Prettier, Vitest, and Playwright with preserved Carbon Black dark theme, light theme, and Prismatic Transmutation animation.
- **Conversion Engine**: Format registry, compatibility matrix, magic-byte file signature validation, module Web Worker protocol, and resource-aware `JobScheduler`.
- **Image Conversion**: `PNG`, `JPG`, `WEBP`, `AVIF` (decode), `BMP`, `ICO` (single-image), `GIF` (static), `SVG` (DOM-sanitized) → `PNG`, `JPG`, `WEBP`, `BMP`, `ICO`.
- **Data & Spreadsheets**: `JSON`, `CSV`, `TSV`, `XML`, `YAML`, `TOML`, and `XLSX` ↔ `CSV`, `TSV`, `JSON` (with ZIP-bomb, XXE, prototype pollution, and formula injection protections).
- **Documents & Ebooks**: `TXT`, `MD`, `HTML`, `DOCX`, `PDF` (text extraction via `pdfjs-dist`), and `EPUB` (spine-ordered, DRM-rejecting).
- **Audio & Video**: `WAV`, `MP3`, `FLAC`, `OGG`, `M4A`, `AAC` → `WAV`, `AIFF`, `MP3`, `FLAC`, `OGG`; `MP4`, `MOV`, `WEBM`, `MKV` → `MP4`, `WEBM`, `MOV`, `MKV`, `WAV`, `AIFF`, `MP3`, `FLAC`, `OGG`.
- **Archives & Fonts**: `ZIP ↔ TAR ↔ GZIP` (`TAR.GZ`) and `TTF`/`OTF`/`WOFF`/`WOFF2` container conversion.
- **Batch Processing & Offline PWA**: Asynchronous batch `prismex-batch.zip` download, failed-job retry, versioned Service Worker (`public/sw.js`), and Cloudflare Pages security headers (`public/_headers`).
