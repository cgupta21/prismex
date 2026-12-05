# PRISMEX

PRISMEX is a local-first file converter frontend in the Gravipress tools ecosystem, built with React, TypeScript, and Vite.

> **Current Status (Phase 01):** Production frontend foundation with UI preview mode. The conversion engine is not yet implemented; simulated conversion previews are clearly labeled.

## Features

- **Carbon Black Dark Theme & Light Theme**: Preserves the approved Carbon Black dark palette (`#141414` page, `#191919` header/footer, `#202020` workspace, `#181818` upload area, `#FFC93C` accent) and light theme with `localStorage` persistence.
- **Prismatic Transmutation**: Animated geometric prism SVG reacting to the active queue's input/output formats, with `prefers-reduced-motion` support.
- **Multi-Category Workspace**: Supports Images, Documents, Data, Audio, Video, Archives, and Fonts with local file selection, drag-and-drop, per-file output format selection, quality slider, and metadata toggle.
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
```

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Development Roadmap](docs/DEVELOPMENT-ROADMAP.md)
- [Phase 01 Report](docs/PHASE-01-REPORT.md)
