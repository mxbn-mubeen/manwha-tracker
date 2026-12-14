import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { trpc } from '@/lib/trpc';
import { cn } from '@/lib/utils';
import type { ChapterActionState, ChapterItem } from './chapters/types';
import { ChapterActionPanel } from './chapters/controls/ChapterActionPanel';
import { ChapterListTab } from './chapters/tabs/ChapterListTab';
import { IgnoredEntriesTab } from './chapters/tabs/IgnoredEntriesTab';
import { CorrectionHistoryTab } from './chapters/tabs/CorrectionHistoryTab';
import { ManageChaptersProvider } from './chapters/ManageChaptersContext';

interface ManageChaptersSectionProps {
  manhwaId: number;
  expanded: boolean;
  onToggle: () => void;
  standalone?: boolean;
}

type ActiveTab = 'chapters' | 'ignored' | 'history';

export function ManageChaptersSection({
  manhwaId,
  expanded,
  onToggle,
  standalone = false,
}: ManageChaptersSectionProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('chapters');
  const [actionState, setActionState] = useState<ChapterActionState>(null);

  const {
    data: chaptersList = [],
    isLoading,
    isError,
    refetch,
  } = trpc.manhwa.getChapters.useQuery(manhwaId, { enabled: expanded });

  const { data: ignoredEntries = [] } = trpc.manhwa.getIgnoredEntries.useQuery(manhwaId, {
    enabled: expanded,
  });

  const pendingReviews = ignoredEntries.filter((e) => e.status === 'changed_pending_review').length;

  return (
    <div className={standalone ? '' : 'mt-4'}>
      {!standalone && (
        <button
          type="button"
          onClick={onToggle}
          className="flex items-center justify-between w-full text-sm font-medium text-zinc-400 hover:text-white py-2"
        >
          <span className="flex items-center gap-2">
            <span>Manage Chapters</span>
            {pendingReviews > 0 && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                {pendingReviews} to review
              </span>
            )}
          </span>
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      )}

      {expanded && (
        <ManageChaptersProvider manhwaId={manhwaId}>
          <div className="mt-1 rounded-lg border border-border/50 bg-[#0e0f11] flex flex-col overflow-hidden">
            <div className="flex border-b border-border/30 bg-zinc-950/60 text-xs">
              {(
                [
                  ['chapters', `Chapters (${chaptersList.length})`],
                  ['ignored', `Ignored (${ignoredEntries.length})`],
                  ['history', 'History'],
                ] as const
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={cn(
                    'px-3 py-2 font-medium transition-colors border-b-2',
                    activeTab === tab
                      ? 'border-amber-500 text-amber-300 bg-amber-500/5'
                      : 'border-transparent text-zinc-400 hover:text-zinc-200',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            {actionState && activeTab === 'chapters' && (
              <ChapterActionPanel
                action={actionState}
                onClose={() => setActionState(null)}
              />
            )}

            <div className={cn('overflow-y-auto custom-scrollbar', standalone ? 'max-h-[58vh]' : 'max-h-72')}>
              {activeTab === 'chapters' && isLoading && (
                <div className="p-3 text-xs text-zinc-500 text-center">Loading chapters…</div>
              )}
              {activeTab === 'chapters' && isError && (
                <div className="p-3 text-xs text-red-400 text-center">
                  Failed to load chapters.
                  <button type="button" onClick={() => refetch()} className="ml-2 underline">
                    Retry
                  </button>
                </div>
              )}
              {activeTab === 'chapters' && !isLoading && !isError && (
                <ChapterListTab
                  chapters={chaptersList as ChapterItem[]}
                  onAction={(mode, chapter) => setActionState({ mode, chapter })}
                />
              )}
              {activeTab === 'ignored' && <IgnoredEntriesTab />}
              {activeTab === 'history' && <CorrectionHistoryTab />}
            </div>
          </div>
        </ManageChaptersProvider>
      )}
    </div>
  );
}
