import { trpc } from '@/lib/trpc';
import { cn } from '@/lib/utils';
import { useManageChaptersContext } from '../ManageChaptersContext';

interface ExtraSourcesPickerProps {
  excludeSourceIds: number[];
  minChapterNum?: number;
  selectedSourceIds: number[];
  onChange: (ids: number[]) => void;
}

/**
 * Lets admins opt in to pre-ignoring the same bad chapter numbers on other
 * linked sources (e.g. ignoring Ch. 233–240 on both `mgread` and
 * `realityquestmanhwa.online` at once before the next sync runs).
 */
export function ExtraSourcesPicker({
  excludeSourceIds,
  minChapterNum,
  selectedSourceIds,
  onChange,
}: ExtraSourcesPickerProps) {
  const { manhwaId } = useManageChaptersContext();
  const { data: manhwa } = trpc.manhwa.getById.useQuery(manhwaId);
  const excluded = new Set(excludeSourceIds);

  const candidates = (manhwa?.sources ?? []).filter(
    (s: any) => typeof s.id === 'number' && !excluded.has(s.id),
  );

  if (candidates.length === 0) return null;

  const toggle = (id: number) => {
    if (selectedSourceIds.includes(id)) {
      onChange(selectedSourceIds.filter((x) => x !== id));
    } else {
      onChange([...selectedSourceIds, id]);
    }
  };

  return (
    <div className="space-y-1 pt-0.5">
      <p className="text-[10px] text-zinc-400">
        Also pre-ignore on other sources (keeps Vortex/Asura unchecked &amp; untouched):
      </p>
      <div className="flex flex-wrap gap-1.5">
        {candidates.map((src: any) => {
          const checked = selectedSourceIds.includes(src.id);
          const hasHigherCh =
            typeof minChapterNum === 'number' &&
            typeof src.latestChapterNum === 'number' &&
            src.latestChapterNum >= minChapterNum;
          let label = src.adapterKey || 'source';
          try {
            if (src.url?.startsWith('http')) label = new URL(src.url).hostname.replace(/^www\./, '');
            else if (src.url) label = src.url;
          } catch {
            // keep fallback label
          }
          return (
            <label
              key={src.id}
              className={cn(
                'inline-flex items-center gap-1.5 px-2 py-1 rounded border text-[10px] cursor-pointer select-none transition-colors',
                checked
                  ? 'bg-cyan-500/20 border-cyan-500/45 text-cyan-200'
                  : hasHigherCh
                    ? 'bg-amber-500/10 border-amber-500/35 text-amber-200 hover:border-amber-500/55'
                    : 'bg-black/30 border-white/10 text-zinc-400 hover:text-zinc-200',
              )}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggle(src.id)}
                className="rounded border-zinc-700 bg-zinc-800 text-cyan-500"
              />
              <span className="truncate max-w-[160px]">{label}</span>
              {src.latestChapterNum != null && (
                <span className="font-mono opacity-80">Ch.{src.latestChapterNum}</span>
              )}
            </label>
          );
        })}
      </div>
    </div>
  );
}
