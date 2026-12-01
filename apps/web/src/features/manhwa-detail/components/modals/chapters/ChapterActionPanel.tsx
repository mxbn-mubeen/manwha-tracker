import { useState } from 'react';
import { X, AlertTriangle } from 'lucide-react';
import { trpc } from '@/lib/trpc';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { IGNORE_REASONS, type DuplicateConflictStrategy } from '@manhwa-tracker/shared';
import type { ChapterActionState } from './types';
import { ExtraSourcesPicker } from './ExtraSourcesPicker';

interface ChapterActionPanelProps {
  manhwaId: number;
  action: NonNullable<ChapterActionState>;
  onClose: () => void;
}

export function ChapterActionPanel({ manhwaId, action, onClose }: ChapterActionPanelProps) {
  const utils = trpc.useUtils();
  const { chapter, mode } = action;

  const [newNum, setNewNum] = useState(String(chapter.chapterNum));
  const [strategy, setStrategy] = useState<DuplicateConflictStrategy>('fail');
  const [hasConflict, setHasConflict] = useState(false);
  const [targetDupNum, setTargetDupNum] = useState(String(Math.max(0, chapter.chapterNum - 1)));
  const [alsoIgnore, setAlsoIgnore] = useState(true);
  const [reason, setReason] = useState(mode === 'ignore' ? IGNORE_REASONS[0].value : '');
  const [extraSourceIds, setExtraSourceIds] = useState<number[]>([]);

  const invalidateAll = () => {
    utils.manhwa.getChapters.invalidate(manhwaId);
    utils.manhwa.getIgnoredEntries.invalidate(manhwaId);
    utils.manhwa.getCorrectionHistory.invalidate(manhwaId);
    utils.manhwa.getById.invalidate(manhwaId);
    utils.manhwa.getAll.invalidate();
  };

  const renumberMut = trpc.manhwa.correctChapterNumber.useMutation({
    onSuccess: () => {
      toast.success(`Chapter number updated`);
      invalidateAll();
      onClose();
    },
    onError: (err) => {
      if (err.message.includes('CONFLICT:')) setHasConflict(true);
      toast.error(err.message);
    },
  });

  const duplicateMut = trpc.manhwa.markChapterDuplicate.useMutation({
    onSuccess: () => {
      toast.success(alsoIgnore ? 'Duplicate removed & source entry ignored' : 'Marked as duplicate');
      invalidateAll();
      onClose();
    },
    onError: (err) => toast.error(err.message),
  });

  const ignoreMut = trpc.manhwa.ignoreChapterSourceEntry.useMutation({
    onSuccess: () => {
      toast.success(`Ignored Ch. ${chapter.chapterNum} from this source`);
      invalidateAll();
      onClose();
    },
    onError: (err) => toast.error(err.message),
  });

  const pending = renumberMut.isPending || duplicateMut.isPending || ignoreMut.isPending;

  const handleSubmit = () => {
    if (mode === 'renumber') {
      const parsed = Number(newNum);
      if (!Number.isFinite(parsed) || parsed < 0) {
        toast.error('Enter a valid chapter number');
        return;
      }
      renumberMut.mutate({
        chapterId: chapter.id,
        newChapterNum: parsed,
        conflictStrategy: strategy,
        reason: reason.trim() || undefined,
      });
    } else if (mode === 'duplicate') {
      const parsed = Number(targetDupNum);
      if (!Number.isFinite(parsed) || parsed < 0) {
        toast.error('Enter a valid original chapter number');
        return;
      }
      duplicateMut.mutate({
        chapterId: chapter.id,
        targetChapterNum: parsed,
        alsoIgnoreSource: alsoIgnore,
        reason: reason.trim() || undefined,
      });
    } else {
      ignoreMut.mutate({
        chapterId: chapter.id,
        reason: reason.trim() || 'wrong_content',
        extraSourceIds: extraSourceIds.length > 0 ? extraSourceIds : undefined,
      });
    }
  };

  return (
    <div className="p-3 bg-zinc-900/90 border-b border-amber-500/30 space-y-2.5 text-xs">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-amber-300">
          {mode === 'renumber' && `Correct Ch. ${chapter.chapterNum} Number`}
          {mode === 'duplicate' && `Mark Ch. ${chapter.chapterNum} as Duplicate`}
          {mode === 'ignore' && `Ignore Ch. ${chapter.chapterNum} Source Entry`}
        </span>
        <button type="button" onClick={onClose} className="text-zinc-400 hover:text-white p-0.5">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {mode === 'renumber' && (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <label className="text-zinc-400 shrink-0">New number:</label>
            <input
              type="number"
              step="0.1"
              value={newNum}
              onChange={(e) => {
                setNewNum(e.target.value);
                setHasConflict(false);
              }}
              className="w-28 bg-black/50 border border-white/15 rounded-md px-2 py-1 text-white"
            />
          </div>
          {hasConflict && (
            <div className="p-2 rounded bg-amber-500/10 border border-amber-500/30 space-y-1.5">
              <div className="flex items-center gap-1.5 text-amber-300 font-medium">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Chapter {newNum} already exists. Choose how to resolve:</span>
              </div>
              <select
                value={strategy}
                onChange={(e) => setStrategy(e.target.value as DuplicateConflictStrategy)}
                className="w-full bg-black/60 border border-white/15 rounded px-2 py-1 text-white"
              >
                <option value="fail">Cancel (keep existing separate)</option>
                <option value="mark_existing_duplicate">
                  Keep existing Ch. {newNum} & ignore this source entry as duplicate
                </option>
                <option value="replace_existing">
                  Replace existing Ch. {newNum} with this chapter
                </option>
              </select>
            </div>
          )}
        </div>
      )}

      {mode === 'duplicate' && (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <label className="text-zinc-400 shrink-0">Duplicate of Ch.:</label>
            <input
              type="number"
              step="0.1"
              value={targetDupNum}
              onChange={(e) => setTargetDupNum(e.target.value)}
              className="w-28 bg-black/50 border border-white/15 rounded-md px-2 py-1 text-white"
            />
          </div>
          <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={alsoIgnore}
              onChange={(e) => setAlsoIgnore(e.target.checked)}
              className="rounded border-zinc-700 bg-zinc-800"
            />
            Remove row & ignore source entry on future syncs (lets other sources fill this slot)
          </label>
        </div>
      )}

      {mode === 'ignore' && (
        <div className="space-y-2">
          <p className="text-zinc-400 text-[11px]">
            Removes this chapter and skips this rejected version on future syncs for this source.
          </p>
          <select
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full bg-black/50 border border-white/15 rounded-md px-2 py-1.5 text-white"
          >
            {IGNORE_REASONS.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
          <ExtraSourcesPicker
            manhwaId={manhwaId}
            excludeSourceIds={chapter.sourceId ? [chapter.sourceId] : []}
            minChapterNum={chapter.chapterNum}
            selectedSourceIds={extraSourceIds}
            onChange={setExtraSourceIds}
          />
        </div>
      )}

      <input
        type="text"
        value={mode === 'ignore' && IGNORE_REASONS.some((r) => r.value === reason) ? '' : reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder={mode === 'ignore' ? 'Or enter custom reason...' : 'Optional correction note...'}
        className="w-full bg-black/50 border border-white/15 rounded-md px-2.5 py-1 text-white placeholder:text-zinc-600"
      />

      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="ghost" size="sm" onClick={onClose} className="h-7 px-2.5 text-xs">
          Cancel
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={pending}
          onClick={handleSubmit}
          className="h-7 px-3 text-xs bg-amber-500 hover:bg-amber-400 text-black font-semibold"
        >
          {pending ? 'Saving...' : 'Confirm'}
        </Button>
      </div>
    </div>
  );
}
