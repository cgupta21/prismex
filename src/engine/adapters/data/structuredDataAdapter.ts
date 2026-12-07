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

// Only `__proto__` is unsafe to assign on a plain object. Names such as
// `constructor`, `prototype` and `hasOwnProperty` are legitimate data keys and
// must not be silently dropped.
const DANGEROUS_KEYS = new Set(['__proto__']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function assertDepth(depth: number): void {
  if (depth > MAX_NESTING_DEPTH) {
    throw new Error(`Maximum nesting depth (${MAX_NESTING_DEPTH}) exceeded.`);
  }
}

export function sanitizeObject<T>(value: T, depth = 0): T {
  assertDepth(depth);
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
  // Do not alter legitimate numeric values, including decimals and exponents.
  if (/^-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value)) {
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
  prefix = '',
  depth = 0
): Record<string, string> {
  assertDepth(depth);
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (DANGEROUS_KEYS.has(k)) continue;
    const key = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      const nested = flattenRecord(
        v as Record<string, unknown>,
        key,
        depth + 1
      );
      for (const [nk, nv] of Object.entries(nested)) {
        if (Object.prototype.hasOwnProperty.call(out, nk)) {
          throw new Error(`Flattening produced duplicate column key "${nk}".`);
        }
        out[nk] = nv;
      }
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

// ---------------------------------------------------------------------------
// XML
// ---------------------------------------------------------------------------

const XML_TAG_RE = /^[A-Za-z_][A-Za-z0-9_.-]*$/;

function escapeXmlText(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function xmlElementToValue(el: Element, depth = 0): unknown {
  assertDepth(depth);
  let isArray = false;
  let isObject = false;
  for (const attr of Array.from(el.attributes)) {
    const name = attr.name;
    if (name === 'xmlns' || name.startsWith('xmlns:')) continue;
    // Explicit markers let the serializer preserve empty arrays/objects and
    // single-item arrays, which plain repeated elements cannot express.
    if (name === 'array' && attr.value === 'true') {
      isArray = true;
      continue;
    }
    if (name === 'object' && attr.value === 'true') {
      isObject = true;
      continue;
    }
    throw new Error(
      `XML attributes are not supported (found "${name}" on <${el.tagName}>).`
    );
  }
  if (isArray && isObject) {
    throw new Error('XML element cannot be both an array and an object.');
  }
  const children = Array.from(el.children);
  if (isArray) {
    if (children.length === 0) return [];
    for (const child of children) {
      const name = child.localName || child.tagName;
      if (name !== 'value') {
        throw new Error(
          `XML array element <${el.tagName}> must contain only <value> children.`
        );
      }
    }
    return children.map((child) => xmlElementToValue(child, depth + 1));
  }
  if (isObject) {
    if (children.length !== 0) {
      throw new Error(`XML object marker on <${el.tagName}> must be empty.`);
    }
    return {};
  }
  if (children.length === 0) {
    return el.textContent ?? '';
  }
  const obj: Record<string, unknown> = {};
  for (const child of children) {
    const key = child.localName || child.tagName;
    const value = xmlElementToValue(child, depth + 1);
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      const existing = obj[key];
      if (Array.isArray(existing)) {
        existing.push(value);
      } else {
        obj[key] = [existing, value];
      }
    } else {
      obj[key] = value;
    }
  }
  return obj;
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
  if (!root) throw new Error('Malformed XML input: no root element.');

  const strayText = Array.from(root.childNodes).some(
    (node) => node.nodeType === 3 && (node.textContent ?? '').trim() !== ''
  );
  if (strayText) {
    throw new Error(
      'Mixed text and child elements are not supported in XML input.'
    );
  }

  const rows: Record<string, unknown>[] = [];
  for (const child of Array.from(root.children)) {
    const value = xmlElementToValue(child);
    rows.push(isPlainObject(value) ? value : { value });
  }
  return rows;
}

function serializeXmlValue(
  name: string,
  value: unknown,
  depth: number
): string {
  assertDepth(depth);
  if (!XML_TAG_RE.test(name)) {
    throw new Error(
      `Key "${name}" cannot be represented as an XML element name.`
    );
  }
  const pad = '  '.repeat(depth);
  if (Array.isArray(value)) {
    if (value.length === 0) return `${pad}<${name} array="true"/>`;
    const children = value
      .map((item) => serializeXmlValue('value', item, depth + 1))
      .join('\n');
    return `${pad}<${name} array="true">\n${children}\n${pad}</${name}>`;
  }
  if (isPlainObject(value)) {
    const entries = Object.entries(value);
    if (entries.length === 0) return `${pad}<${name} object="true"/>`;
    const children = entries
      .map(([k, v]) => serializeXmlValue(k, v, depth + 1))
      .join('\n');
    return `${pad}<${name}>\n${children}\n${pad}</${name}>`;
  }
  if (value === null || value === undefined) {
    throw new Error(`XML cannot represent a null value for element "${name}".`);
  }
  const text = escapeXmlText(String(value));
  return `${pad}<${name}>${text}</${name}>`;
}

export function serializeXml(data: unknown): string {
  const list = Array.isArray(data) ? data : [data];
  const itemsXml = list
    .map((item) => {
      if (isPlainObject(item)) {
        const children = Object.entries(item)
          .map(([k, v]) => serializeXmlValue(k, v, 2))
          .join('\n');
        return `  <item>\n${children}\n  </item>`;
      }
      return `  <item>${escapeXmlText(String(item ?? ''))}</item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<root>\n${itemsXml}\n</root>`;
}

// ---------------------------------------------------------------------------
// YAML
// ---------------------------------------------------------------------------

interface YamlLine {
  indent: number;
  content: string;
  line: number;
}

function stripYamlComment(line: string): string {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inDouble) {
      if (ch === '\\') i += 1;
      else if (ch === '"') inDouble = false;
    } else if (inSingle) {
      if (ch === "'") {
        if (line[i + 1] === "'") i += 1;
        else inSingle = false;
      }
    } else if (ch === '"') {
      inDouble = true;
    } else if (ch === "'") {
      inSingle = true;
    } else if (ch === '#' && (i === 0 || /\s/.test(line[i - 1]))) {
      return line.slice(0, i);
    }
  }
  return line;
}

function findUnquotedColon(text: string): number {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inDouble) {
      if (ch === '\\') i += 1;
      else if (ch === '"') inDouble = false;
    } else if (inSingle) {
      if (ch === "'") {
        if (text[i + 1] === "'") i += 1;
        else inSingle = false;
      }
    } else if (ch === '"') {
      inDouble = true;
    } else if (ch === "'") {
      inSingle = true;
    } else if (ch === ':') {
      const next = text[i + 1];
      if (next === undefined || /\s/.test(next)) return i;
    }
  }
  return -1;
}

