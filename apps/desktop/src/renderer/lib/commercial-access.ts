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
const COMMERCIAL_LICENSE_STATE_STORAGE_KEY = 'commercial-license-state';
export const COMMERCIAL_ACCESS_CHANGED_EVENT = 'commercial-access-changed';
const IS_COMMERCIAL_PREVIEW_ALLOWED = import.meta.env.DEV;
/** Packaged / production builds must never accept offline-dev Pro unlock (P-SEC-002). */
const IS_OFFLINE_DEV_LICENSE_ALLOWED = import.meta.env.DEV;
const LICENSE_SERVER_BASE_URL =
  (import.meta.env.VITE_LICENSE_SERVER_BASE_URL as string | undefined) ?? '';
const OFFLINE_GRACE_PERIOD_MS = 72 * 60 * 60 * 1000;
/** Optional: set in `.env` / `.env.local` (not committed). Empty disables offline Pro unlock. */
const OFFLINE_DEV_LICENSE_KEY = (
  typeof import.meta.env.VITE_OFFLINE_DEV_LICENSE_KEY === 'string'
    ? import.meta.env.VITE_OFFLINE_DEV_LICENSE_KEY
    : ''
).trim();
const OFFLINE_DEV_LICENSE_TOKEN = 'offline-dev-license-token';

/** Vite treats the renderer as browser code, so `node:crypto.timingSafeEqual` is unavailable here. */
const utf8TimingSafeEqual = (a: string, b: string): boolean => {
  const encoder = new TextEncoder();
  const bufA = encoder.encode(a);
  const bufB = encoder.encode(b);
  if (bufA.length !== bufB.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < bufA.length; i += 1) {
    diff |= bufA[i] ^ bufB[i];
  }
  return diff === 0;
};
const FREE_TIER_FEATURES: readonly CommercialFeature[] = [
  CommercialFeatureKey.CORE_PATIENTS,
  CommercialFeatureKey.CORE_APPOINTMENTS,
] as const;

