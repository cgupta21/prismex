import { useRef, useState } from 'react';
import { CATEGORIES } from '../data/formats';
import type { FileCategory } from '../types/conversion';
import { getAcceptAttribute } from '../utils/file';

interface FileDropzoneProps {
  activeCategory: FileCategory;
  hasFiles: boolean;
  onAddFiles: (files: FileList) => void;
  onClearQueue: () => void;
}

export function FileDropzone({
  activeCategory,
  hasFiles,
  onAddFiles,
  onClearQueue,
}: FileDropzoneProps) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div
      id="drop"
      className={`drop${dragging ? ' dragging' : ''}`}
      onDragEnter={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (event.dataTransfer.files.length > 0) {
          onAddFiles(event.dataTransfer.files);
        }
      }}
    >
      <svg
        width="38"
        height="38"
        viewBox="0 0 32 32"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        aria-hidden="true"
      >
        <path d="M4 21V27H28V21M16 22V4M9 11L16 4L23 11" />
      </svg>
      <h3>Drop your files here</h3>
      <p id="drop-description">
        Select {activeCategory.toLowerCase()} to convert locally
      </p>
      <div className="drop-actions">
        <button
          id="choose"
          className="primary"
          type="button"
          onClick={() => inputRef.current?.click()}
        >
          Choose files
        </button>
        {hasFiles && (
          <button
            id="clear"
            className="secondary"
            type="button"
            onClick={onClearQueue}
          >
            Clear queue
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        id="file-input"
        type="file"
        multiple
        hidden
        accept={getAcceptAttribute(activeCategory)}
        onChange={(event) => {
          if (event.target.files && event.target.files.length > 0) {
            onAddFiles(event.target.files);
          }
          event.target.value = '';
        }}
      />
      <div className="formats" id="formats">
        {CATEGORIES[activeCategory].join('  ·  ')}
      </div>
    </div>
  );
}
