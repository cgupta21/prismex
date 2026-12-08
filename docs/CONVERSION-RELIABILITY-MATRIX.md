# PRISMEX Conversion Reliability Matrix

Updated by Phase 15B.2. Local Phase 13E/13F/13G/13H evidence remains unchanged. Phase 14B reran the priority historically failing pairs and the full Phase 13E/13F/13G/13H conversion matrices plus integration/app checks against the live production deployment at `https://prismex.pages.dev` (commit `9aecdf21ca6800ddcee38ceec9b7f3c3ea5a141c`). Downloaded outputs were validated with the same container parsers/validators used for local verification. Phase 15B.2 adds local `DOCX → PDF` verification; it did not deploy.

Phase 13H adds the missing `WAV → AIFF` pair and all 22 compressed-audio input pairs. It also reclassifies the three unimplemented pairs (`PNG → AVIF`, `TTF → WOFF2`, `TTF → OTF`) from `FAIL` to `DISABLED`. No production deployment was performed.

Phase 15B.2 enables `DOCX → PDF`. The adapter reads `w:pgSz`/`w:pgMar`, preserves A4/Letter/landscape page geometry, paginates flow content at text-line and table-row boundaries, honors explicit page breaks, and assembles locally rasterized PDF pages. No production deployment was performed in Phase 15B.2, so this pair is verified locally only.

The enabled matrix contains 158 pairs per browser: Audio 26, Images 35, Video 32, Documents 14, Ebooks 5, Spreadsheets 6, Data 30, Archives 6, and Fonts 4. The JSON reliability files now contain 161 local rows and 161 production rows per browser: the local `DOCX → PDF` row is PASS, and its production row remains UNVERIFIED until live deployment verification.

## Current Summary

| Scope                                         | Chromium                           | Firefox                            | WebKit                                             |
| --------------------------------------------- | ---------------------------------- | ---------------------------------- | -------------------------------------------------- |
| Phase 13E local pairs (24 per browser)        | 24 PASS, 0 FAIL                    | 24 PASS, 0 FAIL                    | 24 PASS, 0 FAIL                                    |
| Phase 13E edge/error checks (3 per browser)   | 3 PASS                             | 3 PASS                             | 3 PASS                                             |
| Phase 13F local pairs (60 per browser)        | 60 PASS, 0 FAIL                    | 60 PASS, 0 FAIL                    | 55 PASS, 5 UNSUPPORTED                             |
| Phase 13F edge/error checks (12 per browser)  | 12 PASS                            | 12 PASS                            | 12 PASS                                            |
| Phase 13G local pairs (32 per browser)        | 32 PASS, 0 FAIL                    | 32 PASS, 0 FAIL                    | 6 PASS, 26 UNSUPPORTED                             |
| Phase 13H local pairs (23 per browser)        | 23 PASS, 0 FAIL                    | 23 PASS, 0 FAIL                    | 1 PASS, 22 UNSUPPORTED                             |
| All local pairs (161 per browser)             | 158 PASS, 3 DISABLED               | 158 PASS, 3 DISABLED               | 105 PASS, 53 UNSUPPORTED, 3 DISABLED               |
| All production matrix pairs (161 per browser) | 157 PASS, 3 DISABLED, 1 UNVERIFIED | 157 PASS, 3 DISABLED, 1 UNVERIFIED | 104 PASS, 53 UNSUPPORTED, 3 DISABLED, 1 UNVERIFIED |
| Phase 15B.2 `DOCX → PDF` (1 per browser)      | PASS                               | PASS                               | PASS                                               |

Phase 14B verified the deployed v1.0.1 build on https://prismex.pages.dev (commit 9aecdf21ca6800ddcee38ceec9b7f3c3ea5a141c). Production now matches the retained local 13E–13H outcome: Chromium/Firefox 157 PASS + 3 DISABLED; WebKit 104 PASS + 53 UNSUPPORTED + 3 DISABLED. `DOCX → PDF` is a Phase 15B.2 local addition and is not part of the deployed production matrix yet. The four historical production failures (`SVG -> PNG`, `WAV -> MP3`, `WAV -> OGG`, `TAR -> ZIP`) pass in all three browsers with validated downloads. WebKit UNSUPPORTED entries are browser capability limits confirmed by runtime gating, not conversion defects.

The 3 disabled pairs are not selectable in the UI and are recorded as DISABLED, not FAIL. The 5 WebKit image UNSUPPORTED entries are AVIF inputs: Playwright's WebKit build cannot decode AVIF in this environment, while Chromium and Firefox decode and convert the same file. Phase 13G contributes 26 WebKit video UNSUPPORTED entries: 20 audio-extraction pairs have no audio decoder, and 6 transcode-only pairs have no video encoder. Phase 13H contributes 22 WebKit audio UNSUPPORTED entries because the same Playwright build has no AudioContext/decodeAudioData; WAV → AIFF still passes through the local PCM path. All UNSUPPORTED pairs are hidden or rejected by runtime capability detection rather than being allowed to fail.

