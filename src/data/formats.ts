import type {
  FileCategory,
  QueueItem,
  SupportedFormat,
} from '../types/conversion';

export const GRAVIPRESS_URL = 'https://gravipress.pages.dev/';

export const CATEGORIES: Record<FileCategory, SupportedFormat[]> = {
  Images: ['PNG', 'JPG', 'WEBP', 'AVIF', 'BMP', 'ICO', 'TIFF', 'GIF', 'SVG'],
  Documents: ['TXT', 'MD', 'HTML', 'PDF', 'DOCX', 'RTF'],
  Data: ['CSV', 'JSON', 'XML', 'YAML', 'TSV', 'XLSX', 'ODS', 'TOML'],
  Audio: ['WAV', 'MP3', 'FLAC', 'OGG', 'M4A', 'AAC'],
  Video: ['MOV', 'MP4', 'WEBM', 'MKV', 'AVI'],
  Archives: ['TAR', 'ZIP', 'GZIP', '7Z'],
  Fonts: ['TTF', 'OTF', 'WOFF', 'WOFF2'],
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
  },
  {
    id: 2,
    name: 'product-photo.jpg',
    size: '1.8 MB',
    out: 'WEBP',
    sample: true,
  },
];

export const INFO_CONTENT: Record<
  'privacy' | 'about',
  { title: string; copy: string }
> = {
  privacy: {
    title: 'Privacy',
    copy:
      'This UI preview does not upload selected files or send analytics. ' +
      'The conversion engine is not implemented. Theme preference is stored ' +
      'locally.',
  },
  about: {
    title: 'About PRISMEX',
    copy:
      'PRISMEX is a proposed local file converter in the Gravipress tools ' +
      'ecosystem. This frontend is a design starter, not a working file ' +
      'converter.',
  },
};
