export type ThemeMode = 'dark' | 'light';

export type FileCategory =
  | 'Images'
  | 'Documents'
  | 'Spreadsheets'
  | 'Data'
  | 'Audio'
  | 'Video'
  | 'Archives'
  | 'Fonts'
  | 'Ebooks';

export type SupportedFormat = string;

export type FormatAvailability = 'implemented' | 'experimental' | 'planned';

export type JobStatus =
  | 'queued'
  | 'validating'
  | 'ready'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type ConversionErrorCode =
  | 'EMPTY_FILE'
  | 'FILE_TOO_LARGE'
  | 'BATCH_LIMIT_EXCEEDED'
  | 'UNSUPPORTED_FORMAT'
  | 'SIGNATURE_MISMATCH'
  | 'UNSUPPORTED_CONVERSION'
  | 'VALIDATION_FAILED'
  | 'WORKER_TIMEOUT'
  | 'WORKER_CRASH'
  | 'CANCELLED'
  | 'OUTPUT_INVALID'
  | 'UNKNOWN_ERROR';

export interface ConversionError {
  code: ConversionErrorCode;
  message: string;
  itemId?: number;
  recoverable?: boolean;
}

export interface FormatDefinition {
  id: SupportedFormat;
  displayName: string;
  extensions: string[];
  mimeTypes: string[];
  category: FileCategory;
  availability: FormatAvailability;
  maxFileSizeBytes?: number;
  supportsQuality?: boolean;
  supportsMetadata?: boolean;
  limitations?: string;
}

export interface ConversionPair {
  from: SupportedFormat;
  to: SupportedFormat;
  adapterId: string;
  availability: FormatAvailability;
}

export interface ConversionSettings {
  quality: number;
  preserveMetadata: boolean;
}

export interface ValidationResult {
  valid: boolean;
  detectedFormat?: SupportedFormat;
  extensionFormat?: SupportedFormat;
  signatureMatched?: boolean;
  error?: ConversionError;
}

export interface QueueItem {
  id: number;
  name: string;
  size: string;
  sizeBytes?: number;
  out: SupportedFormat;
  sample: boolean;
  status: JobStatus;
  progress: number;
  file?: File;
  detectedFormat?: SupportedFormat;
  outputUrl?: string;
  outputName?: string;
  outputSize?: number;
  outputBuffer?: ArrayBuffer;
  error?: ConversionError;
}

export interface ConversionProgress {
  percentage: number;
  status: 'idle' | 'running' | 'complete' | 'error';
  message: string;
}

export interface ConversionResult {
  itemId: number;
  outputFormat: SupportedFormat;
  outputName: string;
  outputBuffer: ArrayBuffer;
  outputMimeType: string;
  success: boolean;
}

export interface ConversionRequest {
  itemId: number;
  sourceFormat: SupportedFormat;
  outputFormat: SupportedFormat;
  fileName: string;
  buffer: ArrayBuffer;
  settings: ConversionSettings;
  adapterId: string;
}

export interface ConversionEngineAdapter {
  readonly id: string;
  readonly name: string;
  supportsPair(from: SupportedFormat, to: SupportedFormat): boolean;
  convert(
    request: ConversionRequest,
    onProgress: (percentage: number, message?: string) => void,
    signal: AbortSignal
  ): Promise<ConversionResult>;
}

export interface EngineLimits {
  maxFileSizeBytes: number;
  maxBatchFiles: number;
  maxTotalBatchBytes: number;
  maxConcurrency: number;
  workerTimeoutMs: number;
}

export type WorkerInboundMessage =
  | {
      type: 'INIT';
      jobId: number;
    }
  | {
      type: 'CONVERT';
      jobId: number;
      request: ConversionRequest;
    }
  | {
      type: 'CANCEL';
      jobId: number;
    };

export type WorkerOutboundMessage =
  | {
      type: 'READY';
      jobId: number;
    }
  | {
      type: 'PROGRESS';
      jobId: number;
      percentage: number;
      message?: string;
    }
  | {
      type: 'RESULT';
      jobId: number;
      result: ConversionResult;
    }
  | {
      type: 'ERROR';
      jobId: number;
      error: ConversionError;
    }
  | {
      type: 'CANCELLED';
      jobId: number;
    };
