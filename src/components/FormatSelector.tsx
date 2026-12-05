import type { SupportedFormat } from '../types/conversion';

interface FormatSelectorProps {
  filename: string;
  value: SupportedFormat;
  options: SupportedFormat[];
  onChange: (format: SupportedFormat) => void;
}

export function FormatSelector({
  filename,
  value,
  options,
  onChange,
}: FormatSelectorProps) {
  return (
    <select
      aria-label={`Output format for ${filename}`}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      {options.map((fmt) => (
        <option key={fmt} value={fmt}>
          {fmt}
        </option>
      ))}
    </select>
  );
}
