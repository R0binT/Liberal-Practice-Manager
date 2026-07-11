import React, { createContext, useContext } from 'react';

import type { CommercialAccessSnapshot } from '../../shared/types';
import type { ViewName } from '../../shared/types/common';

export interface AppShellContextValue {
  readonly commercialAccess: CommercialAccessSnapshot;
  /** Gated navigation to a primary section; closes mobile drawer when used from the sidebar. */
  readonly navigateToView: (view: ViewName) => void;
  readonly navigateToPatientDetail: (patientId: number) => void;
  readonly openPatientModal: (patientId: number | null) => void;
  readonly closePatientModal: () => void;
  readonly onPatientFormSaved: () => void;
  readonly patientModalOpen: boolean;
  readonly editingPatientId: number | null;
  readonly refreshDetailKey: number;
  /** Bumps when patient data changes globally (create/edit/import/delete). */
  readonly patientsListRefreshKey: number;
  readonly refreshPatientsList: () => void;
  readonly handleLockSession: () => Promise<void>;
  readonly isSessionLockDisabled: boolean;
  readonly isViewportNarrow: boolean;
  readonly isMobileDrawerOpen: boolean;
  readonly setMobileDrawerOpen: (open: boolean) => void;
  readonly topBarActions: React.ReactNode;
  readonly setTopBarActions: (actions: React.ReactNode) => void;
}

const AppShellContext = createContext<AppShellContextValue | null>(null);

export const AppShellProvider: React.FC<{
  readonly value: AppShellContextValue;
  readonly children: React.ReactNode;
}> = ({ value, children }) => {
  return <AppShellContext.Provider value={value}>{children}</AppShellContext.Provider>;
};

export const useAppShell = (): AppShellContextValue => {
  const ctx = useContext(AppShellContext);
  if (!ctx) {
    throw new Error('useAppShell must be used within AppShellProvider');
  }
  return ctx;
};
