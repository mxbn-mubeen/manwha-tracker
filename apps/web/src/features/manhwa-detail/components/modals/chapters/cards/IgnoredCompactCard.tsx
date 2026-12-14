import { RefreshCw, RotateCcw, ShieldBan, Trash2, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { getAdapterBadgeClass } from '@/features/sources/utils/adapterColors';
import { formatShortDate, formatSourceLabel } from '../types';

export interface IgnoredEntryItem {
  id: number;
  sourceId: number | null;
  adapterKey: string | null;
  reportedChapterNum: number;
  rawUrl: string | null;
  normalizedUrl: string;
  reason: string;
  status: string;
  lastCheckedAt: Date | string | null;
  latestDetectedChapterNum: number | null;
  latestDetectedTitle: string | null;
}

interface IgnoredCompactCardProps {
  entry: IgnoredEntryItem;
  selected: boolean;
  busy: boolean;
  onCardClick: (shiftKey: boolean) => void;
  onRecheck: () => void;
  onReview: (action: 'restore' | 'keep_ignored' | 'remove_rejection') => void;
}

const STATUS_BADGE: Record<string, string> = {
  ignored: 'bg-zinc-800 text-zinc-300 border-zinc-700',
  changed_pending_review: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  restored: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
};

const STATUS_LABEL: Record<string, string> = {
  ignored: 'Ignored',
  changed_pending_review: 'Changed',
  restored: 'Restored',
};

export function IgnoredCompactCard({
  entry,
  selected,
  busy,
  onCardClick,
  onRecheck,
  onReview,
}: IgnoredCompactCardProps) {
  const isChanged = entry.status === 'changed_pending_review';
  const sourceLabel = formatSourceLabel(entry.adapterKey, entry.sourceId);
  const badgeClass = entry.adapterKey
    ? getAdapterBadgeClass(entry.adapterKey)
    : 'bg-white/5 border-white/10 text-zinc-300';

  return (
    <div
      onClick={(e) => onCardClick(e.shiftKey)}
      className={cn(
        'rounded-lg border p-2.5 flex flex-col gap-1.5 cursor-pointer select-none transition-all',
        selected
          ? 'bg-cyan-500/10 border-cyan-500/45 shadow-sm'
          : isChanged
            ? 'bg-emerald-500/5 border-emerald-500/35 hover:border-emerald-500/55'
            : 'bg-zinc-900/40 border-border/30 hover:bg-zinc-800/50 hover:border-white/15',
      )}
    >
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <input
            type="checkbox"
            checked={selected}
            onChange={() => {}}
            onClick={(e) => {
              e.stopPropagation();
              onCardClick(e.shiftKey);
            }}
            className="rounded border-zinc-700 bg-zinc-800 text-cyan-500 cursor-pointer shrink-0"
          />
          <span className="text-xs font-bold text-white shrink-0">
            Ch. {entry.reportedChapterNum}
          </span>
          <span className={cn('text-[10px] px-1.5 py-0.5 rounded border font-mono truncate', badgeClass)}>
            {sourceLabel}
          </span>
        </div>

        <span
          className={cn(
            'text-[10px] px-1.5 py-0.5 rounded border font-medium shrink-0',
            STATUS_BADGE[entry.status] ?? STATUS_BADGE.ignored,
          )}
        >
          {STATUS_LABEL[entry.status] ?? entry.status}
        </span>
      </div>

      {isChanged && (
        <div className="px-2 py-1 rounded bg-emerald-500/10 border border-emerald-500/25 text-[10px] text-emerald-200 flex items-center gap-1.5">
          <AlertTriangle className="w-3 h-3 shrink-0 text-emerald-400" />
          <span className="truncate">
            Updated: Ch.{entry.latestDetectedChapterNum ?? entry.reportedChapterNum}
            {entry.latestDetectedTitle ? ` — ${entry.latestDetectedTitle}` : ''}
          </span>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 pl-5 text-[10px] text-zinc-500">
        <span className="truncate" title={entry.normalizedUrl}>
          {entry.reason} · {formatShortDate(entry.lastCheckedAt)}
        </span>

        <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
          {entry.rawUrl?.startsWith('http') && entry.status !== 'restored' && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              title="Recheck now"
              disabled={busy}
              onClick={onRecheck}
              className="h-6 w-6 p-0 text-zinc-400 hover:text-white"
            >
              <RefreshCw className="w-3 h-3" />
            </Button>
          )}
          {entry.status !== 'restored' && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              title="Restore Entry"
              disabled={busy}
              onClick={() => onReview('restore')}
              className="h-6 w-6 p-0 text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10"
            >
              <RotateCcw className="w-3 h-3" />
            </Button>
          )}
          {isChanged && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              title="Keep Ignored"
              disabled={busy}
              onClick={() => onReview('keep_ignored')}
              className="h-6 w-6 p-0 text-amber-400 hover:text-amber-300 hover:bg-amber-500/10"
            >
              <ShieldBan className="w-3 h-3" />
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            title="Remove Rejection"
            disabled={busy}
            onClick={() => onReview('remove_rejection')}
            className="h-6 w-6 p-0 text-zinc-400 hover:text-red-300 hover:bg-red-500/10"
          >
            <Trash2 className="w-3 h-3" />
          </Button>
        </div>
      </div>
    </div>
  );
}
