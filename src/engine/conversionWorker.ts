import type {
  ConversionEngineAdapter,
  WorkerInboundMessage,
  WorkerOutboundMessage,
} from '../types/conversion';
import { createEngineError } from './errors';

const adapters = new Map<string, ConversionEngineAdapter>();
const activeControllers = new Map<number, AbortController>();

export function registerWorkerAdapter(adapter: ConversionEngineAdapter): void {
  adapters.set(adapter.id, adapter);
}

function post(message: WorkerOutboundMessage, transfer?: Transferable[]): void {
  if (typeof self !== 'undefined' && typeof self.postMessage === 'function') {
    const workerScope = self as unknown as {
      postMessage: (msg: unknown, transfer?: Transferable[]) => void;
    };
    if (transfer && transfer.length > 0) {
      workerScope.postMessage(message, transfer);
    } else {
      workerScope.postMessage(message);
    }
  }
}

async function handleConvert(
  jobId: number,
  message: Extract<WorkerInboundMessage, { type: 'CONVERT' }>
): Promise<void> {
  const controller = new AbortController();
  activeControllers.set(jobId, controller);

  const adapter = adapters.get(message.request.adapterId);
  if (!adapter) {
    activeControllers.delete(jobId);
    post({
      type: 'ERROR',
      jobId,
      error: createEngineError(
        'UNSUPPORTED_CONVERSION',
        `No conversion adapter is registered for ${message.request.sourceFormat} -> ${message.request.outputFormat}.`,
        message.request.itemId
      ),
    });
    return;
  }

  try {
    const result = await adapter.convert(
      message.request,
      (percentage, statusMessage) => {
        if (controller.signal.aborted) return;
        post({
          type: 'PROGRESS',
          jobId,
          percentage,
          message: statusMessage,
        });
      },
      controller.signal
    );

    if (controller.signal.aborted) {
      post({ type: 'CANCELLED', jobId });
      return;
    }

    post({ type: 'RESULT', jobId, result }, [result.outputBuffer]);
  } catch (err) {
    if (controller.signal.aborted) {
      post({ type: 'CANCELLED', jobId });
      return;
    }

    const msg =
      err instanceof Error ? err.message : 'Unexpected conversion error.';
    post({
      type: 'ERROR',
      jobId,
      error: createEngineError('UNKNOWN_ERROR', msg, message.request.itemId),
    });
  } finally {
    activeControllers.delete(jobId);
  }
}

if (typeof self !== 'undefined') {
  self.onmessage = (event: MessageEvent<WorkerInboundMessage>) => {
    const data = event.data;
    if (data.type === 'INIT') {
      post({ type: 'READY', jobId: data.jobId });
      return;
    }

    if (data.type === 'CANCEL') {
      const controller = activeControllers.get(data.jobId);
      if (controller) {
        controller.abort();
      } else {
        post({ type: 'CANCELLED', jobId: data.jobId });
      }
      return;
    }

    if (data.type === 'CONVERT') {
      void handleConvert(data.jobId, data);
    }
  };
}
