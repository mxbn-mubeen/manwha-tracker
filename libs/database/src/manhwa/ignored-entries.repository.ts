import { db } from '../db';
import { sources, ignoredSourceEntries } from '../schema';
import { eq, and, desc, isNull, inArray } from 'drizzle-orm';
import { CorrectionAuditRepository } from './correction-audit.repository';
import { executeReviewIgnoredEntry } from './review-ignored-entry.helper';

export interface UpsertIgnoredEntryInput {
  manhwaId: number;
  sourceId: number | null;
  reportedChapterNum: number;
  rawUrl: string | null;
  normalizedUrl: string;
  reason: string;
  rejectedFingerprint: string | null;
}

export interface RecheckSnapshotInput {
  chapterNum: number;
  title: string | null;
  publishedAt: Date | null;
  fingerprint: string | null;
  changed: boolean;
  baselineContentFingerprint?: string | null;
  baselineRawUrl?: string | null;
}

/**
 * Persistence and review lifecycle for `ignored_source_entries`.
 */
export class IgnoredEntriesRepository extends CorrectionAuditRepository {
  async getIgnoredEntries(manhwaId: number) {
    return await db
      .select({
        id: ignoredSourceEntries.id,
        manhwaId: ignoredSourceEntries.manhwaId,
        sourceId: ignoredSourceEntries.sourceId,
        sourceUrl: sources.url,
        adapterKey: sources.adapterKey,
        reportedChapterNum: ignoredSourceEntries.reportedChapterNum,
        rawUrl: ignoredSourceEntries.rawUrl,
        normalizedUrl: ignoredSourceEntries.normalizedUrl,
        reason: ignoredSourceEntries.reason,
        rejectedFingerprint: ignoredSourceEntries.rejectedFingerprint,
        latestDetectedFingerprint: ignoredSourceEntries.latestDetectedFingerprint,
        latestDetectedChapterNum: ignoredSourceEntries.latestDetectedChapterNum,
        latestDetectedTitle: ignoredSourceEntries.latestDetectedTitle,
        latestDetectedPublishedAt: ignoredSourceEntries.latestDetectedPublishedAt,
        status: ignoredSourceEntries.status,
        createdAt: ignoredSourceEntries.createdAt,
        lastCheckedAt: ignoredSourceEntries.lastCheckedAt,
        updatedAt: ignoredSourceEntries.updatedAt,
      })
      .from(ignoredSourceEntries)
      .leftJoin(sources, eq(sources.id, ignoredSourceEntries.sourceId))
      .where(eq(ignoredSourceEntries.manhwaId, manhwaId))
      .orderBy(desc(ignoredSourceEntries.updatedAt), desc(ignoredSourceEntries.id));
  }

  async getIgnoredEntryById(id: number) {
    const [row] = await db
      .select()
      .from(ignoredSourceEntries)
      .where(eq(ignoredSourceEntries.id, id))
      .limit(1);
    return row ?? null;
  }

  async getActiveIgnoredForSource(manhwaId: number, sourceId: number) {
    return await db
      .select()
      .from(ignoredSourceEntries)
      .where(
        and(
          eq(ignoredSourceEntries.manhwaId, manhwaId),
          eq(ignoredSourceEntries.sourceId, sourceId),
          inArray(ignoredSourceEntries.status, ['ignored', 'changed_pending_review']),
        ),
      );
  }

  async upsertIgnoredEntry(input: UpsertIgnoredEntryInput) {
    const now = new Date();
    const clearChanged = {
      reportedChapterNum: input.reportedChapterNum,
      rawUrl: input.rawUrl,
      reason: input.reason,
      rejectedFingerprint: input.rejectedFingerprint,
      latestDetectedFingerprint: null,
      latestDetectedChapterNum: null,
      latestDetectedTitle: null,
      latestDetectedPublishedAt: null,
      status: 'ignored' as const,
      lastCheckedAt: now,
      updatedAt: now,
    };

    if (input.sourceId !== null) {
      const [row] = await db
        .insert(ignoredSourceEntries)
        .values({ ...input, ...clearChanged })
        .onConflictDoUpdate({
          target: [
            ignoredSourceEntries.manhwaId,
            ignoredSourceEntries.sourceId,
            ignoredSourceEntries.normalizedUrl,
          ],
          set: clearChanged,
        })
        .returning();
      return row!;
    }

    const [existing] = await db
      .select()
      .from(ignoredSourceEntries)
      .where(
        and(
          eq(ignoredSourceEntries.manhwaId, input.manhwaId),
          isNull(ignoredSourceEntries.sourceId),
          eq(ignoredSourceEntries.normalizedUrl, input.normalizedUrl),
        ),
      )
      .limit(1);

    if (existing) {
      const [updated] = await db
        .update(ignoredSourceEntries)
        .set(clearChanged)
        .where(eq(ignoredSourceEntries.id, existing.id))
        .returning();
      return updated!;
    }

    const [inserted] = await db
      .insert(ignoredSourceEntries)
      .values({ ...input, ...clearChanged })
      .returning();
    return inserted!;
  }

  async recordRecheckResult(id: number, snapshot: RecheckSnapshotInput) {
    const now = new Date();
    await db
      .update(ignoredSourceEntries)
      .set({
        lastCheckedAt: now,
        ...(snapshot.baselineContentFingerprint && !snapshot.changed
          ? {
              rejectedFingerprint: snapshot.baselineContentFingerprint,
              ...(snapshot.baselineRawUrl ? { rawUrl: snapshot.baselineRawUrl } : {}),
            }
          : {}),
        ...(snapshot.changed
          ? {
              status: 'changed_pending_review',
              latestDetectedFingerprint: snapshot.fingerprint,
              latestDetectedChapterNum: snapshot.chapterNum,
              latestDetectedTitle: snapshot.title,
              latestDetectedPublishedAt: snapshot.publishedAt,
              updatedAt: now,
            }
          : {}),
      })
      .where(eq(ignoredSourceEntries.id, id));
  }

  async reviewIgnoredEntry(
    id: number,
    action: 'restore' | 'keep_ignored' | 'remove_rejection',
    reason?: string,
  ) {
    const entry = await this.getIgnoredEntryById(id);
    if (!entry) throw new Error('Ignored source entry not found.');
    return await executeReviewIgnoredEntry(this, entry, action, reason);
  }

  async reviewIgnoredEntriesBulk(
    ids: number[],
    action: 'restore' | 'keep_ignored' | 'remove_rejection',
    reason?: string,
  ) {
    let count = 0;
    let insertedCount = 0;
    for (const id of ids) {
      const entry = await this.getIgnoredEntryById(id);
      if (!entry) continue;
      const res = await executeReviewIgnoredEntry(this, entry, action, reason);
      count++;
      if (res.inserted) insertedCount++;
    }
    return { count, insertedCount, action };
  }
}