function parseYamlScalar(raw: string): unknown {
  const t = raw.trim();
  if (t === '') return '';
  if (t.startsWith('"')) {
    try {
      return JSON.parse(t);
    } catch {
      throw new Error(`Malformed YAML double-quoted string: ${t}`);
    }
  }
  if (t.startsWith("'")) {
    if (!t.endsWith("'") || t.length === 1) {
      throw new Error(`Malformed YAML single-quoted string: ${t}`);
    }
    return t.slice(1, -1).replace(/''/g, "'");
  }
  if (/^(true|false)$/i.test(t)) return t.toLowerCase() === 'true';
  if (/^(null|~)$/i.test(t)) return null;
  // Keep leading-zero values (e.g. ZIP codes) as text.
  if (/^[+-]?(?:0|[1-9]\d*)$/.test(t)) {
    const n = Number(t);
    return Number.isSafeInteger(n) ? n : t;
  }
  if (/^[+-]?(?:\d+\.\d+|\.\d+|\d+)(?:[eE][+-]?\d+)$/.test(t)) {
    return Number(t);
  }
  if (/^[+-]?\d+\.\d+$/.test(t)) return Number(t);
  if (/^(\.inf|-\.inf|\.nan)$/i.test(t)) return t;
  return t;
}

function splitFlowItems(inner: string): string[] {
  const items: string[] = [];
  let current = '';
  let inSingle = false;
  let inDouble = false;
  let depth = 0;
  for (let i = 0; i < inner.length; i += 1) {
    const ch = inner[i];
    if (inDouble) {
      current += ch;
      if (ch === '\\') {
        current += inner[i + 1] ?? '';
        i += 1;
      } else if (ch === '"') inDouble = false;
    } else if (inSingle) {
      current += ch;
      if (ch === "'") {
        if (inner[i + 1] === "'") {
          current += "'";
          i += 1;
        } else inSingle = false;
      }
    } else if (ch === '"') {
      inDouble = true;
      current += ch;
    } else if (ch === "'") {
      inSingle = true;
      current += ch;
    } else if (ch === '[' || ch === '{') {
      depth += 1;
      current += ch;
    } else if (ch === ']' || ch === '}') {
      depth -= 1;
      current += ch;
    } else if (ch === ',' && depth === 0) {
      items.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim() !== '' || items.length > 0) items.push(current.trim());
  return items;
}

function parseYamlInline(raw: string): unknown {
  const t = raw.trim();
  if (t === '') return null;
  if (t.startsWith('[')) {
    if (!t.endsWith(']')) throw new Error(`Malformed YAML flow sequence: ${t}`);
    const inner = t.slice(1, -1).trim();
    if (inner === '') return [];
    return splitFlowItems(inner).map((item) => {
      if (item.startsWith('{')) {
        throw new Error('YAML flow mappings are not supported.');
      }
      return parseYamlInline(item);
    });
  }
  if (t.startsWith('{')) {
    throw new Error('YAML flow mappings are not supported.');
  }
  if (t === '|' || t === '>' || /^[|>][+-]?$/.test(t)) {
    throw new Error('YAML block scalars are not supported.');
  }
  return parseYamlScalar(t);
}

class YamlParser {
  private pos = 0;

  constructor(private readonly lines: YamlLine[]) {}

  public parse(): unknown {
    if (this.lines.length === 0) return [];
    const value = this.parseNode(this.lines[0].indent);
    if (this.pos < this.lines.length) {
      throw new Error(
        `Unexpected YAML content at line ${this.lines[this.pos].line}.`
      );
    }
    return value;
  }

  private peek(): YamlLine | undefined {
    return this.lines[this.pos];
  }

  private parseNode(indent: number): unknown {
    const line = this.peek();
    if (!line || line.indent < indent) return null;
    if (line.indent > indent) {
      throw new Error(`Unexpected YAML indentation at line ${line.line}.`);
    }
    if (line.content === '-' || line.content.startsWith('- ')) {
      return this.parseSequence(indent);
    }
    if (findUnquotedColon(line.content) >= 0) {
      return this.parseMapping(indent);
    }
    this.pos += 1;
    return parseYamlInline(line.content);
  }

  private parseSequence(indent: number): unknown[] {
    const result: unknown[] = [];
    while (this.pos < this.lines.length) {
      const line = this.lines[this.pos];
      if (line.indent !== indent) break;
      if (line.content !== '-' && !line.content.startsWith('- ')) break;
      const rest = line.content === '-' ? '' : line.content.slice(2).trim();
      this.pos += 1;
      if (rest === '') {
        const next = this.peek();
        result.push(
          next && next.indent > indent ? this.parseNode(next.indent) : null
        );
        continue;
      }
      if (rest.startsWith('{') || rest.startsWith('[')) {
        result.push(parseYamlInline(rest));
        continue;
      }
      const colon = findUnquotedColon(rest);
      if (colon > 0) {
        const obj: Record<string, unknown> = {};
        this.assignMappingEntry(obj, rest, indent + 2, line.line, false);
        // Additional mapping keys belonging to the same sequence item.
        while (this.pos < this.lines.length) {
          const child = this.lines[this.pos];
          if (child.indent <= indent) break;
          if (findUnquotedColon(child.content) < 0) break;
          this.assignMappingEntry(obj, child.content, child.indent);
        }
        result.push(obj);
        continue;
      }
      result.push(parseYamlInline(rest));
    }
    return result;
  }

  private parseMapping(indent: number): Record<string, unknown> {
    const obj: Record<string, unknown> = {};
    while (this.pos < this.lines.length) {
      const line = this.lines[this.pos];
      if (line.indent !== indent) break;
      if (line.content === '-' || line.content.startsWith('- ')) break;
      this.assignMappingEntry(obj, line.content, indent);
    }
    return obj;
  }

  private assignMappingEntry(
    obj: Record<string, unknown>,
    content: string,
    indent: number,
    lineNumber?: number,
    advance = true
  ): void {
    const currentLine = this.lines[this.pos];
    const line = { line: lineNumber ?? currentLine?.line ?? 0 };
    const colon = findUnquotedColon(content);
    if (colon < 0) {
      throw new Error(`Malformed YAML mapping at line ${line.line}.`);
    }
    const keyRaw = content.slice(0, colon).trim();
    const valueRaw = content.slice(colon + 1).trim();
    const key = keyRaw.startsWith('"')
      ? String(parseYamlScalar(keyRaw))
      : keyRaw.startsWith("'")
        ? String(parseYamlScalar(keyRaw))
        : keyRaw;
    if (!key) throw new Error(`Empty YAML key at line ${line.line}.`);
    if (DANGEROUS_KEYS.has(key)) {
      if (advance) this.pos += 1;
      return;
    }
    if (advance) this.pos += 1;

    if (valueRaw === '') {
      const next = this.peek();
      obj[key] =
        next && next.indent > indent ? this.parseNode(next.indent) : null;
    } else if (
      valueRaw === '|' ||
      valueRaw === '>' ||
      /^[|>][+-]?$/.test(valueRaw)
    ) {
      throw new Error('YAML block scalars are not supported.');
    } else {
      obj[key] = parseYamlInline(valueRaw);
    }
  }
}

export function parseYamlSafe(yamlText: string): unknown {
  if (
    /!!(js|python|ruby)\//i.test(yamlText) ||
    /(^|\s)[&*][a-zA-Z0-9_-]+/.test(yamlText)
  ) {
    throw new Error('Unsafe YAML tags or aliases are not supported.');
  }
  const rawLines = yamlText.replace(/^\uFEFF/, '').split(/\r?\n/);
  const lines: YamlLine[] = [];
  for (let i = 0; i < rawLines.length; i += 1) {
    const raw = rawLines[i];
    const lead = raw.match(/^[ \t]*/)?.[0] ?? '';
    if (lead.includes('\t')) {
      throw new Error(`YAML indentation must use spaces (line ${i + 1}).`);
    }
    const withoutComment = stripYamlComment(raw);
    if (!withoutComment.trim()) continue;
    const indent = withoutComment.match(/^ */)?.[0].length ?? 0;
    const content = withoutComment.slice(indent).trimEnd();
    if (content.startsWith('<<:')) {
      throw new Error('YAML merge keys are not supported.');
    }
    lines.push({ indent, content, line: i + 1 });
  }
  return new YamlParser(lines).parse();
}

function yamlKey(key: string): string {
  if (/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(key)) return key;
  return JSON.stringify(key);
}

function yamlScalar(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return 'null';
    return String(value);
  }
  return JSON.stringify(String(value));
}