## Phase 13E Local Results

| Category     | Pair        | Chromium | Firefox | WebKit | Production |
| ------------ | ----------- | -------- | ------- | ------ | ---------- |
| Documents    | TXT → MD    | PASS     | PASS    | PASS   | PASS       |
| Documents    | TXT → HTML  | PASS     | PASS    | PASS   | PASS       |
| Documents    | TXT → PDF   | PASS     | PASS    | PASS   | PASS       |
| Documents    | TXT → DOCX  | PASS     | PASS    | PASS   | PASS       |
| Documents    | MD → TXT    | PASS     | PASS    | PASS   | PASS       |
| Documents    | MD → HTML   | PASS     | PASS    | PASS   | PASS       |
| Documents    | MD → PDF    | PASS     | PASS    | PASS   | PASS       |
| Documents    | MD → DOCX   | PASS     | PASS    | PASS   | PASS       |
| Documents    | HTML → TXT  | PASS     | PASS    | PASS   | PASS       |
| Documents    | HTML → MD   | PASS     | PASS    | PASS   | PASS       |
| Documents    | DOCX → TXT  | PASS     | PASS    | PASS   | PASS       |
| Documents    | DOCX → HTML | PASS     | PASS    | PASS   | PASS       |
| Documents    | PDF → TXT   | PASS     | PASS    | PASS   | PASS       |
| Spreadsheets | CSV → XLSX  | PASS     | PASS    | PASS   | PASS       |
| Spreadsheets | TSV → XLSX  | PASS     | PASS    | PASS   | PASS       |
| Spreadsheets | JSON → XLSX | PASS     | PASS    | PASS   | PASS       |
| Spreadsheets | XLSX → CSV  | PASS     | PASS    | PASS   | PASS       |
| Spreadsheets | XLSX → TSV  | PASS     | PASS    | PASS   | PASS       |
| Spreadsheets | XLSX → JSON | PASS     | PASS    | PASS   | PASS       |
| Ebooks       | EPUB → TXT  | PASS     | PASS    | PASS   | PASS       |
| Ebooks       | EPUB → HTML | PASS     | PASS    | PASS   | PASS       |
| Ebooks       | TXT → EPUB  | PASS     | PASS    | PASS   | PASS       |
| Ebooks       | MD → EPUB   | PASS     | PASS    | PASS   | PASS       |
| Ebooks       | HTML → EPUB | PASS     | PASS    | PASS   | PASS       |

### What Was Validated

- Documents: UTF-8 text integrity, headings, paragraphs, lists, multiline content, special characters, DOCX OOXML structure/XML validity, PDF structure/xref/text extraction, and HTML/Markdown text extraction.
- Spreadsheets: numeric and negative values, Unicode, empty cells, quoted delimiters, multiline cells, column order, leading zeros preserved as text, and formula-like input preserved without accidental formula cells.
- Ebooks: ZIP structure, `mimetype` first and uncompressed, `META-INF/container.xml`, OPF manifest, spine order, chapter text, and XHTML validity.
- Delimited spreadsheet outputs still neutralize formula-looking values with a leading apostrophe where the format could execute formulas. Inline-string XLSX cells are not mutated because they are already typed as text.

## Phase 13E Edge/Error Results

| Check                                       | Chromium | Firefox | WebKit | Expected clear error                                        |
| ------------------------------------------- | -------- | ------- | ------ | ----------------------------------------------------------- |
| DRM-protected EPUB → TXT                    | PASS     | PASS    | PASS   | `DRM-protected EPUB detected. DRM bypass is not supported.` |
| EPUB missing `META-INF/container.xml` → TXT | PASS     | PASS    | PASS   | `Invalid EPUB: missing META-INF/container.xml.`             |
| TXT with non-WinAnsi Unicode → PDF          | PASS     | PASS    | PASS   | `PDF export supports WinAnsi characters only...`            |

These are PASS because the UI displayed the explicit engine error and did not offer a corrupt download.

## Phase 13F Local Results

All 60 remaining image, structured-data, archive, and font pairs were executed in Chromium, Firefox, and WebKit. Outputs were parsed independently instead of trusting the converter's success status.

