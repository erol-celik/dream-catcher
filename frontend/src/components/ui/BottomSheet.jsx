import { useEffect, useId, useRef } from 'react';

/** Modal sheet that slides up from the bottom. Closes on Escape and on backdrop click. */
const BottomSheet = ({ open, onClose, title, children }) => {
  const titleId = useId();
  const sheetRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    const previouslyFocused = document.activeElement;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);

    const autoFocusTarget = sheetRef.current?.querySelector('[data-autofocus]') ?? sheetRef.current;
    autoFocusTarget?.focus();

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="sheet-backdrop" data-testid="sheet-backdrop" onClick={onClose}>
      <div
        ref={sheetRef}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        <span className="sheet__handle" aria-hidden="true" />
        <h2 id={titleId} className="sheet__title">{title}</h2>
        {children}
      </div>
    </div>
  );
};

export default BottomSheet;
