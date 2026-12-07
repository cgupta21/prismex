import { zipSync } from 'fflate';

export function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

export function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const DOC_TEXT = [
  'PRISMEX Document — café “quotes” €',
  'Heading One',
  'Paragraph one with special characters: <tag> & "quotes" and \'apostrophe\'.',
  'Second paragraph with emoji 🚀 and CJK 日本語.',
  'List item one',
  'List item two',
  '  indented continuation',
  'Final line with tabs\tand symbols ± § µ.',
].join('\n');

export const DOC_MARKERS = [
  'PRISMEX Document — café “quotes” €',
  'Heading One',
  'Paragraph one with special characters: <tag> & "quotes" and \'apostrophe\'.',
  'Second paragraph with emoji 🚀 and CJK 日本語.',
  'List item one',
  'List item two',
  'indented continuation',
  'Final line with tabs',
  'symbols ± § µ.',
];

export const PDF_DOC_TEXT = [
  'PRISMEX PDF — café “quotes” €',
  'Heading One',
  'Paragraph one: <tag> & "quotes" \'apostrophe\'.',
  'Second paragraph with ± § °.',
  'List item one',
  'List item two',
  'Final line.',
].join('\n');

export const PDF_DOC_MARKERS = [
  'PRISMEX PDF — café “quotes” €',
  'Heading One',
  'Paragraph one: <tag> & "quotes" \'apostrophe\'.',
  'Second paragraph with ± § °.',
  'List item one',
  'List item two',
  'Final line.',
];

export const MD_TEXT = [
  '# Main Heading 日本語',
  'Paragraph with **bold** and *italic*, café & <tag>.',
  '## Subheading',
  '- Item one',
  '- Item two',
  '1. First',
  '2. Second',
  'Final paragraph with emoji 😀.',
].join('\n');

export const MD_MARKERS = [
  'Main Heading 日本語',
  'Paragraph with **bold** and *italic*, café & <tag>.',
  'Subheading',
  'Item one',
  'Item two',
  'First',
  'Second',
  'Final paragraph with emoji 😀.',
];

export const MD_PDF_TEXT = [
  '# Main Heading',
  'Paragraph with **bold** and *italic*, café & <tag>.',
  '## Subheading',
  '- Item one',
  '- Item two',
  '1. First',
  '2. Second',
  'Final paragraph with ± § °.',
].join('\n');

export const MD_PDF_MARKERS = [
  'Main Heading',
  'Paragraph with **bold** and *italic*, café & <tag>.',
  'Subheading',
  'Item one',
  'Item two',
  'First',
  'Second',
  'Final paragraph with ± § °.',
];

export const HTML_TEXT = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>HTML Fixture</title></head>
  <body>
    <h1>Main Heading 日本語</h1>
    <p>Paragraph with <strong>bold</strong> &amp; special &lt;tag&gt; café 😀.</p>
    <h2>Subheading</h2>
    <ul><li>Item one</li><li>Item two</li></ul>
    <ol><li>First</li><li>Second</li></ol>
    <p>Second paragraph<br>with line break.</p>
    <blockquote>Quoted text — “quotes”.</blockquote>
  </body>