| Category | Pair        | Chromium | Firefox | WebKit      | Production                  |
| -------- | ----------- | -------- | ------- | ----------- | --------------------------- |
| Images   | JPG → PNG   | PASS     | PASS    | PASS        | PASS                        |
| Images   | JPG → WEBP  | PASS     | PASS    | PASS        | PASS                        |
| Images   | JPG → BMP   | PASS     | PASS    | PASS        | PASS                        |
| Images   | JPG → ICO   | PASS     | PASS    | PASS        | PASS                        |
| Images   | WEBP → PNG  | PASS     | PASS    | PASS        | PASS                        |
| Images   | WEBP → JPG  | PASS     | PASS    | PASS        | PASS                        |
| Images   | WEBP → BMP  | PASS     | PASS    | PASS        | PASS                        |
| Images   | WEBP → ICO  | PASS     | PASS    | PASS        | PASS                        |
| Images   | AVIF → PNG  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Images   | AVIF → JPG  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Images   | AVIF → WEBP | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Images   | AVIF → BMP  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Images   | AVIF → ICO  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Images   | BMP → JPG   | PASS     | PASS    | PASS        | PASS                        |
| Images   | BMP → WEBP  | PASS     | PASS    | PASS        | PASS                        |
| Images   | BMP → ICO   | PASS     | PASS    | PASS        | PASS                        |
| Images   | ICO → PNG   | PASS     | PASS    | PASS        | PASS                        |
| Images   | ICO → JPG   | PASS     | PASS    | PASS        | PASS                        |
| Images   | ICO → WEBP  | PASS     | PASS    | PASS        | PASS                        |
| Images   | ICO → BMP   | PASS     | PASS    | PASS        | PASS                        |
| Images   | GIF → PNG   | PASS     | PASS    | PASS        | PASS                        |
| Images   | GIF → JPG   | PASS     | PASS    | PASS        | PASS                        |
| Images   | GIF → WEBP  | PASS     | PASS    | PASS        | PASS                        |
| Images   | GIF → BMP   | PASS     | PASS    | PASS        | PASS                        |
| Images   | GIF → ICO   | PASS     | PASS    | PASS        | PASS                        |
| Images   | SVG → JPG   | PASS     | PASS    | PASS        | PASS                        |
| Images   | SVG → WEBP  | PASS     | PASS    | PASS        | PASS                        |
| Images   | SVG → BMP   | PASS     | PASS    | PASS        | PASS                        |
| Images   | SVG → ICO   | PASS     | PASS    | PASS        | PASS                        |
| Data     | JSON → TSV  | PASS     | PASS    | PASS        | PASS                        |
| Data     | CSV → TSV   | PASS     | PASS    | PASS        | PASS                        |
| Data     | CSV → XML   | PASS     | PASS    | PASS        | PASS                        |
| Data     | CSV → YAML  | PASS     | PASS    | PASS        | PASS                        |
| Data     | CSV → TOML  | PASS     | PASS    | PASS        | PASS                        |
| Data     | TSV → JSON  | PASS     | PASS    | PASS        | PASS                        |
| Data     | TSV → CSV   | PASS     | PASS    | PASS        | PASS                        |
| Data     | TSV → XML   | PASS     | PASS    | PASS        | PASS                        |
| Data     | TSV → YAML  | PASS     | PASS    | PASS        | PASS                        |
| Data     | TSV → TOML  | PASS     | PASS    | PASS        | PASS                        |
| Data     | XML → JSON  | PASS     | PASS    | PASS        | PASS                        |
| Data     | XML → CSV   | PASS     | PASS    | PASS        | PASS                        |
| Data     | XML → TSV   | PASS     | PASS    | PASS        | PASS                        |
| Data     | XML → YAML  | PASS     | PASS    | PASS        | PASS                        |
| Data     | XML → TOML  | PASS     | PASS    | PASS        | PASS                        |
| Data     | YAML → JSON | PASS     | PASS    | PASS        | PASS                        |
| Data     | YAML → CSV  | PASS     | PASS    | PASS        | PASS                        |
| Data     | YAML → TSV  | PASS     | PASS    | PASS        | PASS                        |
| Data     | YAML → XML  | PASS     | PASS    | PASS        | PASS                        |
| Data     | YAML → TOML | PASS     | PASS    | PASS        | PASS                        |
| Data     | TOML → JSON | PASS     | PASS    | PASS        | PASS                        |
| Data     | TOML → CSV  | PASS     | PASS    | PASS        | PASS                        |
| Data     | TOML → TSV  | PASS     | PASS    | PASS        | PASS                        |
| Data     | TOML → XML  | PASS     | PASS    | PASS        | PASS                        |
| Data     | TOML → YAML | PASS     | PASS    | PASS        | PASS                        |
| Archives | GZIP → ZIP  | PASS     | PASS    | PASS        | PASS                        |
| Archives | GZIP → TAR  | PASS     | PASS    | PASS        | PASS                        |
| Archives | TAR → GZIP  | PASS     | PASS    | PASS        | PASS                        |
| Fonts    | OTF → WOFF  | PASS     | PASS    | PASS        | PASS                        |
| Fonts    | WOFF → TTF  | PASS     | PASS    | PASS        | PASS                        |
| Fonts    | WOFF → OTF  | PASS     | PASS    | PASS        | PASS                        |

