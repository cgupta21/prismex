import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { makeDocx } from './phase13e-fixtures';
import { zipSync, strToU8, zlibSync } from 'fflate';

const URL = process.env.PRISMEX_PHASE15A_URL ?? 'http://127.0.0.1:4174';
const OUT = path.join(process.cwd(), 'test-results', 'phase15a');

const A4_PORTRAIT = { width: 595.28, height: 841.89 };
const A4_LANDSCAPE = { width: 841.89, height: 595.28 };

function ensureDir(p: string) {
  fs.mkdirSync(p, { recursive: true });
}

async function addDocx(page: Page, name: string, buf: Buffer) {
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Documents' }).click();
  await page.locator('#file-input').setInputFiles({
    name,
    mimeType:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: buf,
  });
  await expect(page.locator('.file')).toHaveCount(1);
  const row = page.locator('.file').first();
  await expect(row).toBeVisible();
  await row.locator('select').selectOption('PDF');
  return row;
}

async function convertDocx(
  page: Page,
  name: string,
  buf: Buffer,
  timeout = 180000
) {
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning')
      consoleErrors.push('[' + msg.type() + '] ' + msg.text());
  });
  page.on('pageerror', (err) =>
    consoleErrors.push('[pageerror] ' + String(err))
  );
  page.on('requestfailed', (req) =>
    consoleErrors.push(
      '[requestfailed] ' + req.url() + ' :: ' + req.failure()?.errorText
    )
  );

  const row = await addDocx(page, name, buf);
  await page.locator('#convert').click();
  const downloadLink = row.getByRole('link', { name: /Download/ });
  await expect(downloadLink).toBeVisible({ timeout });
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    downloadLink.click(),
  ]);
  const suggested = dl.suggestedFilename();
  ensureDir(OUT);
  const savePath = path.join(OUT, suggested);
  await dl.saveAs(savePath);
  const bytes = fs.readFileSync(savePath);
  const relevant = consoleErrors.filter((t) =>
    /csp|refused|blocked|violat|content-security|external|evil\.example/i.test(
      t
    )
  );
  return {
    suggested,
    savePath,
    bytes,
    consoleErrors,
    relevantConsole: relevant,
    row,
  };
}

function assertPdfHeader(bytes: Buffer) {
  expect(bytes.length).toBeGreaterThan(1000);
  expect(bytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');
}

interface PdfPageInfo {
  page: number;
  width: number;
  height: number;
  textLen: number;
  hasVisibleContent: boolean;
  imageOps: number;
}

async function validatePdfWithPdfjs(bytes: Buffer) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    disableWorker: true,
    isEvalSupported: false,
  });
  const doc = await loadingTask.promise;
  const ops = (pdfjs as unknown as { OPS: Record<string, number> }).OPS;
  const imageOpCodes = new Set(
    [
      ops?.paintImageXObject,
      ops?.paintInlineImageXObject,
      ops?.paintImageMaskXObject,
    ].filter((code): code is number => typeof code === 'number')
  );

  const pageInfos: PdfPageInfo[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const vp = page.getViewport({ scale: 1.0 });
    const content = await page.getTextContent();
    const text = (content.items as Array<{ str?: string }>)
      .map((it) => it.str || '')
      .join('')
      .trim();
    const opList = await page.getOperatorList();
    const imageOps = opList.fnArray.filter((fn) => imageOpCodes.has(fn)).length;
    const hasVisibleContent =
      opList.fnArray.length > 0 || text.length > 0 || imageOps > 0;
    pageInfos.push({
      page: i,
      width: vp.width,
      height: vp.height,
      textLen: text.length,
      hasVisibleContent,
      imageOps,
    });
  }
  try {
    await (doc as unknown as { cleanup?: () => Promise<void> }).cleanup?.();
  } catch {
    void 0;
  }
  try {
    await (doc as unknown as { destroy?: () => Promise<void> }).destroy?.();
  } catch {
    void 0;
  }
  try {
    await (
      loadingTask as unknown as { destroy?: () => Promise<void> }
    ).destroy?.();
  } catch {
    void 0;
  }
  const numPages = doc.numPages;
  return { numPages, pageInfos };
}

interface ExtractedImage {
  width: number;
  height: number;
  data: Buffer;
}

