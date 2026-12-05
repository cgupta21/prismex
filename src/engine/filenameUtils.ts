import type { SupportedFormat } from '../types/conversion';
import { getFormatDefinition } from './formatRegistry';

export function sanitizeBaseName(filename: string): string {
  const withoutExt = filename.replace(/\.[^/.]+$/, '');
  const cleaned = withoutExt
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/^_+|_+$/g, '');

  return cleaned || 'converted_file';
}

export function generateSafeOutputFilename(
  originalName: string,
  targetFormat: SupportedFormat,
  existingNames: Set<string> = new Set()
): string {
  const base = sanitizeBaseName(originalName);
  const def = getFormatDefinition(targetFormat);
  const ext = def?.extensions[0] ?? targetFormat.toLowerCase();

  let candidate = `${base}.${ext}`;
  let counter = 1;

  while (existingNames.has(candidate.toLowerCase())) {
    candidate = `${base}_${counter}.${ext}`;
    counter += 1;
  }

  existingNames.add(candidate.toLowerCase());
  return candidate;
}
