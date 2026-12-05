import type {
  EngineLimits,
  FileCategory,
  FormatDefinition,
  SupportedFormat,
} from '../types/conversion';

export const DEFAULT_ENGINE_LIMITS: EngineLimits = {
  maxFileSizeBytes: 100 * 1024 * 1024, // 100 MB per file
  maxBatchFiles: 25,
  maxTotalBatchBytes: 500 * 1024 * 1024, // 500 MB per batch
  maxConcurrency: 2,
  workerTimeoutMs: 30_000,
};

export const FORMAT_REGISTRY: Record<SupportedFormat, FormatDefinition> = {
  // Images
  PNG: {
    id: 'PNG',
    displayName: 'PNG Image',
    extensions: ['png'],
    mimeTypes: ['image/png'],
    category: 'Images',
    availability: 'planned',
    supportsQuality: false,
    supportsMetadata: true,
  },
  JPG: {
    id: 'JPG',
    displayName: 'JPEG Image',
    extensions: ['jpg', 'jpeg'],
    mimeTypes: ['image/jpeg'],
    category: 'Images',
    availability: 'planned',
    supportsQuality: true,
    supportsMetadata: true,
  },
  WEBP: {
    id: 'WEBP',
    displayName: 'WebP Image',
    extensions: ['webp'],
    mimeTypes: ['image/webp'],
    category: 'Images',
    availability: 'planned',
    supportsQuality: true,
    supportsMetadata: true,
  },
  AVIF: {
    id: 'AVIF',
    displayName: 'AVIF Image',
    extensions: ['avif'],
    mimeTypes: ['image/avif'],
    category: 'Images',
    availability: 'planned',
    supportsQuality: true,
    supportsMetadata: true,
  },
  BMP: {
    id: 'BMP',
    displayName: 'Bitmap Image',
    extensions: ['bmp'],
    mimeTypes: ['image/bmp'],
    category: 'Images',
    availability: 'planned',
  },
  ICO: {
    id: 'ICO',
    displayName: 'Windows Icon',
    extensions: ['ico'],
    mimeTypes: ['image/x-icon', 'image/vnd.microsoft.icon'],
    category: 'Images',
    availability: 'planned',
  },
  TIFF: {
    id: 'TIFF',
    displayName: 'TIFF Image',
    extensions: ['tiff', 'tif'],
    mimeTypes: ['image/tiff'],
    category: 'Images',
    availability: 'planned',
  },
  GIF: {
    id: 'GIF',
    displayName: 'GIF Image',
    extensions: ['gif'],
    mimeTypes: ['image/gif'],
    category: 'Images',
    availability: 'planned',
  },
  SVG: {
    id: 'SVG',
    displayName: 'Scalable Vector Graphics',
    extensions: ['svg'],
    mimeTypes: ['image/svg+xml'],
    category: 'Images',
    availability: 'planned',
  },

  // Documents
  TXT: {
    id: 'TXT',
    displayName: 'Plain Text',
    extensions: ['txt'],
    mimeTypes: ['text/plain'],
    category: 'Documents',
    availability: 'planned',
  },
  MD: {
    id: 'MD',
    displayName: 'Markdown',
    extensions: ['md', 'markdown'],
    mimeTypes: ['text/markdown'],
    category: 'Documents',
    availability: 'planned',
  },
  HTML: {
    id: 'HTML',
    displayName: 'HTML Document',
    extensions: ['html', 'htm'],
    mimeTypes: ['text/html'],
    category: 'Documents',
    availability: 'planned',
  },
  PDF: {
    id: 'PDF',
    displayName: 'PDF Document',
    extensions: ['pdf'],
    mimeTypes: ['application/pdf'],
    category: 'Documents',
    availability: 'planned',
  },
  DOCX: {
    id: 'DOCX',
    displayName: 'Word Document',
    extensions: ['docx'],
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
    category: 'Documents',
    availability: 'planned',
  },
  RTF: {
    id: 'RTF',
    displayName: 'Rich Text Format',
    extensions: ['rtf'],
    mimeTypes: ['application/rtf'],
    category: 'Documents',
    availability: 'planned',
  },

  // Spreadsheets
  XLSX: {
    id: 'XLSX',
    displayName: 'Excel Workbook',
    extensions: ['xlsx'],
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ],
    category: 'Spreadsheets',
    availability: 'planned',
  },
  ODS: {
    id: 'ODS',
    displayName: 'OpenDocument Spreadsheet',
    extensions: ['ods'],
    mimeTypes: ['application/vnd.oasis.opendocument.spreadsheet'],
    category: 'Spreadsheets',
    availability: 'planned',
  },
  CSV: {
    id: 'CSV',
    displayName: 'Comma-Separated Values',
    extensions: ['csv'],
    mimeTypes: ['text/csv'],
    category: 'Data',
    availability: 'planned',
  },
  TSV: {
    id: 'TSV',
    displayName: 'Tab-Separated Values',
    extensions: ['tsv'],
    mimeTypes: ['text/tab-separated-values'],
    category: 'Data',
    availability: 'planned',
  },

  // Structured Data
  JSON: {
    id: 'JSON',
    displayName: 'JSON Data',
    extensions: ['json'],
    mimeTypes: ['application/json'],
    category: 'Data',
    availability: 'planned',
  },
  XML: {
    id: 'XML',
    displayName: 'XML Data',
    extensions: ['xml'],
    mimeTypes: ['application/xml', 'text/xml'],
    category: 'Data',
    availability: 'planned',
  },
  YAML: {
    id: 'YAML',
    displayName: 'YAML Data',
    extensions: ['yaml', 'yml'],
    mimeTypes: ['application/yaml', 'text/yaml'],
    category: 'Data',
    availability: 'planned',
  },
  TOML: {
    id: 'TOML',
    displayName: 'TOML Data',
    extensions: ['toml'],
    mimeTypes: ['application/toml'],
    category: 'Data',
    availability: 'planned',
  },

  // Audio
  WAV: {
    id: 'WAV',
    displayName: 'WAV Audio',
    extensions: ['wav'],
    mimeTypes: ['audio/wav', 'audio/x-wav'],
    category: 'Audio',
    availability: 'planned',
    supportsQuality: false,
  },
  MP3: {
    id: 'MP3',
    displayName: 'MP3 Audio',
    extensions: ['mp3'],
    mimeTypes: ['audio/mpeg'],
    category: 'Audio',
    availability: 'planned',
    supportsQuality: true,
  },
  FLAC: {
    id: 'FLAC',
    displayName: 'FLAC Audio',
    extensions: ['flac'],
    mimeTypes: ['audio/flac'],
    category: 'Audio',
    availability: 'planned',
  },
  OGG: {
    id: 'OGG',
    displayName: 'OGG Vorbis',
    extensions: ['ogg'],
    mimeTypes: ['audio/ogg'],
    category: 'Audio',
    availability: 'planned',
    supportsQuality: true,
  },
  M4A: {
    id: 'M4A',
    displayName: 'M4A Audio',
    extensions: ['m4a'],
    mimeTypes: ['audio/mp4'],
    category: 'Audio',
    availability: 'planned',
    supportsQuality: true,
  },
  AAC: {
    id: 'AAC',
    displayName: 'AAC Audio',
    extensions: ['aac'],
    mimeTypes: ['audio/aac'],
    category: 'Audio',
    availability: 'planned',
    supportsQuality: true,
  },

  // Video
  MOV: {
    id: 'MOV',
    displayName: 'QuickTime Movie',
    extensions: ['mov'],
    mimeTypes: ['video/quicktime'],
    category: 'Video',
    availability: 'planned',
    supportsQuality: true,
  },
  MP4: {
    id: 'MP4',
    displayName: 'MP4 Video',
    extensions: ['mp4'],
    mimeTypes: ['video/mp4'],
    category: 'Video',
    availability: 'planned',
    supportsQuality: true,
  },
  WEBM: {
    id: 'WEBM',
    displayName: 'WebM Video',
    extensions: ['webm'],
    mimeTypes: ['video/webm'],
    category: 'Video',
    availability: 'planned',
    supportsQuality: true,
  },
  MKV: {
    id: 'MKV',
    displayName: 'Matroska Video',
    extensions: ['mkv'],
    mimeTypes: ['video/x-matroska'],
    category: 'Video',
    availability: 'planned',
    supportsQuality: true,
  },
  AVI: {
    id: 'AVI',
    displayName: 'AVI Video',
    extensions: ['avi'],
    mimeTypes: ['video/x-msvideo'],
    category: 'Video',
    availability: 'planned',
    supportsQuality: true,
  },

  // Archives
  TAR: {
    id: 'TAR',
    displayName: 'TAR Archive',
    extensions: ['tar'],
    mimeTypes: ['application/x-tar'],
    category: 'Archives',
    availability: 'planned',
  },
  ZIP: {
    id: 'ZIP',
    displayName: 'ZIP Archive',
    extensions: ['zip'],
    mimeTypes: ['application/zip'],
    category: 'Archives',
    availability: 'planned',
  },
  GZIP: {
    id: 'GZIP',
    displayName: 'GZIP Archive',
    extensions: ['gz', 'gzip'],
    mimeTypes: ['application/gzip'],
    category: 'Archives',
    availability: 'planned',
  },
  '7Z': {
    id: '7Z',
    displayName: '7-Zip Archive',
    extensions: ['7z'],
    mimeTypes: ['application/x-7z-compressed'],
    category: 'Archives',
    availability: 'planned',
  },

  // Fonts
  TTF: {
    id: 'TTF',
    displayName: 'TrueType Font',
    extensions: ['ttf'],
    mimeTypes: ['font/ttf'],
    category: 'Fonts',
    availability: 'planned',
  },
  OTF: {
    id: 'OTF',
    displayName: 'OpenType Font',
    extensions: ['otf'],
    mimeTypes: ['font/otf'],
    category: 'Fonts',
    availability: 'planned',
  },
  WOFF: {
    id: 'WOFF',
    displayName: 'WOFF Font',
    extensions: ['woff'],
    mimeTypes: ['font/woff'],
    category: 'Fonts',
    availability: 'planned',
  },
  WOFF2: {
    id: 'WOFF2',
    displayName: 'WOFF2 Font',
    extensions: ['woff2'],
    mimeTypes: ['font/woff2'],
    category: 'Fonts',
    availability: 'planned',
  },

  // Ebooks
  EPUB: {
    id: 'EPUB',
    displayName: 'EPUB Ebook',
    extensions: ['epub'],
    mimeTypes: ['application/epub+zip'],
    category: 'Ebooks',
    availability: 'planned',
  },
  MOBI: {
    id: 'MOBI',
    displayName: 'Mobipocket Ebook',
    extensions: ['mobi'],
    mimeTypes: ['application/x-mobipocket-ebook'],
    category: 'Ebooks',
    availability: 'planned',
  },
};

export function getFormatDefinition(
  formatId: SupportedFormat
): FormatDefinition | undefined {
  return FORMAT_REGISTRY[formatId.toUpperCase()];
}

export function getFormatsByCategory(
  category: FileCategory
): FormatDefinition[] {
  return Object.values(FORMAT_REGISTRY).filter(
    (fmt) => fmt.category === category
  );
}

export function resolveFormatByExtension(
  extension: string
): FormatDefinition | undefined {
  const normalized = extension.replace(/^\./, '').toLowerCase();
  return Object.values(FORMAT_REGISTRY).find((fmt) =>
    fmt.extensions.includes(normalized)
  );
}

export function resolveFormatByMime(
  mimeType: string
): FormatDefinition | undefined {
  const normalized = mimeType.toLowerCase().trim();
  if (!normalized) return undefined;
  return Object.values(FORMAT_REGISTRY).find((fmt) =>
    fmt.mimeTypes.includes(normalized)
  );
}