function yamlSerializeValue(value: unknown, indent: number): string {
  assertDepth(indent);
  const pad = '  '.repeat(indent);
  if (Array.isArray(value)) {
    if (value.length === 0) return `${pad}[]`;
    return value
      .map((item) => {
        if (isPlainObject(item) || Array.isArray(item)) {
          if (
            (isPlainObject(item) && Object.keys(item).length === 0) ||
            (Array.isArray(item) && item.length === 0)
          ) {
            return `${pad}- ${Array.isArray(item) ? '[]' : '{}'}`;
          }
          const nested = yamlSerializeValue(item, indent + 1);
          return `${pad}- ${nested.slice(pad.length + 2)}`;
        }
        return `${pad}- ${yamlScalar(item)}`;
      })
      .join('\n');
  }
  if (isPlainObject(value)) {
    const entries = Object.entries(value);
    if (entries.length === 0) return `${pad}{}`;
    return entries
      .map(([k, v]) => {
        const key = yamlKey(k);
        if (Array.isArray(v) || isPlainObject(v)) {
          if (
            (Array.isArray(v) && v.length === 0) ||
            (isPlainObject(v) && Object.keys(v).length === 0)
          ) {
            return `${pad}${key}: ${Array.isArray(v) ? '[]' : '{}'}`;
          }
          const nested = yamlSerializeValue(v, indent + 1);
          return `${pad}${key}:\n${nested}`;
        }
        return `${pad}${key}: ${yamlScalar(v)}`;
      })
      .join('\n');
  }
  return `${pad}${yamlScalar(value)}`;
}

