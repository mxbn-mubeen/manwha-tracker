import { db } from '../db';
import { chapters, sources } from '../schema';
import { eq, and, inArray } from 'drizzle-orm';
import { normalizeChapterUrl, computeChapterFingerprint } from '@manhwa-tracker/utils';
import type { IgnoredEntriesRepository } from './ignored-entries.repository';

/**
 * Ignore one or more chapter rows (and optionally pre-ignore the same chapter
 * numbers on user-selected additional sources on this manhwa) cleanly.
 */
export async function executeIgnoreChaptersBulk(
  repo: IgnoredEntriesRepository,
  chapterIds: number[],
  reason: string,
  extraSourceIds?: number[],
) {
  if (!chapterIds.length) return { count: 0, entries: [] as any[] };
  const rows = await db.select().from(chapters).where(inArray(chapters.id, chapterIds));
  if (!rows.length) return { count: 0, entries: [] as any[] };

  const cleanReason = reason.trim() || 'wrong_content';
  const touchedSources = new Set<number>();
  const createdEntries = [];
  const isBulk = chapterIds.length > 1 || (extraSourceIds?.length ?? 0) > 0;
  const manhwaId = rows[0]!.manhwaId;

  for (const ch of rows) {
    const normalizedUrl =
      ch.normalizedUrl ?? normalizeChapterUrl(ch.url, ch.sourceId, ch.chapterNum);
    const fingerprint =
      ch.contentFingerprint ??
      computeChapterFingerprint({ chapterNum: ch.chapterNum, title: ch.title, normalizedUrl });

    const ignored = await repo.upsertIgnoredEntry({
      manhwaId: ch.manhwaId,
      sourceId: ch.sourceId,
      reportedChapterNum: ch.chapterNum,
      rawUrl: ch.url,
      normalizedUrl,
      reason: cleanReason,
      rejectedFingerprint: fingerprint,
    });

    createdEntries.push(ignored);
    if (ch.sourceId) touchedSources.add(ch.sourceId);
    await repo.logCorrection({
      manhwaId: ch.manhwaId,
      chapterId: ch.id,
      sourceId: ch.sourceId,
      action: 'ignore_source_entry',
      originalChapterNum: ch.chapterNum,
      normalizedUrl,
      reason: cleanReason,
      metadata: { ignoredEntryId: ignored.id, ...(isBulk ? { bulk: true } : {}) },
    });
  }

  if (extraSourceIds && extraSourceIds.length > 0) {
    const validSources = await db
      .select({ id: sources.id })
      .from(sources)
      .where(and(eq(sources.manhwaId, manhwaId), inArray(sources.id, extraSourceIds)));
    const uniqueChapterNums = Array.from(new Set(rows.map((r) => r.chapterNum)));

    for (const src of validSources) {
      for (const chNum of uniqueChapterNums) {
        if (rows.some((r) => r.sourceId === src.id && r.chapterNum === chNum)) continue;
        const syntheticUrl = normalizeChapterUrl(null, src.id, chNum);
        const preIgnored = await repo.upsertIgnoredEntry({
          manhwaId,
          sourceId: src.id,
          reportedChapterNum: chNum,
          rawUrl: null,
          normalizedUrl: syntheticUrl,
          reason: cleanReason,
          rejectedFingerprint: null,
        });
        await repo.logCorrection({
          manhwaId,
          sourceId: src.id,
          action: 'ignore_source_entry',
          originalChapterNum: chNum,
          normalizedUrl: syntheticUrl,
          reason: cleanReason,
          metadata: { ignoredEntryId: preIgnored.id, preIgnored: true },
        });
      }
      touchedSources.add(src.id);
    }
  }

  await db.delete(chapters).where(inArray(chapters.id, chapterIds));
  for (const sourceId of touchedSources) {
    await repo.recalculateSourceLastSynced(sourceId);
  }

  return { count: rows.length, entries: createdEntries };
}
