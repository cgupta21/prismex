import { CATEGORIES, FORMAT_ALIASES } from '../data/formats';
import { isConversionImplemented } from '../engine/compatibilityMatrix';
import type { FileCategory, SupportedFormat } from '../types/conversion';
import { getRuntimeCapabilities } from './capabilities';

export function extOf(name: string): SupportedFormat {
  const raw = name.split('.').pop()?.toUpperCase() ?? '';
  return FORMAT_ALIASES[raw] ?? raw;
}

export function sizeOf(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

const VIDEO_AUDIO_OUTPUTS: SupportedFormat[] = [
  'WAV',
  'AIFF',
  'MP3',
  'FLAC',
  'OGG',
];

// Container-only targets that work without a video encoder. This mirrors what
// the video adapter can remux in a browser that has no WebCodecs encoders.
const VIDEO_REMUX_TARGETS: Record<string, SupportedFormat[]> = {
  MP4: ['MOV', 'MKV'],
  MOV: ['MP4', 'MKV'],
  MKV: ['MP4', 'MOV'],
  WEBM: ['MKV'],
};

export function getOutputOptions(
  category: FileCategory,
  filename: string
): SupportedFormat[] {
  const ext = extOf(filename);
  const caps = getRuntimeCapabilities();

  if (category === 'Images' && ext === 'AVIF' && !caps.avifDecode) {
    return [];
  }

  if (category === 'Audio' && ext !== 'WAV' && !caps.compressedAudioDecode) {
    return [];
  }

  if (category === 'Audio') {
    const targets: SupportedFormat[] = ['WAV', 'AIFF', 'MP3', 'FLAC', 'OGG'];
    return targets.filter(
      (fmt) => fmt !== ext && isConversionImplemented(ext, fmt)
    );
  }

  if (category === 'Ebooks') {
    const targets: SupportedFormat[] =
      ext === 'EPUB' ? ['TXT', 'HTML'] : ['EPUB'];
    return targets.filter(
      (fmt) => fmt !== ext && isConversionImplemented(ext, fmt)
    );
  }

  if (category === 'Spreadsheets') {
    const targets: SupportedFormat[] =
      ext === 'XLSX' ? ['CSV', 'TSV', 'JSON'] : ['XLSX'];
    return targets.filter(
      (fmt) => fmt !== ext && isConversionImplemented(ext, fmt)
    );
  }

  if (category === 'Video') {
    let targets: SupportedFormat[] = [
      ...CATEGORIES.Video,
      ...VIDEO_AUDIO_OUTPUTS,
    ].filter((fmt) => fmt !== ext && isConversionImplemented(ext, fmt));

    if (!caps.compressedAudioDecode) {
      targets = targets.filter((fmt) => !VIDEO_AUDIO_OUTPUTS.includes(fmt));
    }

    const hasVideoEncoder = caps.avcEncode || caps.vp9Encode;
    if (!hasVideoEncoder) {
      const remux = VIDEO_REMUX_TARGETS[ext] ?? [];
      targets = targets.filter(
        (fmt) => VIDEO_AUDIO_OUTPUTS.includes(fmt) || remux.includes(fmt)
      );
    } else {
      if (!caps.avcEncode) {
        targets = targets.filter((fmt) => fmt !== 'MP4' && fmt !== 'MOV');
      }
      if (!caps.vp9Encode || !caps.opusEncode) {
        targets = targets.filter((fmt) => fmt !== 'WEBM');
      }
    }

    return targets;
  }

  return CATEGORIES[category].filter(
    (fmt) => fmt !== ext && isConversionImplemented(ext, fmt)
  );
}

export function getAcceptAttribute(category: FileCategory): string {
  const caps = getRuntimeCapabilities();
  const baseExts = CATEGORIES[category]
    .filter((fmt) => {
      if (category === 'Images' && fmt === 'AVIF' && !caps.avifDecode) {
        return false;
      }
      if (
        category === 'Audio' &&
        fmt !== 'WAV' &&
        !caps.compressedAudioDecode
      ) {
        return false;
      }
      return true;
    })
    .map((f) => `.${f.toLowerCase()}`);
  const aliasExts = Object.keys(FORMAT_ALIASES)
    .filter((a) => CATEGORIES[category].includes(FORMAT_ALIASES[a]))
    .map((a) => `.${a.toLowerCase()}`);

  const crossCategoryExts: string[] = [];
  if (category === 'Spreadsheets') {
    crossCategoryExts.push('.csv', '.tsv', '.json');
  } else if (category === 'Ebooks') {
    crossCategoryExts.push('.txt', '.md', '.markdown', '.html', '.htm');
  }

  return Array.from(
    new Set([...baseExts, ...aliasExts, ...crossCategoryExts])
  ).join(',');
}

export function unavailableReason(
  category: FileCategory,
  filename: string
): string {
  const ext = extOf(filename);
  const caps = getRuntimeCapabilities();
  if (category === 'Images' && ext === 'AVIF' && !caps.avifDecode) {
    return 'This browser cannot decode AVIF images, so AVIF input is unavailable.';
  }
  if (category === 'Audio' && ext !== 'WAV' && !caps.compressedAudioDecode) {
    return `This browser cannot decode compressed audio (${ext}). Convert WAV files instead.`;
  }
  if (ext === 'WOFF2') {
    return 'WOFF2 conversion is disabled. Use TTF, OTF, or WOFF.';
  }
  return `No supported output format is available for "${filename}" in this browser.`;
}
