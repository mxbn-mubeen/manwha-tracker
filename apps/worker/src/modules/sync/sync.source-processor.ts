import { SyncRepository, IgnoredEntriesRepository } from "@manhwa-tracker/database";
import type { SyncResult, SyncSourceRow } from "@manhwa-tracker/shared";
import { getAdapter, ASURA_CANONICAL_URL } from "@manhwa-tracker/parser";
import { type SourceOutcome, humanizeSourceName, describeSourceError, formatDuration } from "./sync.utils";
import { filterAndPrepareChapters, type ExistingChapterRef } from "./sync.chapter-filter";

const correctionRepo = new IgnoredEntriesRepository();

export async function processSingleSource(
  source: any,
  existingMax: number,
  existingChapters: ExistingChapterRef[],
  repo: SyncRepository,
  result: SyncResult,
  updatedManhwaIds: Set<number>,
  lines: string[],
  forceFullCheck: boolean = false
): Promise<{ outcome: SourceOutcome; isWinner: boolean }> {
  let outcome: SourceOutcome;
  const startMs = Date.now();
  let isWinner = false;

  try {
    const { isSafeUrl } = await import("@manhwa-tracker/parser");
    if (!isSafeUrl(source.url)) {
      throw new Error(`SSRF Prevention: URL rejected (${source.url})`);
    }
    const adapter = getAdapter(source.adapterKey, source.url);
    let timeoutId: NodeJS.Timeout;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(
        () => reject(new Error("Sync operation timed out after 60 seconds.")),
        60000
      );
    });

    let chapters: any[] = [];
    try {
      const fetchPromise = adapter.chapterList(source.url);
      fetchPromise.catch(() => {});
      chapters = await Promise.race([fetchPromise, timeoutPromise]);
    } finally {
      clearTimeout(timeoutId!);
    }

    if (chapters.length === 0) {
      outcome = {
        manhwaId: source.manhwaId,
        sourceUrl: source.url,
        manhwaTitle: source.manhwaTitle,
        status: "error",
        chaptersFound: 0,
        maxChapterNum: 0,
        newChapters: 0,
        reason:
          "Got a response but found no chapters — site may be blocking the request.",
        durationMs: Date.now() - startMs,
      };
    } else {
      const {
        validChapters,
        chaptersToInsert,
        ignoredSkippedCount,
        changedDetectedCount,
        duplicateFlaggedCount,
      } = await filterAndPrepareChapters({
        manhwaId: source.manhwaId,
        sourceId: source.sourceId,
        scrapedChapters: chapters,
        existingChapters,
        forceFullCheck,
        correctionRepo,
      });

      if (ignoredSkippedCount > 0) {
        lines.push(`Ignored filtered: ${ignoredSkippedCount}`);
      }
      if (changedDetectedCount > 0) {
        lines.push(`Changed ignored uploads flagged for review: ${changedDetectedCount}`);
      }
      if (duplicateFlaggedCount > 0) {
        lines.push(`Potential duplicates flagged: ${duplicateFlaggedCount}`);
      }

      if (validChapters.length === 0) {
        outcome = {
          manhwaId: source.manhwaId,
          sourceUrl: source.url,
          manhwaTitle: source.manhwaTitle,
          status: "success",
          chaptersFound: chapters.length,
          maxChapterNum: 0,
          newChapters: 0,
          reason: ignoredSkippedCount > 0 ? `Filtered ${ignoredSkippedCount} ignored source entries` : null,
          durationMs: Date.now() - startMs,
        };
      } else {
        const maxChapter = Math.max(...validChapters.map((c: any) => c.chapterNum));
        const REGRESSION_THRESHOLD = 0.5;

        if (
          existingMax > 0 &&
          validChapters.length > 0 &&
          maxChapter < existingMax * REGRESSION_THRESHOLD
        ) {
          outcome = {
            manhwaId: source.manhwaId,
            sourceUrl: source.url,
            manhwaTitle: source.manhwaTitle,
            status: "error",
            chaptersFound: validChapters.length,
            maxChapterNum: maxChapter,
            newChapters: 0,
            reason: `Detected chapter ${maxChapter} but ${existingMax} chapters already exist for this manhwa — likely a parsing failure, skipped this result.`,
            durationMs: Date.now() - startMs,
          };
        } else {
          let insertedCount = 0;
          if (chaptersToInsert.length > 0) {
            insertedCount = await repo.insertChaptersBulk(chaptersToInsert);
            const canonicalInserted = chaptersToInsert.filter((c) => c.status === "accepted").length;

            if (insertedCount > 0) {
              result.newChapters += insertedCount;
              if (canonicalInserted > 0 && !updatedManhwaIds.has(source.manhwaId)) {
                updatedManhwaIds.add(source.manhwaId);
                await repo.touchManhwaUpdatedAt(source.manhwaId);
              }
            }
          }

          await repo.updateSourceSyncStatus(source.sourceId, maxChapter);

          const canonicalUrl = (chapters as any)[ASURA_CANONICAL_URL] as string | undefined;
          if (canonicalUrl && canonicalUrl !== source.url && canonicalUrl.startsWith("https://asurascans.com/comics/")) {
            await repo.updateSourceUrl(source.sourceId, canonicalUrl);
            console.log(
              `[sync] 🔄 Healed stale Asura URL for source ${source.sourceId}\n` +
              `Old URL\n${source.url}\nNew URL\n${canonicalUrl}\n✅ DB updated`
            );
          }

          const noteParts: string[] = [];
          if (changedDetectedCount > 0) noteParts.push(`${changedDetectedCount} changed ignored entry pending review`);
          if (duplicateFlaggedCount > 0) noteParts.push(`${duplicateFlaggedCount} potential duplicate(s) flagged`);

          outcome = {
            manhwaId: source.manhwaId,
            sourceUrl: source.url,
            manhwaTitle: source.manhwaTitle,
            status: "success",
            chaptersFound: validChapters.length,
            maxChapterNum: maxChapter,
            newChapters: insertedCount,
            reason: noteParts.length > 0 ? noteParts.join("; ") : null,
            durationMs: Date.now() - startMs,
          };

          if (maxChapter > existingMax && insertedCount > 0) {
            isWinner = true;
          }
        }
      }
    }
  } catch (err) {
    const isBlocked = err instanceof Error && err.name === "CloudflareBlockedError";
    outcome = {
      manhwaId: source.manhwaId,
      sourceUrl: source.url,
      manhwaTitle: source.manhwaTitle,
      status: isBlocked ? "blocked" : "error",
      chaptersFound: 0,
      maxChapterNum: 0,
      newChapters: 0,
      reason: describeSourceError(err),
      durationMs: Date.now() - startMs,
    };
  }

  const durationLabel = formatDuration(outcome.durationMs);
  lines.push(`Source: ${humanizeSourceName(outcome.sourceUrl)}`);
  if (outcome.status === "success") {
    if (outcome.newChapters > 0) {
      lines.push(`Found: ${outcome.chaptersFound}`);
      lines.push(`New: +${outcome.newChapters}`);
      lines.push(`Status: ✓ New chapters (${durationLabel})`);
    } else {
      lines.push(`Status: ✓ No new chapters (${durationLabel})`);
    }
  } else if (outcome.status === "blocked") {
    lines.push(`Status: ✗ Blocked (${durationLabel})`);
    if (outcome.reason) lines.push(`Reason: ${outcome.reason}`);
  } else {
    const isRegressionRejection = outcome.reason?.includes("likely a parsing failure") ?? false;
    lines.push(`Status: ✗ ${isRegressionRejection ? "Parsing issue" : "Issue"} (${durationLabel})`);
    if (outcome.reason) lines.push(`Reason: ${outcome.reason}`);
    if (isRegressionRejection) lines.push("Action: Result rejected");
  }

  const rowStatus: SyncSourceRow["status"] =
    outcome.status === "blocked" ? "failed"
      : outcome.status === "error" ? "issue"
        : outcome.newChapters > 0 ? "new" : "no_new";

  result.rows.push({
    source: humanizeSourceName(outcome.sourceUrl),
    manhwaId: outcome.manhwaId,
    manhwaTitle: outcome.manhwaTitle,
    chapterFound: outcome.status === "success" ? outcome.chaptersFound : null,
    status: rowStatus,
    reason: outcome.reason || null,
    durationMs: outcome.durationMs,
  });

  return { outcome, isWinner };
}
