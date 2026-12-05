import type {
  FileCategory,
  QueueItem,
  SupportedFormat,
} from '../types/conversion';
import { extOf, getOutputOptions } from '../utils/file';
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

  return (
    <div className="file">
      <span className="extension">{extOf(item.name)}</span>
      <div className="filename">
        <b title={item.name}>{item.name}</b>
        <small>
          {item.size} · {item.sample ? 'Sample' : 'Ready for preview'}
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
