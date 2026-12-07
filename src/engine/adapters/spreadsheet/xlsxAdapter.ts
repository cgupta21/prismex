import type {
  ConversionEngineAdapter,
  ConversionRequest,
  ConversionResult,
  SupportedFormat,
} from '../../../types/conversion';
import { createEngineError } from '../../errors';
import {
  parseDelimited,
  sanitizeObject,
  serializeDelimited,
} from '../data/structuredDataAdapter';

export const SPREADSHEET_ADAPTER_ID = 'ooxml-xlsx-adapter';
export const MAX_DECOMPRESSED_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_WORKSHEETS = 20;
export const MAX_XLSX_ROWS = 50_000;

const MIME_XLSX =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function colIndexToLetter(index: number): string {
  let col = '';
  let n = index;
  while (n >= 0) {
    col = String.fromCharCode((n % 26) + 65) + col;
    n = Math.floor(n / 26) - 1;
  }
  return col;
}

function colLetterToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i += 1) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

export async function parseXlsxToRows(
  buffer: ArrayBuffer,
  itemId?: number
): Promise<Record<string, string | number>[]> {
  const { unzipSync } = await import('fflate');

  let totalDecompressed = 0;
  const entries = unzipSync(new Uint8Array(buffer), {
    filter(file) {
      totalDecompressed += file.originalSize;
      if (totalDecompressed > MAX_DECOMPRESSED_BYTES) {
        throw createEngineError(
          'FILE_TOO_LARGE',
          'XLSX archive exceeds maximum decompressed size limit (50 MB).',
          itemId
        );
      }
      return (
        file.name.startsWith('xl/worksheets/sheet') ||
        file.name === 'xl/sharedStrings.xml'
      );
    },
  });

  const sheetNames = Object.keys(entries)
    .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name))
    .sort();

  if (sheetNames.length === 0) {
    throw createEngineError(
      'VALIDATION_FAILED',
      'Invalid XLSX: no worksheets found.',
      itemId
    );
  }

  if (sheetNames.length > MAX_WORKSHEETS) {
    throw createEngineError(
      'FILE_TOO_LARGE',
      `XLSX exceeds maximum worksheet limit (${MAX_WORKSHEETS}).`,
      itemId
    );
  }

  if (sheetNames.length > 1) {
    throw createEngineError(
      'UNSUPPORTED_CONVERSION',
      `Workbook contains ${sheetNames.length} worksheets. Single-sheet export requires a 1-sheet workbook or explicit worksheet selection.`,
      itemId
    );
  }

  const decoder = new TextDecoder('utf-8');
  const sharedStrings: string[] = [];

  if (entries['xl/sharedStrings.xml']) {
    const sstXml = decoder.decode(entries['xl/sharedStrings.xml']);
    const sstDoc = new DOMParser().parseFromString(sstXml, 'application/xml');
    for (const si of Array.from(sstDoc.querySelectorAll('si'))) {
      sharedStrings.push(si.textContent ?? '');
    }
  }

  const sheetXml = decoder.decode(entries[sheetNames[0]]);
  const sheetDoc = new DOMParser().parseFromString(sheetXml, 'application/xml');
  const rowEls = Array.from(sheetDoc.querySelectorAll('sheetData > row'));

  if (rowEls.length > MAX_XLSX_ROWS) {
    throw createEngineError(
      'FILE_TOO_LARGE',
      `Worksheet exceeds maximum row limit (${MAX_XLSX_ROWS}).`,
      itemId
    );
  }

  const grid: Array<Array<string | number>> = [];
  for (const rowEl of rowEls) {
    const rowValues: Array<string | number> = [];
    for (const cell of Array.from(rowEl.querySelectorAll('c'))) {
      const ref = cell.getAttribute('r') ?? '';
      const colMatch = ref.match(/^[A-Z]+/);
      const colIdx = colMatch
        ? colLetterToIndex(colMatch[0])
        : rowValues.length;
      const type = cell.getAttribute('t');

      let val: string | number = '';
      if (type === 's') {
        const idx = Number(cell.querySelector('v')?.textContent ?? '-1');
        val = sharedStrings[idx] ?? '';
      } else if (type === 'inlineStr') {
        val = cell.querySelector('is')?.textContent ?? '';
      } else {
        const rawValue = cell.querySelector('v')?.textContent ?? '';
        if (
          (type === null || type === 'n') &&
          /^-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(rawValue)
        ) {
          val = Number(rawValue);
        } else {
          val = rawValue;
        }
      }

      while (rowValues.length < colIdx) {
        rowValues.push('');
      }
      rowValues[colIdx] = val;
    }
    grid.push(rowValues);
  }

  if (grid.length === 0) return [];
  const headers = grid[0].map((h) => String(h).trim() || 'column');
  const records: Array<Record<string, string | number>> = [];

  for (let r = 1; r < grid.length; r += 1) {
    const row = grid[r];
    const obj: Record<string, string | number> = {};
    for (let c = 0; c < headers.length; c += 1) {
      obj[headers[c]] = row[c] ?? '';
    }
    records.push(obj);
  }

  return records;
}

