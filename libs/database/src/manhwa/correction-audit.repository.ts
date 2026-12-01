import { db } from '../db';
import { chapters, sources, chapterCorrections } from '../schema';
import { eq, and, desc, sql } from 'drizzle-orm';
import type { CorrectionAction } from '@manhwa-tracker/shared';

/**
 * Append-only audit log helpers and source sync-chapter recalculation.
 */
export class CorrectionAuditRepository {
  async logCorrection(data: {
    manhwaId: number;
    chapterId?: number | null;
    sourceId?: number | null;
    action: CorrectionAction;
    originalChapterNum?: number | null;
    correctedChapterNum?: number | null;
    targetDuplicateChapterNum?: number | null;
    normalizedUrl?: string | null;
    reason?: string | null;
    metadata?: Record<string, unknown> | null;
  }) {
    await db.insert(chapterCorrections).values({
      manhwaId: data.manhwaId,
      chapterId: data.chapterId ?? null,
      sourceId: data.sourceId ?? null,
      action: data.action,
      originalChapterNum: data.originalChapterNum ?? null,
      correctedChapterNum: data.correctedChapterNum ?? null,
      targetDuplicateChapterNum: data.targetDuplicateChapterNum ?? null,
      normalizedUrl: data.normalizedUrl ?? null,
      reason: data.reason ?? null,
      metadata: data.metadata ?? null,
    });
  }

  async getCorrectionHistory(manhwaId: number, limit = 60) {
    return await db
      .select()
      .from(chapterCorrections)
      .where(eq(chapterCorrections.manhwaId, manhwaId))
      .orderBy(desc(chapterCorrections.createdAt), desc(chapterCorrections.id))
      .limit(limit);
  }

  async recalculateSourceLastSynced(sourceId: number) {
    const [row] = await db
      .select({ max: sql<number | null>`MAX(${chapters.chapterNum})` })
      .from(chapters)
      .where(and(eq(chapters.sourceId, sourceId), eq(chapters.status, 'accepted')));
    await db
      .update(sources)
      .set({ lastSyncedChapter: row?.max ?? null })
      .where(eq(sources.id, sourceId));
  }
}
