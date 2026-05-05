import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  CommercialFeatureKey,
  CommercialPaymentModel,
  CommercialTier,
  VIEW_FEATURE_REQUIREMENTS,
  type CommercialAccessSnapshot,
  type CommercialFeatureKey as CommercialFeature,
  type ViewName,
} from '@practice-manager/shared';

const COMMERCIAL_ACCESS_PREVIEW_STORAGE_KEY = 'commercial-access-preview';
const COMMERCIAL_LICENSE_STATE_STORAGE_KEY = 'commercial-license-state';
const DEVICE_FINGERPRINT_KEY = 'commercial-device-fingerprint';

const IS_COMMERCIAL_PREVIEW_ALLOWED = __DEV__;
const LICENSE_SERVER_BASE_URL = (process.env.EXPO_PUBLIC_LICENSE_SERVER_BASE_URL ?? '').trim();
const OFFLINE_GRACE_PERIOD_MS = 72 * 60 * 60 * 1000;
const OFFLINE_DEV_LICENSE_KEY = (process.env.EXPO_PUBLIC_OFFLINE_DEV_LICENSE_KEY ?? '').trim();
const OFFLINE_DEV_LICENSE_TOKEN = 'offline-dev-license-token';

const utf8TimingSafeEqual = (a: string, b: string): boolean => {
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
};

const FREE_TIER_FEATURES: readonly CommercialFeature[] = [
  CommercialFeatureKey.CORE_PATIENTS,
  CommercialFeatureKey.CORE_APPOINTMENTS,
] as const;

