# Third-Party Notices

PRISMEX bundles or lazy-loads the following open-source libraries locally (zero external CDNs):

| Package / component   | Version | License    | Purpose                                        | Source                                          |
| --------------------- | ------- | ---------- | ---------------------------------------------- | ----------------------------------------------- |
| `react` / `react-dom` | 19.3.1  | MIT        | UI rendering                                   | https://github.com/facebook/react               |
| `fflate`              | 0.8.3   | MIT        | ZIP, GZIP, and zlib compression/decompression  | https://github.com/101arrowz/fflate             |
| `pdfjs-dist`          | 6.5.438 | Apache-2.0 | Local PDF text extraction                      | https://github.com/mozilla/pdf.js               |
| `docx-preview`        | 0.3.7   | Apache-2.0 | DOCX layout rendering for DOCX → PDF           | https://github.com/VolodymyrBaydalka/docxjs     |
| `html2canvas`         | 1.4.1   | MIT        | Rasterizing rendered document pages            | https://github.com/niklasvh/html2canvas         |
| `jspdf`               | 4.2.1   | MIT        | Client-side PDF assembly                       | https://github.com/parallax/jsPDF               |
| `wasm-media-encoders` | 0.7.0   | MIT        | MP3 and OGG Vorbis WASM encoder wrapper        | https://github.com/arseneyr/wasm-media-encoders |
| `mediabunny`          | 1.66.5  | MPL-2.0    | WebCodecs media container muxing/transcoding   | https://github.com/Vanilagy/mediabunny          |
| `wawoff2`             | 2.0.1   | MIT        | WOFF2 WASM wrapper (WOFF2 conversion disabled) | https://github.com/fontello/wawoff2             |
| `@swc/helpers`        | 0.5.x   | MIT        | Runtime helpers bundled by the encoder wrapper | https://github.com/swc-project/swc              |

## Bundled WASM Codecs

`wasm-media-encoders` embeds the following codec implementations in `public/wasm/mp3.wasm` and `public/wasm/ogg.wasm`:

| Component          | Version | License           | Purpose             | Source                       |
| ------------------ | ------- | ----------------- | ------------------- | ---------------------------- |
| LAME               | 3.100   | LGPL-2.1-or-later | MP3 encoding        | https://lame.sourceforge.io/ |
| Xiph.Org libVorbis | 1.3.7   | BSD-3-Clause      | OGG Vorbis encoding | https://xiph.org/vorbis/     |

The LAME and libVorbis binaries are redistributed as part of the unmodified `wasm-media-encoders` package. Corresponding source is available from the projects linked above and from `https://github.com/arseneyr/wasm-media-encoders`.

## Test Fixtures

- `e2e/fixtures/phase13f/LiberationSans-Regular.ttf` is Liberation Sans, Copyright (c) 2007 Red Hat, Inc., distributed under the Liberation Fonts license. Its name table includes the license link `https://fedoraproject.org/wiki/Licensing/LiberationFontLicense`.
- `e2e/fixtures/phase13f/SourceCodePro-Regular.otf` is Source Code Pro, Copyright (c) 2023 Adobe, distributed under the SIL Open Font License 1.1.
- Phase 13G video fixtures are generated deterministically from the repository's own canvas/WebCodecs code and contain no third-party media. See `e2e/fixtures/phase13g/README.md`.
- Phase 13H audio fixtures are generated deterministically from the repository's own PCM code and WASM encoders. They contain no third-party recordings or music.

All other fixtures are self-authored test data and carry no separate redistribution obligations.
