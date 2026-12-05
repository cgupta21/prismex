import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { MAX_BATCH_ZIP_BYTES, createBatchZip } from '../engine/batchZip';
import type { QueueItem } from '../types/conversion';

describe('Batch ZIP Download', () => {
  it('bundles only completed outputs and deduplicates filenames', async () => {
    const encoder = new TextEncoder();
    const items: QueueItem[] = [
      {
        id: 1,
        name: 'report.json',
        size: '10 B',
        out: 'CSV',
        sample: false,
        status: 'completed',
        progress: 100,
        outputName: 'report.csv',
        outputBuffer: encoder.encode('a,b\n1,2').buffer,
      },
      {
        id: 2,
        name: 'report.json',
        size: '10 B',
        out: 'CSV',
        sample: false,
        status: 'completed',
        progress: 100,
        outputName: 'report.csv',
        outputBuffer: encoder.encode('c,d\n3,4').buffer,
      },
      {
        id: 3,
        name: 'broken.json',
        size: '10 B',
        out: 'CSV',
        sample: false,
        status: 'failed',
        progress: 0,
      },
    ];

    const zipBuffer = await createBatchZip(items);
    const entries = unzipSync(new Uint8Array(zipBuffer));
    expect(Object.keys(entries)).toEqual(['report.csv', 'report_1.csv']);
    expect(new TextDecoder().decode(entries['report.csv'])).toBe('a,b\n1,2');
  });

  it('rejects batch ZIP when no completed items exist', async () => {
    await expect(createBatchZip([])).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
    });
  });

  it('enforces 100 MB batch ZIP memory limit', async () => {
    const fakeLargeBuffer = {
      byteLength: MAX_BATCH_ZIP_BYTES + 1,
    } as ArrayBuffer;
    const items: QueueItem[] = [
      {
        id: 1,
        name: 'huge.bin',
        size: '100 MB',
        out: 'TXT',
        sample: false,
        status: 'completed',
        progress: 100,
        outputName: 'huge.txt',
        outputBuffer: fakeLargeBuffer,
      },
    ];

    await expect(createBatchZip(items)).rejects.toMatchObject({
      code: 'FILE_TOO_LARGE',
    });
  });
});
