# PRISMEX Conversion Engine

## Overview

`src/engine/` provides a framework-agnostic, client-side conversion engine foundation:

- **Format Registry (`formatRegistry.ts`)**: Centralizes format IDs, display names, extensions, MIME types, categories, availability (`implemented`, `experimental`, `planned`), and `DEFAULT_ENGINE_LIMITS`.
- **Compatibility Matrix (`compatibilityMatrix.ts`)**: Tracks registered `ConversionPair` entries and prevents unimplemented conversions from being advertised as functional.
- **Signature Detector & File Validator (`signatureDetector.ts`, `fileValidator.ts`)**: Rejects empty files, oversized files, unsupported formats, and magic-byte signature mismatches.
- **Job Scheduler (`jobScheduler.ts`)**: Manages `queued`, `validating`, `ready`, `processing`, `completed`, `failed`, and `cancelled` states with bounded concurrency (`maxConcurrency: 2`), independent batch failure isolation, cancellation/stale-result filtering, and `URL.revokeObjectURL` cleanup.
- **Web Worker Infrastructure (`conversionWorker.ts`, `workerManager.ts`)**: Vite-compatible module worker protocol (`INIT`, `CONVERT`, `CANCEL`, `READY`, `PROGRESS`, `RESULT`, `ERROR`, `CANCELLED`) with transferable `ArrayBuffer` support, timeouts, and crash recovery.

## Configured Resource Limits

- **Max file size**: 100 MB (`104,857,600` bytes)
- **Max batch files**: 25 files
- **Max total batch size**: 500 MB
- **Max concurrency**: 2 concurrent jobs
- **Worker timeout**: 30,000 ms
