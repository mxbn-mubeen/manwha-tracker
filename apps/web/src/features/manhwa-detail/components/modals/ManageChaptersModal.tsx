import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, ListChecks } from 'lucide-react';
import { ManageChaptersSection } from './ManageChaptersSection';

interface ManageChaptersModalProps {
  manhwaId: number;
  manhwaTitle: string;
  onClose: () => void;
}

export function ManageChaptersModal({
  manhwaId,
  manhwaTitle,
  onClose,
}: ManageChaptersModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="chapters-modal-title"
    >
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-md animate-modal-backdrop"
        onClick={onClose}
      />

      <div
        className="relative w-full max-w-2xl bg-[#111214] border border-border/30 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh] animate-modal-content z-10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-border/20 flex items-center justify-between bg-[#161719]/80 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <ListChecks className="h-4 w-4 text-amber-400 shrink-0" />
            <h2 id="chapters-modal-title" className="text-base font-bold text-white truncate">
              Chapters &amp; Corrections — {manhwaTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-zinc-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex-1 custom-scrollbar">
          <ManageChaptersSection
            manhwaId={manhwaId}
            expanded={true}
            onToggle={() => {}}
            standalone
          />
        </div>
      </div>
    </div>,
    document.body,
  );
}
