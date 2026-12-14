import { eq, and, sql } from 'drizzle-orm';
import { db } from '../db';
import { sources, manhwa, progress } from '../schema';

export const DEFAULT_ADMIN_USER_ID = '13842bd8-5c2e-4c5c-94c0-e6c612bda9e1';

export class SourcesRepository {
  async createWithSource(data: {
    title: string;
    slug: string;
    coverUrl?: string;
    description?: string;
    sourceUrl: string;
    adapterKey: string;
  }) {
    const [newManhwa] = await db
      .insert(manhwa)
      .values({
        title: data.title,
        slug: data.slug,
        coverUrl: data.coverUrl,
        description: data.description,
      })
      .onConflictDoUpdate({
        target: manhwa.slug,
        set: {
          title: data.title,
          coverUrl: data.coverUrl,
          description: data.description,
        },
      })
      .returning();

    if (!newManhwa) throw new Error('Failed to create manhwa');

    await db
      .insert(sources)
      .values({
        manhwaId: newManhwa.id,
        type: 'website',
        url: data.sourceUrl,
        adapterKey: data.adapterKey,
      })
      .onConflictDoNothing();

    await db
      .insert(progress)
      .values({
        userId: DEFAULT_ADMIN_USER_ID as any,
        manhwaId: newManhwa.id,
        lastReadChapterNum: 0,
        status: 'reading',
      })
      .onConflictDoNothing();

    return newManhwa;
  }

  async addSource(
    manhwaId: number,
    url: string,
    type: 'telegram' | 'website',
    detectAdapter?: (normUrl: string) => string,
  ) {
    const normUrl = url.startsWith('@') ? `https://t.me/${url.slice(1)}` : url;
    const adapterKey =
      type === 'telegram' ? 'telegram' : (detectAdapter ? detectAdapter(normUrl) : 'generic');

    const [source] = await db
      .insert(sources)
      .values({
        manhwaId,
        type,
        url: normUrl,
        adapterKey,
      })
      .onConflictDoNothing()
      .returning();

    if (source) return source;

    const [existing] = await db
      .select()
      .from(sources)
      .where(and(eq(sources.manhwaId, manhwaId), eq(sources.url, normUrl)))
      .limit(1);
    return existing ?? null;
  }

  async removeSource(manhwaId: number, url: string) {
    await db
      .delete(sources)
      .where(and(eq(sources.manhwaId, manhwaId), eq(sources.url, url)));
  }

  async getTelegramCount() {
    const [row] = await db
      .select({ count: sql<number>`count(*)` })
      .from(sources)
      .where(eq(sources.type, 'telegram'));
    return Number(row?.count ?? 0);
  }

  async getWebsiteSourceUrl(manhwaId: number): Promise<string | null> {
    const [row] = await db
      .select({ url: sources.url })
      .from(sources)
      .where(and(eq(sources.manhwaId, manhwaId), eq(sources.type, 'website')))
      .limit(1);
    return row?.url ?? null;
  }

  async getAllWithManhwa() {
    return await db
      .select({
        id: sources.id,
        manhwaId: sources.manhwaId,
        manhwaTitle: manhwa.title,
        manhwaCover: manhwa.coverUrl,
        type: sources.type,
        url: sources.url,
        adapterKey: sources.adapterKey,
        isActive: sources.isActive,
      })
      .from(sources)
      .innerJoin(manhwa, eq(manhwa.id, sources.manhwaId))
      .where(sql`${manhwa.status} != 'completed'`)
      .orderBy(manhwa.title);
  }

  async updateSourceUrl(
    id: number,
    url: string,
    detectAdapter?: (normUrl: string) => string,
  ) {
    const normUrl = url.startsWith('@') ? `https://t.me/${url.slice(1)}` : url;
    const sourceRows = await db
      .select({ type: sources.type })
      .from(sources)
      .where(eq(sources.id, id));
    const row = sourceRows[0];
    if (!row) throw new Error('Source not found');

    const adapterKey =
      row.type === 'telegram' ? 'telegram' : (detectAdapter ? detectAdapter(normUrl) : 'generic');

    await db
      .update(sources)
      .set({ url: normUrl, adapterKey })
      .where(eq(sources.id, id));
  }

  async redetectAllAdapterKeys(detectAdapter: (url: string) => string) {
    const allWebsite = await db
      .select({ id: sources.id, url: sources.url, adapterKey: sources.adapterKey })
      .from(sources)
      .where(eq(sources.type, 'website'));

    let fixed = 0;
    let unchanged = 0;

    for (const src of allWebsite) {
      const correct = detectAdapter(src.url);
      if (correct !== src.adapterKey) {
        await db
          .update(sources)
          .set({ adapterKey: correct })
          .where(eq(sources.id, src.id));
        fixed++;
      } else {
        unchanged++;
      }
    }

    return { fixed, unchanged };
  }
}
