import type {
  FileCategory,
  QueueItem,
  SupportedFormat,
} from '../types/conversion';
import { extOf, getOutputOptions, sizeOf } from '../utils/file';
import { FormatSelector } from './FormatSelector';

interface FileQueueItemProps {
  item: QueueItem;
  activeCategory: FileCategory;
  onFormatChange: (id: number, format: SupportedFormat) => void;
  onRemove: (id: number) => void;
}

const DownloadIcon = () => (
  <svg
    width="13"
    height="13"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    aria-hidden="true"
  >
    <path d="M8 2v8m0 0-3-3m3 3 3-3M2 12v2h12v-2" />
  </svg>
);

export function FileQueueItem({
  item,
  activeCategory,
  onFormatChange,
  onRemove,
}: FileQueueItemProps) {
  const options = getOutputOptions(activeCategory, item.name);

  const statusLabel =
    item.status === 'failed' && item.error
      ? item.error.message
      : item.status === 'completed'
        ? `Converted (${sizeOf(item.outputSize ?? 0)})`
        : item.status === 'processing'
          ? `Processing ${item.progress}%`
          : 'Ready';

  const canDownload = item.status === 'completed' && Boolean(item.outputUrl);

  return (
    <div className="file">
      <span className="extension">
        {item.detectedFormat ?? extOf(item.name)}
      </span>
      <div className="filename">
        <b title={item.name}>{item.name}</b>
        <small>
          {item.size} · {statusLabel}
        </small>
      </div>
      {canDownload ? (
        <a
          className="download-btn"
          href={item.outputUrl}
          download={item.outputName ?? item.name}
          aria-label={`Download ${item.outputName ?? item.name}`}
        >
          <DownloadIcon />
          <span>Download</span>
        </a>
      ) : (
        <button
          className="download-btn"
          type="button"
          disabled
          aria-label={`Download ${item.name} unavailable until converted`}
        >
          <DownloadIcon />
          <span>Download</span>
        </button>
      )}
      <span className="arrow" aria-hidden="true">
        →
      </span>
      <FormatSelector
        filename={item.name}
        value={item.out}
        options={options}
        onChange={(fmt) => onFormatChange(item.id, fmt)}
      />
      <button
        className="remove"
        type="button"
        aria-label={`Remove ${item.name}`}
        onClick={() => onRemove(item.id)}
      >
        ×
      </button>
    </div>
  );
}
