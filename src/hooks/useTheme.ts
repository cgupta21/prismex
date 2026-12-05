import { useEffect, useState } from 'react';
import type { ThemeMode } from '../types/conversion';

const STORAGE_KEY = 'prismex-theme';

function getInitialTheme(): ThemeMode {
  try {
    if (localStorage.getItem(STORAGE_KEY) === 'light') {
      return 'light';
    }
  } catch {
    // Ignore storage access errors in restricted environments.
  }
  return 'dark';
}

export function useTheme() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        theme === 'dark' ? '#191919' : '#F8F8F5'
      );
    }
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore storage access errors in restricted environments.
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  return { theme, toggleTheme };
}
