import { useEffect, useRef } from 'react';
import {
  AlertTriangle,
  Info,
  X,
} from 'lucide-react';

import type { ConfirmOptions } from '../../context/confirmTypes';

interface ConfirmModalProps {
  options: ConfirmOptions | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export default function ConfirmModal({
  options,
  onCancel,
  onConfirm,
}: ConfirmModalProps) {
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const confirmButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!options) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement as HTMLElement | null;

    document.body.style.overflow = 'hidden';
    cancelButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
        return;
      }

      if (event.key === 'Tab') {
        const focusableElements = [
          cancelButtonRef.current,
          confirmButtonRef.current,
        ].filter(
          (element): element is HTMLButtonElement =>
            element !== null,
        );

        if (focusableElements.length === 0) {
          return;
        }

        const first = focusableElements[0];
        const last = focusableElements[focusableElements.length - 1];

        if (
          event.shiftKey &&
          document.activeElement === first
        ) {
          event.preventDefault();
          last.focus();
        } else if (
          !event.shiftKey &&
          document.activeElement === last
        ) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus();
    };
  }, [options, onCancel]);

  if (!options) {
    return null;
  }

  const isDanger = options.variant === 'danger';

  return (
    <div
      className="confirm-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onCancel();
        }
      }}
    >
      <section
        className="confirm-modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        aria-describedby="confirm-modal-description"
      >
        <div className="confirm-modal-header">
          <div
            className={`confirm-modal-icon ${isDanger ? 'danger' : 'primary'
              }`}
          >
            {isDanger ? (
              <AlertTriangle size={22} />
            ) : (
              <Info size={22} />
            )}
          </div>

          <button
            type="button"
            className="confirm-modal-close"
            onClick={onCancel}
            aria-label="Close confirmation"
          >
            <X size={20} />
          </button>
        </div>

        <div className="confirm-modal-content">
          <h2 id="confirm-modal-title">
            {options.title}
          </h2>

          <p id="confirm-modal-description">
            {options.message}
          </p>
        </div>

        <div className="confirm-modal-actions">
          <button
            ref={cancelButtonRef}
            type="button"
            className="confirm-modal-button secondary"
            onClick={onCancel}
          >
            {options.cancelLabel ?? 'Cancel'}
          </button>

          <button
            ref={confirmButtonRef}
            type="button"
            className={`confirm-modal-button ${isDanger ? 'danger' : 'primary'
              }`}
            onClick={onConfirm}
          >
            {options.confirmLabel ?? 'Continue'}
          </button>
        </div>
      </section>
    </div>
  );
}
