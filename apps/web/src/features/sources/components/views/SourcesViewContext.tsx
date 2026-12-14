import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { ManhwaGroup } from './ManhwaSourcesView';
import { ManageSourcesModal } from '../modals/ManageSourcesModal';

interface SourcesViewContextValue {
  openManageModal: (group: ManhwaGroup) => void;
  closeManageModal: () => void;
}

const SourcesViewContext = createContext<SourcesViewContextValue | null>(null);

/** Provides centralized ManageSourcesModal state to ManhwaSourcesView subviews. */
export function SourcesViewProvider({ children }: { children: ReactNode }) {
  const [modalGroup, setModalGroup] = useState<ManhwaGroup | null>(null);

  const openManageModal = useCallback((group: ManhwaGroup) => setModalGroup(group), []);
  const closeManageModal = useCallback(() => setModalGroup(null), []);

  const value = useMemo(
    () => ({ openManageModal, closeManageModal }),
    [openManageModal, closeManageModal],
  );

  return (
    <SourcesViewContext.Provider value={value}>
      {children}
      {modalGroup && (
        <ManageSourcesModal group={modalGroup} onClose={closeManageModal} />
      )}
    </SourcesViewContext.Provider>
  );
}

/** Reads centralized ManageSourcesModal controls from the enclosing SourcesViewProvider. */
export function useSourcesViewContext(): SourcesViewContextValue {
  const ctx = useContext(SourcesViewContext);
  if (!ctx) {
    throw new Error('useSourcesViewContext must be used inside SourcesViewProvider');
  }
  return ctx;
}