export const DEFAULT_COMMERCIAL_ACCESS_SNAPSHOT: CommercialAccessSnapshot = {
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
  if (!Object.values(CommercialTier).includes(candidate.tier as CommercialTier)) {
    return null;
  }
  if (!Object.values(CommercialPaymentModel).includes(candidate.paymentModel as CommercialPaymentModel)) {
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

const readProductionCommercialAccessSnapshot = async (): Promise<CommercialAccessSnapshot | null> => {
  try {
    const raw = await AsyncStorage.getItem(COMMERCIAL_LICENSE_STATE_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = parseCommercialAccessSnapshot(JSON.parse(raw) as unknown);
    if (!parsed) {
      return null;
    }
    if (parsed.verificationSource === 'offline-dev-key') {
      return parsed;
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

export const loadCommercialAccessSnapshot = async (): Promise<CommercialAccessSnapshot> => {
  const productionSnapshot = await readProductionCommercialAccessSnapshot();
  if (productionSnapshot) {
    return productionSnapshot;
  }
  if (!IS_COMMERCIAL_PREVIEW_ALLOWED) {
    return normalizeCommercialAccessSnapshot(DEFAULT_COMMERCIAL_ACCESS_SNAPSHOT);
  }
  try {
    const raw = await AsyncStorage.getItem(COMMERCIAL_ACCESS_PREVIEW_STORAGE_KEY);
    if (!raw) {
      return normalizeCommercialAccessSnapshot(DEFAULT_COMMERCIAL_ACCESS_SNAPSHOT);
    }
    const parsed = parseCommercialAccessSnapshot(JSON.parse(raw) as unknown);
    return normalizeCommercialAccessSnapshot(parsed ?? DEFAULT_COMMERCIAL_ACCESS_SNAPSHOT);
  } catch (error) {
    console.error('Failed to read commercial access snapshot:', error);
    return normalizeCommercialAccessSnapshot(DEFAULT_COMMERCIAL_ACCESS_SNAPSHOT);
  }
};

export const saveCommercialPreviewSnapshot = async (
  snapshot: CommercialAccessSnapshot
): Promise<void> => {
  if (!IS_COMMERCIAL_PREVIEW_ALLOWED) {
    return;
  }
  const normalized = normalizeCommercialAccessSnapshot(snapshot);
  await AsyncStorage.setItem(COMMERCIAL_ACCESS_PREVIEW_STORAGE_KEY, JSON.stringify(normalized));
};

const getDeviceFingerprint = async (): Promise<string> => {
  const existing = await AsyncStorage.getItem(DEVICE_FINGERPRINT_KEY);
  if (existing) {
    return existing;
  }
  const value = `${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
  await AsyncStorage.setItem(DEVICE_FINGERPRINT_KEY, value);
  return value;
};

const saveLicenseSnapshot = async (snapshot: CommercialAccessSnapshot): Promise<void> => {
  await AsyncStorage.setItem(COMMERCIAL_LICENSE_STATE_STORAGE_KEY, JSON.stringify(snapshot));
};

const toProEntitlements = (): readonly CommercialFeature[] => Object.values(CommercialFeatureKey);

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

const fetchJson = async <T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> => {
  const response = await fetch(input, init);
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(payload.error ?? `HTTP_${response.status}`);
  }
  return (await response.json()) as T;
};

const requireLicenseBaseUrl = (): string => {
  if (!LICENSE_SERVER_BASE_URL) {
    throw new Error('LICENSE_SERVER_BASE_URL_NOT_CONFIGURED');
  }
  return LICENSE_SERVER_BASE_URL;
};

export const activateLicenseMobile = async (
  licenseKey: string
): Promise<CommercialAccessSnapshot> => {
  const trimmedKey = licenseKey.trim();
  if (
    OFFLINE_DEV_LICENSE_KEY.length > 0 &&
    trimmedKey.length > 0 &&
    utf8TimingSafeEqual(trimmedKey, OFFLINE_DEV_LICENSE_KEY)
  ) {
    const snapshot = buildOfflineDevProSnapshot();
    await saveLicenseSnapshot(snapshot);
    return snapshot;
  }
  const baseUrl = requireLicenseBaseUrl();
  interface ActivationResult {
    readonly token: string;
    readonly tier: CommercialTier;
    readonly paymentModel: CommercialPaymentModel;
    readonly isEnforcementEnabled: boolean;
  }
  const activation = await fetchJson<ActivationResult>(`${baseUrl}/v1/licenses/activate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      licenseKey,
      deviceFingerprint: await getDeviceFingerprint(),
      appVersion: 'mobile',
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
  await saveLicenseSnapshot(snapshot);
  return snapshot;
};

export const verifyLicenseMobile = async (): Promise<CommercialAccessSnapshot | null> => {
  const raw = await AsyncStorage.getItem(COMMERCIAL_LICENSE_STATE_STORAGE_KEY);
  if (!raw) {
    return null;
  }
  const existing = parseCommercialAccessSnapshot(JSON.parse(raw) as unknown);
  if (
    existing?.verificationSource === 'offline-dev-key' &&
    existing.licenseToken === OFFLINE_DEV_LICENSE_TOKEN
  ) {
    const snapshot: CommercialAccessSnapshot = {
      ...existing,
      lastVerifiedAt: new Date().toISOString(),
    };
    await saveLicenseSnapshot(snapshot);
    return snapshot;
  }
  const baseUrl = requireLicenseBaseUrl();
  if (!existing?.licenseToken) {
    return null;
  }
  interface VerifyResult {
    readonly token: string;
    readonly tier: CommercialTier;
    readonly paymentModel: CommercialPaymentModel;
  }
  const verified = await fetchJson<VerifyResult>(`${baseUrl}/v1/licenses/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      token: existing.licenseToken,
      deviceFingerprint: await getDeviceFingerprint(),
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
  await saveLicenseSnapshot(snapshot);
  return snapshot;
};

export const clearCommercialLicenseMobile = async (): Promise<void> => {
  await AsyncStorage.removeItem(COMMERCIAL_LICENSE_STATE_STORAGE_KEY);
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

export const canAccessViewMobile = (
  access: CommercialAccessSnapshot,
  view: ViewName
): boolean => {
  if (!access.isEnforcementEnabled) {
    return true;
  }
  const feature = VIEW_FEATURE_REQUIREMENTS[view];
  if (!feature) {
    return true;
  }
  return access.entitledFeatures.includes(feature);
};

const PATH_TO_VIEW: Readonly<Record<string, ViewName>> = {
  '/patients': 'patients',
  '/appointments': 'appointments',
  '/billing': 'billing',
  '/quotes': 'quotes',
  '/quotes-history': 'quotes-history',
  '/invoice-history': 'invoice-history',
  '/monthly-revenue': 'monthly-revenue',
  '/practitioner': 'practitioner',
  '/email-config': 'email-config',
  '/settings': 'settings',
  '/security': 'security',
  '/backup-restore': 'backup-restore',
  '/gdpr': 'gdpr',
} as const;

const normalizePathname = (pathname: string): string => {
  const withSlash = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const trimmed = withSlash.replace(/\/+$/, '');
  if (trimmed === '') {
    return '/';
  }
  return trimmed;
};

export const pathnameToViewName = (pathname: string): ViewName | null => {
  const normalized = normalizePathname(pathname);
  if (normalized === '/patients') {
    return 'patients';
  }
  if (/^\/patients\/\d+$/.test(normalized)) {
    return 'patient-detail';
  }
  for (const [prefix, view] of Object.entries(PATH_TO_VIEW)) {
    if (normalized === prefix || normalized.startsWith(`${prefix}/`)) {
      return view;
    }
  }
  return null;
};

export const canAccessPathname = (
  access: CommercialAccessSnapshot,
  pathname: string
): boolean => {
  const view = pathnameToViewName(pathname);
  if (view == null) {
    return true;
  }
  return canAccessViewMobile(access, view);
};
