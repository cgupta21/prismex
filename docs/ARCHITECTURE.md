# PRISMEX Architecture

## Overview

PRISMEX is a client-side React + TypeScript + Vite application structured to keep UI presentation cleanly separated from local conversion engines.

## Directory Structure

```text
public/
  icons/               # Favicons and app icons
  logos/               # Prismex horizontal and core SVG logos
  manifest.webmanifest # Web app manifest
src/
  components/          # Modular UI components
  data/
    formats.ts         # Category definitions, format aliases, Gravipress URL
  engine/              # Framework-agnostic conversion engine foundation
    compatibilityMatrix.ts
    conversionWorker.ts
    downloadUtils.ts
    errors.ts
    filenameUtils.ts
    fileValidator.ts
    formatRegistry.ts
    jobScheduler.ts
    outputValidator.ts
    signatureDetector.ts
    workerManager.ts
  hooks/
    useConversionEngine.ts # Connects React UI state to validation & JobScheduler
    useTheme.ts            # Theme state & localStorage persistence
  styles/
    index.css          # Carbon Black dark theme, light theme, responsive layout
  test/
    setup.ts           # Vitest + Testing Library setup
    App.test.tsx       # UI component & interaction tests
    engine.test.ts     # Engine validation, scheduler, and registry tests
  types/
    conversion.ts      # Shared types for UI, engine, worker, and adapters
  utils/
    file.ts            # Extension parsing, size formatting, accept attribute helpers
  App.tsx              # Root application composition
  main.tsx             # ReactDOM entry point
```
