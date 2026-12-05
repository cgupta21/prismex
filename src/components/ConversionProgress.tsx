import type { ConversionProgress as ConversionProgressType } from '../types/conversion';

interface ConversionProgressProps {
  progress: ConversionProgressType;
  hasFiles: boolean;
  onRunPreview: () => void;
}

export function ConversionProgress({
  progress,
  hasFiles,
  onRunPreview,
}: ConversionProgressProps) {
  const isRunning = progress.status === 'running';
  const buttonLabel = isRunning
    ? 'Preview running…'
    : progress.status === 'complete'
      ? 'Preview again ↻'
      : 'Preview conversion →';

  return (
    <>
      <div className="action">
        <span id="status" role="status">
          {progress.message}
        </span>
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

      <div
        className="progress"
        role="progressbar"
        aria-label="Simulated conversion"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress.percentage}
      >
        <div id="progress-bar" style={{ width: `${progress.percentage}%` }} />
      </div>
    </>
  );
}
