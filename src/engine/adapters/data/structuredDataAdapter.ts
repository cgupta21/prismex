import type {
  ConversionEngineAdapter,
  ConversionRequest,
  ConversionResult,
  SupportedFormat,
} from '../../../types/conversion';
import { createEngineError } from '../../errors';

export const DATA_ADAPTER_ID = 'structured-data-adapter';
export const MAX_DATA_ROWS = 50_000;
export const MAX_NESTING_DEPTH = 32;

const SUPPORTED_FORMATS: SupportedFormat[] = [
  'JSON',
  'CSV',
  'TSV',
  'XML',
  'YAML',
  'TOML',
];

const MIME_TYPES: Record<SupportedFormat, string> = {
  JSON: 'application/json',
  CSV: 'text/csv;charset=utf-8',
  TSV: 'text/tab-separated-values;charset=utf-8',
  XML: 'application/xml',
  YAML: 'application/yaml',
  TOML: 'application/toml',
};

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function sanitizeObject<T>(value: T, depth = 0): T {
  if (depth > MAX_NESTING_DEPTH) {
    throw new Error(`Maximum nesting depth (${MAX_NESTING_DEPTH}) exceeded.`);
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeObject(item, depth + 1)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (DANGEROUS_KEYS.has(k)) continue;
      clean[k] = sanitizeObject(v, depth + 1);
    }
    return clean as T;
  }
  return value;
}

export function sanitizeFormulaCell(value: string): string {
  // Do not alter legitimate negative numbers like -42 or -3.14
  if (/^-\d+(\.\d+)?$/.test(value)) {
    return value;
  }
  if (/^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

export function parseDelimited(
  text: string,
  delimiter: ',' | '\t'
): Record<string, string>[] {
  const cleanText = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i += 1) {
    const ch = cleanText[i];
    const next = cleanText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentCell);
      currentCell = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentCell);
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentCell);
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell);
    rows.push(currentRow);
  }

  if (rows.length === 0) return [];
  if (rows.length > MAX_DATA_ROWS) {
    throw new Error(`Row limit (${MAX_DATA_ROWS}) exceeded.`);
  }

  const headers = rows[0].map((h) => h.trim() || 'column');
  const result: Record<string, string>[] = [];

  for (let r = 1; r < rows.length; r += 1) {
    const row = rows[r];
    if (row.length === 1 && row[0] === '') continue;
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c += 1) {
      const key = headers[c];
      if (!DANGEROUS_KEYS.has(key)) {
        obj[key] = row[c] ?? '';
      }
    }
    result.push(obj);
  }

  return result;
}

function flattenRecord(
  obj: Record<string, unknown>,
  prefix = ''
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (DANGEROUS_KEYS.has(k)) continue;
    const key = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      Object.assign(out, flattenRecord(v as Record<string, unknown>, key));
    } else if (Array.isArray(v)) {
      out[key] = JSON.stringify(v);
    } else {
      out[key] = v === null || v === undefined ? '' : String(v);
    }
  }
  return out;
}