### What Was Validated

- Images: file signatures and MIME, exact output dimensions, 8×8/16×16 pixel samples at four corners, alpha preservation for transparent inputs, white fill when flattening to JPG, AVIF decode in Chromium/Firefox, BMP 32-bit top-down output, ICO wrapping a valid PNG, static GIF input, and sanitized SVG rasterization. Browser and Python decoders were cross-checked for JPG/WEBP outputs.
- Structured data: Unicode, nested objects, arrays (including single-item and empty arrays), numbers, booleans, null/empty values, quoted and multiline fields, object keys, preservation of `constructor`/`prototype`/`toString` keys, and formula-injection protection that prefixes `= + - @` text cells with an apostrophe while leaving legitimate negatives such as `-42.5` numeric. XML round-trips preserve repeated elements and explicit empty/single-item arrays via marker attributes.
- Archives: member names, nested paths, byte sizes and SHA-256 contents for plain GZIP, TAR.GZ, and TAR inputs; GZIP output is named `.tar.gz` because it always wraps a TAR; ZIP/TAR traversal, malformed archives, the 1000-entry limit, and the 50 MB decompressed limit are rejected with explicit errors.
- Fonts: WOFF/SFNT signatures, table directories, per-table checksums, whole-font checksum, and `head` magic. OTF→WOFF preserves the CFF table; WOFF→TTF preserves TrueType `glyf` outlines; WOFF→OTF preserves CFF outlines. Each output loads through the browser `FontFace` API. Cross-outline requests (TrueType WOFF→OTF, CFF WOFF→TTF) are rejected instead of mislabeled.

## Phase 13F Edge/Error Results

| Check                               | Chromium | Firefox | WebKit | Expected clear error                                             |
| ----------------------------------- | -------- | ------- | ------ | ---------------------------------------------------------------- |
| JSON → TOML with `null`             | PASS     | PASS    | PASS   | `TOML cannot represent null values.`                             |
| JSON → TOML with array of objects   | PASS     | PASS    | PASS   | `TOML cannot represent an array of objects...`                   |
| YAML → JSON with block scalar       | PASS     | PASS    | PASS   | `YAML block scalars are not supported.`                          |
| XML → JSON with attributes          | PASS     | PASS    | PASS   | `XML attributes are not supported...`                            |
| CSV → XML with invalid element name | PASS     | PASS    | PASS   | `Key "..." cannot be represented as an XML element name.`        |
| ZIP → TAR with `../` traversal      | PASS     | PASS    | PASS   | `Unsafe archive path rejected: "../escape.txt".`                 |
| TAR → ZIP with bad header checksum  | PASS     | PASS    | PASS   | `Invalid TAR: header checksum mismatch...`                       |
| ZIP → TAR with malformed ZIP        | PASS     | PASS    | PASS   | `Malformed or unsupported ZIP archive...`                        |
| ZIP → TAR with 1001 entries         | PASS     | PASS    | PASS   | `ZIP exceeds 1000 entries limit.`                                |
| ZIP → TAR with >50 MB decompressed  | PASS     | PASS    | PASS   | `ZIP exceeds 50 MB decompressed limit.`                          |
| WOFF (TrueType) → OTF               | PASS     | PASS    | PASS   | `Font contains TrueType outlines, but OTF output implies CFF...` |
| WOFF (CFF) → TTF                    | PASS     | PASS    | PASS   | `Font contains CFF outlines, but TTF output implies TrueType...` |

These are PASS because each conversion either failed with the explicit engine error or, for the font outline mismatches, refused to produce a mislabeled file. No corrupt or incorrectly typed download was offered.

## Phase 13G Local Results

All 32 enabled video pairs (4 inputs × 9 outputs, excluding same-format) were executed in Chromium, Firefox, and WebKit. Outputs were parsed independently, then played in Chromium/Firefox where the browser supports the format.

| Category | Pair        | Chromium | Firefox | WebKit      | Production                  |
| -------- | ----------- | -------- | ------- | ----------- | --------------------------- |
| Video    | MP4 → MOV   | PASS     | PASS    | PASS        | PASS                        |
| Video    | MP4 → WEBM  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Video    | MP4 → MKV   | PASS     | PASS    | PASS        | PASS                        |
| Video    | MP4 → WAV   | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Video    | MP4 → AIFF  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Video    | MP4 → MP3   | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Video    | MP4 → FLAC  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Video    | MP4 → OGG   | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Video    | MOV → MP4   | PASS     | PASS    | PASS        | PASS                        |
| Video    | MOV → WEBM  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Video    | MOV → MKV   | PASS     | PASS    | PASS        | PASS                        |
| Video    | MOV → WAV   | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Video    | MOV → AIFF  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Video    | MOV → MP3   | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Video    | MOV → FLAC  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Video    | MOV → OGG   | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Video    | WEBM → MP4  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Video    | WEBM → MOV  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Video    | WEBM → MKV  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Video    | WEBM → WAV  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Video    | WEBM → AIFF | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Video    | WEBM → MP3  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Video    | WEBM → FLAC | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Video    | WEBM → OGG  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Video    | MKV → MP4   | PASS     | PASS    | PASS        | PASS                        |
| Video    | MKV → MOV   | PASS     | PASS    | PASS        | PASS                        |
| Video    | MKV → WEBM  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Video    | MKV → WAV   | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Video    | MKV → AIFF  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Video    | MKV → MP3   | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Video    | MKV → FLAC  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Video    | MKV → OGG   | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |

