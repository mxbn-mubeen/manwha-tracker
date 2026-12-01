import { db } from '../db';
import { manhwa, progress, chapters, sources } from '../schema';
import { eq, sql, and, gt, lt, inArray, desc } from 'drizzle-orm';

// Re-export so existing imports of ManhwaRepository still resolve.
// Read operations (getAll, getById) live in manhwa.read.repository.ts.
export { ManhwaReadRepository } from './manhwa.read.repository';
import { ManhwaCreationRepository } from './manhwa.creation.repository';
import { executeDeleteChapters } from './chapter-delete.helper';

/**
 * Write operations for the manhwa table: create, update, delete, and chapter seeding.
 * Plain Drizzle query builder only — neon-http driver has no transaction or relational API support.
 */
export class ManhwaRepository {
  async deleteById(id: number) {
    await db.delete(manhwa).where(eq(manhwa.id, id));
  }

  async softDeleteManhwa(id: number) {
    await db.update(manhwa).set({ deletedAt: new Date() }).where(eq(manhwa.id, id));
  }

  async recoverManhwa(id: number) {
    await db.update(manhwa).set({ deletedAt: null }).where(eq(manhwa.id, id));
  }

  async getDeletedManhwa() {
    return await db.select().from(manhwa).where(sql`${manhwa.deletedAt} IS NOT NULL`).orderBy(desc(manhwa.deletedAt));
  }

  /**
   * Hard-delete manhwa that have been soft-deleted for longer than `retentionDays` days.
   * Returns the number of rows permanently removed.
   * Default retention is 30 days (configurable per call so tests can pass 0).
   */
  async purgeExpiredSoftDeleted(retentionDays = 30): Promise<number> {
    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
    const result = await db
      .delete(manhwa)
      .where(
        and(
          sql`${manhwa.deletedAt} IS NOT NULL`,
          lt(manhwa.deletedAt, cutoff),
        )
      )
      .returning({ id: manhwa.id });
    return result.length;
  }
  async createManual(data: {
    title: string;
    coverUrl?: string;
    description?: string;
    genres?: string[];
    status?: string;
    lastChapter?: number;
    latestChapter?: number;
  }) {
    const creator = new ManhwaCreationRepository();
    return await creator.createManual(data);
  }

  async updateStatus(id: number, status: 'ongoing' | 'completed' | 'hiatus' | 'dropped') {
    await db.update(manhwa).set({ status }).where(eq(manhwa.id, id));
  }

  /**
   * Manually set/bump the latest known chapter number.
   * If the new value is lower than existing entries, it trims ALL chapters above it 
   * (both manual and scraped). This allows the input to act as an aggressive trim tool 
   * to quickly fix scraper false-positives (like premium chapters).
   */
  async setLatestChapter(manhwaId: number, chapterNum: number) {
    const chaptersToDelete = await db
      .select({ id: chapters.id })
      .from(chapters)
      .where(
        and(
          eq(chapters.manhwaId, manhwaId),
          gt(chapters.chapterNum, chapterNum),
        )
      );

    const chapterIdsToDelete = chaptersToDelete.map((c) => c.id);

    const [inserted] = await db.insert(chapters).values({
      manhwaId,
      chapterNum,
      title: `Chapter ${chapterNum}`,
      url: '',
    }).onConflictDoNothing().returning({ id: chapters.id });

    let newChapterId = inserted?.id;
    if (!newChapterId) {
      const [existing] = await db.select({ id: chapters.id }).from(chapters).where(
        and(eq(chapters.manhwaId, manhwaId), eq(chapters.chapterNum, chapterNum))
      ).limit(1);
      newChapterId = existing?.id;
    }

    if (chapterIdsToDelete.length > 0) {
      if (newChapterId) {
        await db.update(progress)
          .set({ chapterId: newChapterId, lastReadChapterNum: chapterNum })
          .where(inArray(progress.chapterId, chapterIdsToDelete));
      }
      await db.delete(chapters).where(inArray(chapters.id, chapterIdsToDelete));
    }

    // Keep this in sync with the scraper path (sync.service.ts touches
    // updatedAt on every genuinely new chapter) so manually-set chapters
    // via the bot/API also surface in "recently updated" views.
    if (inserted || chapterIdsToDelete.length > 0) {
      await db.update(manhwa).set({ updatedAt: new Date() }).where(eq(manhwa.id, manhwaId));
    }

    const [row] = await db
      .select({ max: sql<number>`MAX(${chapters.chapterNum})` })
      .from(chapters)
      .where(eq(chapters.manhwaId, manhwaId));
    return row?.max ?? chapterNum;
  }

  /** All manhwa with no cover_url set (or an empty string) — candidates for the cover backfill script. */
  async getManhwaMissingCovers() {
    return await db
      .select({
        id: manhwa.id,
        title: manhwa.title,
      })
      .from(manhwa)
      .where(sql`${manhwa.coverUrl} IS NULL OR ${manhwa.coverUrl} = ''`);
  }

  async update(id: number, data: { title?: string; coverUrl?: string; description?: string; genres?: string[] }) {
    const [updated] = await db
      .update(manhwa)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(manhwa.id, id))
      .returning();
    return updated;
  }

  async updateCoverUrl(id: number, coverUrl: string) {
    await db.update(manhwa).set({ coverUrl }).where(eq(manhwa.id, id));
  }

  // ── Convenience pass-throughs for getAll / getById ───────────────────────
  // Delegates to ManhwaReadRepository so ManhwaService doesn't need two repo instances.

  async getAll(userId?: string) {
    const { ManhwaReadRepository } = await import('./manhwa.read.repository');
    return new ManhwaReadRepository().getAll(userId);
  }

  async getById(id: number, userId?: string) {
    const { ManhwaReadRepository } = await import('./manhwa.read.repository');
    return new ManhwaReadRepository().getById(id, userId);
  }

  /** List every chapter row for a manhwa, newest first — powers the "manage chapters" UI. */
  async getChapters(manhwaId: number) {
    return await db
      .select({
        id: chapters.id,
        manhwaId: chapters.manhwaId,
        sourceId: chapters.sourceId,
        sourceUrl: sources.url,
        adapterKey: sources.adapterKey,
        chapterNum: chapters.chapterNum,
        title: chapters.title,
        url: chapters.url,
        normalizedUrl: chapters.normalizedUrl,
        status: chapters.status,
        duplicateOfChapterId: chapters.duplicateOfChapterId,
        contentFingerprint: chapters.contentFingerprint,
        correctionNote: chapters.correctionNote,
        publishedAt: chapters.publishedAt,
        discoveredAt: chapters.discoveredAt,
      })
      .from(chapters)
      .leftJoin(sources, eq(sources.id, chapters.sourceId))
      .where(eq(chapters.manhwaId, manhwaId))
      .orderBy(desc(chapters.chapterNum));
  }

  async deleteChapter(chapterId: number) {
    await executeDeleteChapters([chapterId], false);
  }

  async deleteChaptersBulk(chapterIds: number[]) {
    await executeDeleteChapters(chapterIds, true);
  }
}
