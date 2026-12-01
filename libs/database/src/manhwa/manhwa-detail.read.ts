import { db } from '../db';
import { manhwa, progress, sources, chapters } from '../schema';
import { eq, desc, sql, and } from 'drizzle-orm';
import { evaluateCadence } from '@manhwa-tracker/utils';

/**
 * Fetch detailed metadata, user progress, per-source chapter status, and release
 * cadence for a single manhwa title.
 */
export async function fetchManhwaDetail(id: number, userId?: string) {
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
    })
    .from(manhwa)
    .where(eq(manhwa.id, id))
    .leftJoin(progress, progressCondition)
    .leftJoin(sources, eq(sources.manhwaId, manhwa.id));

  if (rows.length === 0) return null;

  const sourceMetadata = await db
    .select({
      id: sources.id,
      url: sources.url,
      adapterKey: sources.adapterKey,
      latestChapterNum: sql<number>`
        COALESCE(
          ${sources.lastSyncedChapter},
          MAX(${chapters.chapterNum})
        )
      `.as('latestChapterNum'),
      lastDiscoveredAt: sql<Date>`
        COALESCE(
          ${sources.lastSyncedAt},
          MAX(${chapters.discoveredAt})
        )
      `.as('lastDiscoveredAt'),
    })
    .from(sources)
    .leftJoin(chapters, and(eq(chapters.sourceId, sources.id), eq(chapters.manhwaId, id)))
    .where(eq(sources.manhwaId, id))
    .groupBy(sources.url, sources.id);

  const first = rows[0];
  if (!first) return null;

  const result: any = {
    id: first.id,
    slug: first.slug,
    title: first.title,
    coverUrl: first.coverUrl,
    status: first.status,
    genres: first.genres,
    description: first.description,
    createdAt: first.createdAt,
    updatedAt: first.updatedAt,
    progress: first.progressId
      ? {
          id: first.progressId,
          lastChapter: first.lastReadChapterNum ?? 0,
          latestChapter: Number(first.latestChapterNum) || 0,
          isCompleted: first.progressIsCompleted,
          lastReadAt: first.progressLastReadAt,
          status: first.progressStatus || 'reading',
          isTracking: true,
        }
      : {
          id: 0,
          lastChapter: 0,
          latestChapter: Number(first.latestChapterNum) || 0,
          isCompleted: false,
          lastReadAt: null,
          status: null,
          isTracking: false,
        },
    sources: rows
      .filter((r) => r.sourceUrl)
      .map((r) => {
        const meta = sourceMetadata.find((s) => s.url === r.sourceUrl);
        return {
          id: meta?.id ?? null,
          url: r.sourceUrl,
          type: r.sourceType,
          adapterKey: meta?.adapterKey ?? null,
          latestChapterNum: meta?.latestChapterNum ?? null,
          lastDiscoveredAt: meta?.lastDiscoveredAt ?? null,
        };
      }),
    cadenceInfo: null,
  };

  if (first.status === 'ongoing') {
    const chapterDates = await db
      .select({ publishedAt: chapters.publishedAt, discoveredAt: chapters.discoveredAt })
      .from(chapters)
      .where(and(eq(chapters.manhwaId, id), eq(chapters.status, 'accepted')))
      .orderBy(desc(chapters.chapterNum))
      .limit(10);

    const dates = chapterDates
      .map((r) => r.publishedAt ?? r.discoveredAt)
      .filter((d): d is Date => d != null)
      .reverse();
    const decision = evaluateCadence(dates);

    result.cadenceInfo = {
      insufficientData: decision.insufficientData,
      isIrregular: decision.isIrregular,
      isOverdue: decision.isOverdue,
      nextExpectedTime: decision.nextExpectedTime,
      lastPublishedAt: dates.at(0)?.toISOString() ?? null,
    };
  }

  return result;
}
