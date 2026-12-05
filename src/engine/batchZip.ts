import type { QueueItem } from '../types/conversion';
import { createEngineError } from './errors';
import { generateSafeOutputFilename } from './filenameUtils';

export const MAX_BATCH_ZIP_BYTES = 100 * 1024 * 1024; // 100 MB

export async function createBatchZip(items: QueueItem[]): Promise<ArrayBuffer> {
  const completed = items.filter(
    (item) =>
      item.status === 'completed' &&
      item.outputBuffer &&
      item.outputBuffer.byteLength > 0
  );

  if (completed.length === 0) {
    throw createEngineError(
      'VALIDATION_FAILED',
      'No completed outputs available for batch ZIP download.'
    );
  }

  let totalBytes = 0;
  for (const item of completed) {
    totalBytes += item.outputBuffer!.byteLength;
    if (totalBytes > MAX_BATCH_ZIP_BYTES) {
      throw createEngineError(
        'FILE_TOO_LARGE',
        'Batch ZIP output exceeds 100 MB memory limit.'
      );
    }
  }

  const { zip } = await import('fflate');
  const usedNames = new Set<string>();
  const files: Record<string, Uint8Array> = {};

  for (const item of completed) {
    const safeName = generateSafeOutputFilename(
      item.outputName ?? item.name,
      item.out,
      usedNames
    );
    files[safeName] = new Uint8Array(item.outputBuffer!);
  }

  return new Promise<ArrayBuffer>((resolve, reject) => {
    zip(files, { level: 6 }, (err, data) => {
      if (err) {
        reject(
          createEngineError(
            'UNKNOWN_ERROR',
            err.message || 'Failed to compress batch ZIP.'
          )
        );
      } else {
        resolve(
          data.buffer.slice(
            data.byteOffset,
            data.byteOffset + data.byteLength
          ) as ArrayBuffer
        );
      }
    });
  });
}
