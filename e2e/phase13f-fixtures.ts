import fs from 'node:fs';
import path from 'node:path';
import { gzipSync, zipSync, zlibSync } from 'fflate';

// ---------------------------------------------------------------------------
// Raster image fixtures
// ---------------------------------------------------------------------------

// 8x8 RGBA PNG: red, green, blue quadrants with a transparent bottom-right.
const PNG8_RGBA = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAK0lEQVR4AayPsQ0AAAjCqv//jI46sQDpRtLQAl3Qb2MSGNQqL9RvQGFOMAAAAP//6NxrXgAAAAZJREFUAwBfOxQJWkARGgAAAABJRU5ErkJggg==',
  'base64'
);

// 16x16 RGBA PNG used inside the ICO fixture.
const PNG16_RGBA = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAANklEQVR4AeySuw0AQAhCn+6/M3cT0FhIIYSWhE8L5IQ8myHOAAI6qD+zE+UZEGF4xIQV1iM8AAAA//+yruYTAAAABklEQVQDAJD7KBGFXpijAAAAAElFTkSuQmCC',
  'base64'
);

const JPG8 = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/4gHYSUNDX1BST0ZJTEUAAQEAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADb/2wBDAAIBAQEBAQIBAQECAgICAgQDAgICAgUEBAMEBgUGBgYFBgYGBwkIBgcJBwYGCAsICQoKCgoKBggLDAsKDAkKCgr/2wBDAQICAgICAgUDAwUKBwYHCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgr/wAARCAAIAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAlEAAAAwQLAAAAAAAAAAAAAAAAEhQDERUWBgkTFxghJUFDYWL/xAAVAQEBAAAAAAAAAAAAAAAAAAAFCf/EACIRAAECBQQDAAAAAAAAAAAAAAMBAgQGERITBQcUIggJI//aAAwDAQACEQMRAD8AgVClCsZV62py5LkC4VihREPTMhbDt5tnZgAT09gUHDbT+XUySrKreNAQ3DxjqpLckBClf3LkItSPe7s9aVolGoiIdMe2ckb46yWdp2hOXqkXbmNkKK/E1AD+YHiE20QmN6sbW251XKqr/9k=',
  'base64'
);

const WEBP8_RGBA = Buffer.from(
  'UklGRm4CAABXRUJQVlA4WAoAAAAwAAAABwAABwAASUNDUMgBAAAAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADZBTFBIDQAAAAEPMP8REeIP/xH9jwcAVlA4IGoAAACQAwCdASoIAAgAAIAIJbACdLoB+AH6gM//3ADeAP6ADJEI6YYAAP7/SWfgIj/33EMjh//0sP91IVt7cqjbM3yttGZf/ov5lI5n/3XyqtS//9mM56ar4XRXhOmVXFQ1/9nZ4rNX3qpfAAAA',
  'base64'
);

// 1x1 white AVIF (decode-only; browsers cannot encode AVIF on canvas).
const AVIF1_WHITE = Buffer.from(
  'AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUEAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAABEAAABAAEAAAABAAABGgAAABcAAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAEAAAABAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgSAAAAAAABNjb2xybmNseAABAA0ABoAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAAB9tZGF0EgAKBzgABhAQ0GkyCh/wP///xAAAr3A=',
  'base64'
);

function quadrantColor(
  x: number,
  y: number,
  size: number
): [number, number, number, number] {
  const half = size / 2;
  if (x < half && y < half) return [255, 0, 0, 255];
  if (x >= half && y < half) return [0, 255, 0, 255];
  if (x < half && y >= half) return [0, 0, 255, 255];
  return [255, 255, 0, 255];
}

export function makeBmp(size = 8): Buffer {
  const rowSize = size * 3 + ((4 - ((size * 3) % 4)) % 4);
  const pixelSize = rowSize * size;
  const buffer = Buffer.alloc(54 + pixelSize);
  buffer.write('BM', 0, 'ascii');
  buffer.writeUInt32LE(buffer.length, 2);
  buffer.writeUInt32LE(54, 10);
  buffer.writeUInt32LE(40, 14);
  buffer.writeInt32LE(size, 18);
  buffer.writeInt32LE(size, 22);
  buffer.writeUInt16LE(1, 26);
  buffer.writeUInt16LE(24, 28);
  buffer.writeUInt32LE(0, 30);
  buffer.writeUInt32LE(pixelSize, 34);
  for (let y = 0; y < size; y += 1) {
    const srcY = size - 1 - y;
    for (let x = 0; x < size; x += 1) {
      const [r, g, b] = quadrantColor(x, srcY, size);
      const offset = 54 + y * rowSize + x * 3;
      buffer[offset] = b;
      buffer[offset + 1] = g;
      buffer[offset + 2] = r;
    }
  }
  return buffer;
}