function extractPdfJpegs(bytes: Buffer): ExtractedImage[] {
  const latin = bytes.toString('latin1');
  const result: ExtractedImage[] = [];
  const pattern = /\/Subtype\s*\/Image/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(latin)) !== null) {
    const streamPos = latin.indexOf('stream', match.index);
    if (streamPos === -1) break;
    const endPos = latin.indexOf('endstream', streamPos);
    if (endPos === -1) break;
    const dict = latin.slice(match.index, streamPos);
    const width = Number(/\/Width\s+(\d+)/.exec(dict)?.[1] ?? 0);
    const height = Number(/\/Height\s+(\d+)/.exec(dict)?.[1] ?? 0);
    let dataStart = streamPos + 'stream'.length;
    if (latin[dataStart] === '\r') dataStart += 1;
    if (latin[dataStart] === '\n') dataStart += 1;
    let dataEnd = endPos;
    while (
      dataEnd > dataStart &&
      (latin[dataEnd - 1] === '\n' || latin[dataEnd - 1] === '\r')
    ) {
      dataEnd -= 1;
    }
    const data = bytes.subarray(dataStart, dataEnd);
    if (data.length > 2 && data[0] === 0xff && data[1] === 0xd8) {
      result.push({ width, height, data });
    }
    pattern.lastIndex = endPos + 'endstream'.length;
  }
  return result;
}

interface PageImageStats {
  width: number;
  height: number;
  nonWhiteRatio: number;
  redPixels: number;
  bounds: { x0: number; y0: number; x1: number; y1: number };
}

async function analyzePageImage(
  page: Page,
  image: Buffer
): Promise<PageImageStats> {
  return page.evaluate(
    async (dataUrl) => {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('image decode failed'));
        img.src = dataUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('no 2d context');
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let nonWhite = 0;
      let red = 0;
      let x0 = canvas.width;
      let y0 = canvas.height;
      let x1 = -1;
      let y1 = -1;
      for (let y = 0; y < canvas.height; y += 1) {
        for (let x = 0; x < canvas.width; x += 1) {
          const i = (y * canvas.width + x) * 4;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          if (r < 245 || g < 245 || b < 245) {
            nonWhite += 1;
            if (x < x0) x0 = x;
            if (y < y0) y0 = y;
            if (x > x1) x1 = x;
            if (y > y1) y1 = y;
          }
          if (r > 150 && g < 110 && b < 110) red += 1;
        }
      }
      canvas.width = 0;
      canvas.height = 0;
      return {
        width: img.width,
        height: img.height,
        nonWhiteRatio: nonWhite / (img.width * img.height),
        redPixels: red,
        bounds: { x0, y0, x1, y1 },
      };
    },
    'data:image/jpeg;base64,' + image.toString('base64')
  );
}

function assertNear(value: number, expected: number, tolerance: number) {
  expect(
    Math.abs(value - expected),
    `expected ${value} ~= ${expected} +/- ${tolerance}`
  ).toBeLessThanOrEqual(tolerance);
}

function assertA4Page(
  page: PdfPageInfo,
  orientation: 'portrait' | 'landscape'
) {
  const target = orientation === 'portrait' ? A4_PORTRAIT : A4_LANDSCAPE;
  assertNear(page.width, target.width, 3);
  assertNear(page.height, target.height, 3);
}

function makeComplexDocx(): Buffer {
  const paras: string[] = [
    'ACADEMIC PROJECT REPORT',
    'Department of Computer Science and Engineering',
    'University of Example - College of Engineering',
    '',
    'Submitted by: Chandan Kumar Gupta   Roll No: 21CS001',
    'Guide: Prof. Example Name',
    '',
    'CERTIFICATE',
    'This is to certify that the project report is the bonafide work of the student.',
    '',
    'ABSTRACT',
    'This report demonstrates DOCX to PDF conversion fidelity for headings, paragraphs, tables, spacing, and Unicode: cafe naive - section sign.',
    'The system converts files locally in the browser without external uploads.',
    '',
    '1. INTRODUCTION',
    'PRISMEX is a local-first file converter. This paragraph is intentionally long to test wrapping and spacing across the rendered page layout. It should remain readable and preserve order. The converter must not upload files. It should preserve headings, paragraph spacing, and page breaks where possible.',
    '2. METHODOLOGY',
    'Table 1: Sample Results',
    'Item | Value | Status | Remarks',
    'Alpha | 42 | PASS | Within limits',
    'Beta | 7 | PASS | Stable',
    'Gamma | 100 | PASS | Verified',
    'Delta | 3.14 | PASS | Unicode: mu',
    '',
    '3. RESULTS AND DISCUSSION',
    'The conversion preserves visible layout. Images/logos in real documents should remain visible. Borders and alignment should not overlap.',
    'Long paragraph: Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.',
    '4. CONCLUSION',
    'All processing is local. No external services used.',
  ];
  const big: string[] = [];
  for (let i = 0; i < 5; i++) {
    for (const p of paras)
      big.push(
        p
          ? i === 0
            ? p
            : p + (p.includes('|') ? '' : ' (section ' + (i + 1) + ')')
          : p
      );
    big.push('');
  }
  return makeDocx(big);
}

