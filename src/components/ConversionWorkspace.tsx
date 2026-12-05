import type {
  ConversionProgress as ConversionProgressType,
  ConversionSettings as ConversionSettingsType,
  FileCategory,
  QueueItem,
  SupportedFormat,
} from '../types/conversion';
import { CategoryTabs } from './CategoryTabs';
import { ConversionProgress } from './ConversionProgress';
import { ConversionSettings } from './ConversionSettings';
import { FileDropzone } from './FileDropzone';
import { FileQueue } from './FileQueue';

interface ConversionWorkspaceProps {
  activeCategory: FileCategory;
  queue: QueueItem[];
  settings: ConversionSettingsType;
  progress: ConversionProgressType;
  onSelectCategory: (category: FileCategory) => void;
  onAddFiles: (files: FileList) => void;
  onFormatChange: (id: number, format: SupportedFormat) => void;
  onRemoveItem: (id: number) => void;
  onClearQueue: () => void;
  onQualityChange: (quality: number) => void;
  onMetadataChange: (preserveMetadata: boolean) => void;
  onRunPreview: () => void;
}

export function ConversionWorkspace({
  activeCategory,
  queue,
  settings,
  progress,
  onSelectCategory,
  onAddFiles,
  onFormatChange,
  onRemoveItem,
  onClearQueue,
  onQualityChange,
  onMetadataChange,
  onRunPreview,
}: ConversionWorkspaceProps) {
  return (
    <section
      id="workspace"
      className="workspace"
      aria-labelledby="workspace-title"
    >
      <div className="work-head">
        <h2 id="workspace-title">Conversion workspace</h2>
        <span className="status">
          <i className="dot" aria-hidden="true" />
          UI preview
        </span>
      </div>

      <CategoryTabs
        activeCategory={activeCategory}
        onSelectCategory={onSelectCategory}
      />

      <div className="work-body">
        <FileDropzone
          activeCategory={activeCategory}
          hasFiles={queue.length > 0}
          onAddFiles={onAddFiles}
          onClearQueue={onClearQueue}
        />

        <FileQueue
          queue={queue}
          activeCategory={activeCategory}
          onFormatChange={onFormatChange}
          onRemove={onRemoveItem}
        />

        <ConversionSettings
          activeCategory={activeCategory}
          settings={settings}
          onQualityChange={onQualityChange}
          onMetadataChange={onMetadataChange}
        />

        <ConversionProgress
          progress={progress}
          hasFiles={queue.length > 0}
          onRunPreview={onRunPreview}
        />
      </div>
    </section>
  );
}
