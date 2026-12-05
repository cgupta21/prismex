import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getPairAvailability,
  isConversionImplemented,
  registerConversionPair,
  unregisterConversionAdapter,
} from '../engine/compatibilityMatrix';
import { generateSafeOutputFilename } from '../engine/filenameUtils';
import { validateFileInput } from '../engine/fileValidator';
import {
  DEFAULT_ENGINE_LIMITS,
  getFormatDefinition,
  getFormatsByCategory,
  resolveFormatByExtension,
} from '../engine/formatRegistry';
import { JobScheduler } from '../engine/jobScheduler';
import { validateConversionOutput } from '../engine/outputValidator';
import { detectSignature } from '../engine/signatureDetector';
import type {
  ConversionEngineAdapter,
  ConversionResult,
  QueueItem,
} from '../types/conversion';

const PNG_HEADER = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

const JPG_HEADER = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

function makeMockFile(name: string, bytes: Uint8Array, type = ''): File {
  const file = new File([bytes.buffer as ArrayBuffer], name, { type });
  if (typeof file.arrayBuffer !== 'function') {
    Object.defineProperty(file, 'arrayBuffer', {
      value: async () => bytes.buffer.slice(0),
    });
  }
  Object.defineProperty(file, 'slice', {
    value: (start?: number, end?: number) => ({
      arrayBuffer: async () => bytes.slice(start, end).buffer,
    }),
  });
  return file;
}

describe('Format Registry & Compatibility', () => {
  it('resolves formats by ID, extension, and category', () => {
    expect(getFormatDefinition('PNG')?.category).toBe('Images');
    expect(resolveFormatByExtension('.jpeg')?.id).toBe('JPG');
    expect(getFormatsByCategory('Ebooks').map((f) => f.id)).toEqual([
      'EPUB',
      'MOBI',
    ]);
  });

  it('marks unimplemented conversions as planned and not implemented', () => {
    expect(getPairAvailability('PNG', 'WEBP')).toBe('planned');
    expect(isConversionImplemented('PNG', 'WEBP')).toBe(false);
  });
});

describe('Signature Detection & File Validation', () => {
  it('detects PNG and JPG magic bytes', () => {
    expect(detectSignature(PNG_HEADER.buffer)).toBe('PNG');
    expect(detectSignature(JPG_HEADER.buffer)).toBe('JPG');
  });

  it('rejects empty files', async () => {
    const empty = makeMockFile('empty.png', new Uint8Array(0), 'image/png');
    const res = await validateFileInput(empty, 'Images');
    expect(res.valid).toBe(false);
    expect(res.error?.code).toBe('EMPTY_FILE');
  });

  it('rejects files exceeding size limit', async () => {
    const file = makeMockFile('big.png', PNG_HEADER, 'image/png');
    const res = await validateFileInput(file, 'Images', {
      ...DEFAULT_ENGINE_LIMITS,
      maxFileSizeBytes: 4,
    });
    expect(res.valid).toBe(false);
    expect(res.error?.code).toBe('FILE_TOO_LARGE');
  });

  it('rejects signature mismatch', async () => {
    const spoofed = makeMockFile('fake.png', JPG_HEADER, 'image/png');
    const res = await validateFileInput(spoofed, 'Images');
    expect(res.valid).toBe(false);
    expect(res.error?.code).toBe('SIGNATURE_MISMATCH');
  });

  it('rejects unsupported formats', async () => {
    const unknown = makeMockFile('weird.xyz', new Uint8Array([1, 2, 3]));
    const res = await validateFileInput(unknown, 'Images');
    expect(res.valid).toBe(false);
    expect(res.error?.code).toBe('UNSUPPORTED_FORMAT');
  });
});

describe('Filename Safety & Output Validation', () => {
  it('sanitizes unsafe characters and deduplicates filenames', () => {
    const used = new Set<string>();
    const first = generateSafeOutputFilename('my:bad/file?.png', 'WEBP', used);
    const second = generateSafeOutputFilename('my:bad/file?.png', 'WEBP', used);
    expect(first).toBe('my_bad_file.webp');
    expect(second).toBe('my_bad_file_1.webp');
  });

  it('rejects empty output buffers', () => {
    const emptyResult: ConversionResult = {
      itemId: 1,
      outputFormat: 'WEBP',
      outputName: 'out.webp',
      outputBuffer: new ArrayBuffer(0),
      outputMimeType: 'image/webp',
      success: true,
    };
    const res = validateConversionOutput(emptyResult);
    expect(res.valid).toBe(false);
    expect(res.error?.code).toBe('OUTPUT_INVALID');
  });
});

