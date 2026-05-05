import React, { createContext, useCallback, useContext, useMemo, useState, type ReactElement } from 'react';

export type SessionGateContextValue = Readonly<{
  isAppUnlocked: boolean;
  unlockApp: () => void;
  lockApp: () => void;
}>;

const SessionGateContext = createContext<SessionGateContextValue | null>(null);

export const SessionGateProvider = (props: { readonly children: React.ReactNode }): ReactElement => {
  const [isAppUnlocked, setIsAppUnlocked] = useState<boolean>(false);
  const unlockApp = useCallback((): void => {
    setIsAppUnlocked(true);
  }, []);
  const lockApp = useCallback((): void => {
    setIsAppUnlocked(false);
  }, []);
  const value = useMemo<SessionGateContextValue>(
    () => ({
      isAppUnlocked,
      unlockApp,
      lockApp,
    }),
    [isAppUnlocked, unlockApp, lockApp]
  );
  return <SessionGateContext.Provider value={value}>{props.children}</SessionGateContext.Provider>;
};

export const useSessionGate = (): SessionGateContextValue => {
  const ctx = useContext(SessionGateContext);
  if (ctx == null) {
    throw new Error('useSessionGate must be used within SessionGateProvider');
  }
  return ctx;
};
