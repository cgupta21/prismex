import { QUALITY_CATEGORIES } from '../data/formats';
import type {
  ConversionSettings as ConversionSettingsType,
  FileCategory,
} from '../types/conversion';

interface ConversionSettingsProps {
  activeCategory: FileCategory;
  settings: ConversionSettingsType;
  onQualityChange: (quality: number) => void;
  onMetadataChange: (preserveMetadata: boolean) => void;
}

export function ConversionSettings({
  activeCategory,
  settings,
  onQualityChange,
  onMetadataChange,
}: ConversionSettingsProps) {
  const showQuality = QUALITY_CATEGORIES.includes(activeCategory);

  return (
    <div className="settings">
      <label id="quality-setting" hidden={!showQuality}>
        Quality
        <input
          id="quality"
          type="range"
          min={10}
          max={100}
          value={settings.quality}
          onChange={(event) => onQualityChange(Number(event.target.value))}
        />
        <output id="quality-value" htmlFor="quality">
          {settings.quality}%
        </output>
      </label>
      <label hidden>
        <input
          id="metadata"
          type="checkbox"
          checked={settings.preserveMetadata}
          onChange={(event) => onMetadataChange(event.target.checked)}
        />
        Preserve metadata
      </label>
    </div>
  );
}
