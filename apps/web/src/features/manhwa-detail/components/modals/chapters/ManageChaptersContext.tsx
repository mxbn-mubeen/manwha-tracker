import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { trpc } from '@/lib/trpc';

interface ManageChaptersContextValue {
  manhwaId: number;
  invalidateAll: () => void;
}

const ManageChaptersContext = createContext<ManageChaptersContextValue | null>(null);

/** Provides manhwaId and shared tRPC cache invalidation to ManageChaptersSection children. */
export function ManageChaptersProvider({
  manhwaId,
  children,
}: {
  manhwaId: number;
  children: ReactNode;
}) {
  const utils = trpc.useUtils();

  const invalidateAll = useCallback(() => {
    utils.manhwa.getChapters.invalidate(manhwaId);
    utils.manhwa.getIgnoredEntries.invalidate(manhwaId);
    utils.manhwa.getCorrectionHistory.invalidate(manhwaId);
    utils.manhwa.getById.invalidate(manhwaId);
    utils.manhwa.getAll.invalidate();
  }, [utils, manhwaId]);

  const value = useMemo(() => ({ manhwaId, invalidateAll }), [manhwaId, invalidateAll]);

  return (
    <ManageChaptersContext.Provider value={value}>
      {children}
    </ManageChaptersContext.Provider>
  );
}

/** Reads manhwaId and shared cache invalidation from the enclosing ManageChaptersProvider. */
export function useManageChaptersContext(): ManageChaptersContextValue {
  const ctx = useContext(ManageChaptersContext);
  if (!ctx) {
    throw new Error('useManageChaptersContext must be used inside ManageChaptersProvider');
  }
  return ctx;
}