function makeMaliciousExternalRelDocx(): Buffer {
  const files: Record<string, Uint8Array> = {};
  files['[Content_Types].xml'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
  );
  files['_rels/.rels'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
  );
  files['word/document.xml'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Hi</w:t></w:r></w:p></w:body></w:document>'
  );
  files['word/_rels/document.xml.rels'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="https://evil.example/image.png" TargetMode="External"/></Relationships>'
  );
  return Buffer.from(zipSync(files, { level: 0 }));
}

function makeSafeHyperlinkDocx(): Buffer {
  // External hyperlink relationships are common in academic docs; they must not be fetched during render.
  const files: Record<string, Uint8Array> = {};
  files['[Content_Types].xml'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
  );
  files['_rels/.rels'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
  );
  files['word/document.xml'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body><w:p><w:hyperlink r:id="rId5"><w:r><w:t>Reference Link</w:t></w:r></w:hyperlink></w:p></w:body></w:document>'
  );
  files['word/_rels/document.xml.rels'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://example.edu/reference" TargetMode="External"/></Relationships>'
  );
  return Buffer.from(zipSync(files, { level: 0 }));
}

function makeUnsafeXmlDocx(): Buffer {
  const files: Record<string, Uint8Array> = {};
  files['[Content_Types].xml'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
  );
  files['_rels/.rels'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
  );
  files['word/document.xml'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>&xxe;</w:t></w:r></w:p></w:body></w:document>'
  );
  return Buffer.from(zipSync(files, { level: 0 }));
}

function makeAltChunkDocx(): Buffer {
  const files: Record<string, Uint8Array> = {};
  files['[Content_Types].xml'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
  );
  files['_rels/.rels'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
  );
  files['word/document.xml'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body><w:altChunk r:id="htmlChunk"/><w:sectPr/></w:body></w:document>'
  );
  files['word/_rels/document.xml.rels'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="htmlChunk" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/aFChunk" Target="chunk.html"/></Relationships>'
  );
  files['word/chunk.html'] = strToU8(
    '<html><body><script>alert(1)</script><p>bad</p></body></html>'
  );
  return Buffer.from(zipSync(files, { level: 0 }));
}

// ---------- Deterministic layout fixtures ----------

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = strToU8(type);
  const body = new Uint8Array(typeBytes.length + data.length);
  body.set(typeBytes, 0);
  body.set(data, typeBytes.length);
  const out = new Uint8Array(8 + body.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(body, 4);
  view.setUint32(4 + body.length, crc32(body));
  return out;
}

function makeSolidPng(
  width: number,
  height: number,
  rgb: number[]
): Uint8Array {
  const raw = new Uint8Array(height * (1 + width * 4));
  for (let y = 0; y < height; y += 1) {
    const row = y * (1 + width * 4);
    raw[row] = 0;
    for (let x = 0; x < width; x += 1) {
      const i = row + 1 + x * 4;
      raw[i] = rgb[0];
      raw[i + 1] = rgb[1];
      raw[i + 2] = rgb[2];
      raw[i + 3] = 255;
    }
  }
  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width);
  ihdrView.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const signature = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);
  const chunks = [
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlibSync(raw)),
    pngChunk('IEND', new Uint8Array(0)),
  ];
  const total = signature.length + chunks.reduce((n, c) => n + c.length, 0);
  const png = new Uint8Array(total);
  png.set(signature, 0);
  let offset = signature.length;
  for (const chunk of chunks) {
    png.set(chunk, offset);
    offset += chunk.length;
  }
  return png;
}

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function wRun(text: string, bold = false, sizeHalfPoints?: number): string {
  const props =
    (bold ? '<w:b/>' : '') +
    (sizeHalfPoints ? `<w:sz w:val="${sizeHalfPoints}"/>` : '');
  return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
}

