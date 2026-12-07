import type {
  EngineLimits,
  FileCategory,
  SupportedFormat,
  ValidationResult,
} from '../types/conversion';
import { createEngineError } from './errors';
import {
  DEFAULT_ENGINE_LIMITS,
  resolveFormatByExtension,
  resolveFormatByMime,
} from './formatRegistry';
import { detectSignature } from './signatureDetector';

const ZIP_CONTAINER_FORMATS: SupportedFormat[] = [
  'ZIP',
  'DOCX',
  'XLSX',
  'ODS',
  'EPUB',
];

const TEXT_BASED_FORMATS: SupportedFormat[] = [
  'TXT',
  'MD',
  'HTML',
  'SVG',
  'CSV',
  'TSV',
  'JSON',
  'XML',
  'YAML',
  'TOML',
  'RTF',
];

export async function validateFileInput(
  file: File,
  expectedCategory: FileCategory,
  limits: EngineLimits = DEFAULT_ENGINE_LIMITS,
  itemId?: number
): Promise<ValidationResult> {
  if (file.size === 0) {
    return {
      valid: false,
      error: createEngineError(
        'EMPTY_FILE',
        `File "${file.name}" is empty (0 bytes).`,
        itemId
      ),
    };
  }

  if (file.size > limits.maxFileSizeBytes) {
    const limitMb = Math.round(limits.maxFileSizeBytes / (1024 * 1024));
    return {
      valid: false,
      error: createEngineError(
        'FILE_TOO_LARGE',
        `File "${file.name}" exceeds the ${limitMb} MB limit.`,
        itemId
      ),
    };
  }

  const ext = file.name.split('.').pop() ?? '';
  const extDef = resolveFormatByExtension(ext);
  const mimeDef = resolveFormatByMime(file.type);
  const candidateDef = extDef ?? mimeDef;

  if (!candidateDef) {
    return {
      valid: false,
      error: createEngineError(
        'UNSUPPORTED_FORMAT',
        `Unsupported file format for "${file.name}".`,
        itemId
      ),
    };
  }

  const isSpreadsheetTabular =
    expectedCategory === 'Spreadsheets' &&
    (candidateDef.id === 'CSV' ||
      candidateDef.id === 'TSV' ||
      candidateDef.id === 'JSON');
  const isEbookSource =
    expectedCategory === 'Ebooks' &&
    (candidateDef.id === 'TXT' ||
      candidateDef.id === 'MD' ||
      candidateDef.id === 'HTML');

  if (
    candidateDef.category !== expectedCategory &&
    !isSpreadsheetTabular &&
    !isEbookSource
  ) {
    return {
      valid: false,
      extensionFormat: candidateDef.id,
      error: createEngineError(
        'UNSUPPORTED_FORMAT',
        `"${file.name}" belongs to ${candidateDef.category}, not ${expectedCategory}.`,
        itemId
      ),
    };
  }

  const headerSlice = await file.slice(0, 512).arrayBuffer();
  const detected = detectSignature(headerSlice);

  if (detected) {
    const isZipContainer =
      detected === 'ZIP' && ZIP_CONTAINER_FORMATS.includes(candidateDef.id);
    const isEbmlContainer =
      (detected === 'MKV' || detected === 'WEBM') &&
      (candidateDef.id === 'WEBM' || candidateDef.id === 'MKV');
    const isIsobmffAudio =
      (detected === 'MP4' || detected === 'MOV' || detected === 'M4A') &&
      (candidateDef.id === 'MP4' ||
        candidateDef.id === 'MOV' ||
        candidateDef.id === 'M4A');
    const isSame =
      detected === candidateDef.id ||
      isZipContainer ||
      isEbmlContainer ||
      isIsobmffAudio;

    if (!isSame && !TEXT_BASED_FORMATS.includes(candidateDef.id)) {
      return {
        valid: false,
        extensionFormat: candidateDef.id,
        detectedFormat: detected,
        signatureMatched: false,
        error: createEngineError(
          'SIGNATURE_MISMATCH',
          `File "${file.name}" claims to be ${candidateDef.id} but its signature matches ${detected}.`,
          itemId
        ),
      };
    }

    return {
      valid: true,
      extensionFormat: candidateDef.id,
      detectedFormat:
        isZipContainer || isIsobmffAudio ? candidateDef.id : detected,
      signatureMatched: true,
    };
  }

  if (!TEXT_BASED_FORMATS.includes(candidateDef.id)) {
    return {
      valid: false,
      extensionFormat: candidateDef.id,
      signatureMatched: false,
      error: createEngineError(
        'SIGNATURE_MISMATCH',
        `File "${file.name}" does not have a valid ${candidateDef.id} signature.`,
        itemId
      ),
    };
  }

  return {
    valid: true,
    extensionFormat: candidateDef.id,
    detectedFormat: candidateDef.id,
    signatureMatched: false,
  };
}