export function serializeDelimited(
  data: unknown,
  delimiter: ',' | '\t'
): string {
  const list = Array.isArray(data) ? data : [data];
  if (list.length > MAX_DATA_ROWS) {
    throw new Error(`Row limit (${MAX_DATA_ROWS}) exceeded.`);
  }
  const flatRows = list.map((item) =>
    item !== null && typeof item === 'object'
      ? flattenRecord(item as Record<string, unknown>)
      : { value: String(item ?? '') }
  );

  const headers = Array.from(
    new Set(flatRows.flatMap((row) => Object.keys(row)))
  );
  if (headers.length === 0) return '';

  const escapeCell = (val: string): string => {
    const safe = sanitizeFormulaCell(val);
    if (
      safe.includes(delimiter) ||
      safe.includes('"') ||
      safe.includes('\n') ||
      safe.includes('\r')
    ) {
      return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
  };

  const lines = [headers.map(escapeCell).join(delimiter)];
  for (const row of flatRows) {
    lines.push(headers.map((h) => escapeCell(row[h] ?? '')).join(delimiter));
  }
  return lines.join('\n');
}

export function parseXmlSafe(xmlText: string): Record<string, unknown>[] {
  if (/<!(DOCTYPE|ENTITY)\b/i.test(xmlText)) {
    throw new Error('XML DOCTYPE and ENTITY declarations are not allowed.');
  }
  if (typeof DOMParser === 'undefined') {
    throw new Error('DOMParser is not available in this environment.');
  }
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  if (doc.querySelector('parsererror')) {
    throw new Error('Malformed XML input.');
  }
  const root = doc.documentElement;
  const rows: Record<string, unknown>[] = [];
  for (const child of Array.from(root.children)) {
    const row: Record<string, unknown> = {};
    for (const field of Array.from(child.children)) {
      if (!DANGEROUS_KEYS.has(field.tagName)) {
        row[field.tagName] = field.textContent ?? '';
      }
    }
    rows.push(row);
  }
  return rows;
}

export function serializeXml(data: unknown): string {
  const list = Array.isArray(data) ? data : [data];
  const escapeXml = (s: string): string =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const itemsXml = list
    .map((item) => {
      const flat =
        item !== null && typeof item === 'object'
          ? flattenRecord(item as Record<string, unknown>)
          : { value: String(item ?? '') };
      const fields = Object.entries(flat)
        .map(([k, v]) => `    <${k}>${escapeXml(v)}</${k}>`)
        .join('\n');
      return `  <item>\n${fields}\n  </item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<root>\n${itemsXml}\n</root>`;
}

export function parseYamlSafe(yamlText: string): Record<string, string>[] {
  if (
    /!!(js|python|ruby)\//i.test(yamlText) ||
    /(^|\s)[&*][a-zA-Z0-9_-]+/.test(yamlText)
  ) {
    throw new Error('Unsafe YAML tags or aliases are not supported.');
  }
  const lines = yamlText.split(/\r?\n/);
  const rows: Record<string, string>[] = [];
  let current: Record<string, string> | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    if (trimmed.startsWith('- ')) {
      if (current) rows.push(current);
      current = {};
      const rest = trimmed.slice(2);
      const colonIdx = rest.indexOf(':');
      if (colonIdx > 0) {
        const k = rest.slice(0, colonIdx).trim();
        const v = rest
          .slice(colonIdx + 1)
          .trim()
          .replace(/^["']|["']$/g, '');
        if (!DANGEROUS_KEYS.has(k)) current[k] = v;
      }
    } else {
      const colonIdx = trimmed.indexOf(':');
      if (colonIdx === -1) {
        throw new Error(`Malformed YAML line: "${trimmed}"`);
      }
      if (!current) current = {};
      const k = trimmed.slice(0, colonIdx).trim();
      const v = trimmed
        .slice(colonIdx + 1)
        .trim()
        .replace(/^["']|["']$/g, '');
      if (!DANGEROUS_KEYS.has(k)) current[k] = v;
    }
  }
  if (current) rows.push(current);
  return rows;
}

export function serializeYaml(data: unknown): string {
  const list = Array.isArray(data) ? data : [data];
  return list
    .map((item) => {
      const flat =
        item !== null && typeof item === 'object'
          ? flattenRecord(item as Record<string, unknown>)
          : { value: String(item ?? '') };
      const entries = Object.entries(flat);
      return entries
        .map(([k, v], idx) =>
          idx === 0
            ? `- ${k}: ${JSON.stringify(v)}`
            : `  ${k}: ${JSON.stringify(v)}`
        )
        .join('\n');
    })
    .join('\n');
}

export function parseTomlSafe(tomlText: string): Record<string, string>[] {
  const lines = tomlText.split(/\r?\n/);
  const rows: Record<string, string>[] = [];
  let current: Record<string, string> = {};

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      if (Object.keys(current).length > 0) {
        rows.push(current);
        current = {};
      }
      continue;
    }
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) {
      throw new Error(`Malformed TOML line: "${trimmed}"`);
    }
    const k = trimmed.slice(0, eqIdx).trim();
    const v = trimmed
      .slice(eqIdx + 1)
      .trim()
      .replace(/^["']|["']$/g, '');
    if (!DANGEROUS_KEYS.has(k)) current[k] = v;
  }
  if (Object.keys(current).length > 0) rows.push(current);
  return rows;
}

export function serializeToml(data: unknown): string {
  const list = Array.isArray(data) ? data : [data];
  return list
    .map((item) => {
      const flat =
        item !== null && typeof item === 'object'
          ? flattenRecord(item as Record<string, unknown>)
          : { value: String(item ?? '') };
      const lines = Object.entries(flat).map(
        ([k, v]) => `${k} = ${JSON.stringify(v)}`
      );
      return `[[items]]\n${lines.join('\n')}`;
    })
    .join('\n\n');
}

export class StructuredDataAdapter implements ConversionEngineAdapter {
  public readonly id = DATA_ADAPTER_ID;
  public readonly name = 'Structured Data Adapter';

  public supportsPair(from: SupportedFormat, to: SupportedFormat): boolean {
    const src = from.toUpperCase();
    const dst = to.toUpperCase();
    return (
      src !== dst &&
      SUPPORTED_FORMATS.includes(src) &&
      SUPPORTED_FORMATS.includes(dst)
    );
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
    const text = new TextDecoder('utf-8', { fatal: true }).decode(
      request.buffer
    );

    onProgress(35, 'Parsing structured data…');
    let parsed: unknown;

    try {
      if (src === 'JSON') parsed = sanitizeObject(JSON.parse(text));
      else if (src === 'CSV') parsed = parseDelimited(text, ',');
      else if (src === 'TSV') parsed = parseDelimited(text, '\t');
      else if (src === 'XML') parsed = parseXmlSafe(text);
      else if (src === 'YAML') parsed = parseYamlSafe(text);
      else if (src === 'TOML') parsed = parseTomlSafe(text);
      else {
        throw new Error(`Unsupported source format: ${src}`);
      }
    } catch (err) {
      throw createEngineError(
        'VALIDATION_FAILED',
        err instanceof Error ? err.message : 'Failed to parse input data.',
        request.itemId
      );
    }

    if (signal.aborted) {
      throw createEngineError(
        'CANCELLED',
        'Conversion cancelled.',
        request.itemId
      );
    }

    onProgress(75, 'Serializing output…');
    let outputText = '';
    if (dst === 'JSON') outputText = JSON.stringify(parsed, null, 2);
    else if (dst === 'CSV') outputText = serializeDelimited(parsed, ',');
    else if (dst === 'TSV') outputText = serializeDelimited(parsed, '\t');
    else if (dst === 'XML') outputText = serializeXml(parsed);
    else if (dst === 'YAML') outputText = serializeYaml(parsed);
    else if (dst === 'TOML') outputText = serializeToml(parsed);
    else {
      throw createEngineError(
        'UNSUPPORTED_CONVERSION',
        `Unsupported output format: ${dst}`,
        request.itemId
      );
    }

    const outputBuffer = new TextEncoder().encode(outputText).buffer;
    onProgress(100, 'Done');

    return {
      itemId: request.itemId,
      outputFormat: request.outputFormat,
      outputName: request.fileName,
      outputBuffer,
      outputMimeType: MIME_TYPES[dst] ?? 'text/plain',
      success: true,
    };
  }
}
