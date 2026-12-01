import { useState } from 'react';
import { EyeOff, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { IGNORE_REASONS } from '@manhwa-tracker/shared';
import { ExtraSourcesPicker } from './ExtraSourcesPicker';

interface ChapterListToolbarProps {
  manhwaId: number;
  selectedSourceIds: number[];
  minSelectedChapter?: number;
  totalCount: number;
  visibleCount: number;
  selectedCount: number;
  allVisibleSelected: boolean;
  sourceFilter: string;
  sourceCounts: [string, number][];
  busy: boolean;
  onSourceFilterChange: (source: string) => void;
  onToggleSelectAll: () => void;
  onBulkIgnore: (reason: string, extraSourceIds: number[]) => void;
  onBulkDelete: () => void;
}

export function ChapterListToolbar({
  manhwaId,
  selectedSourceIds,
  minSelectedChapter,
  totalCount,
  visibleCount,
  selectedCount,
  allVisibleSelected,
  sourceFilter,
  sourceCounts,
  busy,
  onSourceFilterChange,
  onToggleSelectAll,
  onBulkIgnore,
  onBulkDelete,
}: ChapterListToolbarProps) {
  const [bulkIgnoreOpen, setBulkIgnoreOpen] = useState(false);
  const [bulkReason, setBulkReason] = useState<string>(IGNORE_REASONS[0].value);
  const [extraSourceIds, setExtraSourceIds] = useState<number[]>([]);

  return (
    <div className="sticky top-0 z-10 bg-zinc-900/95 backdrop-blur-sm border-b border-border/30 p-2.5 space-y-2">
      {sourceCounts.length > 1 && (
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => onSourceFilterChange('all')}
            className={cn(
              'px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors',
              sourceFilter === 'all'
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                : 'bg-black/30 text-zinc-400 border-white/10 hover:text-zinc-200',
            )}
          >
            All ({totalCount})
          </button>
          {sourceCounts.map(([src, count]) => (
            <button
              key={src}
              type="button"
              onClick={() => onSourceFilterChange(src)}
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
            checked={allVisibleSelected}
            onChange={onToggleSelectAll}
            className="rounded border-zinc-700 bg-zinc-800 text-amber-500"
          />
          <span>Select All ({visibleCount})</span>
          <span className="text-[10px] text-zinc-500 hidden sm:inline">· Shift+click range</span>
        </label>

        {selectedCount > 0 && (
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => setBulkIgnoreOpen((v) => !v)}
              className="h-6 px-2 text-[11px] border-cyan-500/40 text-cyan-300 hover:bg-cyan-500/15"
            >
              <EyeOff className="w-3 h-3 mr-1" />
              Ignore ({selectedCount})
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={onBulkDelete}
              className="h-6 px-2 text-[11px] text-red-400 hover:text-red-300 hover:bg-red-500/10"
            >
              <Trash2 className="w-3 h-3 mr-1" />
              Delete ({selectedCount})
            </Button>
          </div>
        )}
      </div>

      {bulkIgnoreOpen && selectedCount > 0 && (
        <div className="p-2.5 rounded-lg bg-black/50 border border-cyan-500/30 space-y-2 text-xs">
          <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
            <select
              value={bulkReason}
              onChange={(e) => setBulkReason(e.target.value)}
              className="flex-1 bg-zinc-900 border border-white/15 rounded px-2 py-1 text-white text-[11px]"
            >
              {IGNORE_REASONS.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => {
                onBulkIgnore(bulkReason, extraSourceIds);
                setBulkIgnoreOpen(false);
                setExtraSourceIds([]);
              }}
              className="h-7 px-3 text-[11px] bg-cyan-500 hover:bg-cyan-400 text-black font-semibold shrink-0"
            >
              {busy ? 'Ignoring...' : `Confirm Ignore (${selectedCount})`}
            </Button>
          </div>
          <ExtraSourcesPicker
            manhwaId={manhwaId}
            excludeSourceIds={selectedSourceIds}
            minChapterNum={minSelectedChapter}
            selectedSourceIds={extraSourceIds}
            onChange={setExtraSourceIds}
          />
        </div>
      )}
    </div>
  );
}
