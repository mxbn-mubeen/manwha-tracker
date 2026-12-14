import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';

interface ModalShellProps {
  open?: boolean;
  onClose: () => void;
  ariaLabelledBy?: string;
  overlayClassName?: string;
  backdropClassName?: string;
  cardClassName?: string;
  children: ReactNode;
}

/** Portal dialog wrapper providing Escape-to-close, body scroll lock, and backdrop click dismissal. */
export function ModalShell({
  open = true,
  onClose,
  ariaLabelledBy,
  overlayClassName,
  backdropClassName,
  cardClassName,
  children,
}: ModalShellProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className={cn(
        'fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 overflow-y-auto',
        overlayClassName,
      )}
      role="dialog"
      aria-modal="true"
      aria-labelledby={ariaLabelledBy}
    >
      <div
        className={cn(
          'fixed inset-0 bg-black/80 backdrop-blur-md animate-modal-backdrop',
          backdropClassName,
        )}
        onMouseDown={onClose}
      />
      <div
        className={cn('relative z-10 w-full', cardClassName)}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
