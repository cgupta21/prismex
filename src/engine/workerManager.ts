import type {
  ConversionRequest,
  ConversionResult,
  WorkerInboundMessage,
  WorkerOutboundMessage,
} from '../types/conversion';
import { createEngineError } from './errors';

export interface WorkerJobCallbacks {
  onProgress: (percentage: number, message?: string) => void;
  onResult: (result: ConversionResult) => void;
  onError: (error: ReturnType<typeof createEngineError>) => void;
  onCancelled: () => void;
}

export class WorkerManager {
  private worker: Worker | null = null;
  private activeJobId: number | null = null;
  private callbacks: WorkerJobCallbacks | null = null;
  private timeoutId: ReturnType<typeof setTimeout> | null = null;
  private readonly timeoutMs: number;
  private readonly createWorker: () => Worker;

  constructor(
    timeoutMs = 30_000,
    createWorker: () => Worker = () =>
      new Worker(new URL('./conversionWorker.ts', import.meta.url), {
        type: 'module',
      })
  ) {
    this.timeoutMs = timeoutMs;
    this.createWorker = createWorker;
  }

  private clearTimer(): void {
    if (this.timeoutId !== null) {
      clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;

    const worker = this.createWorker();
    worker.onmessage = (event: MessageEvent<WorkerOutboundMessage>) => {
      this.handleMessage(event.data);
    };
    worker.onerror = (event: ErrorEvent) => {
      this.handleCrash(event.message || 'Worker crashed unexpectedly.');
    };

    this.worker = worker;
    return worker;
  }

  private handleMessage(data: WorkerOutboundMessage): void {
    if (this.activeJobId === null || data.jobId !== this.activeJobId) {
      return;
    }

    if (data.type === 'PROGRESS') {
      this.callbacks?.onProgress(data.percentage, data.message);
      return;
    }

    if (data.type === 'RESULT') {
      const cb = this.callbacks;
      this.finishJob();
      cb?.onResult(data.result);
      return;
    }

    if (data.type === 'ERROR') {
      const cb = this.callbacks;
      this.finishJob();
      cb?.onError(data.error);
      return;
    }

    if (data.type === 'CANCELLED') {
      const cb = this.callbacks;
      this.finishJob();
      cb?.onCancelled();
    }
  }

  private handleCrash(message: string): void {
    const cb = this.callbacks;
    const itemId = this.activeJobId ?? undefined;
    this.terminate();
    cb?.onError(createEngineError('WORKER_CRASH', message, itemId));
  }

  private finishJob(): void {
    this.clearTimer();
    this.activeJobId = null;
    this.callbacks = null;
  }

  public runJob(
    jobId: number,
    request: ConversionRequest,
    callbacks: WorkerJobCallbacks
  ): void {
    this.activeJobId = jobId;
    this.callbacks = callbacks;

    const worker = this.ensureWorker();

    this.clearTimer();
    this.timeoutId = setTimeout(() => {
      const cb = this.callbacks;
      this.terminate();
      cb?.onError(
        createEngineError(
          'WORKER_TIMEOUT',
          'Conversion timed out.',
          request.itemId
        )
      );
    }, this.timeoutMs);

    const msg: WorkerInboundMessage = {
      type: 'CONVERT',
      jobId,
      request,
    };
    worker.postMessage(msg, [request.buffer]);
  }

  public cancelJob(jobId: number): void {
    if (this.activeJobId !== jobId) return;
    if (this.worker) {
      const msg: WorkerInboundMessage = { type: 'CANCEL', jobId };
      this.worker.postMessage(msg);
    }
  }

  public terminate(): void {
    this.finishJob();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }
}
