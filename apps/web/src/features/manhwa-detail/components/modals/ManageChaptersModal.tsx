import { X, ListChecks } from 'lucide-react';
import { ModalShell } from '@/components/ui/ModalShell';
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
  return (
    <ModalShell
      onClose={onClose}
      ariaLabelledBy="chapters-modal-title"
      cardClassName="max-w-2xl bg-[#111214] border border-border/30 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh] animate-modal-content"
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
    </ModalShell>
  );
}