function wP(
  text: string,
  options: {
    bold?: boolean;
    size?: number;
    align?: 'center' | 'left' | 'right';
    pageBreakBefore?: boolean;
  } = {}
): string {
  const props =
    (options.align ? `<w:jc w:val="${options.align}"/>` : '') +
    (options.pageBreakBefore ? '<w:pageBreakBefore/>' : '');
  return `<w:p>${props ? `<w:pPr>${props}</w:pPr>` : ''}${wRun(text, options.bold, options.size)}</w:p>`;
}

const PAGE_BREAK = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';

function wTable(rows: string[][], widthTwips = 9000): string {
  const columns = Math.max(...rows.map((row) => row.length));
  const colWidth = Math.floor(widthTwips / columns);
  const border = (side: string) =>
    `<w:${side} w:val="single" w:sz="8" w:space="0" w:color="333333"/>`;
  const borders =
    '<w:tblBorders>' +
    ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
      .map(border)
      .join('') +
    '</w:tblBorders>';
  const grid = Array.from(
    { length: columns },
    () => `<w:gridCol w:w="${colWidth}"/>`
  ).join('');
  const trs = rows
    .map((row, rowIndex) => {
      const cells = row
        .map(
          (cell) =>
            `<w:tc><w:tcPr><w:tcW w:w="${colWidth}" w:type="dxa"/>${
              rowIndex === 0
                ? '<w:shd w:val="clear" w:color="auto" w:fill="E8EEF7"/>'
                : ''
            }</w:tcPr>${wP(cell, { bold: rowIndex === 0 })}</w:tc>`
        )
        .join('');
      return `<w:tr>${cells}</w:tr>`;
    })
    .join('');
  return `<w:tbl><w:tblPr><w:tblW w:w="${widthTwips}" w:type="dxa"/>${borders}</w:tblPr><w:tblGrid>${grid}</w:tblGrid>${trs}</w:tbl>`;
}

