import type { ThemeMode } from '../types/conversion';

interface ThemeToggleProps {
  theme: ThemeMode;
  onToggle: () => void;
}

export function ThemeToggle({ theme, onToggle }: ThemeToggleProps) {
  const nextTheme = theme === 'dark' ? 'light' : 'dark';

  return (
    <button
      id="theme"
      className="icon-button"
      type="button"
      aria-label={`Switch to ${nextTheme} theme`}
      title="Switch theme"
      onClick={onToggle}
    >
      {theme === 'dark' ? '☼' : '☾'}
    </button>
  );
}
