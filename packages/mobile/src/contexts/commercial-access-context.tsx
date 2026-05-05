import {
  CommercialFeatureKey,
  CommercialPaymentModel,
  CommercialTier,
  type CommercialAccessSnapshot,
} from '@practice-manager/shared';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';

import {
  activateLicenseMobile,
  canAccessPathname,
  clearCommercialLicenseMobile,
  DEFAULT_COMMERCIAL_ACCESS_SNAPSHOT,
  loadCommercialAccessSnapshot,
  saveCommercialPreviewSnapshot,
  verifyLicenseMobile,
} from '@/lib/commercial-access-storage';

type CommercialAccessContextValue = Readonly<{
  snapshot: CommercialAccessSnapshot;
  isHydrated: boolean;
  refresh: () => Promise<void>;
  canAccessPath: (pathname: string) => boolean;
  activateLicense: (licenseKey: string) => Promise<void>;
  verifyLicense: () => Promise<void>;
  clearLicense: () => Promise<void>;
  setPreviewFree: () => Promise<void>;
  setPreviewPro: () => Promise<void>;
}>;

const CommercialAccessContext = createContext<CommercialAccessContextValue | null>(null);

export const CommercialAccessProvider = (props: { readonly children: ReactNode }): ReactElement => {
  const [snapshot, setSnapshot] = useState<CommercialAccessSnapshot>(DEFAULT_COMMERCIAL_ACCESS_SNAPSHOT);
  const [isHydrated, setIsHydrated] = useState(false);

  const refresh = useCallback(async (): Promise<void> => {
    const next = await loadCommercialAccessSnapshot();
    setSnapshot(next);
    setIsHydrated(true);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const canAccessPath = useCallback(
    (pathname: string): boolean => canAccessPathname(snapshot, pathname),
    [snapshot]
  );

  const activateLicense = useCallback(async (licenseKey: string): Promise<void> => {
    const next = await activateLicenseMobile(licenseKey);
    setSnapshot(next);
  }, []);

  const verifyLicense = useCallback(async (): Promise<void> => {
    await verifyLicenseMobile();
    const next = await loadCommercialAccessSnapshot();
    setSnapshot(next);
  }, []);

  const clearLicense = useCallback(async (): Promise<void> => {
    await clearCommercialLicenseMobile();
    await refresh();
  }, [refresh]);

  const setPreviewFree = useCallback(async (): Promise<void> => {
    await saveCommercialPreviewSnapshot({
      tier: CommercialTier.FREE,
      paymentModel: CommercialPaymentModel.NOT_CONFIGURED,
      isEnforcementEnabled: true,
      entitledFeatures: [
        CommercialFeatureKey.CORE_PATIENTS,
        CommercialFeatureKey.CORE_APPOINTMENTS,
      ],
      verificationSource: 'local-preview',
    });
    await refresh();
  }, [refresh]);

  const setPreviewPro = useCallback(async (): Promise<void> => {
    await saveCommercialPreviewSnapshot({
      tier: CommercialTier.PRO,
      paymentModel: CommercialPaymentModel.NOT_CONFIGURED,
      isEnforcementEnabled: false,
      entitledFeatures: Object.values(CommercialFeatureKey),
      verificationSource: 'local-preview',
    });
    await refresh();
  }, [refresh]);

  const value = useMemo(
    (): CommercialAccessContextValue => ({
      snapshot,
      isHydrated,
      refresh,
      canAccessPath,
      activateLicense,
      verifyLicense,
      clearLicense,
      setPreviewFree,
      setPreviewPro,
    }),
    [
      snapshot,
      isHydrated,
      refresh,
      canAccessPath,
      activateLicense,
      verifyLicense,
      clearLicense,
      setPreviewFree,
      setPreviewPro,
    ]
  );

  return (
    <CommercialAccessContext.Provider value={value}>{props.children}</CommercialAccessContext.Provider>
  );
};

export const useCommercialAccess = (): CommercialAccessContextValue => {
  const ctx = useContext(CommercialAccessContext);
  if (ctx == null) {
    throw new Error('useCommercialAccess must be used within CommercialAccessProvider');
  }
  return ctx;
};