export function makeIco(): Buffer {
  const png = PNG16_RGBA;
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  const headerSize = 6 + 16;
  const buffer = Buffer.alloc(headerSize + png.length);
  buffer.writeUInt16LE(0, 0);
  buffer.writeUInt16LE(1, 2);
  buffer.writeUInt16LE(1, 4);
  buffer.writeUInt8(width >= 256 ? 0 : width, 6);
  buffer.writeUInt8(height >= 256 ? 0 : height, 7);
  buffer.writeUInt8(0, 8);
  buffer.writeUInt8(0, 9);
  buffer.writeUInt16LE(1, 10);
  buffer.writeUInt16LE(32, 12);
  buffer.writeUInt32LE(png.length, 14);
  buffer.writeUInt32LE(headerSize, 18);
  png.copy(buffer, headerSize);
  return buffer;
}

export function makeGif(size = 8): Buffer {
  const palette = [
    [255, 0, 0],
    [0, 255, 0],
    [0, 0, 255],
    [255, 255, 0],
  ];
  const bytes: number[] = [];
  let bitBuffer = 0;
  let bitCount = 0;
  const emit = (code: number, width: number) => {
    bitBuffer |= code << bitCount;
    bitCount += width;
    while (bitCount >= 8) {
      bytes.push(bitBuffer & 0xff);
      bitBuffer >>= 8;
      bitCount -= 8;
    }
  };
  const half = size / 2;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const index = x < half ? (y < half ? 0 : 2) : y < half ? 1 : 3;
      // Clear before every literal keeps the code width at 3 bits.
      emit(4, 3);
      emit(index, 3);
    }
  }
  emit(5, 3);
  if (bitCount > 0) bytes.push(bitBuffer & 0xff);

  const buffer = Buffer.alloc(
    13 + palette.length * 3 + 10 + 1 + 1 + 1 + bytes.length + 1 + 1
  );
  let pos = 0;
  buffer.write('GIF89a', pos, 'ascii');
  pos += 6;
  buffer.writeUInt16LE(size, pos);
  pos += 2;
  buffer.writeUInt16LE(size, pos);
  pos += 2;
  buffer.writeUInt8(0x81, pos); // global table, 4 entries
  pos += 1;
  buffer.writeUInt8(0, pos);
  pos += 1;
  buffer.writeUInt8(0, pos);
  pos += 1;
  for (const [r, g, b] of palette) {
    buffer.writeUInt8(r, pos);
    buffer.writeUInt8(g, pos + 1);
    buffer.writeUInt8(b, pos + 2);
    pos += 3;
  }
  buffer.writeUInt8(0x2c, pos);
  pos += 1;
  buffer.writeUInt16LE(0, pos);
  buffer.writeUInt16LE(0, pos + 2);
  buffer.writeUInt16LE(size, pos + 4);
  buffer.writeUInt16LE(size, pos + 6);
  buffer.writeUInt8(0, pos + 8);
  pos += 9;
  buffer.writeUInt8(2, pos); // LZW minimum code size
  pos += 1;
  buffer.writeUInt8(bytes.length, pos);
  pos += 1;
  for (const byte of bytes) {
    buffer.writeUInt8(byte, pos);
    pos += 1;
  }
  buffer.writeUInt8(0, pos);
  pos += 1;
  buffer.writeUInt8(0x3b, pos);
  return buffer;
}

export const SVG_RICH = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8" viewBox="0 0 8 8">
  <rect x="0" y="0" width="4" height="4" fill="#ff0000"/>
  <rect x="4" y="0" width="4" height="4" fill="#00ff00"/>
  <rect x="0" y="4" width="4" height="4" fill="#0000ff"/>
  <rect x="4" y="4" width="4" height="4" fill="#ffff00"/>
