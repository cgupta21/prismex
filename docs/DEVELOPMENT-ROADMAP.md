# PRISMEX Development Roadmap

## Phase 01 — Production Frontend Foundation (Complete)

- Migrated approved UI to React, TypeScript, and Vite.
- Configured strict TypeScript, ESLint, Prettier, and Vitest.
- Preserved Carbon Black dark theme, light theme, layout, and Prismatic Transmutation animation.

## Phase 02 — Conversion Engine Foundation (Complete)

- Implemented `src/engine/` with format registry, compatibility matrix, magic-byte signature detection, file/output validation, safe filename generation, Web Worker protocol, and bounded-concurrency `JobScheduler`.

## Phase 03 — Image Conversion Engine (Complete)

- Implemented `CanvasImageAdapter` (`src/engine/adapters/image/canvasImageAdapter.ts`) for PNG, JPG, WEBP, BMP, GIF, and sanitized SVG → PNG, JPG, WEBP.
- Enforced 8192px / 32 MP decoded-pixel limits, `ImageBitmap.close()` cleanup, and `#FFFFFF` background fill for JPEG.
- Integrated converted file size and download links into `FileQueueItem`.

## Phase 04 — Document, Data & Extended Codec Adapters (Planned)

- Implement client-side document/data format conversions (CSV/JSON/YAML/Markdown/HTML).
- Evaluate lightweight WASM codecs for AVIF, TIFF, ICO, Audio, Video, and Archives.
