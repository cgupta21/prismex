import type {
  ConversionEngineAdapter,
  ConversionError,
  ConversionRequest,
  ConversionResult,
  ConversionSettings,
  EngineLimits,
  QueueItem,
} from '../types/conversion';
import { getConversionPair } from './compatibilityMatrix';
import { createDownloadUrl, revokeDownloadUrl } from './downloadUtils';
import { createEngineError } from './errors';
import { generateSafeOutputFilename } from './filenameUtils';
import { DEFAULT_ENGINE_LIMITS } from './formatRegistry';
import { validateConversionOutput } from './outputValidator';

export interface SchedulerCallbacks {
  onItemUpdate: (itemId: number, patch: Partial<QueueItem>) => void;
}

const HEAVYWEIGHT_ADAPTERS = new Set([
  'mediabunny-webcodecs-video',
  'web-audio-pcm-adapter',
  'document-conversion-adapter',
]);

function isConversionError(value: unknown): value is ConversionError {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as ConversionError).code === 'string' &&
    typeof (value as ConversionError).message === 'string'
  );
}

export class JobScheduler {
  private readonly limits: EngineLimits;
  private readonly adapters = new Map<string, ConversionEngineAdapter>();
  private readonly activeControllers = new Map<number, AbortController>();
  private readonly cancelledIds = new Set<number>();
  private readonly removedIds = new Set<number>();
  private heavyweightActive = false;

  constructor(limits: EngineLimits = DEFAULT_ENGINE_LIMITS) {
    this.limits = limits;
  }

  public registerAdapter(adapter: ConversionEngineAdapter): void {
    this.adapters.set(adapter.id, adapter);
  }

  public unregisterAdapter(adapterId: string): void {
    this.adapters.delete(adapterId);
  }

  public cancelJob(itemId: number, callbacks: SchedulerCallbacks): void {
    this.cancelledIds.add(itemId);
    const controller = this.activeControllers.get(itemId);
    if (controller) {
      controller.abort();
      this.activeControllers.delete(itemId);
    }
    callbacks.onItemUpdate(itemId, {
      status: 'cancelled',
      progress: 0,
      error: createEngineError('CANCELLED', 'Conversion cancelled.', itemId),
    });
  }

  public markRemoved(item: QueueItem): void {
    this.removedIds.add(item.id);
    const controller = this.activeControllers.get(item.id);
    if (controller) {
      controller.abort();
      this.activeControllers.delete(item.id);
    }
    revokeDownloadUrl(item.outputUrl);
  }

  public async runBatch(
    items: QueueItem[],
    settings: ConversionSettings,
    callbacks: SchedulerCallbacks
  ): Promise<void> {
    const usedNames = new Set<string>();
    const pending = [...items];
    const concurrency = Math.max(1, this.limits.maxConcurrency);

    const workerLoop = async (): Promise<void> => {
      while (pending.length > 0) {
        const item = pending.shift();
        if (!item) break;
        if (this.removedIds.has(item.id) || this.cancelledIds.has(item.id)) {
          continue;
        }
        await this.processItem(item, settings, usedNames, callbacks);
      }
    };

    const workers = Array.from(
      { length: Math.min(concurrency, pending.length) },
      () => workerLoop()
    );
    await Promise.all(workers);
  }

  private async processItem(
    item: QueueItem,
    settings: ConversionSettings,
    usedNames: Set<string>,
    callbacks: SchedulerCallbacks
  ): Promise<void> {
    if (this.removedIds.has(item.id) || this.cancelledIds.has(item.id)) {
      return;
    }

    const sourceFormat = item.detectedFormat ?? '';
    const pair = getConversionPair(sourceFormat, item.out);

    if (!pair || pair.availability !== 'implemented') {
      callbacks.onItemUpdate(item.id, {
        status: 'failed',
        progress: 0,
        error: createEngineError(
          'UNSUPPORTED_CONVERSION',
          `${sourceFormat || 'Source'} → ${item.out} conversion is not yet implemented.`,
          item.id
        ),
      });
      return;
    }

    const adapter = this.adapters.get(pair.adapterId);
    if (!adapter) {
      callbacks.onItemUpdate(item.id, {
        status: 'failed',
        progress: 0,
        error: createEngineError(
          'UNSUPPORTED_CONVERSION',
          `Conversion adapter "${pair.adapterId}" is not available.`,
          item.id
        ),
      });
      return;
    }

    if (!item.file) {
      callbacks.onItemUpdate(item.id, {
        status: 'failed',
        progress: 0,
        error: createEngineError(
          'VALIDATION_FAILED',
          'No local file data available for conversion.',
          item.id
        ),
      });
      return;
    }

    const controller = new AbortController();
    this.activeControllers.set(item.id, controller);

    const isHeavyweight = HEAVYWEIGHT_ADAPTERS.has(adapter.id);
    while (isHeavyweight && this.heavyweightActive) {
      if (this.isStale(item.id, controller.signal)) {
        this.activeControllers.delete(item.id);
        return;
      }
      await new Promise((r) => setTimeout(r, 25));
    }
    if (isHeavyweight) {
      this.heavyweightActive = true;
    }

    callbacks.onItemUpdate(item.id, {
      status: 'processing',
      progress: 0,
      error: undefined,
    });

    try {
      const buffer = await item.file.arrayBuffer();
      if (this.isStale(item.id, controller.signal)) return;

      const outputName = generateSafeOutputFilename(
        item.name,
        item.out,
        usedNames
      );

      const request: ConversionRequest = {
        itemId: item.id,
        sourceFormat,
        outputFormat: item.out,
        fileName: outputName,
        buffer,
        settings,
        adapterId: adapter.id,
      };

      const result: ConversionResult = await adapter.convert(
        request,
        (percentage) => {
          if (this.isStale(item.id, controller.signal)) return;
          callbacks.onItemUpdate(item.id, { progress: percentage });
        },
        controller.signal
      );

      if (this.isStale(item.id, controller.signal)) return;

      const validation = validateConversionOutput(result);
      if (!validation.valid) {
        callbacks.onItemUpdate(item.id, {
          status: 'failed',
          progress: 0,
          error: validation.error,
        });
        return;
      }

      const outputUrl = createDownloadUrl(
        result.outputBuffer,
        result.outputMimeType
      );

      callbacks.onItemUpdate(item.id, {
        status: 'completed',
        progress: 100,
        outputUrl,
        outputName: result.outputName,
        outputSize: result.outputBuffer.byteLength,
        outputBuffer: result.outputBuffer,
        error: undefined,
      });
    } catch (err) {
      if (this.isStale(item.id, controller.signal)) return;
      const error: ConversionError = isConversionError(err)
        ? { ...err, itemId: err.itemId ?? item.id }
        : createEngineError(
            'UNKNOWN_ERROR',
            err instanceof Error ? err.message : 'Conversion failed.',
            item.id
          );
      callbacks.onItemUpdate(item.id, {
        status: 'failed',
        progress: 0,
        error,
      });
    } finally {
      if (isHeavyweight) {
        this.heavyweightActive = false;
      }
      this.activeControllers.delete(item.id);
    }
  }

  private isStale(itemId: number, signal: AbortSignal): boolean {
    return (
      signal.aborted ||
      this.cancelledIds.has(itemId) ||
      this.removedIds.has(itemId)
    );
  }
}
