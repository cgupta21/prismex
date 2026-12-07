# PRISMEX Format Compatibility

## Implemented Conversions

| Category     | Input Formats                                                 | Output Formats                                 | Adapter                       | Notes                                                                                                                                                                                                                |
| ------------ | ------------------------------------------------------------- | ---------------------------------------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Images       | PNG, JPG, WEBP, AVIF, BMP, ICO, GIF (static), SVG (sanitized) | PNG, JPG, WEBP, BMP, ICO                       | `native-canvas-image`         | Pure-TS BMP & ICO codecs; animated GIF/WebP & multi-res ICO rejected; max 8192px / 32 MP. AVIF input requires browser AVIF decode; AVIF output is disabled.                                                          |
| Data         | JSON, CSV, TSV, XML, YAML, TOML                               | JSON, CSV, TSV, XML, YAML, TOML                | `structured-data-adapter`     | Prototype pollution, XXE/DTD, unsafe YAML tags/aliases, and CSV formula injection blocked (negative numbers preserved); max 50,000 rows / 32 nesting depth.                                                          |
| Spreadsheets | XLSX, CSV, TSV, JSON                                          | XLSX, CSV, TSV, JSON                           | `ooxml-xlsx-adapter`          | Lazy-loaded `fflate`; 50 MB decompressed ZIP-bomb limit; multi-sheet XLSX rejected for single-sheet export.                                                                                                          |
| Documents    | TXT, MD, HTML, DOCX, PDF                                      | TXT, MD, HTML, PDF, DOCX                       | `document-conversion-adapter` | DOM-sanitized HTML; PDF 1.4 writer limited to WinAnsi text; lazy-loaded `pdfjs-dist` for PDF -> TXT; lazy-loaded `fflate` for DOCX.                                                                                  |
| Ebooks       | EPUB, TXT, MD, HTML                                           | EPUB, TXT, HTML                                | `epub-ebook-adapter`          | Lazy-loaded `fflate`; preserves OPF spine ordering; rejects DRM (`META-INF/encryption.xml`).                                                                                                                         |
| Audio        | WAV, MP3, FLAC, OGG, M4A, AAC                                 | WAV, AIFF, MP3, FLAC, OGG                      | `web-audio-pcm-adapter`       | Pure-TS WAV/AIFF/FLAC PCM codecs + lazy-loaded `wasm-media-encoders` for MP3 and OGG Vorbis; compressed inputs require `AudioContext.decodeAudioData`; WAV uses the built-in PCM path; max 600s / 128 MB PCM.        |
| Video        | MP4, MOV, WEBM, MKV                                           | MP4, WEBM, MOV, MKV, WAV, AIFF, MP3, FLAC, OGG | `mediabunny-webcodecs-video`  | Lazy-loaded `mediabunny` with WebCodecs remuxing/transcoding + audio extraction via the PCM/WASM encoders; max 600s. Encoder-dependent targets are hidden when the browser lacks the required codec.                 |
| Archives     | ZIP, TAR, GZIP (incl. TAR.GZ)                                 | ZIP, TAR, GZIP (TAR.GZ)                        | `archive-fflate-tar-adapter`  | Lazy-loaded `fflate` + USTAR TAR codec; path traversal & symlink/hardlink rejection; 50 MB decompressed / 1,000 entry limits.                                                                                        |
| Fonts        | TTF, OTF, WOFF                                                | TTF, OTF, WOFF                                 | `font-woff-sfnt-adapter`      | SFNT <-> WOFF 1.0 (`fflate` zlib); preserves font tables, glyphs, metrics & `cmap`; rejects cross-outline `TTF <-> OTF` conversion. WOFF2 is disabled because its encoder needs CSP-blocked dynamic code generation. |

## Runtime Capability Gating

The UI probes the current browser before presenting output choices. If a probe fails, the pair is hidden or the uploaded input is rejected with a specific message instead of being queued and failing later.

| Capability              | Affected conversions                                                  | Fallback behavior                                                                  |
| ----------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| AVIF image decode       | AVIF -> PNG/JPG/WEBP/BMP/ICO                                          | AVIF input is rejected with an AVIF-specific message.                              |
| Compressed audio decode | MP3/FLAC/OGG/M4A/AAC -> WAV/AIFF/MP3/FLAC/OGG; video audio extraction | Compressed audio inputs and audio outputs are hidden; WAV input remains available. |
| H.264 video encode      | MP4/MOV transcode targets                                             | Only container remux targets are offered when no video encoder is available.       |
| VP9 + Opus encode       | WEBM output                                                           | WEBM output is hidden unless both encoders are present.                            |
| WebCodecs remux support | MP4/MOV/MKV/WEBM container changes                                    | Unsupported container pairs are recorded as `UNSUPPORTED`.                         |

## Verification

The current reliability evidence is recorded in [CONVERSION-RELIABILITY-MATRIX.md](CONVERSION-RELIABILITY-MATRIX.md). Phase 13H reports 157 enabled pairs per browser, plus three disabled pairs:

- `PNG -> AVIF`: no tested browser provides a canvas AVIF encoder.
- `TTF -> WOFF2`: the WOFF2 encoder uses dynamic code generation blocked by the production CSP.
- `TTF -> OTF`: retargeting TrueType outlines to CFF outlines is not implemented.

## Deferred / Planned Formats

| Category     | Formats                                               | Status  |
| ------------ | ----------------------------------------------------- | ------- |
| Images       | AVIF (encode), TIFF, GIF (encode), HEIC/HEIF          | Planned |
| Spreadsheets | XLS, ODS                                              | Planned |
| Documents    | RTF, ODT, DOC                                         | Planned |
| Ebooks       | MOBI, AZW, AZW3                                       | Planned |
| Audio        | Opus, AAC/M4A (encode), WMA                           | Planned |
| Video        | AVI, M4V, MPEG, WMV, FLV                              | Planned |
| Archives     | 7Z, RAR                                               | Planned |
| Fonts        | WOFF2 encode/decode, `TTF <-> OTF` outline conversion | Planned |
