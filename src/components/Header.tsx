import type { ThemeMode } from '../types/conversion';
import { MoreToolsMenu } from './MoreToolsMenu';
import { ThemeToggle } from './ThemeToggle';

interface HeaderProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export function Header({ theme, onToggleTheme }: HeaderProps) {
  return (
    <header className="header">
      <div className="header-inner">
        <a href="#" className="brand" aria-label="Prismex home">
          <img
            id="brand"
            src={`/logos/logo-horizontal-${theme}.svg`}
            alt="PRISMEX"
          />
        </a>
        <nav aria-label="Main navigation">
          <a className="nav-converter" href="#workspace">
            Converter
          </a>
          <MoreToolsMenu />
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        </nav>
      </div>
    </header>
  );
}
