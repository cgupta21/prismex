import { useCallback, useEffect, useRef, useState } from 'react';
import { CATEGORIES } from '../data/formats';
import { registerArchiveAdapters } from '../engine/adapters/archive';
import { registerAudioAdapters } from '../engine/adapters/audio';
import { registerDataAdapters } from '../engine/adapters/data';
import { registerDocumentAdapters } from '../engine/adapters/document';
import { registerEbookAdapters } from '../engine/adapters/ebook';
import { registerFontAdapters } from '../engine/adapters/font';
import { registerImageAdapters } from '../engine/adapters/image';
import { registerSpreadsheetAdapters } from '../engine/adapters/spreadsheet';
import { registerVideoAdapters } from '../engine/adapters/video';
import { createBatchZip } from '../engine/batchZip';
import {
  createDownloadUrl,
  revokeDownloadUrl,
  triggerFileDownload,
} from '../engine/downloadUtils';
import { validateFileInput } from '../engine/fileValidator';
import { DEFAULT_ENGINE_LIMITS } from '../engine/formatRegistry';
import { JobScheduler } from '../engine/jobScheduler';
import type {
  ConversionProgress,
  ConversionSettings,
  FileCategory,
  QueueItem,
  SupportedFormat,
} from '../types/conversion';
import { ensureRuntimeCapabilities } from '../utils/capabilities';
import { getOutputOptions, sizeOf, unavailableReason } from '../utils/file';

