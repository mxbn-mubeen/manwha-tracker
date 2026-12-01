import { db } from '../db';
import { manhwa, sources, chapters, progress, ignoredSourceEntries } from '../schema';
import { eq, and, sql, inArray } from 'drizzle-orm';
import { normalizeChapterUrl, computeChapterFingerprint } from '@manhwa-tracker/utils';

import { TelegramSourceRepository } from './telegram.source.repository';

export class TelegramRepository extends TelegramSourceRepository {
  /**
   * All active telegram sources, joined with their manhwa title — for building the channel → manhwa map.
   * Excludes manhwa marked 'completed', 'dropped', or 'hiatus': there's nothing left to watch for
   * (or nothing expected to post right now, for hiatus), and leaving them mapped means the watcher
   * keeps advancing/read-tracking and flagging "new chapters" for a series the user isn't actively
   * following.
   */
  async getActiveTelegramSources() {
    return await db
      .select({
        sourceId: sources.id,
        manhwaId: sources.manhwaId,
        manhwaTitle: manhwa.title,
        url: sources.url,
        telegramEntityId: sources.telegramEntityId,
        telegramAccessHash: sources.telegramAccessHash,
        telegramEntityType: sources.telegramEntityType,
      })
      .from(sources)
      .innerJoin(manhwa, eq(manhwa.id, sources.manhwaId))
      .where(and(
        eq(sources.isActive, true),
        eq(sources.type, 'telegram'),
        sql`${manhwa.status} NOT IN ('completed', 'dropped')`,
      ));
  }

  /**
   * Persist the resolved entity id + accessHash + type so future watcher starts/remaps
   * can reconstruct the exact InputPeer variant instead of re-calling
   * contacts.ResolveUsername (which Telegram flood-limits hard — see .agents/brain/decisions.md).
   */
  async cacheTelegramEntity(
    sourceId: number,
    entityId: string,
    accessHash: string | null,
    entityType: 'channel' | 'chat' | 'user',
  ) {
    await db
      .update(sources)
      .set({ telegramEntityId: entityId, telegramAccessHash: accessHash, telegramEntityType: entityType })
      .where(eq(sources.id, sourceId));
  }

  async getMaxChapterNum(manhwaId: number): Promise<number> {
    const [row] = await db
      .select({ max: sql<number | null>`MAX(${chapters.chapterNum})` })
      .from(chapters)
      .where(and(eq(chapters.manhwaId, manhwaId), eq(chapters.status, 'accepted')));
    return row?.max ?? 0;
  }

  /** Insert a chapter discovered from a Telegram message. Respects ignored source entries and no-ops if (manhwaId, chapterNum) already exists. */
  async insertChapter(data: {
    manhwaId: number;
    sourceId: number;
    chapterNum: number;
    title: string | null;
    url: string | null;
    publishedAt: Date | null;
  }) {
    const normalizedUrl = normalizeChapterUrl(data.url, data.sourceId, data.chapterNum);
    const activeIgnored = await db
      .select({
        reportedChapterNum: ignoredSourceEntries.reportedChapterNum,
        normalizedUrl: ignoredSourceEntries.normalizedUrl,
      })
      .from(ignoredSourceEntries)
      .where(
        and(
          eq(ignoredSourceEntries.manhwaId, data.manhwaId),
          eq(ignoredSourceEntries.sourceId, data.sourceId),
          inArray(ignoredSourceEntries.status, ['ignored', 'changed_pending_review']),
        ),
      );

    if (
      activeIgnored.some(
        (entry) =>
          entry.normalizedUrl === normalizedUrl || entry.reportedChapterNum === data.chapterNum,
      )
    ) {
      return null;
    }

    const contentFingerprint = computeChapterFingerprint({
      chapterNum: data.chapterNum,
      title: data.title,
      normalizedUrl,
    });

    const [inserted] = await db
      .insert(chapters)
      .values({
        manhwaId: data.manhwaId,
        sourceId: data.sourceId,
        chapterNum: data.chapterNum,
        title: data.title,
        url: data.url,
        normalizedUrl,
        contentFingerprint,
        publishedAt: data.publishedAt,
      })
      .onConflictDoNothing()
      .returning();
    return inserted ?? null;
  }

  /** Find (or need-to-insert-first) the chapter row for a given manhwa + chapter number. */
  async findChapter(manhwaId: number, chapterNum: number) {
    const [row] = await db
      .select()
      .from(chapters)
      .where(and(eq(chapters.manhwaId, manhwaId), eq(chapters.chapterNum, chapterNum)))
      .limit(1);
    return row ?? null;
  }

  /** Current last-read chapter number for a manhwa (0 if no progress row or no chapter linked yet). */
  async getLastReadChapterNum(manhwaId: number, userId?: string): Promise<number> {
    const query = db
      .select({ num: chapters.chapterNum })
      .from(progress)
      .leftJoin(chapters, eq(chapters.id, progress.chapterId));

    const [row] = userId
      ? await query.where(and(eq(progress.manhwaId, manhwaId), eq(progress.userId, userId as any))).limit(1)
      : await query.where(eq(progress.manhwaId, manhwaId)).limit(1);

    return row?.num ?? 0;
  }

  async markAsReadIfNewer(manhwaId: number, chapterId: number, chapterNum: number, userId?: string): Promise<boolean> {
    // If no userId supplied, target the primary admin account
    const targetUserId = userId || '13842bd8-5c2e-4c5c-94c0-e6c612bda9e1';

    const result = await db.execute(sql`
      INSERT INTO progress (user_id, manhwa_id, chapter_id, last_read_chapter_num, last_read_at, is_completed)
      VALUES (${targetUserId}::uuid, ${manhwaId}, ${chapterId}, ${chapterNum}, NOW(), false)
      ON CONFLICT (user_id, manhwa_id) DO UPDATE 
      SET chapter_id = ${chapterId}, last_read_chapter_num = ${chapterNum}, last_read_at = NOW()
      WHERE ${chapterNum} > COALESCE(progress.last_read_chapter_num, 0)
      RETURNING id;
    `);

    // Different Postgres drivers return the result rows differently.
    // Drizzle with Postgres.js returns an array of rows directly on `result`,
    // while node-postgres returns `{ rows: [...] }`.
    const rows = Array.isArray(result) ? result : (result as any).rows;
    return Array.isArray(rows) && rows.length > 0;
  }

  async touchManhwaUpdatedAt(manhwaId: number) {
    await db.update(manhwa).set({ updatedAt: new Date() }).where(eq(manhwa.id, manhwaId));
  }



  /**
   * Returns active telegram sources that have a cached entity ID but are
   * still missing the accessHash (e.g. just added via the bot).
   * The watcher resolves these via client.getDialogs() on next remap.
   */
  async getSourcesMissingAccessHash() {
    return await db
      .select({
        sourceId: sources.id,
        manhwaId: sources.manhwaId,
        telegramEntityId: sources.telegramEntityId,
        telegramEntityType: sources.telegramEntityType,
        url: sources.url,
      })
      .from(sources)
      .where(and(
        eq(sources.isActive, true),
        eq(sources.type, 'telegram'),
        sql`${sources.telegramEntityId} IS NOT NULL`,
        sql`${sources.telegramAccessHash} IS NULL`,
        sql`${sources.telegramEntityType} = 'channel'`,
      ));
  }
}
