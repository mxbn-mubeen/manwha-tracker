import { db } from '../db';
import { chapters } from '../schema';
import { inArray } from 'drizzle-orm';
import { IgnoredEntriesRepository } from './ignored-entries.repository';

/**
 * Delete one or more chapters, retain correction history, and recalculate
 * affected source max chapters cleanly without duplicate code.
 */
export async function executeDeleteChapters(chapterIds: number[], bulk: boolean) {
  if (!chapterIds.length) return;
  const rows = await db.select().from(chapters).where(inArray(chapters.id, chapterIds));
  if (!rows.length) return;

  await db.delete(chapters).where(inArray(chapters.id, chapterIds));
  const helper = new IgnoredEntriesRepository();
  const touchedSources = new Set<number>();

  for (const r of rows) {
    if (r.sourceId) touchedSources.add(r.sourceId);
    await helper.logCorrection({
      manhwaId: r.manhwaId,
      chapterId: r.id,
      sourceId: r.sourceId,
      action: 'delete',
      originalChapterNum: r.chapterNum,
      normalizedUrl: r.normalizedUrl,
      reason: bulk ? 'Bulk deleted manually' : 'Deleted manually',
    });
  }

  for (const sourceId of touchedSources) {
    await helper.recalculateSourceLastSynced(sourceId);
  }
}