### What Was Validated

- Containers: ISO BMFF (`ftyp`, `moov`/`trak`/`mvhd`), EBML (WebM/Matroska DocType, `Segment`/`Info`/`Tracks`), RIFF/WAVE, AIFF `COMM`/`SSND`, MP3 frame headers, FLAC `STREAMINFO`, and OGG pages with codec headers. The file extension, blob MIME type, and container signature all match the requested target.
- Tracks: video targets contain one 320×240 video track and one audio track; audio-extraction targets contain one audio track and no video track. Duration stays within 1.75–2.5 seconds of the 2-second source.
- Codecs: MP4/MOV outputs use H.264 video and AAC or Opus audio; WebM outputs use VP9 video and Opus audio; MKV outputs preserve H.264/AAC or VP8/Opus. Audio outputs decode as PCM, MP3, FLAC, or Vorbis/Opus.
- Playback: Chromium and Firefox load each video output, seek across four timestamps, and draw non-blank frames from a canvas. WAV/MP3/FLAC/OGG outputs decode through `AudioContext.decodeAudioData` with non-zero RMS. AIFF is validated as non-silent 16-bit PCM but is not playable in Chromium/Firefox.
- Silent track loss is rejected: if Mediabunny discards a primary audio or video track for a reason other than the explicit audio-extraction video discard, the converter reports `UNSUPPORTED` instead of offering a truncated file.
- WebM inputs are detected as `WEBM` from the EBML DocType, so `WEBM → MKV` no longer degrades to a same-format `MKV → MKV` rejection.

## Phase 13G Browser Limitations

- Playwright's WebKit build on Windows exposes neither WebCodecs (`VideoEncoder`/`AudioEncoder`) nor an audio decoder, and cannot play the tested H.264/AAC files. It therefore converts only six H.264/AAC remux pairs (`MP4 ↔ MOV`, `MP4 → MKV`, `MOV → MKV`, `MKV → MP4/MOV`) and returns `UNSUPPORTED` for 26 pairs. WebKit outputs are validated structurally; playback is recorded as unavailable rather than claimed.
- Firefox has no AAC encoder in this environment, so `WEBM → MP4/MOV` keeps Opus audio inside the ISO BMFF container while transcoding VP8 video to H.264. Chromium produces H.264/AAC for the same pairs.
- AIFF output is structurally valid PCM, but neither Chromium nor Firefox implements AIFF playback, so it is validated without a playback assertion.
- Production video entries were verified on the live v1.0.1 deployment in Phase 14B; WebKit rows remain `UNSUPPORTED` only where the browser lacks WebCodecs/audio decode capabilities.

## Phase 13H Local Results

All 23 newly covered audio pairs were executed in Chromium, Firefox, and WebKit. The existing `WAV → MP3`, `WAV → FLAC`, and `WAV → OGG` rows remain in the retained table below.

| Category | Pair        | Chromium | Firefox | WebKit      | Production                  |
| -------- | ----------- | -------- | ------- | ----------- | --------------------------- |
| Audio    | WAV → AIFF  | PASS     | PASS    | PASS        | PASS                        |
| Audio    | MP3 → AIFF  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Audio    | MP3 → WAV   | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Audio    | MP3 → FLAC  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Audio    | MP3 → OGG   | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Audio    | FLAC → AIFF | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Audio    | FLAC → WAV  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Audio    | FLAC → MP3  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Audio    | FLAC → OGG  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Audio    | OGG → AIFF  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Audio    | OGG → WAV   | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Audio    | OGG → MP3   | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Audio    | OGG → FLAC  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Audio    | M4A → AIFF  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Audio    | M4A → WAV   | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Audio    | M4A → MP3   | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Audio    | M4A → FLAC  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Audio    | M4A → OGG   | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Audio    | AAC → AIFF  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Audio    | AAC → WAV   | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Audio    | AAC → MP3   | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Audio    | AAC → FLAC  | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |
| Audio    | AAC → OGG   | PASS     | PASS    | UNSUPPORTED | C:PASS F:PASS W:UNSUPPORTED |

