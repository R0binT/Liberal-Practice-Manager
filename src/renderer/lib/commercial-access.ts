import {
  CommercialFeatureKey,
  CommercialPaymentModel,
  CommercialTier,
  VIEW_FEATURE_REQUIREMENTS,
  type CommercialAccessSnapshot,
  type CommercialFeatureKey as CommercialFeature,
  type ViewName,
} from '../../shared/types';

const COMMERCIAL_ACCESS_PREVIEW_STORAGE_KEY = 'commercial-access-preview';

const DEFAULT_COMMERCIAL_ACCESS_SNAPSHOT: CommercialAccessSnapshot = {
  tier: CommercialTier.PRO,
  paymentModel: CommercialPaymentModel.NOT_CONFIGURED,
  isEnforcementEnabled: false,
  entitledFeatures: Object.values(CommercialFeatureKey),
};

const FEATURE_SET = new Set<string>(Object.values(CommercialFeatureKey));

const isCommercialFeature = (value: unknown): value is CommercialFeature =>
  typeof value === 'string' && FEATURE_SET.has(value);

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
  const tier = candidate.tier;
  const paymentModel = candidate.paymentModel;
  if (tier === undefined || paymentModel === undefined) {
    return null;
  }
  const entitledFeatures = candidate.entitledFeatures.filter(isCommercialFeature);
  return {
    tier,
    paymentModel,
    isEnforcementEnabled: candidate.isEnforcementEnabled,
    entitledFeatures,
  };
};

export const readCommercialAccessSnapshot = (): CommercialAccessSnapshot => {
  try {
    const raw = localStorage.getItem(COMMERCIAL_ACCESS_PREVIEW_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_COMMERCIAL_ACCESS_SNAPSHOT;
    }
    const parsed = parseCommercialAccessSnapshot(JSON.parse(raw));
    return parsed ?? DEFAULT_COMMERCIAL_ACCESS_SNAPSHOT;
  } catch (error) {
    console.error('Failed to read commercial access snapshot:', error);
    return DEFAULT_COMMERCIAL_ACCESS_SNAPSHOT;
  }
};

export const canAccessView = (access: CommercialAccessSnapshot, view: ViewName): boolean => {
  if (!access.isEnforcementEnabled) {
    return true;
  }
  const feature = VIEW_FEATURE_REQUIREMENTS[view];
  if (!feature) {
    return true;
  }
  return access.entitledFeatures.includes(feature);
};

export const getCommercialAccessStorageKey = (): string => COMMERCIAL_ACCESS_PREVIEW_STORAGE_KEY;