const DEFAULT_COMMERCIAL_ACCESS_SNAPSHOT: CommercialAccessSnapshot = {
  tier: CommercialTier.FREE,
  paymentModel: CommercialPaymentModel.NOT_CONFIGURED,
  isEnforcementEnabled: true,
  entitledFeatures: FREE_TIER_FEATURES,
  verificationSource: 'local-preview',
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
  const tier = candidate.tier as 'free' | 'pro';
  const paymentModel = candidate.paymentModel as 'not-configured' | 'subscription' | 'lifetime';
  const entitledFeatures = candidate.entitledFeatures.filter(isCommercialFeature);
  const licenseToken =
    typeof candidate.licenseToken === 'string' ? candidate.licenseToken : undefined;
  const activatedAt = typeof candidate.activatedAt === 'string' ? candidate.activatedAt : undefined;
  const lastVerifiedAt =
    typeof candidate.lastVerifiedAt === 'string' ? candidate.lastVerifiedAt : undefined;
  const verificationSource =
    candidate.verificationSource === 'license-server' ||
    candidate.verificationSource === 'local-preview' ||
    candidate.verificationSource === 'offline-dev-key'
      ? candidate.verificationSource
      : undefined;
  return {
    tier,
    paymentModel,
    isEnforcementEnabled: candidate.isEnforcementEnabled,
    entitledFeatures,
    licenseToken,
    activatedAt,
    lastVerifiedAt,
    verificationSource,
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
  const productionSnapshot = readProductionCommercialAccessSnapshot();
  if (productionSnapshot) {
    return productionSnapshot;
  }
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

const readProductionCommercialAccessSnapshot = (): CommercialAccessSnapshot | null => {
  try {
    const raw = localStorage.getItem(COMMERCIAL_LICENSE_STATE_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = parseCommercialAccessSnapshot(JSON.parse(raw));
    if (!parsed) {
      return null;
    }
    if (parsed.verificationSource === 'offline-dev-key') {
      return IS_OFFLINE_DEV_LICENSE_ALLOWED ? parsed : null;
    }
    if (parsed.verificationSource !== 'license-server') {
      return null;
    }
    if (!parsed.lastVerifiedAt) {
      return null;
    }
    const ageMs = Date.now() - Date.parse(parsed.lastVerifiedAt);
    if (Number.isNaN(ageMs)) {
      return null;
    }
    if (ageMs > OFFLINE_GRACE_PERIOD_MS) {
      return null;
    }
    return parsed;
  } catch {
    return null;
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

const getLicenseStorageKey = (): string => COMMERCIAL_LICENSE_STATE_STORAGE_KEY;

const getDeviceFingerprint = (): string => {
  const deviceKey = 'commercial-device-fingerprint';
  const existing = localStorage.getItem(deviceKey);
  if (existing) {
    return existing;
  }
  const value = crypto.randomUUID();
  localStorage.setItem(deviceKey, value);
  return value;
};

interface CheckoutSessionResult {
  readonly url: string;
  readonly sessionId: string;
}

interface ActivationResult {
  readonly token: string;
  readonly tier: CommercialTier;
  readonly paymentModel: CommercialPaymentModel;
  readonly isEnforcementEnabled: boolean;
}

interface VerifyResult {
  readonly token: string;
  readonly tier: CommercialTier;
  readonly paymentModel: CommercialPaymentModel;
}

const fetchJson = async <T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> => {
  const response = await fetch(input, init);
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(payload.error ?? `HTTP_${response.status}`);
  }
  return (await response.json()) as T;
};

const persistSnapshotToMain = (snapshot: CommercialAccessSnapshot): void => {
  const api = window.electronAPI?.commercial;
  if (!api?.setSnapshot) {
    return;
  }
  void api.setSnapshot(snapshot).catch(error => {
    console.error('Failed to persist commercial snapshot to main process:', error);
  });
};

const saveLicenseSnapshot = (snapshot: CommercialAccessSnapshot): void => {
  localStorage.setItem(getLicenseStorageKey(), JSON.stringify(snapshot));
  persistSnapshotToMain(snapshot);
  window.dispatchEvent(new CustomEvent(COMMERCIAL_ACCESS_CHANGED_EVENT));
};

const toProEntitlements = (): readonly CommercialFeature[] => Object.values(CommercialFeatureKey);

const requireLicenseBaseUrl = (): string => {
  if (!LICENSE_SERVER_BASE_URL) {
    throw new Error('LICENSE_SERVER_BASE_URL_NOT_CONFIGURED');
  }
  return LICENSE_SERVER_BASE_URL;
};

export const startCheckout = async (email: string): Promise<CheckoutSessionResult> => {
  const baseUrl = requireLicenseBaseUrl();
  const response = await fetchJson<CheckoutSessionResult>(
    `${baseUrl}/v1/billing/checkout-session`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    }
  );
  return response;
};

const buildOfflineDevProSnapshot = (): CommercialAccessSnapshot => {
  const nowIso = new Date().toISOString();
  return {
    tier: CommercialTier.PRO,
    paymentModel: CommercialPaymentModel.LIFETIME,
    isEnforcementEnabled: true,
    entitledFeatures: toProEntitlements(),
    activatedAt: nowIso,
    lastVerifiedAt: nowIso,
    verificationSource: 'offline-dev-key',
    licenseToken: OFFLINE_DEV_LICENSE_TOKEN,
  };
};

export const activateLicense = async (licenseKey: string): Promise<CommercialAccessSnapshot> => {
  const trimmedKey = licenseKey.trim();
  if (
    IS_OFFLINE_DEV_LICENSE_ALLOWED &&
    OFFLINE_DEV_LICENSE_KEY.length > 0 &&
    trimmedKey.length > 0 &&
    utf8TimingSafeEqual(trimmedKey, OFFLINE_DEV_LICENSE_KEY)
  ) {
    const snapshot = buildOfflineDevProSnapshot();
    saveLicenseSnapshot(snapshot);
    return snapshot;
  }
  const baseUrl = requireLicenseBaseUrl();
  const activation = await fetchJson<ActivationResult>(`${baseUrl}/v1/licenses/activate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      licenseKey,
      deviceFingerprint: getDeviceFingerprint(),
      appVersion: 'desktop',
    }),
  });
  const nowIso = new Date().toISOString();
  const snapshot: CommercialAccessSnapshot = {
    tier: activation.tier,
    paymentModel: activation.paymentModel,
    isEnforcementEnabled: activation.isEnforcementEnabled,
    entitledFeatures: toProEntitlements(),
    activatedAt: nowIso,
    lastVerifiedAt: nowIso,
    verificationSource: 'license-server',
    licenseToken: activation.token,
  };
  saveLicenseSnapshot(snapshot);
  return snapshot;
};

export const verifyLicense = async (): Promise<CommercialAccessSnapshot | null> => {
  const raw = localStorage.getItem(getLicenseStorageKey());
  if (!raw) {
    return null;
  }
  const existing = parseCommercialAccessSnapshot(JSON.parse(raw));
  if (
    IS_OFFLINE_DEV_LICENSE_ALLOWED &&
    existing?.verificationSource === 'offline-dev-key' &&
    existing.licenseToken === OFFLINE_DEV_LICENSE_TOKEN
  ) {
    const snapshot: CommercialAccessSnapshot = {
      ...existing,
      lastVerifiedAt: new Date().toISOString(),
    };
    saveLicenseSnapshot(snapshot);
    return snapshot;
  }
  if (existing?.verificationSource === 'offline-dev-key' && !IS_OFFLINE_DEV_LICENSE_ALLOWED) {
    return null;
  }
  const baseUrl = requireLicenseBaseUrl();
  if (!existing?.licenseToken) {
    return null;
  }
  const verified = await fetchJson<VerifyResult>(`${baseUrl}/v1/licenses/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      token: existing.licenseToken,
      deviceFingerprint: getDeviceFingerprint(),
    }),
  });
  const snapshot: CommercialAccessSnapshot = {
    ...existing,
    tier: verified.tier,
    paymentModel: verified.paymentModel,
    entitledFeatures: toProEntitlements(),
    lastVerifiedAt: new Date().toISOString(),
    verificationSource: 'license-server',
    licenseToken: verified.token,
  };
  saveLicenseSnapshot(snapshot);
  return snapshot;
};

export const writeCommercialAccessSnapshot = (snapshot: CommercialAccessSnapshot): void => {
  if (!IS_COMMERCIAL_PREVIEW_ALLOWED) {
    return;
  }
  const normalizedSnapshot = normalizeCommercialAccessSnapshot(snapshot);
  localStorage.setItem(COMMERCIAL_ACCESS_PREVIEW_STORAGE_KEY, JSON.stringify(normalizedSnapshot));
  persistSnapshotToMain(normalizedSnapshot);
  window.dispatchEvent(new CustomEvent(COMMERCIAL_ACCESS_CHANGED_EVENT));
};
