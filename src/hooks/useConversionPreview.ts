import { useCallback, useEffect, useRef, useState } from 'react';
import { CATEGORIES, INITIAL_SAMPLE_QUEUE } from '../data/formats';
import type {
  ConversionProgress,
  ConversionSettings,
  FileCategory,
  QueueItem,
  SupportedFormat,
} from '../types/conversion';
import { extOf, getOutputOptions, sizeOf } from '../utils/file';

export function useConversionPreview() {
  const [activeCategory, setActiveCategory] = useState<FileCategory>('Images');
  const [queue, setQueue] = useState<QueueItem[]>(INITIAL_SAMPLE_QUEUE);
  const [settings, setSettings] = useState<ConversionSettings>({
    quality: 90,
    preserveMetadata: false,
  });
  const [progress, setProgress] = useState<ConversionProgress>({
    percentage: 0,
    status: 'idle',
    message: 'Sample files · UI preview',
  });

  const nextIdRef = useRef(3);
  const timerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const resetProgress = useCallback(
    (message = 'UI preview · No conversion engine') => {
      clearTimer();
      setProgress({
        percentage: 0,
        status: 'idle',
        message,
      });
    },
    [clearTimer]
  );

  const selectCategory = useCallback(
    (category: FileCategory) => {
      if (category === activeCategory) return;
      setActiveCategory(category);
      setQueue([]);
      resetProgress();
    },
    [activeCategory, resetProgress]
  );

  const addFiles = useCallback(
    (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      let rejected = 0;
      const accepted: QueueItem[] = [];

      for (const file of files) {
        const ext = extOf(file.name);
        if (!CATEGORIES[activeCategory].includes(ext)) {
          rejected += 1;
          continue;
        }
        const opts = getOutputOptions(activeCategory, file.name);
        accepted.push({
          id: nextIdRef.current++,
          name: file.name,
          size: sizeOf(file.size),
          out: opts.includes('WEBP') ? 'WEBP' : (opts[0] ?? ''),
          sample: false,
          file,
        });
      }

      if (accepted.length > 0) {
        setQueue((prev) =>
          prev.filter((item) => !item.sample).concat(accepted)
        );
      }

      resetProgress(
        rejected > 0
          ? `${rejected} file(s) outside the selected category. No files uploaded.`
          : 'Files selected locally · UI preview'
      );
    },
    [activeCategory, resetProgress]
  );

  const updateItemFormat = useCallback(
    (id: number, out: SupportedFormat) => {
      setQueue((prev) =>
        prev.map((item) => (item.id === id ? { ...item, out } : item))
      );
      resetProgress();
    },
    [resetProgress]
  );

  const removeItem = useCallback(
    (id: number) => {
      setQueue((prev) => prev.filter((item) => item.id !== id));
      resetProgress();
    },
    [resetProgress]
  );

  const clearQueue = useCallback(() => {
    setQueue([]);
    resetProgress();
  }, [resetProgress]);

  const updateQuality = useCallback(
    (quality: number) => {
      setSettings((prev) => ({ ...prev, quality }));
      resetProgress();
    },
    [resetProgress]
  );

  const updatePreserveMetadata = useCallback(
    (preserveMetadata: boolean) => {
      setSettings((prev) => ({ ...prev, preserveMetadata }));
      resetProgress();
    },
    [resetProgress]
  );

  const runPreview = useCallback(() => {
    if (queue.length === 0 || timerRef.current !== null) return;

    let pct = 0;
    setProgress({
      percentage: 0,
      status: 'running',
      message: 'Simulating conversion…',
    });

    timerRef.current = window.setInterval(() => {
      pct = Math.min(100, pct + 5);
      if (pct === 100) {
        clearTimer();
        setProgress({
          percentage: 100,
          status: 'complete',
          message: 'Preview complete · No files converted',
        });
      } else {
        setProgress({
          percentage: pct,
          status: 'running',
          message: `Simulated conversion · ${pct}%`,
        });
      }
    }, 85);
  }, [queue.length, clearTimer]);

  return {
    activeCategory,
    queue,
    settings,
    progress,
    selectCategory,
    addFiles,
    updateItemFormat,
    removeItem,
    clearQueue,
    updateQuality,
    updatePreserveMetadata,
    runPreview,
  };
}
