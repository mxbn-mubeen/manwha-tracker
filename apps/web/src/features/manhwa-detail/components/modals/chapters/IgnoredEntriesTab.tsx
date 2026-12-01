import { useState, useMemo, useRef } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { trpc } from '@/lib/trpc';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { formatSourceLabel } from './types';
import { IgnoredCompactCard, type IgnoredEntryItem } from './IgnoredCompactCard';

export function IgnoredEntriesTab({ manhwaId }: { manhwaId: number }) {
  const utils = trpc.useUtils();
  const { data: entries = [], isLoading } = trpc.manhwa.getIgnoredEntries.useQuery(manhwaId);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const lastClickedIdx = useRef<number | null>(null);

  const sourceCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of entries) {
      const label = formatSourceLabel(e.adapterKey, e.sourceId);
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return Array.from(counts.entries());
  }, [entries]);

  const visibleEntries = useMemo(() => {
    if (sourceFilter === 'all') return entries;
    return entries.filter((e) => formatSourceLabel(e.adapterKey, e.sourceId) === sourceFilter);
  }, [entries, sourceFilter]);

  const invalidateAll = () => {
    utils.manhwa.getIgnoredEntries.invalidate(manhwaId);
    utils.manhwa.getChapters.invalidate(manhwaId);
    utils.manhwa.getCorrectionHistory.invalidate(manhwaId);
    utils.manhwa.getById.invalidate(manhwaId);
  };

  const reviewMut = trpc.manhwa.reviewIgnoredEntry.useMutation({
    onSuccess: (res) => {
      if (res.action === 'restore') {
        toast.success(
          res.inserted
            ? `Restored Ch. ${res.chapterNum} cleanly`
            : 'Rejection lifted (another source already covers this chapter)',
        );
      } else if (res.action === 'keep_ignored') {
        toast.success('Updated snapshot — keeping entry ignored');
      } else {
        toast.success('Rejection removed');
      }
      invalidateAll();
    },
    onError: (err) => toast.error(err.message),
  });

  const bulkReviewMut = trpc.manhwa.reviewIgnoredEntriesBulk.useMutation({
    onSuccess: (res) => {
      toast.success(
        res.action === 'restore'
          ? `Restored ${res.count} entries (${res.insertedCount} inserted)`
          : `Removed rejection for ${res.count} entries`,
      );
      setSelectedIds(new Set());
      invalidateAll();
    },
    onError: (err) => toast.error(err.message),
  });

  const recheckMut = trpc.manhwa.recheckIgnoredEntry.useMutation({
    onSuccess: (res) => {
      toast.success(
        res.changed
          ? 'Change detected! Flagged for review below.'
          : `Unchanged (${res.pageCount} images checked)`,
      );
      invalidateAll();
    },
    onError: (err) => toast.error(err.message),
  });

  const handleCardClick = (index: number, id: number, shiftKey: boolean) => {
    const next = new Set(selectedIds);
    if (shiftKey && lastClickedIdx.current !== null) {
      const start = Math.min(lastClickedIdx.current, index);
      const end = Math.max(lastClickedIdx.current, index);
      for (let i = start; i <= end; i++) {
        const item = visibleEntries[i];
        if (item) next.add(item.id);
      }
    } else {
      if (next.has(id)) next.delete(id);
      else next.add(id);
      lastClickedIdx.current = index;
    }
    setSelectedIds(next);
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = visibleEntries.map((e) => e.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
    const next = new Set(selectedIds);
    if (allSelected) visibleIds.forEach((id) => next.delete(id));
    else visibleIds.forEach((id) => next.add(id));
    setSelectedIds(next);
  };

  if (isLoading) return <div className="p-4 text-xs text-zinc-500 text-center">Loading...</div>;
  if (entries.length === 0) {
    return (
      <div className="p-4 text-xs text-zinc-500 text-center">
        No ignored source entries for this manhwa.
      </div>
    );
  }

  const allSelected =
    visibleEntries.length > 0 && visibleEntries.every((e) => selectedIds.has(e.id));
  const busy = reviewMut.isPending || bulkReviewMut.isPending || recheckMut.isPending;

  return (
    <>
      <div className="sticky top-0 z-10 bg-zinc-900/95 backdrop-blur-sm border-b border-border/30 p-2.5 space-y-2">
        {sourceCounts.length > 1 && (
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setSourceFilter('all')}
              className={cn(
                'px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors',
                sourceFilter === 'all'
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  : 'bg-black/30 text-zinc-400 border-white/10 hover:text-zinc-200',
              )}
            >
              All ({entries.length})
            </button>
            {sourceCounts.map(([src, count]) => (
              <button
                key={src}
                type="button"
                onClick={() => setSourceFilter(src)}
                className={cn(
                  'px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors',
                  sourceFilter === src
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                    : 'bg-black/30 text-zinc-400 border-white/10 hover:text-zinc-200',
                )}
              >
                {src} ({count})
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={toggleSelectAllVisible}
              className="rounded border-zinc-700 bg-zinc-800 text-cyan-500"
            />
            <span>Select All ({visibleEntries.length})</span>
            <span className="text-[10px] text-zinc-500 hidden sm:inline">· Shift+click range</span>
          </label>

          {selectedIds.size > 0 && (
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  bulkReviewMut.mutate({ ids: Array.from(selectedIds), action: 'restore' })
                }
                className="h-6 px-2 text-[11px] border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/15"
              >
                <RotateCcw className="w-3 h-3 mr-1" />
                Restore ({selectedIds.size})
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() =>
                  bulkReviewMut.mutate({
                    ids: Array.from(selectedIds),
                    action: 'remove_rejection',
                  })
                }
                className="h-6 px-2 text-[11px] text-red-400 hover:text-red-300 hover:bg-red-500/10"
              >
                <Trash2 className="w-3 h-3 mr-1" />
                Clear ({selectedIds.size})
              </Button>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-2.5">
        {visibleEntries.map((entry, idx) => (
          <IgnoredCompactCard
            key={entry.id}
            entry={entry as IgnoredEntryItem}
            selected={selectedIds.has(entry.id)}
            busy={busy}
            onCardClick={(shiftKey) => handleCardClick(idx, entry.id, shiftKey)}
            onRecheck={() => recheckMut.mutate(entry.id)}
            onReview={(action) => reviewMut.mutate({ id: entry.id, action })}
          />
        ))}
      </div>
    </>
  );
}
