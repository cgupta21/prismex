import type {
  FileCategory,
  QueueItem,
  SupportedFormat,
} from '../types/conversion';

export const GRAVIPRESS_URL = 'https://gravipress.pages.dev/';

export const CATEGORIES: Record<FileCategory, SupportedFormat[]> = {
  Images: ['PNG', 'JPG', 'WEBP', 'AVIF', 'BMP', 'ICO', 'TIFF', 'GIF', 'SVG'],
  Documents: ['TXT', 'MD', 'HTML', 'PDF', 'DOCX', 'RTF'],
  Spreadsheets: ['XLSX', 'ODS', 'CSV', 'TSV'],
  Data: ['CSV', 'JSON', 'XML', 'YAML', 'TSV', 'TOML'],
  Audio: ['WAV', 'MP3', 'FLAC', 'OGG', 'M4A', 'AAC'],
  Video: ['MOV', 'MP4', 'WEBM', 'MKV', 'AVI'],
  Archives: ['TAR', 'ZIP', 'GZIP', '7Z'],
  Fonts: ['TTF', 'OTF', 'WOFF', 'WOFF2'],
  Ebooks: ['EPUB', 'MOBI'],
};

export const CATEGORY_LIST = Object.keys(CATEGORIES) as FileCategory[];

export const FORMAT_ALIASES: Record<string, SupportedFormat> = {
  JPEG: 'JPG',
  TIF: 'TIFF',
  YML: 'YAML',
  GZ: 'GZIP',
  MARKDOWN: 'MD',
};

export const QUALITY_CATEGORIES: FileCategory[] = ['Images', 'Audio', 'Video'];

export const INITIAL_SAMPLE_QUEUE: QueueItem[] = [
  {
    id: 1,
    name: 'landscape.png',
    size: '2.4 MB',
    out: 'WEBP',
    sample: true,
    status: 'ready',
    progress: 0,
    detectedFormat: 'PNG',
  },
  {
    id: 2,
    name: 'product-photo.jpg',
    size: '1.8 MB',
    out: 'WEBP',
    sample: true,
    status: 'ready',
    progress: 0,
    detectedFormat: 'JPG',
  },
];

export const INFO_CONTENT: Record<
  'privacy' | 'about',
  { title: string; copy: string }
> = {
  privacy: {
    title: 'Privacy',
    copy:
      'All file validation and conversion runs locally in your browser. ' +
      'No files are uploaded to external servers. Theme preference is stored ' +
      'locally.',
  },
  about: {
    title: 'About PRISMEX',
    copy:
      'PRISMEX is a local-first file converter in the Gravipress tools ' +
      'ecosystem. Phase 02 establishes the client-side validation, worker, ' +
      'and job scheduling engine foundation.',
  },
};
