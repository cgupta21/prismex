# PRISMEX Development Roadmap

## Phase 01 — Production Frontend Foundation (Complete)
- Migrate approved static UI to React, TypeScript, and Vite.
- Configure strict TypeScript, ESLint, Prettier, and Vitest.
- Preserve Carbon Black dark theme, light theme, layout, and Prismatic Transmutation animation.
- Define typed interfaces for future conversion engine adapters.

## Phase 02 — Image & Document Conversion Engines (Planned)
- Implement browser-based image conversion (Canvas / WebAssembly codecs).
- Implement client-side document/data format conversions (CSV/JSON/YAML/Markdown/HTML).
- Wire `ConversionEngineAdapter` to `useConversion` hook with real progress and file downloads.

## Phase 03 — Media, Archives & PWA Enhancements (Planned)
- Evaluate WebAssembly / WebCodecs support for Audio, Video, and Archives.
- Add offline-ready service worker caching and batch ZIP download.
