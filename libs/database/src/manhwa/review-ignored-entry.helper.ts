import { db } from '../db';
import { chapters, ignoredSourceEntries, manhwa, type IgnoredSourceEntryRow } from '../schema';
import { eq } from 'drizzle-orm';
import { normalizeChapterUrl, computeChapterFingerprint } from '@manhwa-tracker/utils';
import type { CorrectionAuditRepository } from './correction-audit.repository';

/**
 * Execute review decisions (restore, keep ignored with updated fingerprint,
 * or remove rejection completely) cleanly without transactions (neon-http).
 */
export async function executeReviewIgnoredEntry(
  audit: CorrectionAuditRepository,
  entry: IgnoredSourceEntryRow,
  action: 'restore' | 'keep_ignored' | 'remove_rejection',
  reason?: string,
) {
  const now = new Date();

  if (action === 'keep_ignored') {
    await db
      .update(ignoredSourceEntries)
      .set({
        status: 'ignored',
        rejectedFingerprint: entry.latestDetectedFingerprint ?? entry.rejectedFingerprint,
        reportedChapterNum: entry.latestDetectedChapterNum ?? entry.reportedChapterNum,
        updatedAt: now,
      })
      .where(eq(ignoredSourceEntries.id, entry.id));

    await audit.logCorrection({
      manhwaId: entry.manhwaId,
      sourceId: entry.sourceId,
      action: 'keep_ignored',
      originalChapterNum: entry.reportedChapterNum,
      normalizedUrl: entry.normalizedUrl,
      reason: reason || entry.reason,
    });
    return { action, inserted: false };
  }

  if (action === 'remove_rejection') {
    await db.delete(ignoredSourceEntries).where(eq(ignoredSourceEntries.id, entry.id));
    await audit.logCorrection({
      manhwaId: entry.manhwaId,
      sourceId: entry.sourceId,
      action: 'remove_rejection',
      originalChapterNum: entry.reportedChapterNum,
      normalizedUrl: entry.normalizedUrl,
      reason: reason || 'Rejection cleared',
    });
    return { action, inserted: false };
  }

  const targetNum = entry.latestDetectedChapterNum ?? entry.reportedChapterNum;
  const normUrl = normalizeChapterUrl(entry.rawUrl, entry.sourceId, targetNum);
  const fp =
    entry.latestDetectedFingerprint ??
    computeChapterFingerprint({
      chapterNum: targetNum,
      title: entry.latestDetectedTitle ?? `Chapter ${targetNum}`,
      normalizedUrl: normUrl,
    });

  const [inserted] = await db
    .insert(chapters)
    .values({
      manhwaId: entry.manhwaId,
      sourceId: entry.sourceId,
      chapterNum: targetNum,
      title: entry.latestDetectedTitle ?? `Chapter ${targetNum}`,
      url: entry.rawUrl ?? '',
      normalizedUrl: normUrl,
      status: 'accepted',
      contentFingerprint: fp,
      publishedAt: entry.latestDetectedPublishedAt ?? null,
    })
    .onConflictDoNothing()
    .returning({ id: chapters.id });

  await db
    .update(ignoredSourceEntries)
    .set({ status: 'restored', updatedAt: now })
    .where(eq(ignoredSourceEntries.id, entry.id));

  if (inserted) {
    await db.update(manhwa).set({ updatedAt: now }).where(eq(manhwa.id, entry.manhwaId));
    if (entry.sourceId) await audit.recalculateSourceLastSynced(entry.sourceId);
  }

  await audit.logCorrection({
    manhwaId: entry.manhwaId,
    chapterId: inserted?.id ?? null,
    sourceId: entry.sourceId,
    action: 'restore_source_entry',
    correctedChapterNum: targetNum,
    normalizedUrl: entry.normalizedUrl,
    reason: reason || 'Restored after source review',
    metadata: { inserted: Boolean(inserted) },
  });

  return { action, inserted: Boolean(inserted), chapterNum: targetNum };
}
