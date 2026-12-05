# PRISMEX Format Compatibility

## Implemented Conversions

| Category     | Input Formats                                                 | Output Formats                  | Adapter                   | Notes                                                                                                                                                           |
| ------------ | ------------------------------------------------------------- | ------------------------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Images       | PNG, JPG, WEBP, AVIF, BMP, ICO, GIF (static), SVG (sanitized) | PNG, JPG, WEBP, BMP, ICO        | `native-canvas-image`     | Pure-TS BMP & ICO codecs; animated GIF/WebP & multi-res ICO rejected; max 8192px / 32 MP.                                                                       |
| Data         | JSON, CSV, TSV, XML, YAML, TOML                               | JSON, CSV, TSV, XML, YAML, TOML | `structured-data-adapter` | Prototype pollution, XXE/DTD, unsafe YAML tags/aliases, and CSV formula injection blocked (negative numbers preserved); max 50,000 rows / 32 nesting depth.     |
| Spreadsheets | XLSX, CSV, TSV, JSON                                          | XLSX, CSV, TSV, JSON            | `ooxml-xlsx-adapter`      | Lazy-loaded `fflate` (MIT, 6.15 kB gzip); 50 MB decompressed ZIP-bomb limit; multi-sheet XLSX rejected for single-sheet export; formulas/macros never executed. |

## Deferred / Planned Formats

| Category     | Formats                                      | Status  |
| ------------ | -------------------------------------------- | ------- |
| Images       | AVIF (encode), TIFF, GIF (encode), HEIC/HEIF | Planned |
| Spreadsheets | XLS, ODS                                     | Planned |
| Documents    | TXT, MD, HTML, PDF, DOCX, RTF                | Planned |
| Audio        | WAV, MP3, FLAC, OGG, M4A, AAC                | Planned |
| Video        | MOV, MP4, WEBM, MKV, AVI                     | Planned |
| Archives     | TAR, ZIP, GZIP, 7Z                           | Planned |
| Fonts        | TTF, OTF, WOFF, WOFF2                        | Planned |
| Ebooks       | EPUB, MOBI                                   | Planned |
