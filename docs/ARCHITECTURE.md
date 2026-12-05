# PRISMEX Architecture

## Overview

PRISMEX is a client-side React + TypeScript + Vite application structured to keep UI presentation cleanly separated from future local conversion engines (WebAssembly, Canvas, WebCodecs, etc.).

## Directory Structure

```text
public/
  icons/               # Favicons and app icons
  logos/               # Prismex horizontal and core SVG logos
  manifest.webmanifest # Web app manifest
src/
  components/          # Modular, single-responsibility UI components
    CategoryTabs.tsx
    ConversionProgress.tsx
    ConversionSettings.tsx
    ConversionWorkspace.tsx
    Features.tsx
    FileDropzone.tsx
    FileQueue.tsx
    FileQueueItem.tsx
    Footer.tsx
    FormatSelector.tsx
    Header.tsx
    Hero.tsx
    MoreToolsMenu.tsx
    PrismaticAnimation.tsx
    ThemeToggle.tsx
  data/
    formats.ts         # Category definitions, format aliases, Gravipress URL, dialog copy
  hooks/
    useConversionPreview.ts # Queue state, category switching, settings, preview timer
    useTheme.ts        # Theme state & localStorage persistence
  styles/
    index.css          # Carbon Black dark theme, light theme, responsive layout
  test/
    setup.ts           # Vitest + Testing Library setup
    App.test.tsx       # Component & interaction tests
  types/
    conversion.ts      # Typed interfaces for categories, formats, queue, engine adapter
  utils/
    file.ts            # Extension parsing, size formatting, accept attribute helpers
  App.tsx              # Root application composition
  main.tsx             # ReactDOM entry point
```

## Engine Separation

`src/types/conversion.ts` defines `ConversionEngineAdapter`, `ConversionRequest`, `ConversionProgress`, `ConversionResult`, and `ConversionError`. Future conversion engines can implement `ConversionEngineAdapter` without modifying UI components.
