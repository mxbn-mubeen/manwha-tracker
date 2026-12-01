import { db } from '../db';
import { manhwa, progress, sources } from '../schema';
import { eq, desc, sql, and } from 'drizzle-orm';
import { fetchManhwaDetail } from './manhwa-detail.read';

/**
 * Read-only queries for manhwa — `getAll` (library list) and `getById` (detail page).
 * Driver constraint: neon-http — no relational API, no transactions. Plain select only.
 */
export class ManhwaReadRepository {
  async getAll(userId?: string) {
    const progressCondition = userId
      ? and(eq(progress.manhwaId, manhwa.id), eq(progress.userId, userId as any))
      : sql`1 = 0`;

    const rows = await db
      .select({
        id: manhwa.id,
        slug: manhwa.slug,
        title: manhwa.title,
        coverUrl: manhwa.coverUrl,
        status: manhwa.status,
        genres: manhwa.genres,
        description: manhwa.description,
        createdAt: manhwa.createdAt,
        updatedAt: manhwa.updatedAt,
        progressId: progress.id,
        progressChapterId: progress.chapterId,
        progressLastReadAt: progress.lastReadAt,
        progressIsCompleted: progress.isCompleted,
        progressStatus: progress.status,
        latestChapterNum: sql<number>`(
          SELECT MAX(c.chapter_num)
          FROM chapters c
          WHERE c.manhwa_id = ${manhwa.id} AND c.status = 'accepted'
        )`.as('latestChapterNum'),
        lastReadChapterNum: progress.lastReadChapterNum,
        sourceUrl: sources.url,
        sourceType: sources.type,
        sourceLastSyncedChapter: sources.lastSyncedChapter,
      })
      .from(manhwa)
      .leftJoin(progress, progressCondition)
      .leftJoin(sources, eq(sources.manhwaId, manhwa.id))
      .where(sql`${manhwa.deletedAt} IS NULL`)
      .orderBy(desc(manhwa.updatedAt));

    const grouped = new Map<number, any>();

    for (const r of rows) {
      if (!grouped.has(r.id)) {
        grouped.set(r.id, {
          id: r.id,
          slug: r.slug,
          title: r.title,
          coverUrl: r.coverUrl,
          status: r.status,
          genres: r.genres,
          description: r.description,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
          progress: r.progressId
            ? {
                id: r.progressId,
                lastChapter: r.lastReadChapterNum ?? 0,
                latestChapter: Number(r.latestChapterNum) || 0,
                isCompleted: r.progressIsCompleted,
                lastReadAt: r.progressLastReadAt,
                status: r.progressStatus || 'reading',
                isTracking: true,
              }
            : {
                lastChapter: 0,
                latestChapter: Number(r.latestChapterNum) || 0,
                isCompleted: false,
                lastReadAt: null,
                status: null,
                isTracking: false,
              },
          sources: [],
        });
      }
      const entry = grouped.get(r.id);
      if (r.sourceUrl && !entry.sources.some((s: any) => s.url === r.sourceUrl)) {
        entry.sources.push({
          url: r.sourceUrl,
          type: r.sourceType,
          lastSyncedChapter: Number(r.sourceLastSyncedChapter) || 0,
        });

        entry.sources.sort((a: any, b: any) => {
          const aWeb = a.type === 'website' ? 1 : 0;
          const bWeb = b.type === 'website' ? 1 : 0;
          if (aWeb !== bWeb) return bWeb - aWeb;
          return (b.lastSyncedChapter ?? 0) - (a.lastSyncedChapter ?? 0);
        });
      }
    }

    return Array.from(grouped.values());
  }

  async getById(id: number, userId?: string) {
    return await fetchManhwaDetail(id, userId);
  }
}
