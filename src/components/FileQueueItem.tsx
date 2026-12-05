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

export function FileQueueItem({
  item,
  activeCategory,
  onFormatChange,
  onRemove,
}: FileQueueItemProps) {
  const options = getOutputOptions(activeCategory, item.name);

  const statusLabel = item.sample
    ? 'Sample'
    : item.status === 'failed' && item.error
      ? item.error.message
      : item.status === 'completed'
        ? `Converted (${sizeOf(item.outputSize ?? 0)})`
        : item.status === 'processing'
          ? `Processing ${item.progress}%`
          : 'Ready';

  return (
    <div className="file">
      <span className="extension">
        {item.detectedFormat ?? extOf(item.name)}
      </span>
      <div className="filename">
        <b title={item.name}>{item.name}</b>
        <small>
          {item.size} · {statusLabel}
          {item.status === 'completed' && item.outputUrl && (
            <>
              {' · '}
              <a
                href={item.outputUrl}
                download={item.outputName}
                style={{ color: 'var(--heading-accent)', fontWeight: 700 }}
              >
                Download
              </a>
            </>
          )}
        </small>
      </div>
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