### What Was Validated

- Container structure: RIFF/WAVE `fmt `/`data`, AIFF `COMM`/`SSND`, MP3 frame headers, FLAC `STREAMINFO`, and OGG pages with Vorbis identification. The UI accepted the M4A/AAC source signatures; each output container matches the requested target.
- Audio content: one audio track, zero video tracks, two channels, 48 kHz sample rate, duration within 1.75–2.5 seconds of the 2-second source, and non-silent PCM for WAV and AIFF.
- Playback: WAV, MP3, FLAC, and OGG outputs decoded through `AudioContext.decodeAudioData` with non-zero RMS in Chromium and Firefox. AIFF is validated as 16-bit PCM but is not playable in those browsers.
- WebKit: `WAV → AIFF` passes through the local PCM decoder. Playwright WebKit has no `AudioContext`, so compressed audio inputs are rejected by runtime capability detection with a format-specific message and recorded as `UNSUPPORTED`.
- Capability messaging: rejected compressed audio inputs report `This browser cannot decode compressed audio (MP3). Convert WAV files instead.` rather than a generic DOM exception. Unavailable AVIF and video targets use the same runtime detection path.

## Phase 13H Integration Checks

| Check                                            | Chromium | Firefox | WebKit | Expected behavior                                                                                         |
| ------------------------------------------------ | -------- | ------- | ------ | --------------------------------------------------------------------------------------------------------- |
| Settings change invalidates a completed download | PASS     | PASS    | PASS   | Changing quality removes the stale download and returns the item to Ready.                                |
| Removing a running job cancels it                | PASS     | PASS    | PASS   | The item and any partial download disappear; no orphaned job remains.                                     |
| Audio WASM online and offline                    | PASS     | PASS    | PASS   | MP3 and OGG encode before and after an offline reload from the service-worker cache.                      |
| Service-worker cache replacement                 | PASS     | PASS    | PASS   | A new cache version removes the stale `prismex-v1` cache while retaining codec assets under `prismex-v2`. |

`/wasm/` requests use network-first replacement with an offline cache fallback, so a new deployment refreshes unhashed codec assets instead of serving stale WASM.

## Retained Phase 13A–D Entries (Not Rerun in Phase 13E)

Statuses below are retained from the existing matrix data. Browser columns are shown separately because production results are historical; local statuses are identical across the three browsers for these pairs.

| Category | Pair        | Chromium Local | Firefox Local | WebKit Local | Chromium Prod | Firefox Prod | WebKit Prod | Note                                                                                                   |
| -------- | ----------- | -------------- | ------------- | ------------ | ------------- | ------------ | ----------- | ------------------------------------------------------------------------------------------------------ |
| Images   | PNG → WEBP  | PASS           | PASS          | PASS         | PASS          | PASS         | PASS        | Phase 14B live production PASS.                                                                        |
| Images   | PNG → JPG   | PASS           | PASS          | PASS         | PASS          | PASS         | PASS        | Phase 14B live production PASS.                                                                        |
| Images   | PNG → BMP   | PASS           | PASS          | PASS         | PASS          | PASS         | PASS        | Phase 14B live production PASS.                                                                        |
| Images   | PNG → ICO   | PASS           | PASS          | PASS         | PASS          | PASS         | PASS        | Phase 14B live production PASS.                                                                        |
| Images   | BMP → PNG   | PASS           | PASS          | PASS         | PASS          | PASS         | PASS        | Phase 14B live production PASS.                                                                        |
| Images   | SVG → PNG   | PASS           | PASS          | PASS         | PASS          | PASS         | PASS        | Phase 14B live production PASS.                                                                        |
| Images   | PNG → AVIF  | DISABLED       | DISABLED      | DISABLED     | DISABLED      | DISABLED     | DISABLED    | No tested browser provides a canvas AVIF encoder; the pair is not selectable.                          |
| Data     | JSON → CSV  | PASS           | PASS          | PASS         | PASS          | PASS         | PASS        | Phase 14B live production PASS.                                                                        |
| Data     | JSON → YAML | PASS           | PASS          | PASS         | PASS          | PASS         | PASS        | Phase 14B live production PASS.                                                                        |
| Data     | JSON → TOML | PASS           | PASS          | PASS         | PASS          | PASS         | PASS        | Phase 14B live production PASS.                                                                        |
| Data     | JSON → XML  | PASS           | PASS          | PASS         | PASS          | PASS         | PASS        | Phase 14B live production PASS.                                                                        |
| Data     | CSV → JSON  | PASS           | PASS          | PASS         | PASS          | PASS         | PASS        | Phase 14B live production PASS.                                                                        |
| Audio    | WAV → MP3   | PASS           | PASS          | PASS         | PASS          | PASS         | PASS        | Phase 14B live production PASS.                                                                        |
| Audio    | WAV → FLAC  | PASS           | PASS          | PASS         | PASS          | PASS         | PASS        | Phase 14B live production PASS.                                                                        |
| Audio    | WAV → OGG   | PASS           | PASS          | PASS         | PASS          | PASS         | PASS        | Phase 14B live production PASS.                                                                        |
| Archives | ZIP → TAR   | PASS           | PASS          | PASS         | PASS          | PASS         | PASS        | Phase 14B live production PASS.                                                                        |
| Archives | ZIP → GZIP  | PASS           | PASS          | PASS         | PASS          | PASS         | PASS        | Phase 14B live production PASS.                                                                        |
| Archives | TAR → ZIP   | PASS           | PASS          | PASS         | PASS          | PASS         | PASS        | Phase 14B live production PASS.                                                                        |
| Fonts    | TTF → WOFF  | PASS           | PASS          | PASS         | PASS          | PASS         | PASS        | Phase 14B live production PASS.                                                                        |
| Fonts    | TTF → WOFF2 | DISABLED       | DISABLED      | DISABLED     | DISABLED      | DISABLED     | DISABLED    | WOFF2 encoding requires dynamic code generation blocked by production CSP; the pair is not selectable. |
| Fonts    | TTF → OTF   | DISABLED       | DISABLED      | DISABLED     | DISABLED      | DISABLED     | DISABLED    | Retargeting TrueType outlines to CFF outlines is not implemented; the pair is not selectable.          |

