import { describe, expect, it, vi } from 'vitest';
import { StructuredDataAdapter } from '../engine/adapters/data/structuredDataAdapter';
import { woffToSfnt } from '../engine/adapters/font/woffCodec';
import { WorkerManager } from '../engine/workerManager';
import type { ConversionRequest } from '../types/conversion';

function createMockWorker() {
  return {
    onmessage: null as ((event: MessageEvent) => void) | null,
    onerror: null as ((event: ErrorEvent) => void) | null,
    postMessage: vi.fn(),
    terminate: vi.fn(),
  } as unknown as Worker;
}

describe('WorkerManager & Security Regressions', () => {
  it('recovers from worker crash and rejects stale messages', () => {
    const mockWorker = createMockWorker();
    const manager = new WorkerManager(5000, () => mockWorker);

    const onError = vi.fn();
    const onProgress = vi.fn();
    const req: ConversionRequest = {
      itemId: 1,
      sourceFormat: 'JSON',
      outputFormat: 'CSV',
      fileName: 'out.csv',
      buffer: new ArrayBuffer(8),
      settings: { quality: 90, preserveMetadata: false },
      adapterId: 'structured-data-adapter',
    };

    manager.runJob(1, req, {
      onProgress,
      onResult: vi.fn(),
      onError,
      onCancelled: vi.fn(),
    });

    // Stale message for job 999 should be ignored
    mockWorker.onmessage?.({
      data: { type: 'PROGRESS', jobId: 999, percentage: 50 },
    } as MessageEvent);
    expect(onProgress).not.toHaveBeenCalled();

    // Simulate worker crash
    mockWorker.onerror?.({ message: 'Out of memory' } as ErrorEvent);
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'WORKER_CRASH' })
    );
    expect(mockWorker.terminate).toHaveBeenCalledTimes(1);
  });

  it('triggers WORKER_TIMEOUT when worker hangs', () => {
    vi.useFakeTimers();
    const mockWorker = createMockWorker();
    const manager = new WorkerManager(100, () => mockWorker);
    const onError = vi.fn();

    manager.runJob(
      2,
      {
        itemId: 2,
        sourceFormat: 'JSON',
        outputFormat: 'CSV',
        fileName: 'out.csv',
        buffer: new ArrayBuffer(8),
        settings: { quality: 90, preserveMetadata: false },
        adapterId: 'structured-data-adapter',
      },
      {
        onProgress: vi.fn(),
        onResult: vi.fn(),
        onError,
        onCancelled: vi.fn(),
      }
    );

    vi.advanceTimersByTime(150);
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'WORKER_TIMEOUT' })
    );
    vi.useRealTimers();
  });

  it('rejects malformed WOFF with numTables > 128', async () => {
    const buf = new ArrayBuffer(44);
    const view = new DataView(buf);
    view.setUint32(0, 0x774f4646, false); // 'wOFF'
    view.setUint16(12, 200, false); // > 128
    await expect(woffToSfnt(buf)).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
    });
  });

  it('executes 20 repeated conversion cycles cleanly without state corruption', async () => {
    const adapter = new StructuredDataAdapter();
    for (let i = 0; i < 20; i += 1) {
      const res = await adapter.convert(
        {
          itemId: i + 1,
          sourceFormat: 'JSON',
          outputFormat: 'CSV',
          fileName: `batch_${i}.csv`,
          buffer: new TextEncoder().encode(`[{"i":"${i}"}]`).buffer,
          settings: { quality: 90, preserveMetadata: false },
          adapterId: adapter.id,
        },
        vi.fn(),
        new AbortController().signal
      );
      expect(res.success).toBe(true);
    }
  });
});
