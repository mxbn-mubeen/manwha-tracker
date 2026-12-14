import { Trash2, Pencil, CopyCheck, EyeOff, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { getAdapterBadgeClass } from '@/features/sources/utils/adapterColors';
import { formatShortDate, formatSourceLabel, type ChapterItem } from '../types';

interface ChapterCompactCardProps {
  chapter: ChapterItem;
  selected: boolean;
  onCardClick: (shiftKey: boolean) => void;
  onAction: (mode: 'renumber' | 'duplicate' | 'ignore') => void;
  onDelete: () => void;
  onResolveDuplicate: (resolution: 'accept' | 'remove_and_ignore') => void;
  disabled?: boolean;
}

export function ChapterCompactCard({
  chapter: ch,
  selected,
  onCardClick,
  onAction,
  onDelete,
  onResolveDuplicate,
  disabled,
}: ChapterCompactCardProps) {
  const isFlagged = ch.status === 'duplicate_flagged';
  const sourceLabel = formatSourceLabel(ch.adapterKey, ch.sourceId);
  const badgeClass = ch.adapterKey
    ? getAdapterBadgeClass(ch.adapterKey)
    : 'bg-white/5 border-white/10 text-zinc-300';

  return (
    <div
      onClick={(e) => onCardClick(e.shiftKey)}
      className={cn(
        'rounded-lg border p-2.5 flex flex-col gap-1.5 cursor-pointer select-none transition-all',
        selected
          ? 'bg-amber-500/10 border-amber-500/45 shadow-sm'
          : isFlagged
            ? 'bg-amber-500/5 border-amber-500/30 hover:border-amber-500/50'
            : 'bg-zinc-900/40 border-border/30 hover:bg-zinc-800/50 hover:border-white/15',
      )}
    >
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <input
            type="checkbox"
            checked={selected}
            onChange={() => {}}
            onClick={(e) => {
              e.stopPropagation();
              onCardClick(e.shiftKey);
            }}
            className="rounded border-zinc-700 bg-zinc-800 text-amber-500 cursor-pointer shrink-0"
          />
          <span className="text-xs font-bold text-white shrink-0">Ch. {ch.chapterNum}</span>
          <span className={cn('text-[10px] px-1.5 py-0.5 rounded border font-mono truncate', badgeClass)}>
            {sourceLabel}
          </span>
        </div>

        <div
          className="flex items-center gap-0.5 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            type="button"
            variant="ghost"
            size="sm"
            title="Correct chapter number"
            className="h-6 w-6 p-0 text-zinc-400 hover:text-white"
            onClick={() => onAction('renumber')}
          >
            <Pencil className="w-3 h-3" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            title="Mark as duplicate"
            className="h-6 w-6 p-0 text-zinc-400 hover:text-amber-300"
            onClick={() => onAction('duplicate')}
          >
            <CopyCheck className="w-3 h-3" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            title="Ignore source entry"
            className="h-6 w-6 p-0 text-zinc-400 hover:text-cyan-300"
            onClick={() => onAction('ignore')}
          >
            <EyeOff className="w-3 h-3" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            title="Delete chapter"
            disabled={disabled}
            className="h-6 w-6 p-0 text-red-500/80 hover:text-red-400 hover:bg-red-500/10"
            onClick={onDelete}
          >
            <Trash2 className="w-3 h-3" />
          </Button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pl-5 text-[10px] text-zinc-500">
        <span className="truncate">{formatShortDate(ch.publishedAt ?? ch.discoveredAt)}</span>
        {isFlagged && (
          <span className="inline-flex items-center gap-1 text-amber-300 font-medium shrink-0">
            <AlertTriangle className="w-2.5 h-2.5" />
            Dup?
          </span>
        )}
      </div>

      {isFlagged && (
        <div
          className="flex items-center gap-1.5 pl-5 pt-0.5"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => onResolveDuplicate('accept')}
            className="h-5 px-1.5 text-[10px] border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/10"
          >
            <CheckCircle2 className="w-2.5 h-2.5 mr-1" />
            Accept
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => onResolveDuplicate('remove_and_ignore')}
            className="h-5 px-1.5 text-[10px] border-rose-500/30 text-rose-300 hover:bg-rose-500/10"
          >
            Ignore Dup
          </Button>
        </div>
      )}
    </div>
  );
}
