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
export const COMMERCIAL_ACCESS_CHANGED_EVENT = 'commercial-access-changed';
const IS_COMMERCIAL_PREVIEW_ALLOWED = import.meta.env.DEV;
const FREE_TIER_FEATURES: readonly CommercialFeature[] = [
  CommercialFeatureKey.CORE_PATIENTS,
  CommercialFeatureKey.CORE_APPOINTMENTS,
] as const;

const DEFAULT_COMMERCIAL_ACCESS_SNAPSHOT: CommercialAccessSnapshot = {
  tier: CommercialTier.FREE,
  paymentModel: CommercialPaymentModel.NOT_CONFIGURED,
  isEnforcementEnabled: true,
  entitledFeatures: FREE_TIER_FEATURES,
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

const normalizeCommercialAccessSnapshot = (
  snapshot: CommercialAccessSnapshot
): CommercialAccessSnapshot => {
  if (snapshot.tier === CommercialTier.FREE) {
    return {
      ...snapshot,
      isEnforcementEnabled: true,
      entitledFeatures: FREE_TIER_FEATURES,
    };
  }
  return snapshot;
};

export const readCommercialAccessSnapshot = (): CommercialAccessSnapshot => {
  if (!IS_COMMERCIAL_PREVIEW_ALLOWED) {
    return normalizeCommercialAccessSnapshot(DEFAULT_COMMERCIAL_ACCESS_SNAPSHOT);
  }
  try {
    const raw = localStorage.getItem(COMMERCIAL_ACCESS_PREVIEW_STORAGE_KEY);
    if (!raw) {
      return normalizeCommercialAccessSnapshot(DEFAULT_COMMERCIAL_ACCESS_SNAPSHOT);
    }
    const parsed = parseCommercialAccessSnapshot(JSON.parse(raw));
    return normalizeCommercialAccessSnapshot(parsed ?? DEFAULT_COMMERCIAL_ACCESS_SNAPSHOT);
  } catch (error) {
    console.error('Failed to read commercial access snapshot:', error);
    return normalizeCommercialAccessSnapshot(DEFAULT_COMMERCIAL_ACCESS_SNAPSHOT);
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

export const canAccessFeature = (
  access: CommercialAccessSnapshot,
  feature: CommercialFeature
): boolean => {
  if (!access.isEnforcementEnabled) {
    return true;
  }
  return access.entitledFeatures.includes(feature);
};

export const getCommercialAccessStorageKey = (): string => COMMERCIAL_ACCESS_PREVIEW_STORAGE_KEY;

export const writeCommercialAccessSnapshot = (snapshot: CommercialAccessSnapshot): void => {
  if (!IS_COMMERCIAL_PREVIEW_ALLOWED) {
    return;
  }
  const normalizedSnapshot = normalizeCommercialAccessSnapshot(snapshot);
  localStorage.setItem(COMMERCIAL_ACCESS_PREVIEW_STORAGE_KEY, JSON.stringify(normalizedSnapshot));
  window.dispatchEvent(new CustomEvent(COMMERCIAL_ACCESS_CHANGED_EVENT));
};
