import type { ConversionResult, ValidationResult } from '../types/conversion';
import { createEngineError } from './errors';
import { detectSignature } from './signatureDetector';

export function validateConversionOutput(
  result: ConversionResult
): ValidationResult {
  if (!result.outputBuffer || result.outputBuffer.byteLength === 0) {
    return {
      valid: false,
      error: createEngineError(
        'OUTPUT_INVALID',
        `Conversion produced an empty output for "${result.outputName}".`,
        result.itemId
      ),
    };
  }

  if (!result.outputMimeType) {
    return {
      valid: false,
      error: createEngineError(
        'OUTPUT_INVALID',
        `Conversion output for "${result.outputName}" is missing a MIME type.`,
        result.itemId
      ),
    };
  }

  const detected = detectSignature(result.outputBuffer);
  return {
    valid: true,
    detectedFormat: detected ?? result.outputFormat,
    signatureMatched: detected ? detected === result.outputFormat : undefined,
  };
}
