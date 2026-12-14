import { trpc } from '@/lib/trpc';
import { formatShortDate } from '../types';
import { useManageChaptersContext } from '../ManageChaptersContext';

const ACTION_LABEL: Record<string, string> = {
  delete: 'Deleted',
  renumber: 'Renumbered',
  mark_duplicate: 'Duplicate',
  ignore_source_entry: 'Ignored Source',
  restore_source_entry: 'Restored',
  remove_rejection: 'Rejection Cleared',
  keep_ignored: 'Kept Ignored',
  resolve_duplicate: 'Duplicate Resolved',
};

export function CorrectionHistoryTab() {
  const { manhwaId } = useManageChaptersContext();
  const { data: history = [], isLoading } = trpc.manhwa.getCorrectionHistory.useQuery(manhwaId);

  if (isLoading) return <div className="p-4 text-xs text-zinc-500 text-center">Loading...</div>;
  if (history.length === 0) {
    return (
      <div className="p-4 text-xs text-zinc-500 text-center">
        No chapter corrections recorded yet.
      </div>
    );
  }

  return (
    <div className="divide-y divide-border/20">
      {history.map((item) => (
        <div key={item.id} className="px-3 py-2 text-xs space-y-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-white">
              {ACTION_LABEL[item.action] ?? item.action}
              {item.originalChapterNum !== null && ` · Ch. ${item.originalChapterNum}`}
              {item.correctedChapterNum !== null &&
                item.originalChapterNum !== item.correctedChapterNum &&
                ` → Ch. ${item.correctedChapterNum}`}
              {item.targetDuplicateChapterNum !== null &&
                ` (dup of Ch. ${item.targetDuplicateChapterNum})`}
            </span>
            <span className="text-[10px] text-zinc-500 shrink-0">
              {formatShortDate(item.createdAt)}
            </span>
          </div>
          {item.reason && <p className="text-[11px] text-zinc-400">{item.reason}</p>}
        </div>
      ))}
    </div>
  );
}
