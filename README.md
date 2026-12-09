# PRISMEX

PRISMEX is a local-first file converter frontend in the Gravipress tools ecosystem, built with React, TypeScript, and Vite.

- **Live Demo:** https://prismex.pages.dev/

> **Current Status (Phase 15C, v1.0.2):** The conversion engine, batch workflow, offline PWA, and browser reliability matrix are implemented. All processing runs locally in the browser; no files are uploaded to a server. v1.0.2 adds layout-preserving `DOCX → PDF` for 158 enabled conversion pairs per browser. DOCX → PDF output is image-based: text is not selectable or searchable, hyperlinks are not clickable, and pagination can differ from Microsoft Word because of font substitution and floating objects.

## Features

- **Carbon Black Dark Theme & Light Theme**: Preserves the approved Carbon Black dark palette (`#141414` page, `#191919` header/footer, `#202020` workspace, `#181818` upload area, `#FFC93C` accent) and light theme with `localStorage` persistence.
- **Prismatic Transmutation**: Animated geometric prism SVG reacting to the active queue's input/output formats, with `prefers-reduced-motion` support.
- **Multi-Category Workspace**: Images, Documents, Spreadsheets, Data, Audio, Video, Archives, Fonts, and Ebooks with local file selection, drag-and-drop, per-file output selection, quality controls, and metadata handling.
- **Runtime Capability Gating**: The UI probes AVIF decoding, compressed audio decoding, and WebCodecs encoders at startup. Conversions the current browser cannot perform are hidden or rejected with a specific message instead of failing during conversion.
- **Layout-Preserving DOCX → PDF**: Renders DOCX locally with `docx-preview`, honors `w:pgSz`/`w:pgMar`, paginates long content, keeps headers/footers, and supports mixed portrait/landscape sections. Output pages are rasterized.
- **Batch Processing & Offline PWA**: Batch ZIP download, individual downloads, cancellation, settings-change invalidation, versioned service-worker caches, and offline conversion from cached application and codec assets.
- **More Tools Menu**: Links to [Gravipress](https://gravipress.pages.dev/) and marks Prismex as the current application.

## Commands

```bash
npm run dev          # Start Vite dev server
npm run build        # Typecheck and build production bundle to dist/
npm run preview      # Preview production build locally
npm run typecheck    # Run strict TypeScript check (tsc --noEmit)
npm run lint         # Run ESLint
npm run format       # Format codebase with Prettier
npm run format:check # Verify Prettier formatting
npm run test:run     # Run Vitest unit/component tests
npm run test:e2e     # Run the Playwright application regression
```

Browser reliability suites use dedicated Playwright configs (`playwright.phase13e.config.ts` through `playwright.phase15a.config.ts`) and the local CSP server in `scripts/csp-server.cjs`.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Conversion Engine](docs/CONVERSION-ENGINE.md)
- [Development History](docs/DEVELOPMENT-HISTORY.md)
- [Conversion Reliability Matrix](docs/CONVERSION-RELIABILITY-MATRIX.md)
- [Format Compatibility](docs/FORMAT-COMPATIBILITY.md)
- [Security Threat Model](docs/SECURITY-THREAT-MODEL.md)
- [Third-Party Notices](THIRD-PARTY-NOTICES.md)
