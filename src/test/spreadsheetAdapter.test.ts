import { zipSync } from 'fflate';
import { describe, expect, it, vi } from 'vitest';
import { sanitizeFormulaCell } from '../engine/adapters/data/structuredDataAdapter';
import {
  XlsxSpreadsheetAdapter,
  buildXlsxFromRows,
  parseXlsxToRows,
} from '../engine/adapters/spreadsheet/xlsxAdapter';
import type { ConversionRequest } from '../types/conversion';

describe('XlsxSpreadsheetAdapter', () => {
  it('preserves negative numbers while neutralizing formula injection', () => {
    expect(sanitizeFormulaCell('-42')).toBe('-42');
    expect(sanitizeFormulaCell('-3.14')).toBe('-3.14');
    expect(sanitizeFormulaCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
  });

  it('round-trips JSON -> XLSX -> JSON with leading zeros and Unicode', async () => {
    const adapter = new XlsxSpreadsheetAdapter();
    const input = JSON.stringify([{ id: '00123', name: 'José', score: '-42' }]);
    const req: ConversionRequest = {
      itemId: 1,
      sourceFormat: 'JSON',
      outputFormat: 'XLSX',
      fileName: 'out.xlsx',
      buffer: new TextEncoder().encode(input).buffer,
      settings: { quality: 90, preserveMetadata: false },
      adapterId: adapter.id,
    };

    const xlsxRes = await adapter.convert(
      req,
      vi.fn(),
      new AbortController().signal
    );
    expect(xlsxRes.outputBuffer.byteLength).toBeGreaterThan(0);

    const parsed = await parseXlsxToRows(xlsxRes.outputBuffer);
    expect(parsed).toEqual([{ id: '00123', name: 'José', score: '-42' }]);
  });

  it('rejects multi-sheet XLSX workbooks instead of silently dropping sheets', async () => {
    const encoder = new TextEncoder();
    const multiSheetZip = zipSync({
      'xl/worksheets/sheet1.xml': encoder.encode(
        '<worksheet><sheetData/></worksheet>'
      ),
      'xl/worksheets/sheet2.xml': encoder.encode(
        '<worksheet><sheetData/></worksheet>'
      ),
    });

    await expect(
      parseXlsxToRows(multiSheetZip.buffer as ArrayBuffer, 1)
    ).rejects.toMatchObject({ code: 'UNSUPPORTED_CONVERSION' });
  });

  it('builds valid XLSX from rows', async () => {
    const buf = await buildXlsxFromRows([{ a: '1', b: '2' }]);
    const rows = await parseXlsxToRows(buf);
    expect(rows).toEqual([{ a: '1', b: '2' }]);
  });

  it('keeps formula-looking values intact in inline-string XLSX cells', async () => {
    const buf = await buildXlsxFromRows([
      { formula: '=1+1', negative: '-2+3', code: '00123', exponent: '-1e3' },
    ]);
    const rows = await parseXlsxToRows(buf);
    expect(rows).toEqual([
      {
        formula: '=1+1',
        negative: '-2+3',
        code: '00123',
        exponent: '-1e3',
      },
    ]);
  });

  it('parses numeric XLSX cells as numbers without changing text cells', async () => {
    const encoder = new TextEncoder();
    const numericSheet = zipSync({
      'xl/worksheets/sheet1.xml': encoder.encode(
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' +
          '<row r="1"><c r="A1" t="inlineStr"><is><t>code</t></is></c><c r="B1" t="inlineStr"><is><t>count</t></is></c></row>' +
          '<row r="2"><c r="A2" t="inlineStr"><is><t>00123</t></is></c><c r="B2"><v>-42.5</v></c></row>' +
          '</sheetData></worksheet>'
      ),
    });
    const rows = await parseXlsxToRows(numericSheet.buffer as ArrayBuffer);
    expect(rows).toEqual([{ code: '00123', count: -42.5 }]);
  });
});