</html>`;

export const HTML_MARKERS = [
  'Main Heading 日本語',
  'Paragraph with bold & special <tag> café 😀.',
  'Subheading',
  'Item one',
  'Item two',
  'First',
  'Second',
  'Second paragraph',
  'with line break.',
  'Quoted text — “quotes”.',
];

export const EBOOK_TEXT = [
  'PRISMEX Ebook — café “quotes” €',
  'Paragraph with <tag> & "quotes" and emoji 🚀.',
  'Second paragraph with 日本語 and ± § µ.',
].join('\n');

export const EBOOK_MARKERS = [
  'PRISMEX Ebook — café “quotes” €',
  'Paragraph with <tag> & "quotes" and emoji 🚀.',
  'Second paragraph with 日本語 and ± § µ.',
];

export const DOCX_PARAGRAPHS = [
  'DOCX Heading 日本語',
  'Paragraph with café & <tag> “quotes” 😀.',
  'List item alpha',
  'List item beta',
  'Final DOCX paragraph with ± § µ.',
];

export const EPUB_CHAPTERS = [
  {
    id: 'ch1',
    href: 'chapter1.xhtml',
    title: 'Chapter One',
    heading: 'Chapter One',
    body: 'First chapter with café and 日本語.',
  },
  {
    id: 'ch2',
    href: 'chapter2.xhtml',
    title: 'Chapter Two',
    heading: 'Chapter Two',
    body: 'Second chapter with emoji 🚀 and €.',
  },
];

export const SHEET_HEADERS = [
  'id',
  'name',
  'balance',
  'notes',
  'code',
  'formula',
  'empty',
];

export const CSV_TEXT = [
  SHEET_HEADERS.join(','),
  '1,José,42,"quoted, value",00123,=1+1,',
  '2,日本語,-42.5,"line one\nline two",0007,+SUM(A1:A2),',
  '3,emoji 😀,-0.5,"say ""hi""",00001,@cmd,',
  '4,Negative exponent,-1e3,,0000,-2+3,',
].join('\n');

export const TSV_TEXT = [
  SHEET_HEADERS.join('\t'),
  '1\tJosé\t42\t"quoted tab\tvalue"\t00123\t=1+1\t',
  '2\t日本語\t-42.5\t"line one\nline two"\t0007\t+SUM(A1:A2)\t',
  '3\temoji 😀\t-0.5\t"say ""hi"""\t00001\t@cmd\t',
  '4\tNegative exponent\t-1e3\t\t0000\t-2+3\t',
].join('\n');

export const JSON_ROWS = [
  {
    id: 1,
    name: 'José',
    balance: 42,
    notes: 'quoted, value',
    code: '00123',
    formula: '=1+1',
    empty: '',
  },
  {
    id: 2,
    name: '日本語',
    balance: -42.5,
    notes: 'line one\nline two',
    code: '0007',
    formula: '+SUM(A1:A2)',
    empty: null,
  },
  {
    id: 3,
    name: 'emoji 😀',
    balance: -0.5,
    notes: 'say "hi"',
    code: '00001',
    formula: '@cmd',
    empty: '',
  },
  {
    id: 4,
    name: 'Negative exponent',
    balance: '-1e3',
    notes: '',
    code: '0000',
    formula: '-2+3',
    empty: '',
  },
];

export function makeDocx(paragraphs: string[]): Buffer {
  const body = paragraphs
    .map(
      (text) =>
        `<w:p><w:r><w:t xml:space="preserve">${xmlEscape(text)}</w:t></w:r></w:p>`
    )
    .join('');
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': utf8(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        '</Types>'
    ),
    '_rels/.rels': utf8(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
        '</Relationships>'
    ),
    'word/document.xml': utf8(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
        `<w:body>${body}</w:body></w:document>`
    ),
  };
  return Buffer.from(zipSync(files, { level: 6 }));
}

type XlsxCell =
  | { type: 'n'; value: string }
  | { type: 's'; index: number }
  | { type: 'inline'; value: string };

function xlsxCellXml(ref: string, cell: XlsxCell): string {
  if (cell.type === 'n') {
    return `<c r="${ref}"><v>${xmlEscape(cell.value)}</v></c>`;
  }
  if (cell.type === 's') {
    return `<c r="${ref}" t="s"><v>${cell.index}</v></c>`;
  }
  return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(
    cell.value
  )}</t></is></c>`;
}

function colName(index: number): string {
  let name = '';
  let n = index;
  while (n >= 0) {
    name = String.fromCharCode((n % 26) + 65) + name;
    n = Math.floor(n / 26) - 1;
  }
  return name;
}

export function makeXlsxFixture(): Buffer {
  const rows: Array<Array<XlsxCell | null>> = [
    SHEET_HEADERS.map((value) => ({ type: 'inline', value })),
    [
      { type: 'n', value: '1' },
      { type: 's', index: 0 },
      { type: 'n', value: '42' },
      { type: 'inline', value: 'quoted, value' },
      { type: 'inline', value: '00123' },
      { type: 'inline', value: '=1+1' },
      null,
    ],
    [
      { type: 'n', value: '2' },
      { type: 'inline', value: '日本語' },
      { type: 'n', value: '-42.5' },
      { type: 'inline', value: 'line one\nline two' },
      { type: 'inline', value: '0007' },
      { type: 'inline', value: '+SUM(A1:A2)' },
      { type: 'inline', value: '' },
    ],
    [
      { type: 'inline', value: '003' },
      { type: 'inline', value: 'emoji 😀' },
      { type: 'n', value: '-0.5' },
      { type: 's', index: 1 },
      { type: 'inline', value: '00001' },
      { type: 'inline', value: '@cmd' },
      { type: 'inline', value: '' },
    ],
    [
      { type: 'n', value: '4' },
      { type: 'inline', value: 'Negative exponent' },
      { type: 'n', value: '-1000' },
      { type: 'inline', value: '' },
      { type: 'inline', value: '0000' },
      { type: 'inline', value: '-2+3' },
      { type: 'inline', value: '' },
    ],
  ];

  const sheetRows = rows
    .map((row, rowIndex) => {
      const cells = row
        .map((cell, colIndex) =>
          cell ? xlsxCellXml(`${colName(colIndex)}${rowIndex + 1}`, cell) : ''
        )
        .join('');
      return `<row r="${rowIndex + 1}">${cells}</row>`;
    })
    .join('');

  const sharedStrings = ['José', 'say "hi"']
    .map((value) => `<si><t xml:space="preserve">${xmlEscape(value)}</t></si>`)
    .join('');

  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': utf8(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>' +
        '</Types>'
    ),
    '_rels/.rels': utf8(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>'
    ),
    'xl/workbook.xml': utf8(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets>' +
        '</workbook>'
    ),
    'xl/_rels/workbook.xml.rels': utf8(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>' +
        '</Relationships>'
    ),
    'xl/sharedStrings.xml': utf8(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="2" uniqueCount="2">${sharedStrings}</sst>`
    ),
    'xl/worksheets/sheet1.xml': utf8(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`
    ),
  };
  return Buffer.from(zipSync(files, { level: 6 }));
}

