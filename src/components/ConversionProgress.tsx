import type { ConversionProgress as ConversionProgressType } from '../types/conversion';

interface ConversionProgressProps {
  progress: ConversionProgressType;
  hasFiles: boolean;
  completedCount: number;
  failedCount: number;
  onRunPreview: () => void;
  onRetryFailed: () => void;
  onDownloadZip: () => void;
}

export function ConversionProgress({
  progress,
  hasFiles,
  completedCount,
  failedCount,
  onRunPreview,
  onRetryFailed,
  onDownloadZip,
}: ConversionProgressProps) {
  const isRunning = progress.status === 'running';
  const buttonLabel = isRunning ? 'Converting…' : 'Convert files →';

  return (
    <>
      <div className="action">
        <span id="status" role="status">
          {progress.message}
        </span>
        <div className="drop-actions">
          {failedCount > 0 && !isRunning && (
            <button
              id="retry-failed"
              className="secondary"
              type="button"
              onClick={onRetryFailed}
            >
              Retry failed ({failedCount})
            </button>
          )}
          {completedCount > 1 && !isRunning && (
            <button
              id="download-zip"
              className="secondary"
              type="button"
              onClick={onDownloadZip}
            >
              Download ZIP ({completedCount})
            </button>
          )}
          <button
            id="convert"
            className="primary"
            type="button"
            disabled={!hasFiles || isRunning}
            onClick={onRunPreview}
          >
            {buttonLabel}
          </button>
        </div>
      </div>

      <div
        className="progress"
        role="progressbar"
        aria-label="Conversion progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress.percentage}
      >
        <div id="progress-bar" style={{ width: `${progress.percentage}%` }} />
      </div>
    </>
  );
}