</svg>`,
  'utf-8'
);

export const IMAGE_FIXTURES = {
  JPG: {
    name: 'quadrants.jpg',
    mime: 'image/jpeg',
    buffer: JPG8,
    width: 8,
    height: 8,
  },
  WEBP: {
    name: 'quadrants.webp',
    mime: 'image/webp',
    buffer: WEBP8_RGBA,
    width: 8,
    height: 8,
  },
  AVIF: {
    name: 'white.avif',
    mime: 'image/avif',
    buffer: AVIF1_WHITE,
    width: 1,
    height: 1,
  },
  BMP: {
    name: 'quadrants.bmp',
    mime: 'image/bmp',
    buffer: makeBmp(8),
    width: 8,
    height: 8,
  },
  ICO: {
    name: 'quadrants.ico',
    mime: 'image/x-icon',
    buffer: makeIco(),
    width: 16,
    height: 16,
  },
  GIF: {
    name: 'quadrants.gif',
    mime: 'image/gif',
    buffer: makeGif(8),
    width: 8,
    height: 8,
  },
  SVG: {
    name: 'quadrants.svg',
    mime: 'image/svg+xml',
    buffer: SVG_RICH,
    width: 8,
    height: 8,
  },
  PNG: {
    name: 'quadrants.png',
    mime: 'image/png',
    buffer: PNG8_RGBA,
    width: 8,
    height: 8,
  },
} as const;

export const PNG16_RGBA_FIXTURE = PNG16_RGBA;

// ---------------------------------------------------------------------------
// Archive fixtures
// ---------------------------------------------------------------------------

export interface TarFixtureEntry {
  name: string;
  data: Buffer;
  directory?: boolean;
}

function writeOctal(
  buffer: Buffer,
  offset: number,
  length: number,
  value: number
): void {
  const text = value.toString(8).padStart(length - 1, '0');
  buffer.write(text, offset, length - 1, 'ascii');
  buffer.writeUInt8(0, offset + length - 1);
}

export function makeTar(entries: TarFixtureEntry[]): Buffer {
  const blocks: Buffer[] = [];
  for (const entry of entries) {
    const header = Buffer.alloc(512);
    header.write(
      entry.name,
      0,
      Math.min(100, Buffer.byteLength(entry.name)),
      'utf-8'
    );
    writeOctal(header, 100, 8, entry.directory ? 0o755 : 0o644);
    writeOctal(header, 108, 8, 0);
    writeOctal(header, 116, 8, 0);
    writeOctal(header, 124, 12, entry.directory ? 0 : entry.data.length);
    writeOctal(header, 136, 12, 1700000000);
    header.fill(0x20, 148, 156);
    header.writeUInt8(entry.directory ? 0x35 : 0x30, 156);
    header.write('ustar\0', 257, 'ascii');
    header.write('00', 263, 'ascii');
    let checksum = 0;
    for (const byte of header) checksum += byte;
    writeOctal(header, 148, 7, checksum);
    header.writeUInt8(0x20, 155);
    blocks.push(header);
    if (!entry.directory && entry.data.length > 0) {
      const padded = Buffer.alloc(Math.ceil(entry.data.length / 512) * 512);
      entry.data.copy(padded);
      blocks.push(padded);
    }
  }
  blocks.push(Buffer.alloc(1024));
  return Buffer.concat(blocks);
}

export const TAR_ENTRIES: TarFixtureEntry[] = [
  { name: 'docs/', data: Buffer.alloc(0), directory: true },
  {
    name: 'docs/readme.txt',
    data: Buffer.from(
      'PRISMEX archive — café 日本語 🚀\nsecond line\n',
      'utf-8'
    ),
  },
  {
    name: 'nested/データ.bin',
    data: Buffer.from(Array.from({ length: 64 }, (_, i) => i)),
  },
  { name: 'empty.txt', data: Buffer.alloc(0) },
];

export const TAR_NESTED = makeTar(TAR_ENTRIES);
export const TAR_GZ_NESTED = Buffer.from(gzipSync(TAR_NESTED, { level: 6 }));
export const PLAIN_GZIP_TEXT = Buffer.from(
  gzipSync(Buffer.from('plain gzip payload — café 日本語\n', 'utf-8'), {
    level: 6,
  })
);

// A 512-byte TAR header that passes signature detection (ustar magic present)
// but carries an invalid checksum, so the converter must reject it.
export const MALFORMED_TAR = (() => {
  const header = Buffer.alloc(512);
  header.write('broken.txt', 0, 'ascii');
  header.writeUInt8(0x30, 156); // regular file
  header.write('ustar\0', 257, 'ascii');
  header.write('00', 263, 'ascii');
  // Leave the checksum field as NUL bytes so it cannot match the sum.
  return header;
})();
export const MALFORMED_ZIP = Buffer.concat([
  Buffer.from([0x50, 0x4b, 0x03, 0x04]),
  Buffer.from('this is not a real zip central directory', 'ascii'),
]);
export const TRAVERSAL_ZIP = Buffer.from(
  zipSync({ '../escape.txt': new TextEncoder().encode('escape') })
);

export function makeEntryLimitZip(): Buffer {
  const files: Record<string, Uint8Array> = {};
  for (let i = 0; i < 1001; i += 1) {
    files[`f${i}.txt`] = new Uint8Array(0);
  }
  return Buffer.from(zipSync(files, { level: 0 }));
}

export function makeOversizedZip(): Buffer {
  return Buffer.from(
    zipSync({ 'huge.bin': new Uint8Array(51 * 1024 * 1024) }, { level: 6 })
  );
}

// ---------------------------------------------------------------------------
// Font fixtures
// ---------------------------------------------------------------------------

function pad4(value: number): number {
  return (value + 3) & ~3;
}

/** Independent SFNT -> WOFF wrapper used only to build test inputs. */
export function makeWoff(sfnt: Buffer): Buffer {
  if (sfnt.length < 12 || sfnt.toString('ascii', 0, 4) === 'wOF2') {
    throw new Error('makeWoff expects an SFNT buffer.');
  }
  const numTables = sfnt.readUInt16BE(4);
  const tables: Array<{
    tag: number;
    checksum: number;
    origLength: number;
    comp: Buffer;
  }> = [];
  let totalSfntSize = pad4(12 + numTables * 16);
  for (let i = 0; i < numTables; i += 1) {
    const base = 12 + i * 16;
    const tag = sfnt.readUInt32BE(base);
    const checksum = sfnt.readUInt32BE(base + 4);
    const offset = sfnt.readUInt32BE(base + 8);
    const origLength = sfnt.readUInt32BE(base + 12);
    const raw = sfnt.subarray(offset, offset + origLength);
    const compressed = Buffer.from(zlibSync(raw, { level: 6 }));
    const comp = compressed.length < raw.length ? compressed : Buffer.from(raw);
    tables.push({ tag, checksum, origLength, comp });
    totalSfntSize += pad4(origLength);
  }
  const headerSize = 44;
  const dirSize = numTables * 20;
  let dataOffset = headerSize + dirSize;
  const totalSize = tables.reduce(
    (acc, table) => acc + pad4(table.comp.length),
    dataOffset
  );
  const out = Buffer.alloc(totalSize);
  out.write('wOFF', 0, 'ascii');
  out.writeUInt32BE(sfnt.readUInt32BE(0), 4);
  out.writeUInt32BE(totalSize, 8);
  out.writeUInt16BE(numTables, 12);
  out.writeUInt16BE(0, 14);
  out.writeUInt32BE(totalSfntSize, 16);
  out.writeUInt16BE(1, 20);
  out.writeUInt16BE(0, 22);
  tables.forEach((table, index) => {
    const base = headerSize + index * 20;
    out.writeUInt32BE(table.tag, base);
    out.writeUInt32BE(dataOffset, base + 4);
    out.writeUInt32BE(table.comp.length, base + 8);
    out.writeUInt32BE(table.origLength, base + 12);
    out.writeUInt32BE(table.checksum, base + 16);
    table.comp.copy(out, dataOffset);
    dataOffset += pad4(table.comp.length);
  });
  return out;
}

const FONT_DIR = path.join(process.cwd(), 'e2e', 'fixtures', 'phase13f');
export const TTF_FIXTURE = fs.readFileSync(
  path.join(FONT_DIR, 'LiberationSans-Regular.ttf')
);
export const OTF_FIXTURE = fs.readFileSync(
  path.join(FONT_DIR, 'SourceCodePro-Regular.otf')
);
export const WOFF_TRUE_TYPE = makeWoff(TTF_FIXTURE);
export const WOFF_CFF = makeWoff(OTF_FIXTURE);

export const FONT_CASES = {
  OTF: {
    name: 'SourceCodePro-Regular.otf',
    mime: 'font/otf',
    buffer: OTF_FIXTURE,
    outline: 'cff' as const,
  },
  WOFF_TTF: {
    name: 'liberation.woff',
    mime: 'font/woff',
    buffer: WOFF_TRUE_TYPE,
    outline: 'truetype' as const,
  },
  WOFF_CFF: {
    name: 'source-code-pro.woff',
    mime: 'font/woff',
    buffer: WOFF_CFF,
    outline: 'cff' as const,
  },
};

// ---------------------------------------------------------------------------
// Structured data fixtures
// ---------------------------------------------------------------------------

export const CANONICAL_DATA = [
  {
    id: 1,
    name: 'José 日本語',
    active: true,
    score: -42.5,
    code: '00123',
    notes: 'line one\nline two, "quoted"',
    tags: ['alpha', 'beta'],
    meta: { city: 'Zürich', zip: '00123' },
    formula: '=1+1',
    at: '@cmd',
    plus: '+SUM(A1:A2)',
    minus: '-2+3',
    negative: -1000,
  },
  {
    id: 2,
    name: 'emoji 😀',
    active: false,
    score: 0,
    code: '0007',
    notes: 'say "hi"',
    tags: ['gamma', 'delta'],
    meta: { city: '東京', zip: '00001' },
    formula: '+SUM(B1:B2)',
    at: '@cmd2',
    plus: '+1',
    minus: '-2',
    negative: -0.5,
  },
];

export const JSON_RICH = Buffer.from(
  JSON.stringify([
    {
      ...CANONICAL_DATA[0],
      empty: null,
      optional: '',
    },
    {
      ...CANONICAL_DATA[1],
      empty: null,
      optional: '',
    },
  ]),
  'utf-8'
);

export const YAML_RICH = Buffer.from(
  [
    '- id: 1',
    '  name: "José 日本語"',
    '  active: true',
    '  score: -42.5',
    '  code: "00123"',
    '  notes: "line one\\nline two, \\"quoted\\""',
    '  tags:',
    '    - "alpha"',
    '    - "beta"',
    '  meta:',
    '    city: "Zürich"',
    '    zip: "00123"',
    '  formula: "=1+1"',
    '  at: "@cmd"',
    '  plus: "+SUM(A1:A2)"',
    '  minus: "-2+3"',
    '  negative: -1000',
    '- id: 2',
    '  name: "emoji 😀"',
    '  active: false',
    '  score: 0',
    '  code: "0007"',
    '  notes: "say \\"hi\\""',
    '  tags:',
    '    - "gamma"',
    '    - "delta"',
    '  meta:',
    '    city: "東京"',
    '    zip: "00001"',
    '  formula: "+SUM(B1:B2)"',
    '  at: "@cmd2"',
    '  plus: "+1"',
    '  minus: "-2"',
    '  negative: -0.5',
    '',
  ].join('\n'),
  'utf-8'
);

export const TOML_RICH = Buffer.from(
  [
    '[[items]]',
    'id = 1',
    'name = "José 日本語"',
    'active = true',
    'score = -42.5',
    'code = "00123"',
    'notes = "line one\\nline two, \\"quoted\\""',
    'tags = ["alpha", "beta"]',
    'meta.city = "Zürich"',
    'meta.zip = "00123"',
    'formula = "=1+1"',
    'at = "@cmd"',
    'plus = "+SUM(A1:A2)"',
    'minus = "-2+3"',
    'negative = -1000',
    '',
    '[[items]]',
    'id = 2',
    'name = "emoji 😀"',
    'active = false',
    'score = 0',
    'code = "0007"',
    'notes = "say \\"hi\\""',
    'tags = ["gamma", "delta"]',
    'meta.city = "東京"',
    'meta.zip = "00001"',
    'formula = "+SUM(B1:B2)"',
    'at = "@cmd2"',
    'plus = "+1"',
    'minus = "-2"',
    'negative = -0.5',
    '',
  ].join('\n'),
  'utf-8'
);

const XML_ESCAPE = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function xmlRecord(row: Record<string, unknown>): string {
  const lines: string[] = ['  <item>'];
  for (const [key, value] of Object.entries(row)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        lines.push(`    <${key}>${XML_ESCAPE(String(item))}</${key}>`);
      }
    } else if (value !== null && typeof value === 'object') {
      lines.push(`    <${key}>`);
      for (const [childKey, childValue] of Object.entries(
        value as Record<string, unknown>
      )) {
        lines.push(
          `      <${childKey}>${XML_ESCAPE(String(childValue))}</${childKey}>`
        );
      }
      lines.push(`    </${key}>`);
    } else {
      lines.push(`    <${key}>${XML_ESCAPE(String(value))}</${key}>`);
    }
  }
  lines.push('  </item>');
  return lines.join('\n');
}

export const XML_RICH = Buffer.from(
  `<?xml version="1.0" encoding="UTF-8"?>\n<items>\n${CANONICAL_DATA.map(
    (row) => xmlRecord(row as unknown as Record<string, unknown>)
  ).join('\n')}\n</items>`,
  'utf-8'
);

export const FLAT_HEADERS = [
  'id',
  'name',
  'active',
  'score',
  'code',
  'notes',
  'formula',
  'at',
  'plus',
  'minus',
  'negative',
  'tags',
  'meta.city',
  'meta.zip',
  'empty',
];

export const FLAT_ROWS = [
  {
    id: '1',
    name: 'José 日本語',
    active: 'true',
    score: '-42.5',
    code: '00123',
    notes: 'line one\nline two, "quoted"',
    formula: '=1+1',
    at: '@cmd',
    plus: '+SUM(A1:A2)',
    minus: '-2+3',
    negative: '-1e3',
    tags: '["alpha","beta"]',
    'meta.city': 'Zürich',
    'meta.zip': '00123',
    empty: '',
  },
  {
    id: '2',
    name: 'emoji 😀',
    active: 'false',
    score: '0',
    code: '0007',
    notes: 'say "hi"',
    formula: '+SUM(B1:B2)',
    at: '@cmd2',
    plus: '+1',
    minus: '-2',
    negative: '-0.5',
    tags: '["gamma","delta"]',
    'meta.city': '東京',
    'meta.zip': '00001',
    empty: '',
  },
];

export const CSV_RICH = Buffer.from(
  [
    FLAT_HEADERS.join(','),
    '1,José 日本語,true,-42.5,00123,"line one\nline two, ""quoted""",=1+1,@cmd,+SUM(A1:A2),-2+3,-1e3,"[""alpha"",""beta""]",Zürich,00123,',
    '2,emoji 😀,false,0,0007,"say ""hi""",+SUM(B1:B2),@cmd2,+1,-2,-0.5,"[""gamma"",""delta""]",東京,00001,',
  ].join('\n'),
  'utf-8'
);

export const TSV_RICH = Buffer.from(
  [
    FLAT_HEADERS.join('\t'),
    '1\tJosé 日本語\ttrue\t-42.5\t00123\t"line one\nline two, ""quoted"""\t=1+1\t@cmd\t+SUM(A1:A2)\t-2+3\t-1e3\t"[""alpha"",""beta""]"\tZürich\t00123\t',
    '2\temoji 😀\tfalse\t0\t0007\t"say ""hi"""\t+SUM(B1:B2)\t@cmd2\t+1\t-2\t-0.5\t"[""gamma"",""delta""]"\t東京\t00001\t',
  ].join('\n'),
  'utf-8'
);

export const FORMULA_SANITIZED_FLAT_ROWS = FLAT_ROWS.map((row) => ({
  ...row,
  formula: `'${row.formula}`,
  at: `'${row.at}`,
  plus: `'${row.plus}`,
  minus: `'${row.minus}`,
}));