function epubChapterXhtml(
  title: string,
  heading: string,
  body: string
): string {
  return (
    '<?xml version="1.0" encoding="utf-8"?>' +
    '<!DOCTYPE html>' +
    '<html xmlns="http://www.w3.org/1999/xhtml"><head>' +
    `<title>${xmlEscape(title)}</title></head><body>` +
    `<h1>${xmlEscape(heading)}</h1><p>${xmlEscape(body)}</p>` +
    '</body></html>'
  );
}

export function makeEpubFixture(
  options: { spine?: string[]; extras?: Record<string, Uint8Array> } = {}
): Buffer {
  const spine = options.spine ?? EPUB_CHAPTERS.map((chapter) => chapter.id);
  const manifest = EPUB_CHAPTERS.map(
    (chapter) =>
      `<item id="${chapter.id}" href="${chapter.href}" media-type="application/xhtml+xml"/>`
  ).join('');
  const spineXml = spine.map((id) => `<itemref idref="${id}"/>`).join('');

  const files: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {
    mimetype: [utf8('application/epub+zip'), { level: 0 }],
    'META-INF/container.xml': utf8(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">' +
        '<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>' +
        '</container>'
    ),
    'OEBPS/content.opf': utf8(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">' +
        '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">' +
        '<dc:identifier id="uid">urn:uuid:phase13e-fixture</dc:identifier>' +
        '<dc:title>Phase 13E Fixture</dc:title><dc:language>en</dc:language></metadata>' +
        `<manifest>${manifest}</manifest><spine>${spineXml}</spine></package>`
    ),
  };
  for (const chapter of EPUB_CHAPTERS) {
    files[`OEBPS/${chapter.href}`] = utf8(
      epubChapterXhtml(chapter.title, chapter.heading, chapter.body)
    );
  }
  Object.assign(files, options.extras ?? {});
  return Buffer.from(zipSync(files, { level: 6 }));
}

export function makeDrmEpubFixture(): Buffer {
  return makeEpubFixture({
    extras: {
      'META-INF/encryption.xml': utf8(
        '<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container"/>'
      ),
    },
  });
}

export function makeMalformedEpubFixture(): Buffer {
  const files: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {
    mimetype: [utf8('application/epub+zip'), { level: 0 }],
    'OEBPS/chapter1.xhtml': utf8(
      epubChapterXhtml('Broken', 'Broken', 'No container.')
    ),
  };
  return Buffer.from(zipSync(files, { level: 6 }));
}

const WIN_ANSI_SPECIAL: Record<number, number> = {
  0x0152: 0x8c,
  0x0153: 0x9c,
  0x0160: 0x8a,
  0x0161: 0x9a,
  0x0178: 0x9f,
  0x017d: 0x8e,
  0x017e: 0x9e,
  0x0192: 0x83,
  0x02c6: 0x88,
  0x02dc: 0x98,
  0x2013: 0x96,
  0x2014: 0x97,
  0x2018: 0x91,
  0x2019: 0x92,
  0x201a: 0x82,
  0x201c: 0x93,
  0x201d: 0x94,
  0x201e: 0x84,
  0x2020: 0x86,
  0x2021: 0x87,
  0x2022: 0x95,
  0x2026: 0x85,
  0x2030: 0x89,
  0x2039: 0x8b,
  0x203a: 0x9b,
  0x20ac: 0x80,
  0x2122: 0x99,
};

function pdfWinAnsi(text: string): string {
  let out = '';
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0x3f;
    let byte = 0x3f;
    if (cp >= 0x20 && cp <= 0x7e) byte = cp;
    else if (cp >= 0xa0 && cp <= 0xff) byte = cp;
    else if (WIN_ANSI_SPECIAL[cp] !== undefined) byte = WIN_ANSI_SPECIAL[cp];
    out += String.fromCharCode(byte);
  }
  return out;
}

export function makePdfFixture(text: string): Buffer {
  const lines = text.split(/\r?\n/).slice(0, 200);
  const escaped = lines
    .map((line) =>
      pdfWinAnsi(line)
        .replace(/\\/g, '\\\\')
        .replace(/\(/g, '\\(')
        .replace(/\)/g, '\\)')
    )
    .map((line, index) => (index === 0 ? `(${line}) Tj` : `T* (${line}) Tj`))
    .join('\n');
  const stream = `BT\n/F1 12 Tf\n14 TL\n50 750 Td\n${escaped}\nET`;
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const object of objects) {
    offsets.push(pdf.length);
    pdf += object;
  }
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  return Buffer.from(pdf, 'latin1');
}

export function normalizeText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .trim();
}

export function normalizedContains(haystack: string, needle: string): boolean {
  return normalizeText(haystack).includes(normalizeText(needle));
}