export function serializeYaml(data: unknown): string {
  return `${yamlSerializeValue(data, 0)}\n`;
}

// ---------------------------------------------------------------------------
// TOML
// ---------------------------------------------------------------------------

function stripTomlComment(line: string): string {
  let inBasic = false;
  let inLiteral = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inBasic) {
      if (ch === '\\') i += 1;
      else if (ch === '"') inBasic = false;
    } else if (inLiteral) {
      if (ch === "'") inLiteral = false;
    } else if (ch === '"') {
      inBasic = true;
    } else if (ch === "'") {
      inLiteral = true;
    } else if (ch === '#') {
      return line.slice(0, i);
    }
  }
  return line;
}

function splitTomlKey(keyText: string): string[] {
  const parts: string[] = [];
  let current = '';
  let inBasic = false;
  let inLiteral = false;
  for (let i = 0; i < keyText.length; i += 1) {
    const ch = keyText[i];
    if (inBasic) {
      current += ch;
      if (ch === '\\') {
        current += keyText[i + 1] ?? '';
        i += 1;
      } else if (ch === '"') inBasic = false;
    } else if (inLiteral) {
      current += ch;
      if (ch === "'") inLiteral = false;
    } else if (ch === '"') {
      inBasic = true;
      current += ch;
    } else if (ch === "'") {
      inLiteral = true;
      current += ch;
    } else if (ch === '.') {
      parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  parts.push(current.trim());
  return parts.map((part) => {
    if (part.startsWith('"')) return String(parseTomlStringLiteral(part));
    if (part.startsWith("'")) return part.slice(1, -1);
    return part;
  });
}

function parseTomlStringLiteral(raw: string): string {
  const t = raw.trim();
  if (t.startsWith('"')) {
    try {
      return JSON.parse(t);
    } catch {
      throw new Error(`Malformed TOML basic string: ${t}`);
    }
  }
  if (t.startsWith("'")) {
    if (!t.endsWith("'") || t.length === 1) {
      throw new Error(`Malformed TOML literal string: ${t}`);
    }
    return t.slice(1, -1);
  }
  throw new Error(`Expected TOML string, got: ${t}`);
}

function parseTomlValue(raw: string): unknown {
  const t = raw.trim();
  if (t === '') throw new Error('Empty TOML value.');
  if (t.startsWith('"') || t.startsWith("'")) {
    return parseTomlStringLiteral(t);
  }
  if (t.startsWith('[')) {
    if (!t.endsWith(']')) throw new Error(`Malformed TOML array: ${t}`);
    const inner = t.slice(1, -1).trim();
    if (inner === '') return [];
    return splitFlowItems(inner).map((item) => parseTomlValue(item));
  }
  if (t.startsWith('{')) {
    if (!t.endsWith('}')) throw new Error(`Malformed TOML inline table: ${t}`);
    const inner = t.slice(1, -1).trim();
    const obj: Record<string, unknown> = {};
    if (inner === '') return obj;
    for (const pair of splitFlowItems(inner)) {
      const eq = pair.indexOf('=');
      if (eq < 0) throw new Error(`Malformed TOML inline table: ${t}`);
      const key = splitTomlKey(pair.slice(0, eq));
      if (key.length !== 1) {
        throw new Error('Dotted keys inside inline tables are not supported.');
      }
      if (DANGEROUS_KEYS.has(key[0])) continue;
      obj[key[0]] = parseTomlValue(pair.slice(eq + 1));
    }
    return obj;
  }
  if (/^(true|false)$/i.test(t)) return t.toLowerCase() === 'true';
  if (/^[+-]?(?:0|[1-9]\d*)$/.test(t)) {
    const n = Number(t);
    return Number.isSafeInteger(n) ? n : t;
  }
  if (/^[+-]?(?:\d+\.\d+|\d+(?:[eE][+-]?\d+))(?:[eE][+-]?\d+)?$/.test(t)) {
    return Number(t);
  }
  // Dates, times and date-times are left as strings rather than being
  // re-typed, which keeps the value intact for JSON/YAML consumers.
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t;
  if (/^\d{2}:\d{2}:\d{2}/.test(t)) return t;
  return t;
}

function getOrCreateTable(
  root: Record<string, unknown>,
  parts: string[]
): Record<string, unknown> {
  let node = root;
  for (let i = 0; i < parts.length; i += 1) {
    const key = parts[i];
    if (DANGEROUS_KEYS.has(key)) continue;
    let next = node[key];
    if (Array.isArray(next)) {
      next = next[next.length - 1];
    }
    if (!isPlainObject(next)) {
      next = {};
      node[key] = next;
    }
    node = next as Record<string, unknown>;
  }
  return node;
}

function assignTomlKey(
  table: Record<string, unknown>,
  parts: string[],
  value: unknown
): void {
  if (parts.length === 0) return;
  let node = table;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const key = parts[i];
    if (DANGEROUS_KEYS.has(key)) return;
    const next = node[key];
    if (!isPlainObject(next)) {
      node[key] = {};
    }
    node = node[key] as Record<string, unknown>;
  }
  const last = parts[parts.length - 1];
  if (DANGEROUS_KEYS.has(last)) return;
  node[last] = value;
}

export function parseTomlSafe(tomlText: string): Record<string, unknown>[] {
  const root: Record<string, unknown> = {};
  let current: Record<string, unknown> = root;
  const lines = tomlText.replace(/^\uFEFF/, '').split(/\r?\n/);

  for (let i = 0; i < lines.length; i += 1) {
    const line = stripTomlComment(lines[i]).trim();
    if (!line) continue;

    if (line.startsWith('[[')) {
      if (!line.endsWith(']]')) {
        throw new Error(`Malformed TOML table header at line ${i + 1}.`);
      }
      const parts = splitTomlKey(line.slice(2, -2).trim());
      if (parts.length === 0) {
        throw new Error(`Empty TOML table name at line ${i + 1}.`);
      }
      const parentParts = parts.slice(0, -1);
      const last = parts[parts.length - 1];
      const parent = getOrCreateTable(root, parentParts);
      const existing = parent[last];
      const arr: unknown[] = Array.isArray(existing) ? existing : [];
      parent[last] = arr;
      const table: Record<string, unknown> = {};
      arr.push(table);
      current = table;
      continue;
    }

    if (line.startsWith('[')) {
      if (!line.endsWith(']')) {
        throw new Error(`Malformed TOML table header at line ${i + 1}.`);
      }
      const parts = splitTomlKey(line.slice(1, -1).trim());
      if (parts.length === 0) {
        throw new Error(`Empty TOML table name at line ${i + 1}.`);
      }
      current = getOrCreateTable(root, parts);
      continue;
    }

    const eq = line.indexOf('=');
    if (eq < 0) {
      throw new Error(`Malformed TOML line: "${line}"`);
    }
    const keyParts = splitTomlKey(line.slice(0, eq));
    const value = parseTomlValue(line.slice(eq + 1));
    assignTomlKey(current, keyParts, value);
  }

  const keys = Object.keys(root);
  if (keys.length === 1) {
    const only = root[keys[0]];
    if (Array.isArray(only)) {
      return only.filter(isPlainObject) as Record<string, unknown>[];
    }
  }
  return [root];
}

function tomlKey(key: string): string {
  return /^[A-Za-z0-9_-]+$/.test(key) ? key : JSON.stringify(key);
}

function tomlScalar(value: unknown): string {
  if (value === null || value === undefined) {
    throw new Error('TOML cannot represent null values.');
  }
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error('TOML cannot represent non-finite numbers.');
    }
    return String(value);
  }
  return JSON.stringify(String(value));
}