/** Canonical values as they come back after an XML round-trip (all text). */
export function stringifyLeaves(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stringifyLeaves);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, child]) => [
        key,
        stringifyLeaves(child),
      ])
    );
  }
  if (value === null || value === undefined) return '';
  return String(value);
}

export const XML_EXPECTED = CANONICAL_DATA.map((row) =>
  stringifyLeaves(row)
) as Array<Record<string, unknown>>;

export function flattenCanonical(
  row: Record<string, unknown>
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(row)) {
    if (Array.isArray(value)) {
      out[key] = JSON.stringify(value);
    } else if (value !== null && typeof value === 'object') {
      for (const [childKey, childValue] of Object.entries(
        value as Record<string, unknown>
      )) {
        out[`${key}.${childKey}`] = String(childValue ?? '');
      }
    } else {
      out[key] = value === null || value === undefined ? '' : String(value);
    }
  }
  return out;
}

export const CANONICAL_FLAT_ROWS = CANONICAL_DATA.map((row) =>
  flattenCanonical(row as unknown as Record<string, unknown>)
);

export const CANONICAL_SANITIZED_FLAT_ROWS = CANONICAL_FLAT_ROWS.map((row) => ({
  ...row,
  formula: `'${row.formula}`,
  at: `'${row.at}`,
  plus: `'${row.plus}`,
  minus: `'${row.minus}`,
}));
