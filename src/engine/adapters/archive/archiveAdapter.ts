import type {
  ConversionEngineAdapter,
  ConversionRequest,
  ConversionResult,
  SupportedFormat,
} from '../../../types/conversion';
import { createEngineError } from '../../errors';
import {
  MAX_ARCHIVE_DECOMPRESSED_BYTES,
  MAX_ARCHIVE_ENTRIES,
  type ArchiveEntry,
  decodeTar,
  encodeTar,
  validateArchivePath,
} from './tarCodec';

export const ARCHIVE_ADAPTER_ID = 'archive-fflate-tar-adapter';

const SUPPORTED_FORMATS: SupportedFormat[] = ['ZIP', 'TAR', 'GZIP'];

const MIME_MAP: Record<SupportedFormat, string> = {
  ZIP: 'application/zip',
  TAR: 'application/x-tar',
  GZIP: 'application/gzip',
};

function isConversionError(value: unknown): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { code?: unknown }).code === 'string' &&
    typeof (value as { message?: unknown }).message === 'string'
  );
}

/**
 * The adapter always gzips a TAR payload for GZIP output, so the honest
 * filename is `*.tar.gz`, not a bare `*.gz`.
 */
function gzipOutputName(fileName: string): string {
  const base = fileName.replace(/\.(gz|gzip)$/i, '').replace(/\.tar$/i, '');
  return `${base || 'archive'}.tar.gz`;
}

export class ArchiveConversionAdapter implements ConversionEngineAdapter {
  public readonly id = ARCHIVE_ADAPTER_ID;
  public readonly name = 'Archive Conversion Adapter';

  public supportsPair(from: SupportedFormat, to: SupportedFormat): boolean {
    const src = from.toUpperCase();
    const dst = to.toUpperCase();
    return (
      src !== dst &&
      SUPPORTED_FORMATS.includes(src) &&
      SUPPORTED_FORMATS.includes(dst)
    );
  }

  public async convert(
    request: ConversionRequest,
    onProgress: (percentage: number, message?: string) => void,
    signal: AbortSignal
  ): Promise<ConversionResult> {
    if (signal.aborted) {
      throw createEngineError(
        'CANCELLED',
        'Conversion cancelled.',
        request.itemId
      );
    }

    const src = request.sourceFormat.toUpperCase();
    const dst = request.outputFormat.toUpperCase();
    const { Gunzip, gzipSync, unzipSync, zipSync } = await import('fflate');

    onProgress(35, 'Extracting archive…');
    let entries: ArchiveEntry[] = [];

    try {
      if (src === 'ZIP') {
        let total = 0;
        let count = 0;
        const unzipped = unzipSync(new Uint8Array(request.buffer), {
          filter(file) {
            count += 1;
            total += file.originalSize;
            if (count > MAX_ARCHIVE_ENTRIES) {
              throw createEngineError(
                'FILE_TOO_LARGE',
                `ZIP exceeds ${MAX_ARCHIVE_ENTRIES} entries limit.`,
                request.itemId
              );
            }
            if (total > MAX_ARCHIVE_DECOMPRESSED_BYTES) {
              throw createEngineError(
                'FILE_TOO_LARGE',
                'ZIP exceeds 50 MB decompressed limit.',
                request.itemId
              );
            }
            return true;
          },
        });
        entries = Object.entries(unzipped).map(([rawName, data]) => ({
          name: validateArchivePath(rawName, request.itemId),
          data,
          isDirectory: rawName.endsWith('/'),
        }));
      } else if (src === 'TAR') {
        entries = decodeTar(new Uint8Array(request.buffer), request.itemId);
      } else if (src === 'GZIP') {
        const chunks: Uint8Array[] = [];
        let totalBytes = 0;
        const gunzip = new Gunzip((chunk) => {
          totalBytes += chunk.byteLength;
          if (totalBytes > MAX_ARCHIVE_DECOMPRESSED_BYTES) {
            throw createEngineError(
              'FILE_TOO_LARGE',
              'GZIP stream exceeds 50 MB decompressed limit.',
              request.itemId
            );
          }
          chunks.push(chunk);
        });
        gunzip.push(new Uint8Array(request.buffer), true);

        const decompressed = new Uint8Array(totalBytes);
        let pos = 0;
        for (const c of chunks) {
          decompressed.set(c, pos);
          pos += c.byteLength;
        }
        // Check if decompressed stream is a TAR archive (ustar magic at offset 257)
        const isTar =
          decompressed.length >= 263 &&
          String.fromCharCode(...decompressed.subarray(257, 262)) === 'ustar';
        entries = isTar
          ? decodeTar(decompressed, request.itemId)
          : [
              {
                name: validateArchivePath(
                  request.fileName.replace(/\.(zip|tar|gz|gzip)$/i, '') ||
                    'extracted',
                  request.itemId
                ),
                data: decompressed,
                isDirectory: false,
              },
            ];
      }
    } catch (err) {
      if (isConversionError(err)) throw err;
      throw createEngineError(
        'VALIDATION_FAILED',
        `Malformed or unsupported ${src} archive: ${
          err instanceof Error ? err.message : String(err)
        }`,
        request.itemId
      );
    }

    if (signal.aborted) {
      throw createEngineError(
        'CANCELLED',
        'Conversion cancelled.',
        request.itemId
      );
    }

    onProgress(75, `Writing ${dst}…`);
    let outputBytes: Uint8Array;

    if (dst === 'TAR') {
      outputBytes = encodeTar(entries);
    } else if (dst === 'GZIP') {
      const tarBytes = encodeTar(entries);
      outputBytes = gzipSync(tarBytes, { level: 6 });
    } else {
      const zipMap: Record<string, Uint8Array> = {};
      for (const entry of entries) {
        zipMap[entry.name] = entry.data;
      }
      outputBytes = zipSync(zipMap, { level: 6 });
    }

    onProgress(100, 'Done');
    return {
      itemId: request.itemId,
      outputFormat: dst,
      outputName:
        dst === 'GZIP' ? gzipOutputName(request.fileName) : request.fileName,
      outputBuffer: outputBytes.buffer as ArrayBuffer,
      outputMimeType: MIME_MAP[dst] ?? 'application/octet-stream',
      success: true,
    };
  }
}
