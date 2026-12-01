import { trpc } from '@/lib/trpc';
import { toast } from 'sonner';

/**
 * Optimistic mutations for tracking opt-in, reading status updates, and
 * chapter progress on the Manhwa Detail page.
 */
export function useManhwaDetailMutations(
  numericId: number,
  setLocalChapter: (ch: number) => void,
) {
  const utils = trpc.useUtils();

  const startTrackingMutation = trpc.manhwa.startTracking.useMutation({
    onMutate: async () => {
      await utils.manhwa.getById.cancel(numericId);
      const previous = utils.manhwa.getById.getData(numericId);
      utils.manhwa.getById.setData(numericId, (old: any) =>
        old
          ? {
              ...old,
              progress: {
                ...old.progress,
                id: old.progress?.id || 1,
                isTracking: true,
                status: 'reading',
                lastChapter: old.progress?.lastChapter ?? 0,
                latestChapter: old.progress?.latestChapter ?? 0,
                isCompleted: false,
                lastReadAt: new Date(),
              },
            }
          : old,
      );
      return { previous };
    },
    onError: (_err, _vars, ctx) => {
      toast.error('Failed to start tracking');
      if (ctx?.previous) utils.manhwa.getById.setData(numericId, ctx.previous);
    },
    onSuccess: () => {
      toast.success('Added to your reading list!');
      utils.manhwa.getById.invalidate(numericId, { refetchType: 'none' });
      utils.manhwa.getAll.invalidate(undefined, { refetchType: 'none' });
    },
  });

  const stopTrackingMutation = trpc.manhwa.stopTracking.useMutation({
    onMutate: async () => {
      await utils.manhwa.getById.cancel(numericId);
      const previous = utils.manhwa.getById.getData(numericId);
      utils.manhwa.getById.setData(numericId, (old: any) =>
        old
          ? {
              ...old,
              progress: {
                ...old.progress,
                isTracking: false,
                status: null,
              },
            }
          : old,
      );
      return { previous };
    },
    onError: (_err, _vars, ctx) => {
      toast.error('Failed to remove from reading list');
      if (ctx?.previous) utils.manhwa.getById.setData(numericId, ctx.previous);
    },
    onSuccess: () => {
      toast.success('Removed from your reading list');
      utils.manhwa.getById.invalidate(numericId, { refetchType: 'none' });
      utils.manhwa.getAll.invalidate(undefined, { refetchType: 'none' });
    },
  });

  const updateStatusMutation = trpc.manhwa.updateTrackingStatus.useMutation({
    onMutate: async ({ status }) => {
      await utils.manhwa.getById.cancel(numericId);
      const previous = utils.manhwa.getById.getData(numericId);
      utils.manhwa.getById.setData(numericId, (old: any) =>
        old
          ? {
              ...old,
              progress: {
                ...old.progress,
                status,
                isTracking: true,
                isCompleted: status === 'completed',
              },
            }
          : old,
      );
      return { previous };
    },
    onError: (_err, _vars, ctx) => {
      toast.error('Failed to update status');
      if (ctx?.previous) utils.manhwa.getById.setData(numericId, ctx.previous);
    },
    onSuccess: () => {
      toast.success('Reading status updated');
      utils.manhwa.getById.invalidate(numericId, { refetchType: 'none' });
      utils.manhwa.getAll.invalidate(undefined, { refetchType: 'none' });
    },
  });

  const updateProgressMutation = trpc.manhwa.updateProgress.useMutation({
    onMutate: async ({ chapter }) => {
      await utils.manhwa.getById.cancel(numericId);
      const previous = utils.manhwa.getById.getData(numericId);
      utils.manhwa.getById.setData(numericId, (old: any) =>
        old
          ? {
              ...old,
              progress: {
                ...old.progress,
                lastChapter: chapter,
                latestChapter: old.progress?.latestChapter ?? 0,
                lastReadAt: new Date(),
              },
            }
          : old,
      );
      return { previous };
    },
    onError: (_err, _vars, ctx) => {
      toast.error('Failed to update progress');
      if (ctx?.previous) utils.manhwa.getById.setData(numericId, ctx.previous);
      setLocalChapter(ctx?.previous?.progress?.lastChapter ?? 0);
    },
    onSuccess: () => {
      utils.manhwa.getAll.invalidate(undefined, { refetchType: 'none' });
    },
  });

  return {
    startTrackingMutation,
    stopTrackingMutation,
    updateStatusMutation,
    updateProgressMutation,
  };
}
