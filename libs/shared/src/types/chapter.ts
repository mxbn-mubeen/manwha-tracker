export type ChapterStatus = 'accepted' | 'duplicate_flagged';

export type IgnoredSourceStatus = 'ignored' | 'changed_pending_review' | 'restored';

export type CorrectionAction =
  | 'delete'
  | 'renumber'
  | 'mark_duplicate'
  | 'ignore_source_entry'
  | 'restore_source_entry'
  | 'remove_rejection'
  | 'keep_ignored'
  | 'resolve_duplicate';

export type DuplicateConflictStrategy = 'fail' | 'replace_existing' | 'mark_existing_duplicate';

export interface Chapter {
  id: number;
  manhwaId: number;
  sourceId: number | null;
  chapterNum: number;
  title: string | null;
  url: string | null;
  normalizedUrl?: string | null;
  status?: ChapterStatus | string;
  duplicateOfChapterId?: number | null;
  contentFingerprint?: string | null;
  correctionNote?: string | null;
  publishedAt: Date | null;
  discoveredAt: Date;
}

export interface IgnoredSourceEntry {
  id: number;
  manhwaId: number;
  sourceId: number | null;
  sourceUrl?: string | null;
  adapterKey?: string | null;
  reportedChapterNum: number;
  rawUrl: string | null;
  normalizedUrl: string;
  reason: string;
  rejectedFingerprint: string | null;
  latestDetectedFingerprint: string | null;
  latestDetectedChapterNum: number | null;
  latestDetectedTitle: string | null;
  latestDetectedPublishedAt: Date | null;
  status: IgnoredSourceStatus | string;
  createdAt: Date;
  lastCheckedAt: Date | null;
  updatedAt: Date;
}

export interface ChapterCorrection {
  id: number;
  manhwaId: number;
  chapterId: number | null;
  sourceId: number | null;
  action: CorrectionAction | string;
  originalChapterNum: number | null;
  correctedChapterNum: number | null;
  targetDuplicateChapterNum: number | null;
  normalizedUrl: string | null;
  reason: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
}

export interface ChapterInfo {
  chapterNum: number;
  title: string | null;
  url: string | null;
  publishedAt: Date | null;
}

export type InsertChapter = Omit<Chapter, 'id' | 'discoveredAt'>;

/**
 * Every intermediate stage of website chapter extraction (libs/parser's
 * chapter-extract.ts), not just the final result. Defined here rather than
 * in libs/parser so both libs/parser (which produces it) and
 * WebsiteAdapter.debugChapterList's signature (in adapter.ts, this same
 * package) can reference it without libs/shared depending on libs/parser —
 * libs/shared is meant to stay a dependency-free leaf package.
 */
export interface ChapterExtractDebugInfo {
  slug: string | null;
  usedSlugScopedScan: boolean;
  rawFoundNums: number[]; // every chapter number found by the <a>-tag scan, before any filtering
  afterOutlierTrim: number[];
  declaredCount: number | null;
  finalNums: number[];
  found: Map<number, ChapterInfo>;
}
