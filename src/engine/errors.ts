import type { ConversionError, ConversionErrorCode } from '../types/conversion';

export function createEngineError(
  code: ConversionErrorCode,
  message: string,
  itemId?: number,
  recoverable = true
): ConversionError {
  return {
    code,
    message,
    itemId,
    recoverable,
  };
}
