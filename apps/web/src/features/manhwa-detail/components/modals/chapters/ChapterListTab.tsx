import { useState, useMemo, useRef } from 'react';
import { trpc } from '@/lib/trpc';
import { toast } from 'sonner';
import { formatSourceLabel, type ChapterItem } from './types';
import { ChapterCompactCard } from './ChapterCompactCard';
import { ChapterListToolbar } from './ChapterListToolbar';

interface ChapterListTabProps {
  manhwaId: number;
  chapters: ChapterItem[];
  onAction: (mode: 'renumber' | 'duplicate' | 'ignore', chapter: ChapterItem) => void;
}

export function ChapterListTab({ manhwaId, chapters, onAction }: ChapterListTabProps) {
  const utils = trpc.useUtils();
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const lastClickedIdx = useRef<number | null>(null);

  const sourceCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of chapters) {
      const label = formatSourceLabel(c.adapterKey, c.sourceId);
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return Array.from(counts.entries());
  }, [chapters]);

  const visibleChapters = useMemo(() => {
    if (sourceFilter === 'all') return chapters;
    return chapters.filter((c) => formatSourceLabel(c.adapterKey, c.sourceId) === sourceFilter);
  }, [chapters, sourceFilter]);

  const invalidateAll = () => {
    utils.manhwa.getChapters.invalidate(manhwaId);
    utils.manhwa.getIgnoredEntries.invalidate(manhwaId);
    utils.manhwa.getCorrectionHistory.invalidate(manhwaId);
    utils.manhwa.getById.invalidate(manhwaId);
    utils.manhwa.getAll.invalidate();
  };

  const deleteMut = trpc.manhwa.deleteChapter.useMutation({
    onSuccess: () => { toast.success('Chapter removed'); invalidateAll(); },
    onError: (err) => toast.error(err.message || 'Failed to remove chapter'),
  });

  const bulkDeleteMut = trpc.manhwa.deleteChaptersBulk.useMutation({
    onSuccess: () => {
      toast.success('Selected chapters removed');
      setSelectedIds(new Set());
      invalidateAll();
    },
    onError: (err) => toast.error(err.message || 'Failed to remove chapters'),
  });

  const bulkIgnoreMut = trpc.manhwa.ignoreChaptersBulk.useMutation({
    onSuccess: (res) => {
      toast.success(`Ignored ${res.count} chapter source entries`);
      setSelectedIds(new Set());
      invalidateAll();
    },
    onError: (err) => toast.error(err.message || 'Failed to ignore chapters'),
  });

  const resolveDupMut = trpc.manhwa.resolveDuplicateFlag.useMutation({
    onSuccess: () => { toast.success('Duplicate flag resolved'); invalidateAll(); },
    onError: (err) => toast.error(err.message),
  });

  const handleCardClick = (index: number, id: number, shiftKey: boolean) => {
    const next = new Set(selectedIds);
    if (shiftKey && lastClickedIdx.current !== null) {
      const start = Math.min(lastClickedIdx.current, index);
      const end = Math.max(lastClickedIdx.current, index);
      for (let i = start; i <= end; i++) {
        const ch = visibleChapters[i];
        if (ch) next.add(ch.id);
      }
    } else {
      if (next.has(id)) next.delete(id);
      else next.add(id);
      lastClickedIdx.current = index;
    }
    setSelectedIds(next);
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = visibleChapters.map((c) => c.id);
    const allVisibleSelected =
      visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
    const next = new Set(selectedIds);
    if (allVisibleSelected) visibleIds.forEach((id) => next.delete(id));
    else visibleIds.forEach((id) => next.add(id));
    setSelectedIds(next);
  };

  if (chapters.length === 0) {
    return <div className="p-4 text-xs text-zinc-500 text-center">No chapters found.</div>;
  }

  const allVisibleSelected =
    visibleChapters.length > 0 && visibleChapters.every((c) => selectedIds.has(c.id));
  const busy =
    deleteMut.isPending || bulkDeleteMut.isPending || bulkIgnoreMut.isPending || resolveDupMut.isPending;

  const selectedChapterRows = useMemo(
    () => chapters.filter((c) => selectedIds.has(c.id)),
    [chapters, selectedIds],
  );
  const selectedChapterSourceIds = useMemo(
    () =>
      Array.from(
        new Set(
          selectedChapterRows
            .map((c) => c.sourceId)
            .filter((id): id is number => typeof id === 'number'),
        ),
      ),
    [selectedChapterRows],
  );
  const minSelectedChapter =
    selectedChapterRows.length > 0
      ? Math.min(...selectedChapterRows.map((c) => c.chapterNum))
      : undefined;

  return (
    <>
      <ChapterListToolbar
        manhwaId={manhwaId}
        selectedSourceIds={selectedChapterSourceIds}
        minSelectedChapter={minSelectedChapter}
        totalCount={chapters.length}
        visibleCount={visibleChapters.length}
        selectedCount={selectedIds.size}
        allVisibleSelected={allVisibleSelected}
        sourceFilter={sourceFilter}
        sourceCounts={sourceCounts}
        busy={busy}
        onSourceFilterChange={setSourceFilter}
        onToggleSelectAll={toggleSelectAllVisible}
        onBulkIgnore={(reason, extraSourceIds) =>
          bulkIgnoreMut.mutate({
            chapterIds: Array.from(selectedIds),
            reason,
            extraSourceIds: extraSourceIds.length > 0 ? extraSourceIds : undefined,
          })
        }
        onBulkDelete={() => {
          if (confirm(`Delete ${selectedIds.size} selected chapters?`)) {
            bulkDeleteMut.mutate(Array.from(selectedIds));
          }
        }}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-2.5">
        {visibleChapters.map((ch, idx) => (
          <ChapterCompactCard
            key={ch.id}
            chapter={ch}
            selected={selectedIds.has(ch.id)}
            disabled={busy}
            onCardClick={(shiftKey) => handleCardClick(idx, ch.id, shiftKey)}
            onAction={(mode) => onAction(mode, ch)}
            onDelete={() => {
              if (confirm(`Remove Ch. ${ch.chapterNum}?`)) deleteMut.mutate(ch.id);
            }}
            onResolveDuplicate={(resolution) =>
              resolveDupMut.mutate({ chapterId: ch.id, resolution })
            }
          />
        ))}
      </div>
    </>
  );
}