describe('JobScheduler (with test-only adapter)', () => {
  const TEST_ADAPTER_ID = 'test-only-adapter';

  afterEach(() => {
    unregisterConversionAdapter(TEST_ADAPTER_ID);
    vi.restoreAllMocks();
  });

  it('rejects unsupported conversions cleanly', async () => {
    const scheduler = new JobScheduler();
    const updates: Partial<QueueItem>[] = [];
    const item: QueueItem = {
      id: 10,
      name: 'photo.png',
      size: '12 B',
      out: 'WEBP',
      sample: false,
      status: 'ready',
      progress: 0,
      detectedFormat: 'PNG',
      file: makeMockFile('photo.png', PNG_HEADER, 'image/png'),
    };

    await scheduler.runBatch(
      [item],
      { quality: 90, preserveMetadata: false },
      {
        onItemUpdate: (_id, patch) => updates.push(patch),
      }
    );

    const last = updates[updates.length - 1];
    expect(last.status).toBe('failed');
    expect(last.error?.code).toBe('UNSUPPORTED_CONVERSION');
  });

  it('runs bounded concurrency, isolates failures, and handles cancellation', async () => {
    const scheduler = new JobScheduler({
      ...DEFAULT_ENGINE_LIMITS,
      maxConcurrency: 1,
    });

    const testAdapter: ConversionEngineAdapter = {
      id: TEST_ADAPTER_ID,
      name: 'Test Adapter',
      supportsPair: (from, to) => from === 'PNG' && to === 'WEBP',
      convert: async (req, onProgress, signal) => {
        onProgress(50);
        if (req.fileName.includes('fail')) {
          throw new Error('Simulated adapter failure');
        }
        if (signal.aborted) {
          throw new Error('Aborted');
        }
        return {
          itemId: req.itemId,
          outputFormat: 'WEBP',
          outputName: req.fileName,
          outputBuffer: new Uint8Array([1, 2, 3, 4]).buffer,
          outputMimeType: 'image/webp',
          success: true,
        };
      },
    };

    registerConversionPair({
      from: 'PNG',
      to: 'WEBP',
      adapterId: TEST_ADAPTER_ID,
      availability: 'implemented',
    });
    scheduler.registerAdapter(testAdapter);

    URL.createObjectURL = vi.fn(() => 'blob:mock-url');
    URL.revokeObjectURL = vi.fn();

    const statusMap = new Map<number, string>();
    const items: QueueItem[] = [
      {
        id: 1,
        name: 'ok.png',
        size: '12 B',
        out: 'WEBP',
        sample: false,
        status: 'ready',
        progress: 0,
        detectedFormat: 'PNG',
        file: makeMockFile('ok.png', PNG_HEADER, 'image/png'),
      },
      {
        id: 2,
        name: 'fail.png',
        size: '12 B',
        out: 'WEBP',
        sample: false,
        status: 'ready',
        progress: 0,
        detectedFormat: 'PNG',
        file: makeMockFile('fail.png', PNG_HEADER, 'image/png'),
      },
      {
        id: 3,
        name: 'cancel.png',
        size: '12 B',
        out: 'WEBP',
        sample: false,
        status: 'ready',
        progress: 0,
        detectedFormat: 'PNG',
        file: makeMockFile('cancel.png', PNG_HEADER, 'image/png'),
      },
    ];

    scheduler.cancelJob(3, {
      onItemUpdate: (id, patch) => {
        if (patch.status) statusMap.set(id, patch.status);
      },
    });

    await scheduler.runBatch(
      items,
      { quality: 90, preserveMetadata: false },
      {
        onItemUpdate: (id, patch) => {
          if (patch.status) statusMap.set(id, patch.status);
        },
      }
    );

    expect(statusMap.get(1)).toBe('completed');
    expect(statusMap.get(2)).toBe('failed');
    expect(statusMap.get(3)).toBe('cancelled');
  });
});
