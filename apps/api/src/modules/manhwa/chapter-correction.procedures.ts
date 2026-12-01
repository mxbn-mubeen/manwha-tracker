import { z } from 'zod';
import { publicProcedure } from '../../trpc';
import { toSafeError } from '../../utils/trpc-error';
import { ChapterCorrectionService } from './chapter-correction.service';

const chapterService = new ChapterCorrectionService();

export const chapterCorrectionProcedures = {
  getChapters: publicProcedure
    .input(z.coerce.number().int().positive())
    .query(async ({ input }) => {
      return await chapterService.getChapters(input);
    }),

  deleteChapter: publicProcedure
    .input(z.coerce.number().int().positive())
    .mutation(async ({ input }) => {
      try {
        return await chapterService.deleteChapter(input);
      } catch (err) {
        throw toSafeError(err, 'manhwa.deleteChapter');
      }
    }),

  deleteChaptersBulk: publicProcedure
    .input(z.array(z.coerce.number().int().positive()))
    .mutation(async ({ input }) => {
      try {
        return await chapterService.deleteChaptersBulk(input);
      } catch (err) {
        throw toSafeError(err, 'manhwa.deleteChaptersBulk');
      }
    }),

  getIgnoredEntries: publicProcedure
    .input(z.coerce.number().int().positive())
    .query(async ({ input }) => {
      return await chapterService.getIgnoredEntries(input);
    }),

  getCorrectionHistory: publicProcedure
    .input(z.coerce.number().int().positive())
    .query(async ({ input }) => {
      return await chapterService.getCorrectionHistory(input);
    }),

  ignoreChapterSourceEntry: publicProcedure
    .input(
      z.object({
        chapterId: z.coerce.number().int().positive(),
        reason: z.string().min(1).max(300),
        extraSourceIds: z.array(z.coerce.number().int().positive()).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        return await chapterService.ignoreChapterSourceEntry(
          input.chapterId,
          input.reason,
          input.extraSourceIds,
        );
      } catch (err) {
        throw toSafeError(err, 'manhwa.ignoreChapterSourceEntry');
      }
    }),

  ignoreChaptersBulk: publicProcedure
    .input(
      z.object({
        chapterIds: z.array(z.coerce.number().int().positive()).min(1),
        reason: z.string().min(1).max(300),
        extraSourceIds: z.array(z.coerce.number().int().positive()).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        return await chapterService.ignoreChaptersBulk(
          input.chapterIds,
          input.reason,
          input.extraSourceIds,
        );
      } catch (err) {
        throw toSafeError(err, 'manhwa.ignoreChaptersBulk');
      }
    }),

  correctChapterNumber: publicProcedure
    .input(
      z.object({
        chapterId: z.coerce.number().int().positive(),
        newChapterNum: z.number().min(0).max(50000),
        conflictStrategy: z
          .enum(['fail', 'replace_existing', 'mark_existing_duplicate'])
          .default('fail'),
        reason: z.string().max(300).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        return await chapterService.correctChapterNumber(
          input.chapterId,
          input.newChapterNum,
          input.conflictStrategy,
          input.reason,
        );
      } catch (err) {
        throw toSafeError(err, 'manhwa.correctChapterNumber');
      }
    }),

  markChapterDuplicate: publicProcedure
    .input(
      z.object({
        chapterId: z.coerce.number().int().positive(),
        targetChapterNum: z.number().min(0).max(50000),
        alsoIgnoreSource: z.boolean().default(true),
        reason: z.string().max(300).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        return await chapterService.markChapterDuplicate(
          input.chapterId,
          input.targetChapterNum,
          input.alsoIgnoreSource,
          input.reason,
        );
      } catch (err) {
        throw toSafeError(err, 'manhwa.markChapterDuplicate');
      }
    }),

  resolveDuplicateFlag: publicProcedure
    .input(
      z.object({
        chapterId: z.coerce.number().int().positive(),
        resolution: z.enum(['accept', 'remove_and_ignore']),
        reason: z.string().max(300).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        return await chapterService.resolveDuplicateFlag(
          input.chapterId,
          input.resolution,
          input.reason,
        );
      } catch (err) {
        throw toSafeError(err, 'manhwa.resolveDuplicateFlag');
      }
    }),

  reviewIgnoredEntry: publicProcedure
    .input(
      z.object({
        id: z.coerce.number().int().positive(),
        action: z.enum(['restore', 'keep_ignored', 'remove_rejection']),
        reason: z.string().max(300).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        return await chapterService.reviewIgnoredEntry(input.id, input.action, input.reason);
      } catch (err) {
        throw toSafeError(err, 'manhwa.reviewIgnoredEntry');
      }
    }),

  reviewIgnoredEntriesBulk: publicProcedure
    .input(
      z.object({
        ids: z.array(z.coerce.number().int().positive()).min(1),
        action: z.enum(['restore', 'keep_ignored', 'remove_rejection']),
        reason: z.string().max(300).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        return await chapterService.reviewIgnoredEntriesBulk(
          input.ids,
          input.action,
          input.reason,
        );
      } catch (err) {
        throw toSafeError(err, 'manhwa.reviewIgnoredEntriesBulk');
      }
    }),

  recheckIgnoredEntry: publicProcedure
    .input(z.coerce.number().int().positive())
    .mutation(async ({ input }) => {
      try {
        return await chapterService.recheckIgnoredEntry(input);
      } catch (err) {
        throw toSafeError(err, 'manhwa.recheckIgnoredEntry');
      }
    }),
};
