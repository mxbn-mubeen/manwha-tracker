export interface ChapterItem {
  id: number;
  manhwaId: number;
  sourceId: number | null;
  sourceUrl?: string | null;
  adapterKey?: string | null;
  chapterNum: number;
  title: string | null;
  url: string | null;
  normalizedUrl?: string | null;
  status: string;
  duplicateOfChapterId?: number | null;
  correctionNote?: string | null;
  publishedAt: Date | string | null;
  discoveredAt: Date | string;
}

export type ChapterActionState =
  | { mode: 'renumber'; chapter: ChapterItem }
  | { mode: 'duplicate'; chapter: ChapterItem }
  | { mode: 'ignore'; chapter: ChapterItem }
  | null;

export function formatSourceLabel(adapterKey?: string | null, sourceId?: number | null): string {
  if (adapterKey) return adapterKey;
  return sourceId ? `Source #${sourceId}` : 'Manual';
}

export function formatShortDate(date: Date | string | null | undefined): string {
  if (!date) return 'Never';
  const d = new Date(date);
  if (isNaN(d.getTime())) return 'Unknown';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