## Phase 15B.2 Local Results (`DOCX → PDF`)

Phase 15B.2 fixed DOCX → PDF page geometry and pagination and enabled the pair. The renderer reads `w:pgSz`/`w:pgMar`, keeps A4/Letter/portrait/landscape dimensions, splits oversized paragraphs and tables at line/row boundaries, starts explicit page breaks on new pages, and rasterizes each planned page before assembling the PDF locally.

| Check (per browser)                                   | Chromium                             | Firefox                              | WebKit                               |
| ----------------------------------------------------- | ------------------------------------ | ------------------------------------ | ------------------------------------ |
| Simple DOCX without `w:pgSz`                          | PASS, 1 page A4                      | PASS, 1 page A4                      | PASS, 1 page A4                      |
| Complex report (5 repeated sections)                  | PASS, 4 pages A4                     | PASS, 4 pages A4                     | PASS, 4 pages A4                     |
| Layout fixture (logo/table/header/footer/breaks)      | PASS, 7 pages                        | PASS, 7 pages                        | PASS, 7 pages                        |
| Mixed portrait + landscape                            | PASS, 6 A4 portrait + 1 A4 landscape | PASS, 6 A4 portrait + 1 A4 landscape | PASS, 6 A4 portrait + 1 A4 landscape |
| Long auto-paginated paragraph                         | PASS, 2 pages A4                     | PASS, 2 pages A4                     | PASS, 2 pages A4                     |
| Batch conversion (2 DOCX files)                       | PASS                                 | PASS                                 | PASS                                 |
| More than 200 planned pages rejected                  | PASS (`FILE_TOO_LARGE`)              | PASS (`FILE_TOO_LARGE`)              | PASS (`FILE_TOO_LARGE`)              |
| Remove during render cancels + cleans up              | PASS                                 | PASS                                 | PASS                                 |
| Malformed DOCX / unsafe XML / altChunk / external rel | PASS, blocked                        | PASS, blocked                        | PASS, blocked                        |

Layout evidence from the deterministic fixture:

- PDF.js read every page independently: pages 1–6 are `595.28 × 841.89 pt` and page 7 is `841.89 × 595.28 pt` (±3 pt). No page exceeded A4, so the previous single `630 × 2598.75 pt` oversized page defect is gone.
- Each page is backed by one embedded JPEG at `1588 × 2246` (portrait) or `2246 × 1588` (landscape), equivalent to ~192 DPI.
- Pixel analysis confirmed the red logo on the cover only, bordered and shaded tables, right-aligned header text, centered `Page N of 7` footers, non-white text on every page, and no content touching page edges.
- Explicit breaks isolate the cover, table, and landscape sections; the long paragraph fills pages 3–5 with clean word boundaries and continues across pages without clipped or duplicated lines.
- Under the production-equivalent CSP (`http://127.0.0.1:4174`), no external image, font, or hyperlink request was made.

## Limitations

