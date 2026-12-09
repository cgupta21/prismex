# PRISMEX

[![License: MIT](https://img.shields.io/badge/License-MIT-FFC93C.svg)](LICENSE)

**Change format. Keep control.**

PRISMEX is a free, privacy-focused file converter that runs entirely in your browser. Convert documents, images, audio, video and more without uploading your files to a server or creating an account.

[Live Website](https://prismex.pages.dev/) · [Latest Release](https://github.com/cgupta21/prismex/releases/latest) · [Gravipress](https://gravipress.pages.dev/)

## Features

- 158 implemented conversion pairs across nine categories.
- Completely local browser processing.
- No registration, subscriptions or external file uploads.
- DOCX to PDF with layout preservation and automatic pagination.
- Individual and batch file conversion.
- Drag-and-drop file selection.
- Batch ZIP downloads.
- Runtime browser capability detection.
- Offline conversion after required assets are cached.
- Dark and light themes.
- Responsive interface.

## Supported Formats

| Category     | Formats                                  |
| ------------ | ---------------------------------------- |
| Images       | PNG, JPG, WEBP, AVIF, BMP, ICO, GIF, SVG |
| Documents    | TXT, MD, HTML, PDF, DOCX                 |
| Spreadsheets | XLSX, CSV, TSV, JSON                     |
| Data         | JSON, CSV, TSV, XML, YAML, TOML          |
| Audio        | WAV, MP3, FLAC, OGG, M4A, AAC, AIFF      |
| Video        | MP4, MOV, WEBM, MKV                      |
| Archives     | ZIP, TAR, TAR.GZ                         |
| Fonts        | TTF, OTF, WOFF                           |
| Ebooks       | EPUB, TXT, MD, HTML                      |

Not every format supports every input/output combination. Availability depends on the conversion engine and browser capabilities.

See the [Format Compatibility Guide](docs/FORMAT-COMPATIBILITY.md) for supported conversion directions and resource limits.

## DOCX to PDF

PRISMEX supports local DOCX to PDF conversion with:

- Automatic pagination.
- Portrait and landscape pages.
- Embedded images and logos.
- Tables, headers and footers.
- Unicode text where suitable fonts are available.
- Individual and batch conversion.

Generated PDFs are image-based. Text is not selectable or searchable, hyperlinks are not clickable, and advanced formatting may differ from Microsoft Word.

## Privacy

Files are processed locally on your device using browser-native APIs, WebAssembly and JavaScript conversion engines.

PRISMEX does not require a backend, database or external file-processing service.

## Technology Stack

- React
- TypeScript
- Vite
- WebAssembly
- WebCodecs
- Web Audio API
- Canvas API
- Service Workers
- Cloudflare Pages

## Getting Started

Use PRISMEX directly at https://prismex.pages.dev/

### Local Development

Use the Node.js version specified in `.nvmrc`.

```bash
git clone https://github.com/cgupta21/prismex.git
cd prismex
npm ci
npm run dev
```

### Available Commands

```bash
npm run dev
npm run build
npm run preview
npm run typecheck
npm run lint
npm run format:check
npm run test:run
npm run test:e2e
```

## Verification

PRISMEX v1.0.2 has been verified using Chromium, Firefox and WebKit.

- 90 passing unit tests.
- 36 passing DOCX to PDF browser tests.
- 3 successful live DOCX to PDF layout tests.
- Production-equivalent CSP verification.
- Browser-specific unsupported conversions documented separately.

Detailed results are available in the [Conversion Reliability Matrix](docs/CONVERSION-RELIABILITY-MATRIX.md).

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Conversion Engine](docs/CONVERSION-ENGINE.md)
- [Format Compatibility](docs/FORMAT-COMPATIBILITY.md)
- [Reliability Matrix](docs/CONVERSION-RELIABILITY-MATRIX.md)
- [Security Threat Model](docs/SECURITY-THREAT-MODEL.md)
- [Development History](docs/DEVELOPMENT-HISTORY.md)
- [Changelog](CHANGELOG.md)
- [Third-Party Notices](THIRD-PARTY-NOTICES.md)

## Related Project

[GRAVIPRESS](https://gravipress.pages.dev/) — Free, privacy-focused file compression.

## Developer

Developed by [Chandan Kumar Gupta](https://github.com/cgupta21).

## License

Original PRISMEX source code is licensed under the [MIT License](LICENSE). Third-party dependencies and bundled WASM codecs remain subject to their respective licenses; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

---

**PRISMEX — Change format. Keep control.**
