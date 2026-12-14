import { app } from 'electron';

import {
  CommercialFeatureKey,
  CommercialPaymentModel,
  CommercialTier,
  type CommercialAccessSnapshot,
  type CommercialFeatureKey as CommercialFeature,
} from '../../../shared/types';
import { persistence } from '../../persistence';

export const COMMERCIAL_FEATURE_REQUIRED_USER_MESSAGE = 'This feature requires a Pro license';

export const COMMERCIAL_LICENSE_META_KEY = 'commercial:licenseSnapshot';

const FREE_TIER_FEATURES: readonly CommercialFeature[] = [
  CommercialFeatureKey.CORE_PATIENTS,
  CommercialFeatureKey.CORE_APPOINTMENTS,
] as const;

const DEFAULT_FREE_SNAPSHOT: CommercialAccessSnapshot = {
  tier: CommercialTier.FREE,
  paymentModel: CommercialPaymentModel.NOT_CONFIGURED,
  isEnforcementEnabled: true,
  entitledFeatures: FREE_TIER_FEATURES,
  verificationSource: 'local-preview',
};

const FEATURE_SET = new Set<string>(Object.values(CommercialFeatureKey));

const isCommercialFeature = (value: unknown): value is CommercialFeature =>
  typeof value === 'string' && FEATURE_SET.has(value);

export const isCommercialFeatureRequiredError = (error: unknown): boolean =>
  error instanceof Error && error.message === COMMERCIAL_FEATURE_REQUIRED_USER_MESSAGE;

const parseCommercialAccessSnapshot = (raw: unknown): CommercialAccessSnapshot | null => {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const candidate = raw as Partial<CommercialAccessSnapshot>;
  if (!Object.values(CommercialTier).includes(candidate.tier as typeof CommercialTier.PRO)) {
    return null;
  }
  if (
    !Object.values(CommercialPaymentModel).includes(
      candidate.paymentModel as typeof CommercialPaymentModel.NOT_CONFIGURED
    )
  ) {
    return null;
  }
  if (typeof candidate.isEnforcementEnabled !== 'boolean') {
    return null;
  }
  if (!Array.isArray(candidate.entitledFeatures)) {
    return null;
  }
  const entitledFeatures = candidate.entitledFeatures.filter(isCommercialFeature);
  const verificationSource =
    candidate.verificationSource === 'license-server' ||
    candidate.verificationSource === 'local-preview' ||
    candidate.verificationSource === 'offline-dev-key'
      ? candidate.verificationSource
      : undefined;
  return {
    tier: candidate.tier as CommercialAccessSnapshot['tier'],
    paymentModel: candidate.paymentModel as CommercialAccessSnapshot['paymentModel'],
    isEnforcementEnabled: candidate.isEnforcementEnabled,
    entitledFeatures,
    licenseToken: typeof candidate.licenseToken === 'string' ? candidate.licenseToken : undefined,
    activatedAt: typeof candidate.activatedAt === 'string' ? candidate.activatedAt : undefined,
    lastVerifiedAt:
      typeof candidate.lastVerifiedAt === 'string' ? candidate.lastVerifiedAt : undefined,
    verificationSource,
  };
};

const normalizeSnapshot = (snapshot: CommercialAccessSnapshot): CommercialAccessSnapshot => {
  if (snapshot.tier === CommercialTier.FREE) {
    return {
      ...snapshot,
      isEnforcementEnabled: true,
      entitledFeatures: FREE_TIER_FEATURES,
    };
  }
  return snapshot;
};

const rejectOfflineDevInPackaged = (
  snapshot: CommercialAccessSnapshot
): CommercialAccessSnapshot | null => {
  if (snapshot.verificationSource === 'offline-dev-key' && app.isPackaged) {
    return null;
  }
  return snapshot;
};

export const readMainCommercialAccessSnapshot = (): CommercialAccessSnapshot => {
  try {
    const raw = persistence.getMetaValue(COMMERCIAL_LICENSE_META_KEY);
    if (!raw) {
      return DEFAULT_FREE_SNAPSHOT;
    }
    const parsed = parseCommercialAccessSnapshot(JSON.parse(raw) as unknown);
    if (!parsed) {
      return DEFAULT_FREE_SNAPSHOT;
    }
    const allowed = rejectOfflineDevInPackaged(parsed);
    if (!allowed) {
      return DEFAULT_FREE_SNAPSHOT;
    }
    return normalizeSnapshot(allowed);
  } catch {
    return DEFAULT_FREE_SNAPSHOT;
  }
};

export const persistMainCommercialAccessSnapshot = (
  snapshot: CommercialAccessSnapshot
): CommercialAccessSnapshot => {
  const parsed = parseCommercialAccessSnapshot(snapshot);
  if (!parsed) {
    throw new Error('INVALID_COMMERCIAL_ACCESS_SNAPSHOT');
  }
  if (parsed.verificationSource === 'offline-dev-key' && app.isPackaged) {
    throw new Error('OFFLINE_DEV_LICENSE_NOT_ALLOWED_IN_PACKAGED_BUILD');
  }
  const normalized = normalizeSnapshot(parsed);
  persistence.setMetaValue(COMMERCIAL_LICENSE_META_KEY, JSON.stringify(normalized));
  return normalized;
};

export const ensureEntitled = (feature: CommercialFeature): void => {
  const access = readMainCommercialAccessSnapshot();
  if (!access.isEnforcementEnabled) {
    return;
  }
  if (access.entitledFeatures.includes(feature)) {
    return;
  }
  throw new Error(COMMERCIAL_FEATURE_REQUIRED_USER_MESSAGE);
};
