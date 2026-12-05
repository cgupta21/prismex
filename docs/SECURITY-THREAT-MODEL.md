# PRISMEX Security Threat Model

## Scope

All file processing runs locally in the user's browser. No files, metadata, or analytics are transmitted to external servers.

## Mitigated Threats

| Threat                                              | Component                                                                     | Mitigation                                                                                                                                  | Status   |
| --------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| ZIP / GZIP / XLSX / DOCX / EPUB decompression bombs | `archiveAdapter.ts`, `xlsxAdapter.ts`, `documentAdapter.ts`, `epubAdapter.ts` | Streaming `Gunzip` & `unzipSync` `filter` enforce `50 MB` decompressed limit during extraction.                                             | Verified |
| Archive path traversal & symlinks                   | `tarCodec.ts`, `archiveAdapter.ts`                                            | `validateArchivePath` rejects `..`, `/`, and drive prefixes; `decodeTar` rejects `typeflag` `1` & `2`.                                      | Verified |
| Malicious SVG & HTML active content                 | `canvasImageAdapter.ts`, `documentAdapter.ts`                                 | `DOMParser` sanitization strips `<script>`, `<foreignObject>`, `<iframe>`, `<object>`, `<embed>`, `on*`, and `javascript:` / external URLs. | Verified |
| XML External Entities (XXE) & DTD                   | `structuredDataAdapter.ts`, `documentAdapter.ts`                              | Rejects `<!DOCTYPE` and `<!ENTITY` declarations before parsing.                                                                             | Verified |
| Prototype pollution                                 | `structuredDataAdapter.ts`                                                    | `sanitizeObject` strips `__proto__`, `constructor`, and `prototype` keys.                                                                   | Verified |
| Spreadsheet formula injection                       | `structuredDataAdapter.ts`, `xlsxAdapter.ts`                                  | `sanitizeFormulaCell` prefixes `=`, `+`, `@`, `\t`, `\r`, and non-numeric `-` with `'`.                                                     | Verified |
| Oversized decoded images                            | `canvasImageAdapter.ts`                                                       | Enforces `8192 px` max dimension and `32 MP` max decoded pixels; closes `ImageBitmap` in `finally`.                                         | Verified |
| Oversized font tables                               | `woffCodec.ts`                                                                | Enforces `numTables <= 128` and `50 MB` max SFNT size before allocation.                                                                    | Verified |