function makeLayoutDocx(): Buffer {
  const logo = makeSolidPng(120, 60, [220, 30, 30]);
  const drawing = `
    <w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing>
      <wp:inline distT="0" distB="0" distL="0" distR="0">
        <wp:extent cx="1143000" cy="571500"/>
        <wp:docPr id="1" name="University Logo"/>
        <a:graphic>
          <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
            <pic:pic>
              <pic:nvPicPr><pic:cNvPr id="1" name="University Logo"/><pic:cNvPicPr/></pic:nvPicPr>
              <pic:blipFill><a:blip r:embed="rIdLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
              <pic:spPr>
                <a:xfrm><a:off x="0" y="0"/><a:ext cx="1143000" cy="571500"/></a:xfrm>
                <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
              </pic:spPr>
            </pic:pic>
          </a:graphicData>
        </a:graphic>
      </wp:inline>
    </w:drawing></w:r></w:p>`;

  const longSentence =
    'PRISMEX converts documents entirely in the browser without uploading any data. ' +
    'This sentence is repeated to force automatic pagination across multiple A4 pages. ' +
    'It must never be clipped, overlapped or compressed into a single oversized PDF page. ';
  const longParagraph = `<w:p>${wRun(longSentence.repeat(40))}</w:p>`;
  const unicodeParagraph = wP(
    'Unicode verification: café naïve — “quotes” ± § µ 日本語 ελληνικά — 100% local.',
    { align: 'center' }
  );

  const portraitSectPr =
    '<w:sectPr>' +
    '<w:headerReference w:type="default" r:id="rIdHeader"/>' +
    '<w:footerReference w:type="default" r:id="rIdFooter"/>' +
    '<w:pgSz w:w="11906" w:h="16838"/>' +
    '<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/>' +
    '</w:sectPr>';
  const landscapeSectPr =
    '<w:sectPr>' +
    '<w:headerReference w:type="default" r:id="rIdHeader"/>' +
    '<w:footerReference w:type="default" r:id="rIdFooter"/>' +
    '<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>' +
    '<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/>' +
    '</w:sectPr>';

  const portraitBody =
    wP('PRISMEX UNIVERSITY', { bold: true, size: 56, align: 'center' }) +
    drawing +
    wP('ACADEMIC PROJECT REPORT', { bold: true, size: 40, align: 'center' }) +
    wP('Department of Computer Science and Engineering', {
      align: 'center',
    }) +
    wP('Submitted by: Chandan Kumar Gupta   Roll No: 21CS001', {
      align: 'center',
    }) +
    PAGE_BREAK +
    wP('1. TABLES, BORDERS AND ALIGNMENT', { bold: true, size: 30 }) +
    wTable([
      ['Item', 'Value', 'Status', 'Remarks'],
      ['Alpha', '42', 'PASS', 'Within limits'],
      ['Beta', '7', 'PASS', 'Stable'],
      ['Gamma', '100', 'PASS', 'Verified'],
      ['Delta', '3.14', 'PASS', 'μ symbol'],
    ]) +
    wP('Table 1: Border and alignment verification.', { align: 'center' }) +
    PAGE_BREAK +
    wP('2. AUTOMATIC PAGINATION', { bold: true, size: 30 }) +
    longParagraph +
    unicodeParagraph +
    PAGE_BREAK +
    wP('3. PORTRAIT SECTION END — next section is landscape.', { bold: true }) +
    `<w:p><w:pPr>${portraitSectPr}</w:pPr>${wRun('End of portrait section.')}</w:p>`;

  const landscapeBody =
    wP('4. LANDSCAPE SECTION', { bold: true, size: 30 }) +
    wTable(
      [
        ['Column A', 'Column B', 'Column C', 'Column D', 'Column E'],
        ['A1', 'B1', 'C1', 'D1', 'E1'],
        ['A2', 'B2', 'C2', 'D2', 'E2'],
      ],
      12000
    ) +
    wP('Landscape page with a wider borderless-aligned table.') +
    wP('π 3.14159 · √2 · ∑ · ∞ · Unicode survives rasterization.');

  const documentXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document ' +
    'xmlns:wpc="http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
    'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" ' +
    'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
    'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
    '<w:body>' +
    portraitBody +
    landscapeBody +
    landscapeSectPr +
    '</w:body></w:document>';

  const headerXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:p><w:pPr><w:jc w:val="right"/></w:pPr>' +
    '<w:r><w:rPr><w:sz w:val="18"/><w:color w:val="555555"/></w:rPr>' +
    '<w:t>PRISMEX University — Academic Report</w:t></w:r></w:p></w:hdr>';

  const footerXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:p><w:pPr><w:jc w:val="center"/></w:pPr>' +
    '<w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:t>Page</w:t></w:r>' +
    '<w:r><w:t xml:space="preserve"> </w:t></w:r>' +
    '<w:r><w:fldChar w:fldCharType="begin"/></w:r>' +
    '<w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>' +
    '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' +
    '<w:r><w:t>1</w:t></w:r>' +
    '<w:r><w:fldChar w:fldCharType="end"/></w:r>' +
    '<w:r><w:t xml:space="preserve"> of </w:t></w:r>' +
    '<w:r><w:fldChar w:fldCharType="begin"/></w:r>' +
    '<w:r><w:instrText xml:space="preserve"> NUMPAGES </w:instrText></w:r>' +
    '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' +
    '<w:r><w:t>1</w:t></w:r>' +
    '<w:r><w:fldChar w:fldCharType="end"/></w:r>' +
    '</w:p></w:ftr>';

  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Default Extension="png" ContentType="image/png"/>' +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' +
        '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' +
        '</Types>'
    ),
    '_rels/.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
        '</Relationships>'
    ),
    'word/_rels/document.xml.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rIdHeader" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>' +
        '<Relationship Id="rIdFooter" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>' +
        '<Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.png"/>' +
        '</Relationships>'
    ),
    'word/document.xml': strToU8(documentXml),
    'word/header1.xml': strToU8(headerXml),
    'word/footer1.xml': strToU8(footerXml),
    'word/media/logo.png': logo,
  };
  return Buffer.from(zipSync(files, { level: 6 }));
}

function makeLongParagraphDocx(sentences: number): Buffer {
  const sentence =
    'Automatic pagination must keep each text line intact while distributing the paragraph across standard pages. ';
  const body = `<w:p>${wRun(sentence.repeat(sentences))}</w:p>`;
  const documentXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    `<w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body>` +
    '</w:document>';
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
    ),
    '_rels/.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
    ),
    'word/document.xml': strToU8(documentXml),
  };
  return Buffer.from(zipSync(files, { level: 6 }));
}

