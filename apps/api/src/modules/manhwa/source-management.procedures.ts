import { z } from 'zod';
import { publicProcedure } from '../../trpc';
import { toSafeError } from '../../utils/trpc-error';
import { isSafeUrl } from '@manhwa-tracker/parser';
import { ManhwaService } from './manhwa.service';

export function createSourceManagementProcedures(service: ManhwaService) {
  return {
    addSource: publicProcedure
      .input(
        z
          .object({
            manhwaId: z.coerce.number().int().positive(),
            url: z.string().min(1),
            type: z.enum(['telegram', 'website']),
          })
          .superRefine((data, ctx) => {
            const isTelegramFormat = data.url.startsWith('@') || data.url.includes('t.me');
            if (data.type === 'telegram' && !isTelegramFormat) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: 'Telegram source must be a @channel or t.me URL',
                path: ['url'],
              });
            }
            if (data.type === 'website' && isTelegramFormat) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: 'Website source cannot be a Telegram URL',
                path: ['url'],
              });
            }
            if (data.type === 'website' && !data.url.startsWith('http')) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: 'Website source must be a valid HTTP URL',
                path: ['url'],
              });
            } else if (data.type === 'website' && !isSafeUrl(data.url)) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: 'Invalid or restricted URL hostname',
                path: ['url'],
              });
            }
          }),
      )
      .mutation(async ({ input }) => {
        try {
          return await service.addSource(input.manhwaId, input.url, input.type);
        } catch (err) {
          throw toSafeError(err, 'manhwa.addSource');
        }
      }),

    removeSource: publicProcedure
      .input(
        z.object({
          manhwaId: z.coerce.number().int().positive(),
          url: z.string().min(1),
        }),
      )
      .mutation(async ({ input }) => {
        try {
          return await service.removeSource(input.manhwaId, input.url);
        } catch (err) {
          throw toSafeError(err, 'manhwa.removeSource');
        }
      }),

    getAllSources: publicProcedure.query(async () => {
      return await service.getAllSources();
    }),

    updateSourceUrl: publicProcedure
      .input(
        z
          .object({
            id: z.coerce.number().int().positive(),
            url: z.string().min(1),
          })
          .superRefine((data, ctx) => {
            if (data.url.startsWith('http') || data.url.startsWith('@') || data.url.includes('t.me')) {
              return;
            }
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Must be a valid HTTP or Telegram URL',
              path: ['url'],
            });
          }),
      )
      .mutation(async ({ input }) => {
        try {
          return await service.updateSourceUrl(input.id, input.url);
        } catch (err) {
          throw toSafeError(err, 'manhwa.updateSourceUrl');
        }
      }),

    getTelegramCount: publicProcedure.query(async () => {
      return await service.getTelegramCount();
    }),

    redetectAdapterKeys: publicProcedure.mutation(async () => {
      try {
        return await service.redetectAllAdapterKeys();
      } catch (err) {
        throw toSafeError(err, 'manhwa.redetectAdapterKeys');
      }
    }),
  };
}