- PDF export is text-only and limited to WinAnsi characters. Non-WinAnsi input (for example CJK or emoji) is rejected with an explicit error instead of being silently replaced with `?`.
- PDF, DOCX, HTML, Markdown, and EPUB outputs do not claim full visual formatting preservation. Headings, paragraphs, lists, and chapter order are validated as text/structure where implemented.
- DOCX → PDF output is rasterized: pages are images, so text is not selectable/searchable, hyperlinks are not clickable, and copy/paste is unavailable. It prioritizes visual fidelity for academic reports, tables, logos, headers/footers, and mixed page orientation; exact Word pagination can still differ because of font substitution, line breaking, and floating objects. PAGE/NUMPAGES fields are updated from cached field text where the header/footer uses a standard `Page X of Y` layout, not by evaluating arbitrary field expressions. Automatic hyphenation is disabled to match Word's default and avoid mid-word page splits.
- Spreadsheet input must contain a single worksheet. Multi-sheet workbooks are rejected with an explicit error instead of silently dropping sheets.
- EPUB support extracts readable spine chapters only. DRM and malformed containers are rejected; CSS, images, and fixed-layout rendering are not claimed.
- AVIF output is disabled: no tested browser provides a canvas AVIF encoder, and the pair is not selectable. Playwright's WebKit build also cannot decode AVIF input, so WebKit AVIF input pairs are `UNSUPPORTED`; Chromium and Firefox PASS.
- WOFF2 output and input remain disabled. `TTF ? OTF` is disabled because retargeting outlines requires converting between TrueType and CFF, which is not implemented. Cross-outline WOFF conversion is rejected rather than mislabeled.
- Compressed audio input (MP3, FLAC, OGG, M4A, AAC) depends on the browser `AudioContext.decodeAudioData` capability. When it is unavailable, the input is rejected with a format-specific message and the matrix records the pair as `UNSUPPORTED`; WAV uses the built-in PCM decoder and remains available.
- SVG rasterization is security-limited: DOCTYPE/ENTITY declarations, external and protocol-relative references, external `<use>`, `data:text/html`, `vbscript:`, `file:`, and CSS `url()` references other than `#fragment` are stripped or rejected so SVG input cannot initiate external network requests.
- Archive GZIP output always contains a TAR payload and is therefore named `*.tar.gz`. The adapter does not claim plain single-file `.gz` compression.
- Video output codecs depend on the browser. MP4/MOV outputs request H.264 video and AAC audio when the browser can encode AAC; Firefox keeps Opus audio in ISO BMFF because it has no AAC encoder. WebM outputs request VP9/Opus. WebKit in this Playwright build has no WebCodecs encoders or audio decoder, so only H.264/AAC remux pairs pass; all transcode and audio-extraction pairs are `UNSUPPORTED`.
- WebKit outputs are structurally validated but cannot be played back in this Playwright build, which lacks the tested media codecs. AIFF output is similarly validated as PCM but is not playable in Chromium or Firefox.
- Production entries for Phase 13E, Phase 13F, Phase 13G, and Phase 13H were verified on the live v1.0.1 deployment in Phase 14B (see Phase 14B section/report).

## Reproduction

Phase 15B.2 DOCX → PDF verification (serves the production CSP build on `http://127.0.0.1:4174`):

```powershell
npm run build
npx playwright test e2e/phase15a-docx-pdf.spec.ts -c playwright.phase15a.config.ts --reporter=list
```

```powershell
npm run build
npx playwright test -c playwright.phase13h.config.ts --reporter=list
node scripts/phase13h_merge_results.cjs
```

Phase 13H browser artifacts:

- `test-results/phase-13h/chromium/*.json`
- `test-results/phase-13h/firefox/*.json`
- `test-results/phase-13h/webkit/*.json`
- `test-results/phase-13h/downloads/*`

The Phase 13H config also runs `e2e/prismex.spec.ts` as the application regression. Audio fixtures are generated by `node scripts/gen_phase13h_audio_fixtures.mjs` against the running CSP server.

```powershell
npx playwright test -c playwright.phase13g.config.ts --reporter=list
node scripts/phase13g_merge_results.cjs
```

Phase 13G browser artifacts:

- `test-results/phase-13g/chromium/*.json`
- `test-results/phase-13g/firefox/*.json`
- `test-results/phase-13g/webkit/*.json`
- `test-results/phase-13g/downloads/*`

Phase 13F remains reproducible with `playwright.phase13f.config.ts` and `scripts/phase13f_merge_results.cjs`.

```powershell
npx playwright test -c playwright.phase13f.config.ts --reporter=list
node scripts/phase13f_merge_results.cjs
```

Phase 13F browser artifacts:

- `test-results/phase-13f/chromium/*.json`
- `test-results/phase-13f/firefox/*.json`
- `test-results/phase-13f/webkit/*.json`
- `test-results/phase-13f/downloads/*`

Phase 13E remains reproducible with `playwright.phase13e.config.ts` and `scripts/phase13e_merge_results.cjs`.

The matrix data files are `docs/reliability-chromium.json`, `docs/reliability-firefox.json`, and `docs/reliability-webkit.json`.
