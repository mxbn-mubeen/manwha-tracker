import { db } from '../db';
import { chapters, progress } from '../schema';
import { eq, and } from 'drizzle-orm';
import { normalizeChapterUrl, computeChapterFingerprint } from '@manhwa-tracker/utils';
import type { DuplicateConflictStrategy } from '@manhwa-tracker/shared';
import { IgnoredEntriesRepository } from './ignored-entries.repository';
import { renumberChapterWithConflictCheck } from './chapter-renumber.helper';
import { executeIgnoreChaptersBulk } from './ignore-chapters.helper';

/**
 * Manual chapter correction workflows: ignoring source entries, safely
 * renumbering chapters, and marking/resolving duplicates.
 */
export class ChapterCorrectionRepository extends IgnoredEntriesRepository {
  private async getChapterOrThrow(chapterId: number) {
    const [row] = await db
      .select()
      .from(chapters)
      .where(eq(chapters.id, chapterId))
      .limit(1);
    if (!row) throw new Error('Chapter not found.');
    return row;
  }

  /**
   * Ignore one or more chapter source entries: records the rejection so sync skips
   * these rejected versions going forward, frees canonical slots for other
   * scanlators, recalculates source max chapters, and logs audit history.
   */
  async ignoreChaptersBulk(
    chapterIds: number[],
    reason: string,
    extraSourceIds?: number[],
  ) {
    return await executeIgnoreChaptersBulk(this, chapterIds, reason, extraSourceIds);
  }

  async ignoreChapterSourceEntry(
    chapterId: number,
    reason: string,
    extraSourceIds?: number[],
  ) {
    const res = await this.ignoreChaptersBulk([chapterId], reason, extraSourceIds);
    const first = res.entries[0];
    if (!first) throw new Error('Chapter not found.');
    return first;
  }

  async correctChapterNumber(
    chapterId: number,
    newChapterNum: number,
    strategy: DuplicateConflictStrategy = 'fail',
    reason?: string,
  ) {
    const ch = await this.getChapterOrThrow(chapterId);
    if (ch.chapterNum === newChapterNum) {
      return { updated: false, chapter: ch };
    }
    return await renumberChapterWithConflictCheck(this, ch, newChapterNum, strategy, reason);
  }

  /**
   * Mark a chapter as a duplicate of another chapter. Can either flag it for
   * manual review (excluding it from cadence) or remove + ignore its source entry.
   */
  async markChapterDuplicate(
    chapterId: number,
    targetChapterNum: number,
    options: { alsoIgnoreSource: boolean; reason?: string },
  ) {
    const ch = await this.getChapterOrThrow(chapterId);
    const [target] = await db
      .select()
      .from(chapters)
      .where(and(eq(chapters.manhwaId, ch.manhwaId), eq(chapters.chapterNum, targetChapterNum)))
      .limit(1);

    if (!target) throw new Error(`Target Chapter ${targetChapterNum} does not exist.`);
    if (target.id === ch.id) throw new Error('A chapter cannot be marked as a duplicate of itself.');

    const reasonText = options.reason?.trim() || `Duplicate of Chapter ${targetChapterNum}`;
    const normalizedUrl =
      ch.normalizedUrl ?? normalizeChapterUrl(ch.url, ch.sourceId, ch.chapterNum);

    if (options.alsoIgnoreSource) {
      await db
        .update(progress)
        .set({ chapterId: target.id, lastReadChapterNum: target.chapterNum })
        .where(eq(progress.chapterId, ch.id));

      await this.upsertIgnoredEntry({
        manhwaId: ch.manhwaId,
        sourceId: ch.sourceId,
        reportedChapterNum: ch.chapterNum,
        rawUrl: ch.url,
        normalizedUrl,
        reason: reasonText,
        rejectedFingerprint:
          ch.contentFingerprint ??
          computeChapterFingerprint({
            chapterNum: ch.chapterNum,
            title: ch.title,
            normalizedUrl,
          }),
      });

      await db.delete(chapters).where(eq(chapters.id, ch.id));
      if (ch.sourceId) await this.recalculateSourceLastSynced(ch.sourceId);
    } else {
      await db
        .update(chapters)
        .set({
          status: 'duplicate_flagged',
          duplicateOfChapterId: target.id,
          correctionNote: reasonText,
        })
        .where(eq(chapters.id, ch.id));
    }

    await this.logCorrection({
      manhwaId: ch.manhwaId,
      chapterId: ch.id,
      sourceId: ch.sourceId,
      action: 'mark_duplicate',
      originalChapterNum: ch.chapterNum,
      targetDuplicateChapterNum: target.chapterNum,
      normalizedUrl,
      reason: reasonText,
      metadata: { alsoIgnoreSource: options.alsoIgnoreSource, targetChapterId: target.id },
    });

    return { ok: true, removed: options.alsoIgnoreSource };
  }

  /** Resolve a flagged potential duplicate either by accepting it or removing+ignoring. */
  async resolveDuplicateFlag(
    chapterId: number,
    resolution: 'accept' | 'remove_and_ignore',
    reason?: string,
  ) {
    if (resolution === 'remove_and_ignore') {
      const ignored = await this.ignoreChapterSourceEntry(
        chapterId,
        reason?.trim() || 'duplicate',
      );
      return { resolution, ignoredEntryId: ignored.id };
    }

    const ch = await this.getChapterOrThrow(chapterId);
    await db
      .update(chapters)
      .set({
        status: 'accepted',
        duplicateOfChapterId: null,
        correctionNote: reason?.trim() || 'Confirmed valid after duplicate review',
      })
      .where(eq(chapters.id, chapterId));

    await this.logCorrection({
      manhwaId: ch.manhwaId,
      chapterId: ch.id,
      sourceId: ch.sourceId,
      action: 'resolve_duplicate',
      originalChapterNum: ch.chapterNum,
      normalizedUrl: ch.normalizedUrl,
      reason: reason?.trim() || 'Confirmed valid chapter',
    });

    return { resolution };
  }
}