export function useConversionEngine() {
  const [activeCategory, setActiveCategory] = useState<FileCategory>('Images');
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [settings, setSettings] = useState<ConversionSettings>({
    quality: 90,
    preserveMetadata: false,
  });
  const [progress, setProgress] = useState<ConversionProgress>({
    percentage: 0,
    status: 'idle',
    message: 'Ready · Choose local files to convert',
  });

  const nextIdRef = useRef(3);
  const schedulerRef = useRef<JobScheduler | null>(null);
  if (!schedulerRef.current) {
    const scheduler = new JobScheduler(DEFAULT_ENGINE_LIMITS);
    registerImageAdapters(scheduler);
    registerDataAdapters(scheduler);
    registerSpreadsheetAdapters(scheduler);
    registerDocumentAdapters(scheduler);
    registerEbookAdapters(scheduler);
    registerAudioAdapters(scheduler);
    registerVideoAdapters(scheduler);
    registerArchiveAdapters(scheduler);
    registerFontAdapters(scheduler);
    schedulerRef.current = scheduler;
  }

  const [, setCapabilitiesVersion] = useState(0);

  useEffect(() => {
    let active = true;
    void ensureRuntimeCapabilities().then(() => {
      if (active) setCapabilitiesVersion((version) => version + 1);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      queue.forEach((item) => revokeDownloadUrl(item.outputUrl));
    };
  }, [queue]);

  const selectCategory = useCallback(
    (category: FileCategory) => {
      if (category === activeCategory) return;
      queue.forEach((item) => schedulerRef.current?.markRemoved(item));
      setActiveCategory(category);
      setQueue([]);
      setProgress({
        percentage: 0,
        status: 'idle',
        message: 'Engine ready · Select local files',
      });
    },
    [activeCategory, queue]
  );

  const addFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      await ensureRuntimeCapabilities();

      const existingNonSample = queue.filter((item) => !item.sample);
      if (
        existingNonSample.length + files.length >
        DEFAULT_ENGINE_LIMITS.maxBatchFiles
      ) {
        setProgress({
          percentage: 0,
          status: 'error',
          message: `Batch limit exceeded (max ${DEFAULT_ENGINE_LIMITS.maxBatchFiles} files).`,
        });
        return;
      }

      const accepted: QueueItem[] = [];
      let rejectedCount = 0;
      let lastErrorMessage = '';

      for (const file of files) {
        const id = nextIdRef.current++;
        const validation = await validateFileInput(
          file,
          activeCategory,
          DEFAULT_ENGINE_LIMITS,
          id
        );

        if (!validation.valid || !validation.extensionFormat) {
          rejectedCount += 1;
          lastErrorMessage =
            validation.error?.message ?? `Rejected "${file.name}".`;
          continue;
        }

        const opts = getOutputOptions(activeCategory, file.name);
        if (opts.length === 0) {
          rejectedCount += 1;
          lastErrorMessage = unavailableReason(activeCategory, file.name);
          continue;
        }
        const defaultOut = opts.includes('WEBP') ? 'WEBP' : (opts[0] ?? '');

        accepted.push({
          id,
          name: file.name,
          size: sizeOf(file.size),
          sizeBytes: file.size,
          out: defaultOut,
          sample: false,
          status: 'ready',
          progress: 0,
          file,
          detectedFormat:
            validation.detectedFormat ?? validation.extensionFormat,
        });
      }

      if (accepted.length > 0) {
        setQueue((prev) => prev.concat(accepted));
      }

      setProgress({
        percentage: 0,
        status: rejectedCount > 0 && accepted.length === 0 ? 'error' : 'idle',
        message:
          rejectedCount > 0
            ? `${rejectedCount} file(s) rejected: ${lastErrorMessage}`
            : `${accepted.length} file(s) validated locally · Ready`,
      });
    },
    [activeCategory, queue]
  );

  const updateItemFormat = useCallback((id: number, out: SupportedFormat) => {
    setQueue((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        revokeDownloadUrl(item.outputUrl);
        return {
          ...item,
          out,
          status: 'ready',
          progress: 0,
          outputUrl: undefined,
          outputName: undefined,
          outputSize: undefined,
          outputBuffer: undefined,
          error: undefined,
        };
      })
    );
    setProgress({
      percentage: 0,
      status: 'idle',
      message: 'Output format updated',
    });
  }, []);

  const removeItem = useCallback((id: number) => {
    setQueue((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) schedulerRef.current?.markRemoved(target);
      return prev.filter((item) => item.id !== id);
    });
  }, []);

  const clearQueue = useCallback(() => {
    queue.forEach((item) => schedulerRef.current?.markRemoved(item));
    setQueue([]);
    setProgress({
      percentage: 0,
      status: 'idle',
      message: 'Queue cleared',
    });
  }, [queue]);

  const updateQuality = useCallback((quality: number) => {
    setSettings((prev) => ({ ...prev, quality }));
    setQueue((prev) =>
      prev.map((item) => {
        revokeDownloadUrl(item.outputUrl);
        return {
          ...item,
          status: 'ready',
          progress: 0,
          outputUrl: undefined,
          outputName: undefined,
          outputSize: undefined,
          outputBuffer: undefined,
          error: undefined,
        };
      })
    );
  }, []);

  const updatePreserveMetadata = useCallback((preserveMetadata: boolean) => {
    setSettings((prev) => ({ ...prev, preserveMetadata }));
  }, []);

  const runConversion = useCallback(async () => {
    if (queue.length === 0) {
      setProgress({
        percentage: 0,
        status: 'error',
        message: 'Choose local files to start conversion.',
      });
      return;
    }

    setProgress({
      percentage: 0,
      status: 'running',
      message: 'Running conversion engine…',
    });

    await schedulerRef.current?.runBatch(queue, settings, {
      onItemUpdate: (itemId, patch) => {
        setQueue((prev) =>
          prev.map((item) =>
            item.id === itemId ? { ...item, ...patch } : item
          )
        );
      },
    });

    setQueue((latest) => {
      const failedCount = latest.filter(
        (item) => !item.sample && item.status === 'failed'
      ).length;
      const completedCount = latest.filter(
        (item) => !item.sample && item.status === 'completed'
      ).length;

      setProgress({
        percentage: completedCount > 0 ? 100 : 0,
        status: failedCount > 0 && completedCount === 0 ? 'error' : 'complete',
        message:
          failedCount > 0 && completedCount === 0
            ? 'Selected conversion is not yet supported in this phase.'
            : `Completed ${completedCount} · Failed ${failedCount}`,
      });

      return latest;
    });
  }, [queue, settings]);

  const retryFailed = useCallback(async () => {
    const failedItems = queue.filter(
      (item) => !item.sample && item.status === 'failed'
    );
    if (failedItems.length === 0) return;

    setQueue((prev) =>
      prev.map((item) =>
        item.status === 'failed'
          ? { ...item, status: 'ready', progress: 0, error: undefined }
          : item
      )
    );

    setProgress({
      percentage: 0,
      status: 'running',
      message: `Retrying ${failedItems.length} failed job(s)…`,
    });

    await schedulerRef.current?.runBatch(failedItems, settings, {
      onItemUpdate: (itemId, patch) => {
        setQueue((prev) =>
          prev.map((item) =>
            item.id === itemId ? { ...item, ...patch } : item
          )
        );
      },
    });
  }, [queue, settings]);

  const downloadBatchZip = useCallback(async () => {
    try {
      const zipBuffer = await createBatchZip(queue);
      const url = createDownloadUrl(zipBuffer, 'application/zip');
      triggerFileDownload(url, 'prismex-batch.zip');
      setTimeout(() => revokeDownloadUrl(url), 5000);
    } catch (err) {
      setProgress({
        percentage: 0,
        status: 'error',
        message:
          err instanceof Error ? err.message : 'Failed to create batch ZIP.',
      });
    }
  }, [queue]);

  const completedCount = queue.filter(
    (item) => !item.sample && item.status === 'completed'
  ).length;
  const failedCount = queue.filter(
    (item) => !item.sample && item.status === 'failed'
  ).length;

  const firstItem = queue[0];
  const prismInput = firstItem?.detectedFormat ?? CATEGORIES[activeCategory][0];
  const prismOutput = firstItem ? firstItem.out : CATEGORIES[activeCategory][1];

  return {
    activeCategory,
    queue,
    settings,
    progress,
    prismInput,
    prismOutput,
    completedCount,
    failedCount,
    selectCategory,
    addFiles,
    updateItemFormat,
    removeItem,
    clearQueue,
    updateQuality,
    updatePreserveMetadata,
    runConversion,
    retryFailed,
    downloadBatchZip,
  };
}
