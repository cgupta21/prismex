# PRISMEX Format Compatibility

## Implemented Conversions

| Category     | Input Formats                                                 | Output Formats                                 | Adapter                       | Notes                                                                                                                                                          |
| ------------ | ------------------------------------------------------------- | ---------------------------------------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Images       | PNG, JPG, WEBP, AVIF, BMP, ICO, GIF (static), SVG (sanitized) | PNG, JPG, WEBP, BMP, ICO                       | `native-canvas-image`         | Pure-TS BMP & ICO codecs; animated GIF/WebP & multi-res ICO rejected; max 8192px / 32 MP.                                                                      |
| Data         | JSON, CSV, TSV, XML, YAML, TOML                               | JSON, CSV, TSV, XML, YAML, TOML                | `structured-data-adapter`     | Prototype pollution, XXE/DTD, unsafe YAML tags/aliases, and CSV formula injection blocked (negative numbers preserved); max 50,000 rows / 32 nesting depth.    |
| Spreadsheets | XLSX, CSV, TSV, JSON                                          | XLSX, CSV, TSV, JSON                           | `ooxml-xlsx-adapter`          | Lazy-loaded `fflate` (MIT, 6.15 kB gzip); 50 MB decompressed ZIP-bomb limit; multi-sheet XLSX rejected for single-sheet export.                                |
| Documents    | TXT, MD, HTML, DOCX, PDF                                      | TXT, MD, HTML, PDF, DOCX                       | `document-conversion-adapter` | DOM-sanitized HTML; PDF 1.4 writer; lazy-loaded `pdfjs-dist` (Apache-2.0) for PDF → TXT; lazy-loaded `fflate` for DOCX.                                        |
| Ebooks       | EPUB, TXT, MD, HTML                                           | EPUB, TXT, HTML                                | `epub-ebook-adapter`          | Lazy-loaded `fflate`; preserves OPF spine ordering; rejects DRM (`META-INF/encryption.xml`).                                                                   |
| Audio        | WAV, MP3, FLAC, OGG, M4A, AAC                                 | WAV, AIFF, MP3, FLAC, OGG                      | `web-audio-pcm-adapter`       | Pure-TS WAV/AIFF/FLAC PCM codecs + lazy-loaded `wasm-media-encoders` (MIT, 290.94 kB gzip) for MP3 & OGG Vorbis; max 600s / 128 MB PCM.                        |
| Video        | MP4, MOV, WEBM, MKV                                           | MP4, WEBM, MOV, MKV, WAV, AIFF, MP3, FLAC, OGG | `mediabunny-webcodecs-video`  | Lazy-loaded `mediabunny` (MPL-2.0, 202.58 kB gzip) with WebCodecs remuxing/transcoding + audio extraction via existing PCM/WASM encoders; max 600s duration.   |
| Archives     | ZIP, TAR, GZIP (incl. TAR.GZ)                                 | ZIP, TAR, GZIP (TAR.GZ)                        | `archive-fflate-tar-adapter`  | Lazy-loaded `fflate` (MIT, 6.82 kB gzip) + USTAR TAR codec; path traversal & symlink/hardlink rejection; 50 MB decompressed / 1,000 entry limits.              |
| Fonts        | TTF, OTF, WOFF, WOFF2                                         | TTF, OTF, WOFF, WOFF2                          | `font-woff-sfnt-adapter`      | SFNT ↔ WOFF 1.0 (`fflate` zlib) & WOFF2 (lazy-loaded `wawoff2`, MIT); preserves font tables, glyphs, metrics & `cmap`; rejects `TTF ↔ OTF` outline conversion. |

## Deferred / Planned Formats

| Category     | Formats                                      | Status  |
| ------------ | -------------------------------------------- | ------- |
| Images       | AVIF (encode), TIFF, GIF (encode), HEIC/HEIF | Planned |
| Spreadsheets | XLS, ODS                                     | Planned |
| Documents    | RTF, ODT, DOC                                | Planned |
| Ebooks       | MOBI, AZW, AZW3                              | Planned |
| Audio        | Opus, AAC/M4A (encode), WMA                  | Planned |
| Video        | AVI, M4V, MPEG, WMV, FLV                     | Planned |
| Archives     | 7Z, RAR                                      | Planned |
| Fonts        | TTF ↔ OTF outline conversion                 | Planned |
