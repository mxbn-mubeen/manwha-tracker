import {
  ManhwaRepository,
  ChapterCorrectionRepository,
} from '@manhwa-tracker/database';
import type { DuplicateConflictStrategy } from '@manhwa-tracker/shared';

export class ChapterCorrectionService {
  private manhwaRepo: ManhwaRepository;
  private correctionRepo: ChapterCorrectionRepository;

  constructor() {
    this.manhwaRepo = new ManhwaRepository();
    this.correctionRepo = new ChapterCorrectionRepository();
  }

  async getChapters(manhwaId: number) {
    return await this.manhwaRepo.getChapters(manhwaId);
  }

  async deleteChapter(chapterId: number) {
    return await this.manhwaRepo.deleteChapter(chapterId);
  }

  async deleteChaptersBulk(chapterIds: number[]) {
    return await this.manhwaRepo.deleteChaptersBulk(chapterIds);
  }

  async getIgnoredEntries(manhwaId: number) {
    return await this.correctionRepo.getIgnoredEntries(manhwaId);
  }

  async getCorrectionHistory(manhwaId: number) {
    return await this.correctionRepo.getCorrectionHistory(manhwaId);
  }

  async ignoreChapterSourceEntry(
    chapterId: number,
    reason: string,
    extraSourceIds?: number[],
  ) {
    return await this.correctionRepo.ignoreChapterSourceEntry(chapterId, reason, extraSourceIds);
  }

  async ignoreChaptersBulk(
    chapterIds: number[],
    reason: string,
    extraSourceIds?: number[],
  ) {
    return await this.correctionRepo.ignoreChaptersBulk(chapterIds, reason, extraSourceIds);
  }

  async correctChapterNumber(
    chapterId: number,
    newChapterNum: number,
    strategy: DuplicateConflictStrategy,
    reason?: string,
  ) {
    return await this.correctionRepo.correctChapterNumber(
      chapterId,
      newChapterNum,
      strategy,
      reason,
    );
  }

  async markChapterDuplicate(
    chapterId: number,
    targetChapterNum: number,
    alsoIgnoreSource: boolean,
    reason?: string,
  ) {
    return await this.correctionRepo.markChapterDuplicate(chapterId, targetChapterNum, {
      alsoIgnoreSource,
      reason,
    });
  }

  async resolveDuplicateFlag(
    chapterId: number,
    resolution: 'accept' | 'remove_and_ignore',
    reason?: string,
  ) {
    return await this.correctionRepo.resolveDuplicateFlag(chapterId, resolution, reason);
  }

  async reviewIgnoredEntry(
    id: number,
    action: 'restore' | 'keep_ignored' | 'remove_rejection',
    reason?: string,
  ) {
    return await this.correctionRepo.reviewIgnoredEntry(id, action, reason);
  }

  async reviewIgnoredEntriesBulk(
    ids: number[],
    action: 'restore' | 'keep_ignored' | 'remove_rejection',
    reason?: string,
  ) {
    return await this.correctionRepo.reviewIgnoredEntriesBulk(ids, action, reason);
  }

  /**
   * Manually recheck an ignored HTTP URL by fetching its current content
   * fingerprint and flagging it for review if it changed since rejection.
   */
  async recheckIgnoredEntry(id: number) {
    const entry = await this.correctionRepo.getIgnoredEntryById(id);
    if (!entry) throw new Error('Ignored source entry not found.');
    if (!entry.rawUrl || !entry.rawUrl.startsWith('http')) {
      throw new Error('Only HTTP chapter URLs can be rechecked automatically.');
    }

    const { inspectChapterContent } = await import('@manhwa-tracker/parser');
    const inspected = await inspectChapterContent(
      entry.rawUrl,
      entry.reportedChapterNum,
      entry.sourceId,
    );
    if (!inspected) {
      throw new Error('Could not fetch chapter page cleanly (blocked or unreachable).');
    }

    const rejFp = entry.rejectedFingerprint;
    const isContentBaselineUpgrade =
      (!rejFp || rejFp.startsWith('m:')) && inspected.fingerprint.startsWith('c:');

    const changed = Boolean(
      rejFp &&
        rejFp.startsWith('c:') &&
        inspected.fingerprint.startsWith('c:') &&
        inspected.fingerprint !== rejFp,
    );

    await this.correctionRepo.recordRecheckResult(entry.id, {
      chapterNum: entry.reportedChapterNum,
      title: inspected.title,
      publishedAt: null,
      fingerprint: inspected.fingerprint,
      changed,
      baselineContentFingerprint: isContentBaselineUpgrade ? inspected.fingerprint : null,
    });

    return {
      changed,
      pageCount: inspected.pageCount,
      title: inspected.title,
    };
  }
}
