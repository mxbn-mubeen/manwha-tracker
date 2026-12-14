import {
  ManhwaRepository,
  ProgressRepository,
  SourcesRepository,
} from "@manhwa-tracker/database";

export class ManhwaService {
  private repo: ManhwaRepository;
  private progressRepo: ProgressRepository;
  private sourcesRepo: SourcesRepository;

  constructor() {
    this.repo = new ManhwaRepository();
    this.progressRepo = new ProgressRepository();
    this.sourcesRepo = new SourcesRepository();
  }

  async addFromUrl(url: string) {
    const { parseMetadataFromUrl, detectAdapterKey } =
      await import("@manhwa-tracker/parser");
    const metadata = await parseMetadataFromUrl(url);
    const adapterKey = detectAdapterKey(url);

    return await this.sourcesRepo.createWithSource({
      title: metadata.title,
      slug: metadata.slug,
      coverUrl: metadata.coverUrl,
      description: metadata.description,
      sourceUrl: metadata.sourceUrl ?? url,
      adapterKey,
    });
  }

  /**
   * Manually create a manhwa entry (no source required).
   * Chapters and progress are created based on provided chapter numbers.
   * If no coverUrl is supplied, makes one best-effort attempt to find one
   * via MangaDex before falling back to no cover — never blocks or fails
   * creation if that lookup comes up empty.
   */
  async create(data: {
    title: string;
    coverUrl?: string;
    description?: string;
    genres?: string[];
    status?: string;
    lastChapter?: number;
    latestChapter?: number;
    userId?: string;
  }) {
    let coverUrl = data.coverUrl;
    if (!coverUrl) {
      try {
        const { lookupCoverUrl } = await import("@manhwa-tracker/parser");
        coverUrl = (await lookupCoverUrl(data.title)) ?? undefined;
      } catch (err) {
        console.warn(
          `[manhwa.service] Failed to lookup cover URL for "${data.title}":`,
          err,
        );
      }
    }
    return await this.repo.createManual({ ...data, coverUrl });
  }

  async update(
    id: number,
    data: {
      title?: string;
      coverUrl?: string;
      description?: string;
      genres?: string[];
    },
  ) {
    return await this.repo.update(id, data);
  }

  async updateStatus(
    id: number,
    status: "ongoing" | "completed" | "hiatus" | "dropped",
  ) {
    return await this.repo.updateStatus(id, status);
  }

  async setLatestChapter(id: number, chapterNum: number) {
    return await this.repo.setLatestChapter(id, chapterNum);
  }

  async getAll(userId?: string) {
    return await this.repo.getAll(userId);
  }

  async getById(id: number, userId?: string) {
    return await this.repo.getById(id, userId);
  }

  async updateProgress(manhwaId: number, chapter: number, userId: string) {
    return await this.progressRepo.updateProgress(manhwaId, chapter, userId);
  }

  async startTracking(manhwaId: number, userId: string) {
    return await this.progressRepo.startTracking(manhwaId, userId);
  }

  async stopTracking(manhwaId: number, userId: string) {
    return await this.progressRepo.stopTracking(manhwaId, userId);
  }

  async updateTrackingStatus(manhwaId: number, userId: string, status: string) {
    return await this.progressRepo.updateTrackingStatus(manhwaId, userId, status);
  }

  async delete(id: number) {
    return await this.repo.softDeleteManhwa(id);
  }

  async recover(id: number) {
    return await this.repo.recoverManhwa(id);
  }

  async getDeleted() {
    return await this.repo.getDeletedManhwa();
  }

  async addSource(manhwaId: number, url: string, type: "telegram" | "website") {
    const { detectAdapterKey } = await import("@manhwa-tracker/parser");
    return await this.sourcesRepo.addSource(manhwaId, url, type, detectAdapterKey);
  }

  async removeSource(manhwaId: number, url: string) {
    await this.sourcesRepo.removeSource(manhwaId, url);
  }

  async getAllSources() {
    return await this.sourcesRepo.getAllWithManhwa();
  }

  async updateSourceUrl(id: number, url: string) {
    const { detectAdapterKey } = await import("@manhwa-tracker/parser");
    await this.sourcesRepo.updateSourceUrl(id, url, detectAdapterKey);
  }

  async getTelegramCount() {
    return await this.sourcesRepo.getTelegramCount();
  }

  async getChapters(manhwaId: number) {
    return await this.repo.getChapters(manhwaId);
  }

  async deleteChapter(chapterId: number) {
    return await this.repo.deleteChapter(chapterId);
  }

  async deleteChaptersBulk(chapterIds: number[]) {
    return await this.repo.deleteChaptersBulk(chapterIds);
  }

  async redetectAllAdapterKeys() {
    const { detectAdapterKey } = await import("@manhwa-tracker/parser");
    return await this.sourcesRepo.redetectAllAdapterKeys(detectAdapterKey);
  }
}
