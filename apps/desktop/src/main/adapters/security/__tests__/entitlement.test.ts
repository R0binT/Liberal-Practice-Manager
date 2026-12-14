jest.mock('electron', () => ({
  app: { isPackaged: false },
}));

jest.mock('../../../persistence', () => ({
  persistence: {
    getMetaValue: jest.fn(),
    setMetaValue: jest.fn(),
  },
}));

import { app } from 'electron';

import {
  CommercialFeatureKey,
  CommercialPaymentModel,
  CommercialTier,
} from '../../../../shared/types';
import { persistence } from '../../../persistence';
import {
  COMMERCIAL_FEATURE_REQUIRED_USER_MESSAGE,
  COMMERCIAL_LICENSE_META_KEY,
  ensureEntitled,
  persistMainCommercialAccessSnapshot,
  readMainCommercialAccessSnapshot,
} from '../entitlement';

const getMetaValue = persistence.getMetaValue as jest.MockedFunction<
  typeof persistence.getMetaValue
>;
const setMetaValue = persistence.setMetaValue as jest.MockedFunction<
  typeof persistence.setMetaValue
>;

describe('commercial entitlement (main)', () => {
  beforeEach(() => {
    getMetaValue.mockReset();
    setMetaValue.mockReset();
    (app as { isPackaged: boolean }).isPackaged = false;
  });

  it('defaults to free when no meta snapshot exists', () => {
    getMetaValue.mockReturnValue(undefined);
    const snapshot = readMainCommercialAccessSnapshot();
    expect(snapshot.tier).toBe(CommercialTier.FREE);
    expect(snapshot.entitledFeatures).toContain(CommercialFeatureKey.CORE_PATIENTS);
    expect(() => ensureEntitled(CommercialFeatureKey.ADVANCED_SYNC)).toThrow(
      COMMERCIAL_FEATURE_REQUIRED_USER_MESSAGE
    );
  });

  it('allows Pro features when snapshot entitles them', () => {
    getMetaValue.mockReturnValue(
      JSON.stringify({
        tier: CommercialTier.PRO,
        paymentModel: CommercialPaymentModel.LIFETIME,
        isEnforcementEnabled: true,
        entitledFeatures: Object.values(CommercialFeatureKey),
        verificationSource: 'license-server',
        licenseToken: 'tok',
      })
    );
    expect(() => ensureEntitled(CommercialFeatureKey.ADVANCED_SYNC)).not.toThrow();
  });

  it('rejects offline-dev snapshots in packaged builds', () => {
    (app as { isPackaged: boolean }).isPackaged = true;
    getMetaValue.mockReturnValue(
      JSON.stringify({
        tier: CommercialTier.PRO,
        paymentModel: CommercialPaymentModel.LIFETIME,
        isEnforcementEnabled: true,
        entitledFeatures: Object.values(CommercialFeatureKey),
        verificationSource: 'offline-dev-key',
        licenseToken: 'offline-dev-license-token',
      })
    );
    expect(() => ensureEntitled(CommercialFeatureKey.ADVANCED_SYNC)).toThrow(
      COMMERCIAL_FEATURE_REQUIRED_USER_MESSAGE
    );
  });

  it('persists a valid snapshot to meta', () => {
    const input = {
      tier: CommercialTier.PRO,
      paymentModel: CommercialPaymentModel.SUBSCRIPTION,
      isEnforcementEnabled: true,
      entitledFeatures: [CommercialFeatureKey.ADVANCED_SYNC],
      verificationSource: 'license-server' as const,
      licenseToken: 'abc',
    };
    const saved = persistMainCommercialAccessSnapshot(input);
    expect(setMetaValue).toHaveBeenCalledWith(COMMERCIAL_LICENSE_META_KEY, JSON.stringify(saved));
  });
});