export async function buildXlsxFromRows(
  rows: Record<string, unknown>[]
): Promise<ArrayBuffer> {
  const { zipSync } = await import('fflate');
  const headers = Array.from(new Set(rows.flatMap((row) => Object.keys(row))));

  const allRows: string[][] = [
    headers,
    ...rows.map((row) =>
      headers.map((h) => {
        const v = row[h];
        // Cells are written as inline strings, so spreadsheet applications
        // treat the content as text and never evaluate it as a formula.
        // Prefixing an apostrophe here would corrupt legitimate values.
        return v === null || v === undefined ? '' : String(v);
      })
    ),
  ];

  const sheetRowsXml = allRows
    .map((row, rIdx) => {
      const cells = row
        .map((val, cIdx) => {
          const ref = `${colIndexToLetter(cIdx)}${rIdx + 1}`;
          return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(
            val
          )}</t></is></c>`;
        })
        .join('');
      return `<row r="${rIdx + 1}">${cells}</row>`;
    })
    .join('');

  const encoder = new TextEncoder();
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': encoder.encode(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '</Types>'
    ),
    '_rels/.rels': encoder.encode(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>'
    ),
    'xl/workbook.xml': encoder.encode(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<sheets><sheet name="Sheet1" sheetId="1" r:id="rId1" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/></sheets>' +
        '</workbook>'
    ),
    'xl/_rels/workbook.xml.rels': encoder.encode(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '</Relationships>'
    ),
    'xl/worksheets/sheet1.xml': encoder.encode(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRowsXml}</sheetData></worksheet>`
    ),
  };

  const zipped = zipSync(files, { level: 6 });
  return zipped.buffer as ArrayBuffer;
}

export class XlsxSpreadsheetAdapter implements ConversionEngineAdapter {
  public readonly id = SPREADSHEET_ADAPTER_ID;
  public readonly name = 'OOXML XLSX Spreadsheet Adapter';

  public supportsPair(from: SupportedFormat, to: SupportedFormat): boolean {
    const src = from.toUpperCase();
    const dst = to.toUpperCase();
    if (src === dst) return false;
    if (src === 'XLSX') return ['CSV', 'TSV', 'JSON'].includes(dst);
    if (dst === 'XLSX') return ['CSV', 'TSV', 'JSON'].includes(src);
    return false;
  }

  public async convert(
    request: ConversionRequest,
    onProgress: (percentage: number, message?: string) => void,
    signal: AbortSignal
  ): Promise<ConversionResult> {
    if (signal.aborted) {
      throw createEngineError(
        'CANCELLED',
        'Conversion cancelled.',
        request.itemId
      );
    }

    const src = request.sourceFormat.toUpperCase();
    const dst = request.outputFormat.toUpperCase();

    onProgress(30, 'Reading spreadsheet…');

    if (src === 'XLSX') {
      const rows = await parseXlsxToRows(request.buffer, request.itemId);
      if (signal.aborted) {
        throw createEngineError(
          'CANCELLED',
          'Conversion cancelled.',
          request.itemId
        );
      }
      onProgress(75, 'Formatting output…');
      const text =
        dst === 'JSON'
          ? JSON.stringify(rows, null, 2)
          : serializeDelimited(rows, dst === 'TSV' ? '\t' : ',');
      const mime =
        dst === 'JSON'
          ? 'application/json'
          : dst === 'TSV'
            ? 'text/tab-separated-values;charset=utf-8'
            : 'text/csv;charset=utf-8';

      onProgress(100, 'Done');
      return {
        itemId: request.itemId,
        outputFormat: request.outputFormat,
        outputName: request.fileName,
        outputBuffer: new TextEncoder().encode(text).buffer,
        outputMimeType: mime,
        success: true,
      };
    }

    const text = new TextDecoder('utf-8', { fatal: true }).decode(
      request.buffer
    );
    let rows: Record<string, unknown>[];
    if (src === 'JSON') {
      const parsed = sanitizeObject(JSON.parse(text));
      rows = Array.isArray(parsed) ? parsed : [parsed];
    } else {
      rows = parseDelimited(text, src === 'TSV' ? '\t' : ',');
    }

    if (signal.aborted) {
      throw createEngineError(
        'CANCELLED',
        'Conversion cancelled.',
        request.itemId
      );
    }

    onProgress(75, 'Building XLSX workbook…');
    const xlsxBuffer = await buildXlsxFromRows(rows);
    onProgress(100, 'Done');

    return {
      itemId: request.itemId,
      outputFormat: 'XLSX',
      outputName: request.fileName,
      outputBuffer: xlsxBuffer,
      outputMimeType: MIME_XLSX,
      success: true,
    };
  }
}
