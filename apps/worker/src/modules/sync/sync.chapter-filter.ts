import {
  IgnoredEntriesRepository,
  type IgnoredSourceEntryRow,
} from '@manhwa-tracker/database';
import {
  normalizeChapterUrl,
  computeChapterFingerprint,
  hasPublishedAtRefreshed,
  detectPotentialDuplicate,
} from '@manhwa-tracker/utils';
import { inspectChapterContent } from '@manhwa-tracker/parser';

const RECHECK_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const MAX_DEEP_RECHECKS_PER_SOURCE = 3;

export interface ExistingChapterRef {
  id: number;
  chapterNum: number;
  title: string | null;
  normalizedUrl: string | null;
  publishedAt: Date | null;
  status: string;
}

export interface EvaluatedScrapedChapters {
  validChapters: any[];
  ignoredSkippedCount: number;
  changedDetectedCount: number;
  duplicateFlaggedCount: number;
}

export interface PreparedChapterInsert {
  manhwaId: number;
  sourceId: number;
  chapterNum: number;
  title: string | null;
  url: string | null;
  normalizedUrl: string;
  status: 'accepted' | 'duplicate_flagged';
  duplicateOfChapterId: number | null;
  contentFingerprint: string;
  correctionNote: string | null;
  publishedAt: Date | null;
}

function matchIgnoredEntry(
  normalizedUrl: string,
  chapterNum: number,
  ignoredList: IgnoredSourceEntryRow[],
): IgnoredSourceEntryRow | undefined {
  return ignoredList.find(
    (entry) =>
      entry.normalizedUrl === normalizedUrl || entry.reportedChapterNum === chapterNum,
  );
}

/**
 * Normalize scraped entries, filter active ignored entries (updating recheck
 * timestamps and flagging changed uploads for manual review), and prepare new
 * chapter rows with duplicate detection.
 */
export async function filterAndPrepareChapters(params: {
  manhwaId: number;
  sourceId: number;
  scrapedChapters: any[];
  existingChapters: ExistingChapterRef[];
  forceFullCheck: boolean;
  correctionRepo: IgnoredEntriesRepository;
}): Promise<{
  validChapters: any[];
  chaptersToInsert: PreparedChapterInsert[];
  ignoredSkippedCount: number;
  changedDetectedCount: number;
  duplicateFlaggedCount: number;
}> {
  const {
    manhwaId,
    sourceId,
    scrapedChapters,
    existingChapters,
    forceFullCheck,
    correctionRepo,
  } = params;

  const activeIgnored = await correctionRepo.getActiveIgnoredForSource(manhwaId, sourceId);
  const existingNums = new Set(existingChapters.map((c) => c.chapterNum));

  const validChapters: any[] = [];
  let ignoredSkippedCount = 0;
  let changedDetectedCount = 0;
  let deepRechecksUsed = 0;

  for (const ch of scrapedChapters) {
    const normalizedUrl = normalizeChapterUrl(ch.url, sourceId, ch.chapterNum);
    const metaFp = computeChapterFingerprint({
      chapterNum: ch.chapterNum,
      title: ch.title ?? null,
      normalizedUrl,
    });

    const ignoredMatch = matchIgnoredEntry(normalizedUrl, ch.chapterNum, activeIgnored);
    if (ignoredMatch) {
      ignoredSkippedCount++;

      // Compare metadata fingerprints only when rejectedFingerprint was also metadata-only (`m:`),
      // or compare content fingerprints (`c:`) strictly against prior `c:` baselines.
      // Pre-ignored entries (`rejFp === null`) capture their initial baseline on first match.
      const rejFp = ignoredMatch.rejectedFingerprint;
      let detectedFp = metaFp;
      let baselineContentFingerprint: string | null = rejFp === null ? metaFp : null;
      const baselineRawUrl: string | null = rejFp === null ? (ch.url ?? null) : null;
      const sameMetaChange =
        rejFp !== null && rejFp.startsWith('m:') && metaFp !== rejFp;
      let changed =
        rejFp !== null &&
        (sameMetaChange ||
          ignoredMatch.reportedChapterNum !== ch.chapterNum ||
          hasPublishedAtRefreshed(ignoredMatch.updatedAt, ch.publishedAt));

      const isDueForDeepRecheck =
        forceFullCheck &&
        deepRechecksUsed < MAX_DEEP_RECHECKS_PER_SOURCE &&
        ch.url &&
        (!ignoredMatch.lastCheckedAt ||
          Date.now() - new Date(ignoredMatch.lastCheckedAt).getTime() >= RECHECK_COOLDOWN_MS);

      if (isDueForDeepRecheck) {
        deepRechecksUsed++;
        const inspected = await inspectChapterContent(ch.url, ch.chapterNum, sourceId, {
          allowRenderedFallback: true,
        });
        if (inspected && inspected.fingerprint.startsWith('c:')) {
          detectedFp = inspected.fingerprint;
          if (!rejFp || rejFp.startsWith('m:')) {
            // Upgrade baseline cleanly on first deep inspection without false-alarming
            baselineContentFingerprint = inspected.fingerprint;
          } else if (inspected.fingerprint !== rejFp) {
            changed = true;
          }
        }
      }

      if (changed && ignoredMatch.status === 'ignored') {
        changedDetectedCount++;
      }

      await correctionRepo.recordRecheckResult(ignoredMatch.id, {
        chapterNum: ch.chapterNum,
        title: ch.title ?? null,
        publishedAt: ch.publishedAt ?? null,
        fingerprint: detectedFp,
        changed: changed && ignoredMatch.status !== 'changed_pending_review',
        baselineContentFingerprint,
        baselineRawUrl,
      });

      // Never auto-insert ignored or changed_pending_review chapters
      continue;
    }

    validChapters.push({ ...ch, _normalizedUrl: normalizedUrl, _fingerprint: metaFp });
  }

  const newRaw = validChapters.filter((c) => !existingNums.has(c.chapterNum));
  let duplicateFlaggedCount = 0;

  const chaptersToInsert: PreparedChapterInsert[] = newRaw.map((ch) => {
    const dupCheck = detectPotentialDuplicate(
      {
        chapterNum: ch.chapterNum,
        title: ch.title ?? null,
        normalizedUrl: ch._normalizedUrl,
        publishedAt: ch.publishedAt ?? null,
      },
      existingChapters,
    );

    const status = dupCheck.isDuplicateCandidate ? 'duplicate_flagged' : 'accepted';
    if (status === 'duplicate_flagged') duplicateFlaggedCount++;

    return {
      manhwaId,
      sourceId,
      chapterNum: ch.chapterNum,
      title: ch.title ?? null,
      url: ch.url ?? null,
      normalizedUrl: ch._normalizedUrl,
      status,
      duplicateOfChapterId: dupCheck.matchedChapterId,
      contentFingerprint: ch._fingerprint,
      correctionNote: dupCheck.reason,
      publishedAt: ch.publishedAt ?? null,
    };
  });

  return {
    validChapters,
    chaptersToInsert,
    ignoredSkippedCount,
    changedDetectedCount,
    duplicateFlaggedCount,
  };
}
