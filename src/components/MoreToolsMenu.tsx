import { useEffect, useRef, useState } from 'react';
import { GRAVIPRESS_URL } from '../data/formats';

export function MoreToolsMenu() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && open) {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };

    document.addEventListener('click', handleClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('click', handleClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div className="tools" ref={containerRef}>
      <button
        ref={buttonRef}
        id="tools-button"
        className="text-button"
        type="button"
        aria-expanded={open}
        aria-controls="tools-menu"
        onClick={() => setOpen((prev) => !prev)}
      >
        More Tools
        <svg
          viewBox="0 0 16 16"
          width="14"
          height="14"
          fill="none"
          stroke="currentColor"
          aria-hidden="true"
        >
          <path d="m4 6 4 4 4-4" />
        </svg>
      </button>
      <div id="tools-menu" className="tools-menu" hidden={!open}>
        <div className="menu-label">FILE UTILITIES</div>
        <a
          id="gravipress-link"
          className="tool-link"
          href={GRAVIPRESS_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          <span className="tool-icon">G</span>
          <span>
            <b>Gravipress</b>
            <small>Compress files</small>
          </span>
          <span aria-hidden="true">↗</span>
        </a>
        <a
          className="tool-link"
          href="#workspace"
          aria-current="page"
          onClick={() => setOpen(false)}
        >
          <img src="/logos/prism-core-dark.svg" alt="" />
          <span>
            <b>Prismex</b>
            <small>Current app · Convert files</small>
          </span>
          <span aria-hidden="true">✓</span>
        </a>
      </div>
    </div>
  );
}
