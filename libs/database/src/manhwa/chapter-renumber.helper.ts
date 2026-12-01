import { db } from '../db';
import { chapters, progress, manhwa, type Chapter } from '../schema';
import { eq, and } from 'drizzle-orm';
import { normalizeChapterUrl, computeChapterFingerprint } from '@manhwa-tracker/utils';
import type { DuplicateConflictStrategy } from '@manhwa-tracker/shared';
import type { IgnoredEntriesRepository } from './ignored-entries.repository';

/**
 * Safely renumber a chapter while resolving `(manhwaId, chapterNum)` unique
 * conflicts and keeping `progress.chapterId` consistent.
 */
export async function renumberChapterWithConflictCheck(
  repo: IgnoredEntriesRepository,
  ch: Chapter,
  newChapterNum: number,
  strategy: DuplicateConflictStrategy,
  reason?: string,
) {
  const [conflict] = await db
    .select()
    .from(chapters)
    .where(and(eq(chapters.manhwaId, ch.manhwaId), eq(chapters.chapterNum, newChapterNum)))
    .limit(1);

  if (conflict && strategy === 'fail') {
    throw new Error(
      `CONFLICT: Chapter ${newChapterNum} already exists. Choose how to resolve the conflict.`,
    );
  }

  const normalizedUrl =
    ch.normalizedUrl ?? normalizeChapterUrl(ch.url, ch.sourceId, ch.chapterNum);

  if (conflict && strategy === 'mark_existing_duplicate') {
    await db
      .update(progress)
      .set({ chapterId: conflict.id, lastReadChapterNum: conflict.chapterNum })
      .where(eq(progress.chapterId, ch.id));

    await repo.upsertIgnoredEntry({
      manhwaId: ch.manhwaId,
      sourceId: ch.sourceId,
      reportedChapterNum: ch.chapterNum,
      rawUrl: ch.url,
      normalizedUrl,
      reason: reason?.trim() || `duplicate_of_ch_${newChapterNum}`,
      rejectedFingerprint:
        ch.contentFingerprint ??
        computeChapterFingerprint({
          chapterNum: ch.chapterNum,
          title: ch.title,
          normalizedUrl,
        }),
    });

    await db.delete(chapters).where(eq(chapters.id, ch.id));
    if (ch.sourceId) await repo.recalculateSourceLastSynced(ch.sourceId);

    await repo.logCorrection({
      manhwaId: ch.manhwaId,
      chapterId: ch.id,
      sourceId: ch.sourceId,
      action: 'renumber',
      originalChapterNum: ch.chapterNum,
      correctedChapterNum: newChapterNum,
      targetDuplicateChapterNum: newChapterNum,
      normalizedUrl,
      reason: reason?.trim() || `Merged into existing Chapter ${newChapterNum}`,
      metadata: { strategy, keptChapterId: conflict.id },
    });

    return { updated: true, mergedIntoChapterId: conflict.id };
  }

  if (conflict && strategy === 'replace_existing') {
    await db
      .update(progress)
      .set({ chapterId: ch.id, lastReadChapterNum: newChapterNum })
      .where(eq(progress.chapterId, conflict.id));
    await db.delete(chapters).where(eq(chapters.id, conflict.id));
    if (conflict.sourceId) await repo.recalculateSourceLastSynced(conflict.sourceId);
  }

  const fingerprint = computeChapterFingerprint({
    chapterNum: newChapterNum,
    title: ch.title,
    normalizedUrl,
  });

  const [updated] = await db
    .update(chapters)
    .set({
      chapterNum: newChapterNum,
      status: 'accepted',
      duplicateOfChapterId: null,
      normalizedUrl,
      contentFingerprint: fingerprint,
      correctionNote: reason?.trim() || `Renumbered from Ch. ${ch.chapterNum}`,
    })
    .where(eq(chapters.id, ch.id))
    .returning();

  await db
    .update(progress)
    .set({ lastReadChapterNum: newChapterNum })
    .where(eq(progress.chapterId, ch.id));
  await db.update(manhwa).set({ updatedAt: new Date() }).where(eq(manhwa.id, ch.manhwaId));
  if (ch.sourceId) await repo.recalculateSourceLastSynced(ch.sourceId);

  await repo.logCorrection({
    manhwaId: ch.manhwaId,
    chapterId: ch.id,
    sourceId: ch.sourceId,
    action: 'renumber',
    originalChapterNum: ch.chapterNum,
    correctedChapterNum: newChapterNum,
    normalizedUrl,
    reason: reason?.trim() || `Corrected number from ${ch.chapterNum} to ${newChapterNum}`,
    metadata: conflict ? { strategy, replacedChapterId: conflict.id } : null,
  });

  return { updated: true, chapter: updated };
}