function tomlValue(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => tomlValue(item)).join(', ')}]`;
  }
  return tomlScalar(value);
}

function tomlFlatten(
  obj: Record<string, unknown>,
  prefix: string[],
  out: Array<[string[], unknown]>,
  depth = 0
): void {
  assertDepth(depth);
  for (const [k, v] of Object.entries(obj)) {
    if (DANGEROUS_KEYS.has(k)) continue;
    const path = [...prefix, k];
    if (v === null || v === undefined) {
      throw new Error(`TOML cannot represent null value for key "${k}".`);
    }
    if (isPlainObject(v)) {
      tomlFlatten(v, path, out, depth + 1);
    } else if (Array.isArray(v)) {
      if (v.some(isPlainObject)) {
        throw new Error(
          `TOML cannot represent an array of objects for key "${k}".`
        );
      }
      out.push([path, v]);
    } else {
      out.push([path, v]);
    }
  }
}

export function serializeToml(data: unknown): string {
  const list = Array.isArray(data) ? data : [data];
  const isRootArray = Array.isArray(data);
  const blocks: string[] = [];

  for (const item of list) {
    if (!isPlainObject(item)) {
      if (Array.isArray(item)) {
        throw new Error('TOML cannot represent a nested array as a record.');
      }
      blocks.push(`[[items]]\nvalue = ${tomlValue(item)}`);
      continue;
    }
    const entries: Array<[string[], unknown]> = [];
    tomlFlatten(item, [], entries);
    const lines = entries.map(
      ([path, v]) => `${path.map(tomlKey).join('.')} = ${tomlValue(v)}`
    );
    if (isRootArray) {
      blocks.push(`[[items]]\n${lines.join('\n')}`);
    } else {
      blocks.push(lines.join('\n'));
    }
  }

  return blocks.join('\n\n');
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
    try {
      if (dst === 'JSON') outputText = JSON.stringify(parsed, null, 2);
      else if (dst === 'CSV') outputText = serializeDelimited(parsed, ',');
      else if (dst === 'TSV') outputText = serializeDelimited(parsed, '\t');
      else if (dst === 'XML') outputText = serializeXml(parsed);
      else if (dst === 'YAML') outputText = serializeYaml(parsed);
      else if (dst === 'TOML') outputText = serializeToml(parsed);
      else {
        throw new Error(`Unsupported output format: ${dst}`);
      }
    } catch (err) {
      throw createEngineError(
        'UNSUPPORTED_CONVERSION',
        err instanceof Error ? err.message : 'Failed to serialize output data.',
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
