import type { SupportedFormat } from '../types/conversion';

function matchesBytes(
  bytes: Uint8Array,
  offset: number,
  expected: number[]
): boolean {
  if (bytes.length < offset + expected.length) return false;
  for (let i = 0; i < expected.length; i += 1) {
    if (bytes[offset + i] !== expected[i]) return false;
  }
  return true;
}

function matchesAscii(
  bytes: Uint8Array,
  offset: number,
  text: string
): boolean {
  if (bytes.length < offset + text.length) return false;
  for (let i = 0; i < text.length; i += 1) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

export function detectSignature(
  buffer: ArrayBuffer
): SupportedFormat | undefined {
  const bytes = new Uint8Array(buffer.slice(0, 64));
  if (bytes.length === 0) return undefined;

  if (
    matchesBytes(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  ) {
    return 'PNG';
  }
  if (matchesBytes(bytes, 0, [0xff, 0xd8, 0xff])) {
    return 'JPG';
  }
  if (matchesAscii(bytes, 0, 'RIFF') && matchesAscii(bytes, 8, 'WEBP')) {
    return 'WEBP';
  }
  if (matchesAscii(bytes, 0, 'RIFF') && matchesAscii(bytes, 8, 'WAVE')) {
    return 'WAV';
  }
  if (matchesAscii(bytes, 0, 'RIFF') && matchesAscii(bytes, 8, 'AVI ')) {
    return 'AVI';
  }
  if (matchesAscii(bytes, 0, 'GIF87a') || matchesAscii(bytes, 0, 'GIF89a')) {
    return 'GIF';
  }
  if (matchesAscii(bytes, 0, 'BM')) {
    return 'BMP';
  }
  if (matchesBytes(bytes, 0, [0x00, 0x00, 0x01, 0x00])) {
    return 'ICO';
  }
  if (
    matchesBytes(bytes, 0, [0x49, 0x49, 0x2a, 0x00]) ||
    matchesBytes(bytes, 0, [0x4d, 0x4d, 0x00, 0x2a])
  ) {
    return 'TIFF';
  }
  if (matchesAscii(bytes, 0, '%PDF-')) {
    return 'PDF';
  }
  if (matchesBytes(bytes, 0, [0x1f, 0x8b])) {
    return 'GZIP';
  }
  if (matchesBytes(bytes, 0, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) {
    return '7Z';
  }
  if (matchesBytes(bytes, 0, [0x50, 0x4b, 0x03, 0x04])) {
    return 'ZIP';
  }
  if (matchesAscii(bytes, 0, 'fLaC')) {
    return 'FLAC';
  }
  if (matchesAscii(bytes, 0, 'OggS')) {
    return 'OGG';
  }
  if (matchesAscii(bytes, 0, 'ID3') || matchesBytes(bytes, 0, [0xff, 0xfb])) {
    return 'MP3';
  }
  if (matchesAscii(bytes, 4, 'ftyp')) {
    if (matchesAscii(bytes, 8, 'avif')) return 'AVIF';
    if (matchesAscii(bytes, 8, 'M4A ')) return 'M4A';
    if (matchesAscii(bytes, 8, 'qt  ')) return 'MOV';
    return 'MP4';
  }
  if (matchesBytes(bytes, 0, [0x1a, 0x45, 0xdf, 0xa3])) {
    return 'MKV';
  }
  if (matchesAscii(bytes, 0, 'wOFF')) {
    return 'WOFF';
  }
  if (matchesAscii(bytes, 0, 'wOF2')) {
    return 'WOFF2';
  }
  if (matchesAscii(bytes, 0, 'OTTO')) {
    return 'OTF';
  }
  if (matchesBytes(bytes, 0, [0x00, 0x01, 0x00, 0x00])) {
    return 'TTF';
  }

  return undefined;
}
