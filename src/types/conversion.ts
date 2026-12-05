export type ThemeMode = 'dark' | 'light';

export type FileCategory =
  'Images' | 'Documents' | 'Data' | 'Audio' | 'Video' | 'Archives' | 'Fonts';

export type SupportedFormat = string;

export interface ConversionSettings {
  quality: number;
  preserveMetadata: boolean;
}

export interface QueueItem {
  id: number;
  name: string;
  size: string;
  out: SupportedFormat;
  sample: boolean;
  file?: File;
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
  success: boolean;
}

export interface ConversionError {
  code: string;
  message: string;
  itemId?: number;
}

export interface ConversionRequest {
  category: FileCategory;
  items: QueueItem[];
  settings: ConversionSettings;
}

export interface ConversionEngineAdapter {
  readonly id: string;
  readonly name: string;
  supportsCategory(category: FileCategory): boolean;
  convert(
    request: ConversionRequest,
    onProgress: (progress: ConversionProgress) => void
  ): Promise<ConversionResult[]>;
}