function makeTooManyPagesDocx(pages: number): Buffer {
  let body = '';
  for (let i = 0; i < pages; i += 1) {
    body += wP('Page content ' + (i + 1));
    body += PAGE_BREAK;
  }
  const documentXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    `<w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body>` +
    '</w:document>';
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
    ),
    '_rels/.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
    ),
    'word/document.xml': strToU8(documentXml),
  };
  return Buffer.from(zipSync(files, { level: 6 }));
}

test.describe('Phase 15B.2 DOCX->PDF pagination verification', () => {
  test('simple DOCX without pgSz uses A4 page geometry', async ({
    page,
  }, testInfo) => {
    const buf = makeDocx([
      'Hello PRISMEX',
      'Simple paragraph',
      'Unicode: café naïve 日本語',
    ]);
    const res = await convertDocx(page, 'simple.docx', buf);
    expect(res.suggested.toLowerCase()).toMatch(/\.pdf$/);
    assertPdfHeader(res.bytes);
    const info = await validatePdfWithPdfjs(res.bytes);
    expect(info.numPages).toBe(1);
    assertA4Page(info.pageInfos[0], 'portrait');
    expect(info.pageInfos[0].imageOps).toBeGreaterThan(0);
    expect(res.relevantConsole, 'no CSP/external request errors').toEqual([]);
    console.log(
      'SIMPLE_A4',
      testInfo.project.name,
      JSON.stringify(info.pageInfos[0])
    );
  });

  test('complex DOCX paginates into multiple A4 pages', async ({
    page,
  }, testInfo) => {
    const buf = makeComplexDocx();
    const res = await convertDocx(page, 'complex-report.docx', buf);
    assertPdfHeader(res.bytes);
    const info = await validatePdfWithPdfjs(res.bytes);
    expect(info.numPages).toBeGreaterThan(1);
    for (const p of info.pageInfos) {
      assertA4Page(p, 'portrait');
      expect(p.hasVisibleContent).toBe(true);
      expect(p.imageOps).toBeGreaterThan(0);
    }
    expect(res.relevantConsole, 'no CSP/external request errors').toEqual([]);
    console.log(
      'COMPLEX_PAGINATED',
      testInfo.project.name,
      JSON.stringify({
        numPages: info.numPages,
        first: info.pageInfos[0],
        last: info.pageInfos[info.pageInfos.length - 1],
        size: res.bytes.length,
      })
    );
  });

  test('layout DOCX: cover logo, tables, headers/footers, breaks, portrait+landscape', async ({
    page,
  }, testInfo) => {
    const requests: string[] = [];
    page.on('request', (req) => {
      if (/evil\.example|example\.edu/.test(req.url()))
        requests.push(req.url());
    });
    const res = await convertDocx(
      page,
      'academic-layout.docx',
      makeLayoutDocx()
    );
    assertPdfHeader(res.bytes);
    const info = await validatePdfWithPdfjs(res.bytes);
    expect(info.numPages).toBeGreaterThanOrEqual(5);

    // Every page must have standard A4 geometry; an oversized single page fails.
    const orientations = new Set<'portrait' | 'landscape'>();
    for (const p of info.pageInfos) {
      const portrait =
        Math.abs(p.width - A4_PORTRAIT.width) <= 3 &&
        Math.abs(p.height - A4_PORTRAIT.height) <= 3;
      const landscape =
        Math.abs(p.width - A4_LANDSCAPE.width) <= 3 &&
        Math.abs(p.height - A4_LANDSCAPE.height) <= 3;
      expect(portrait || landscape, `non-A4 page ${JSON.stringify(p)}`).toBe(
        true
      );
      orientations.add(portrait ? 'portrait' : 'landscape');
      expect(p.hasVisibleContent).toBe(true);
      expect(p.imageOps).toBeGreaterThan(0);
    }
    expect(orientations.has('portrait')).toBe(true);
    expect(orientations.has('landscape')).toBe(true);
    assertA4Page(info.pageInfos[0], 'portrait');

    // PDF raster images must match page count and have adequate resolution.
    const images = extractPdfJpegs(res.bytes);
    expect(images.length).toBe(info.numPages);
    for (let i = 0; i < images.length; i += 1) {
      const image = images[i];
      const p = info.pageInfos[i];
      expect(image.width).toBeGreaterThanOrEqual(Math.floor(p.width * 1.5));
      expect(image.height).toBeGreaterThanOrEqual(Math.floor(p.height * 1.5));
    }

    // Independent visual analysis of each page image.
    ensureDir(OUT);
    const stats: PageImageStats[] = [];
    for (let i = 0; i < images.length; i += 1) {
      fs.writeFileSync(
        path.join(OUT, `layout-${testInfo.project.name}-page-${i + 1}.jpg`),
        images[i].data
      );
      stats.push(await analyzePageImage(page, images[i].data));
    }

    // Cover page must contain the red university logo and substantial content.
    expect(stats[0].redPixels).toBeGreaterThan(100);
    expect(stats[0].nonWhiteRatio).toBeGreaterThan(0.002);
    // Explicit page break: logo must not bleed onto page 2.
    expect(stats[1].redPixels).toBeLessThan(20);
    for (const s of stats) {
      expect(s.nonWhiteRatio).toBeGreaterThan(0.001);
      expect(s.nonWhiteRatio).toBeLessThan(0.85);
      // No content should be clipped at the page edges.
      expect(s.bounds.x0).toBeGreaterThan(0);
      expect(s.bounds.y0).toBeGreaterThan(0);
      expect(s.bounds.x1).toBeLessThan(s.width - 1);
      expect(s.bounds.y1).toBeLessThan(s.height - 1);
    }

    expect(requests, 'no external resource requests').toEqual([]);
    expect(res.relevantConsole, 'no CSP/external request errors').toEqual([]);
    console.log(
      'LAYOUT',
      testInfo.project.name,
      JSON.stringify({
        numPages: info.numPages,
        dims: info.pageInfos.map((p) => [
          p.page,
          +p.width.toFixed(1),
          +p.height.toFixed(1),
        ]),
        images: images.map((im) => [im.width, im.height]),
        stats: stats.map((s) => ({
          nonWhite: +s.nonWhiteRatio.toFixed(4),
          red: s.redPixels,
        })),
        size: res.bytes.length,
      })
    );
  });

  test('long single paragraph paginates without one oversized page', async ({
    page,
  }, testInfo) => {
    const res = await convertDocx(
      page,
      'long-paragraph.docx',
      makeLongParagraphDocx(70)
    );
    const info = await validatePdfWithPdfjs(res.bytes);
    expect(info.numPages).toBeGreaterThanOrEqual(2);
    for (const p of info.pageInfos) {
      assertA4Page(p, 'portrait');
      expect(p.imageOps).toBeGreaterThan(0);
    }
    console.log(
      'LONG_PARAGRAPH',
      testInfo.project.name,
      JSON.stringify({ numPages: info.numPages })
    );
  });

  test('batch DOCX files produce individual PDFs', async ({ page }) => {
    await page.goto(URL, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Documents' }).click();
    const a = makeDocx(['Batch A', 'First file']);
    const b = makeDocx(['Batch B', 'Second file']);
    await page.locator('#file-input').setInputFiles([
      {
        name: 'a.docx',
        mimeType:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        buffer: a,
      },
      {
        name: 'b.docx',
        mimeType:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        buffer: b,
      },
    ]);
    await expect(page.locator('.file')).toHaveCount(2);
    const rows = page.locator('.file');
    await rows.nth(0).locator('select').selectOption('PDF');
    await rows.nth(1).locator('select').selectOption('PDF');
    await page.locator('#convert').click();
    await expect(
      rows.nth(0).getByRole('link', { name: /Download/ })
    ).toBeVisible({ timeout: 180000 });
    await expect(
      rows.nth(1).getByRole('link', { name: /Download/ })
    ).toBeVisible({ timeout: 180000 });
  });

  test('resource limit: more than 200 rendered pages is rejected', async ({
    page,
  }) => {
    const row = await addDocx(
      page,
      'too-many-pages.docx',
      makeTooManyPagesDocx(205)
    );
    await page.locator('#convert').click();
    await expect(row.locator('small')).toContainText(
      /maximum|limit|too many|exceeds/i,
      { timeout: 120000 }
    );
    await expect(row.getByRole('link', { name: /Download/ })).toHaveCount(0);
  });

  test('removing a file during rendering cancels and cleans up DOM', async ({
    page,
  }) => {
    const row = await addDocx(page, 'cancel-layout.docx', makeLayoutDocx());
    await page.locator('#convert').click();
    await page.waitForTimeout(150);
    if ((await row.count()) > 0) {
      const remove = row.locator('button.remove');
      if ((await remove.count()) > 0) await remove.click();
    }
    await page.waitForTimeout(2500);
    await expect(page.locator('[data-prismex-docx-render]')).toHaveCount(0);
    await expect(page.locator('#queue a[download]')).toHaveCount(0);
  });

  test('malformed DOCX fails safely', async ({ page }) => {
    await page.goto(URL, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Documents' }).click();
    await page.locator('#file-input').setInputFiles({
      name: 'broken.docx',
      mimeType:
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: Buffer.from('not a zip docx'),
    });
    const row = page.locator('.file').first();
    if ((await row.count()) === 0) {
      await expect(page.locator('body')).toContainText(
        /invalid|error|failed|unsupported|corrupt|reject/i
      );
      return;
    }
    await row.locator('select').selectOption('PDF');
    await page.locator('#convert').click();
    await expect(row.locator('small')).toContainText(
      /failed|invalid|error|Validation|corrupt|unsupported/i,
      { timeout: 60000 }
    );
  });

  test('DOCX with external relationship is blocked before render', async ({
    page,
  }) => {
    const requests: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('evil.example')) requests.push(req.url());
    });
    await page.goto(URL, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Documents' }).click();
    await page.locator('#file-input').setInputFiles({
      name: 'external.docx',
      mimeType:
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: makeMaliciousExternalRelDocx(),
    });
    const row = page.locator('.file').first();
    if ((await row.count()) === 0) {
      await expect(page.locator('body')).toContainText(
        /invalid|error|blocked|external|security|reject/i
      );
    } else {
      await row.locator('select').selectOption('PDF');
      await page.locator('#convert').click();
      await expect(row.locator('small')).toContainText(
        /blocked|security|external relationships|invalid/i,
        { timeout: 60000 }
      );
    }
    expect(requests, 'no external requests').toEqual([]);
  });

  test('DOCX with altChunk is blocked', async ({ page }) => {
    await page.goto(URL, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Documents' }).click();
    await page.locator('#file-input').setInputFiles({
      name: 'altchunk.docx',
      mimeType:
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: makeAltChunkDocx(),
    });
    const row = page.locator('.file').first();
    if ((await row.count()) === 0) {
      await expect(page.locator('body')).toContainText(
        /invalid|error|blocked|altchunk|security|reject/i
      );
      return;
    }
    await row.locator('select').selectOption('PDF');
    await page.locator('#convert').click();
    await expect(row.locator('small')).toContainText(
      /altChunk|blocked|security|invalid|external/i,
      { timeout: 60000 }
    );
  });

  test('safe hyperlink DOCX converts (no external fetch)', async ({ page }) => {
    const external: string[] = [];
    page.on('request', (req) => {
      if (/example\.edu|evil\.example/.test(req.url()))
        external.push(req.url());
    });
    const res = await convertDocx(
      page,
      'hyperlink.docx',
      makeSafeHyperlinkDocx()
    );
    assertPdfHeader(res.bytes);
    const info = await validatePdfWithPdfjs(res.bytes);
    expect(info.numPages).toBeGreaterThan(0);
    assertA4Page(info.pageInfos[0], 'portrait');
    expect(external).toEqual([]);
  });

  test('unsafe XML entity/DOCTYPE DOCX is blocked', async ({ page }) => {
    await page.goto(URL, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Documents' }).click();
    await page.locator('#file-input').setInputFiles({
      name: 'xxe.docx',
      mimeType:
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: makeUnsafeXmlDocx(),
    });
    const row = page.locator('.file').first();
    await page
      .waitForFunction(
        () =>
          !!document.querySelector('.file') ||
          /invalid|error|blocked|unsafe|xml|reject/i.test(
            document.body.innerText
          ),
        null,
        { timeout: 30000 }
      )
      .catch(() => undefined);
    if ((await row.count()) === 0) {
      await expect(page.locator('body')).toContainText(
        /invalid|error|blocked|unsafe|xml|reject/i
      );
      return;
    }
    await row.locator('select').selectOption('PDF');
    await page.locator('#convert').click();
    await expect(row.locator('small')).toContainText(
      /unsafe|invalid|blocked|xml|doctype|entity/i,
      { timeout: 60000 }
    );
  });
});
