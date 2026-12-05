import { useEffect, useRef, useState } from 'react';
import { INFO_CONTENT } from '../data/formats';

type DialogKey = 'privacy' | 'about' | null;

export function Footer() {
  const [activeDialog, setActiveDialog] = useState<DialogKey>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (activeDialog && !dialog.open) {
      dialog.showModal();
    } else if (!activeDialog && dialog.open) {
      dialog.close();
    }
  }, [activeDialog]);

  const content = activeDialog ? INFO_CONTENT[activeDialog] : null;

  return (
    <>
      <footer>
        <div className="footer-inner">
          <span>PRISMEX · Gravipress tools ecosystem</span>
          <div>
            <button
              className="text-button"
              type="button"
              onClick={() => setActiveDialog('privacy')}
            >
              Privacy
            </button>
            <span> / </span>
            <button
              className="text-button"
              type="button"
              onClick={() => setActiveDialog('about')}
            >
              About
            </button>
          </div>
        </div>
      </footer>

      <dialog
        id="info"
        ref={dialogRef}
        onClose={() => setActiveDialog(null)}
        aria-labelledby="info-title"
      >
        <h2 id="info-title">{content?.title ?? ''}</h2>
        <p id="info-text">{content?.copy ?? ''}</p>
        <form method="dialog">
          <button className="primary" type="submit">
            Close
          </button>
        </form>
      </dialog>
    </>
  );
}
