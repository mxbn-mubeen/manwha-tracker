import { z } from 'zod';
import { createTRPCRouter, publicProcedure } from '../../trpc';
import { ManhwaService } from './manhwa.service';
import { toSafeError } from '../../utils/trpc-error';
import { isSafeUrl } from '@manhwa-tracker/parser';
import { chapterCorrectionProcedures } from './chapter-correction.procedures';
import { createSourceManagementProcedures } from './source-management.procedures';

const service = new ManhwaService();

export const manhwaRouter = createTRPCRouter({
  getAll: publicProcedure.query(async ({ ctx }) => {
    return await service.getAll(ctx.userId);
  }),

  addFromUrl: publicProcedure
    .input(z.object({ url: z.string().url().refine(isSafeUrl, { message: "Invalid or restricted URL hostname" }) }))
    .mutation(async ({ input }) => {
      try {
        return await service.addFromUrl(input.url);
      } catch (err) {
        throw toSafeError(err, 'manhwa.addFromUrl');
      }
    }),

  create: publicProcedure
    .input(z.object({
      title: z.string().min(1),
      coverUrl: z.string().max(7500000).optional(),
      description: z.string().optional(),
      genres: z.array(z.string()).optional(),
      status: z.enum(['ongoing', 'completed', 'hiatus', 'dropped']).optional(),
      lastChapter: z.number().optional(),
      latestChapter: z.number().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      try {
        return await service.create({ ...input, userId: ctx.userId });
      } catch (err) {
        throw toSafeError(err, 'manhwa.create');
      }
    }),

  update: publicProcedure
    .input(z.object({
      id: z.coerce.number().int().positive(),
      title: z.string().min(1).optional(),
      coverUrl: z.string().max(7500000).optional(),
      description: z.string().optional(),
      genres: z.array(z.string()).optional(),
    }))
    .mutation(async ({ input }) => {
      const { id, ...data } = input;
      try {
        return await service.update(id, data);
      } catch (err) {
        throw toSafeError(err, 'manhwa.update');
      }
    }),

  updateStatus: publicProcedure
    .input(z.object({
      id: z.coerce.number().int().positive(),
      status: z.enum(['ongoing', 'completed', 'hiatus', 'dropped']),
    }))
    .mutation(async ({ input }) => {
      try {
        return await service.updateStatus(input.id, input.status);
      } catch (err) {
        throw toSafeError(err, 'manhwa.updateStatus');
      }
    }),

  updateLatestChapter: publicProcedure
    .input(z.object({
      id: z.coerce.number().int().positive(),
      chapterNum: z.number().positive(),
    }))
    .mutation(async ({ input }) => {
      try {
        return await service.setLatestChapter(input.id, input.chapterNum);
      } catch (err) {
        throw toSafeError(err, 'manhwa.updateLatestChapter');
      }
    }),

  getById: publicProcedure
    .input(z.coerce.number().int().positive())
    .query(async ({ input, ctx }) => {
      return await service.getById(input, ctx.userId);
    }),

  updateProgress: publicProcedure
    .input(z.object({
      manhwaId: z.coerce.number().int().positive(),
      chapter: z.number()
    }))
    .mutation(async ({ input, ctx }) => {
      if (!ctx.userId) {
        throw new Error('Authentication required to update reading progress');
      }
      try {
        return await service.updateProgress(input.manhwaId, input.chapter, ctx.userId);
      } catch (err) {
        throw toSafeError(err, 'manhwa.updateProgress');
      }
    }),

  startTracking: publicProcedure
    .input(z.object({
      manhwaId: z.coerce.number().int().positive(),
    }))
    .mutation(async ({ input, ctx }) => {
      if (!ctx.userId) {
        throw new Error('Authentication required to track manhwa');
      }
      try {
        return await service.startTracking(input.manhwaId, ctx.userId);
      } catch (err) {
        throw toSafeError(err, 'manhwa.startTracking');
      }
    }),

  stopTracking: publicProcedure
    .input(z.object({
      manhwaId: z.coerce.number().int().positive(),
    }))
    .mutation(async ({ input, ctx }) => {
      if (!ctx.userId) {
        throw new Error('Authentication required to stop tracking manhwa');
      }
      try {
        return await service.stopTracking(input.manhwaId, ctx.userId);
      } catch (err) {
        throw toSafeError(err, 'manhwa.stopTracking');
      }
    }),

  updateTrackingStatus: publicProcedure
    .input(z.object({
      manhwaId: z.coerce.number().int().positive(),
      status: z.enum(['reading', 'completed', 'on_hold', 'dropped', 'plan_to_read']),
    }))
    .mutation(async ({ input, ctx }) => {
      if (!ctx.userId) {
        throw new Error('Authentication required to update reading status');
      }
      try {
        return await service.updateTrackingStatus(input.manhwaId, ctx.userId, input.status);
      } catch (err) {
        throw toSafeError(err, 'manhwa.updateTrackingStatus');
      }
    }),

  delete: publicProcedure
    .input(z.coerce.number().int().positive())
    .mutation(async ({ input }) => {
      try {
        return await service.delete(input);
      } catch (err) {
        throw toSafeError(err, 'manhwa.delete');
      }
    }),

  recover: publicProcedure
    .input(z.coerce.number().int().positive())
    .mutation(async ({ input }) => {
      try {
        return await service.recover(input);
      } catch (err) {
        throw toSafeError(err, 'manhwa.recover');
      }
    }),

  getDeleted: publicProcedure
    .query(async () => {
      return await service.getDeleted();
    }),

  ...createSourceManagementProcedures(service),

  ...chapterCorrectionProcedures,
});
