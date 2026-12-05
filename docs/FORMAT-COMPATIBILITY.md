# PRISMEX Format Compatibility

## Implemented Conversions (Phase 03B)

| Input Format                                                  | Output Formats           | Adapter               | Notes                                                                                                                                                                               |
| ------------------------------------------------------------- | ------------------------ | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PNG, JPG, WEBP, AVIF, BMP, ICO, GIF (static), SVG (sanitized) | PNG, JPG, WEBP, BMP, ICO | `native-canvas-image` | Pure-TS 32-bit BGRA BMP encoder & PNG-in-ICO container codec; multi-resolution ICOs and animated GIF/WebP are rejected with clear errors; JPEG fills `#FFFFFF`; max 8192px / 32 MP. |

## Deferred / Planned Formats

| Category     | Formats                                      | Status                                                      |
| ------------ | -------------------------------------------- | ----------------------------------------------------------- |
| Images       | AVIF (encode), TIFF, GIF (encode), HEIC/HEIF | Planned (deferred to avoid heavy WASM bundles in Phase 03B) |
| Documents    | TXT, MD, HTML, PDF, DOCX, RTF                | Planned                                                     |
| Spreadsheets | XLSX, ODS, CSV, TSV                          | Planned                                                     |
| Data         | CSV, JSON, XML, YAML, TSV, TOML              | Planned                                                     |
| Audio        | WAV, MP3, FLAC, OGG, M4A, AAC                | Planned                                                     |
| Video        | MOV, MP4, WEBM, MKV, AVI                     | Planned                                                     |
| Archives     | TAR, ZIP, GZIP, 7Z                           | Planned                                                     |
| Fonts        | TTF, OTF, WOFF, WOFF2                        | Planned                                                     |
| Ebooks       | EPUB, MOBI                                   | Planned                                                     |
