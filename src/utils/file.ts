import { CATEGORIES, FORMAT_ALIASES } from '../data/formats';
import type { FileCategory, SupportedFormat } from '../types/conversion';

export function extOf(name: string): SupportedFormat {
  const raw = name.split('.').pop()?.toUpperCase() ?? '';
  return FORMAT_ALIASES[raw] ?? raw;
}

export function sizeOf(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

export function getOutputOptions(
  category: FileCategory,
  filename: string
): SupportedFormat[] {
  const ext = extOf(filename);
  return CATEGORIES[category].filter((fmt) => fmt !== ext);
}

export function getAcceptAttribute(category: FileCategory): string {
  const baseExts = CATEGORIES[category].map((f) => `.${f.toLowerCase()}`);
  const aliasExts = Object.keys(FORMAT_ALIASES)
    .filter((a) => CATEGORIES[category].includes(FORMAT_ALIASES[a]))
    .map((a) => `.${a.toLowerCase()}`);

  return [...baseExts, ...aliasExts].join(',');
}
