import type {
  FileCategory,
  QueueItem,
  SupportedFormat,
} from '../types/conversion';
import { FileQueueItem } from './FileQueueItem';

interface FileQueueProps {
  queue: QueueItem[];
  activeCategory: FileCategory;
  onFormatChange: (id: number, format: SupportedFormat) => void;
  onRemove: (id: number) => void;
}

export function FileQueue({
  queue,
  activeCategory,
  onFormatChange,
  onRemove,
}: FileQueueProps) {
  return (
    <>
      <div className="queue-head">
        <span id="count">
          {queue.length} FILE{queue.length === 1 ? '' : 'S'} IN QUEUE
        </span>
        <span>OUTPUT FORMAT</span>
      </div>
      <div id="queue">
        {queue.length === 0 ? (
          <p className="empty">
            No files selected. Choose files to build your queue.
          </p>
        ) : (
          queue.map((item) => (
            <FileQueueItem
              key={item.id}
              item={item}
              activeCategory={activeCategory}
              onFormatChange={onFormatChange}
              onRemove={onRemove}
            />
          ))
        )}
      </div>
    </>
  );
}
