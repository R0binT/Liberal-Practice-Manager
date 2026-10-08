import {
  CommercialFeatureKey,
  CommercialPaymentModel,
  CommercialTier,
  type CommercialAccessSnapshot,
} from '@practice-manager/shared';

type ViteEnv = {
  DEV: boolean;
  VITE_LICENSE_SERVER_BASE_URL?: string;
  VITE_OFFLINE_DEV_LICENSE_KEY?: string | number;
};

type CommercialModule = typeof import('../commercial-access');

const setEnv = (env: ViteEnv): void => {
  (globalThis as { __VITE_ENV__?: ViteEnv }).__VITE_ENV__ = env;
};

const loadCommercialAccess = (): CommercialModule => {
  let loaded: CommercialModule | undefined;
  jest.isolateModules(() => {
    // Fresh require so each test sees its own Vite env.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    loaded = require('../commercial-access') as CommercialModule;
  });
  if (!loaded) {
    throw new Error('commercial-access module did not load');
  }
  return loaded;
};

const PREVIEW_KEY = 'commercial-access-preview';
const LICENSE_KEY = 'commercial-license-state';
const DEVICE_KEY = 'commercial-device-fingerprint';

const createMemoryStorage = (): Storage & { readonly store: Record<string, string> } => {
  const store: Record<string, string> = {};
  return {
    store,
    get length(): number {
      return Object.keys(store).length;
    },
    clear: (): void => {
      for (const key of Object.keys(store)) {
        delete store[key];
      }
    },
    getItem: (key: string): string | null =>
      Object.prototype.hasOwnProperty.call(store, key) ? (store[key] ?? null) : null,
    key: (): string | null => null,
    removeItem: (key: string): void => {
      delete store[key];
    },
    setItem: (key: string, value: string): void => {
      store[key] = value;
    },
  };
};

const proSnapshot = (
  overrides: Partial<CommercialAccessSnapshot> = {}
): CommercialAccessSnapshot => ({
  tier: CommercialTier.PRO,
  paymentModel: CommercialPaymentModel.LIFETIME,
  isEnforcementEnabled: true,
  entitledFeatures: [CommercialFeatureKey.ADVANCED_QUOTES_HISTORY],
  licenseToken: 'server-token',
  activatedAt: '2026-01-01T00:00:00.000Z',
  lastVerifiedAt: '2026-06-01T00:00:00.000Z',
  verificationSource: 'license-server',
  ...overrides,
});

const jsonResponse = (body: unknown, ok = true, status = 200): Response =>
  ({
    ok,
    status,
    json: async (): Promise<unknown> => body,
  }) as Response;

describe('commercial-access', () => {
  const storage = createMemoryStorage();
  const dispatchEvent = jest.fn();
  const fetchMock = jest.fn() as jest.MockedFunction<typeof fetch>;
  let preview: CommercialModule;
  let locked: CommercialModule;

  beforeAll(() => {
    setEnv({
      DEV: true,
      VITE_LICENSE_SERVER_BASE_URL: 'https://license.test',
      VITE_OFFLINE_DEV_LICENSE_KEY: 'dev-key',
    });
    preview = loadCommercialAccess();
    setEnv({
      DEV: false,
      VITE_OFFLINE_DEV_LICENSE_KEY: 12,
    });
    locked = loadCommercialAccess();
  });

  beforeEach(() => {
    storage.clear();
    global.localStorage = storage;
    global.window = { dispatchEvent } as unknown as Window & typeof globalThis;
    global.fetch = fetchMock;
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    Reflect.deleteProperty(global, 'window');
  });

  const putLicense = (value: unknown): void => {
    storage.setItem(LICENSE_KEY, JSON.stringify(value));
  };

  const putPreview = (value: unknown): void => {
    storage.setItem(PREVIEW_KEY, JSON.stringify(value));
  };

  it('exposes the preview storage key and change event', () => {
    expect(preview.getCommercialAccessStorageKey()).toBe(PREVIEW_KEY);
    expect(preview.COMMERCIAL_ACCESS_CHANGED_EVENT).toBe('commercial-access-changed');
  });

  it('prefers a fresh license-server snapshot and ignores a stale or invalid one', () => {
    const now = Date.parse('2026-06-01T12:00:00.000Z');
    jest.spyOn(Date, 'now').mockReturnValue(now);
    const fresh = proSnapshot({
      lastVerifiedAt: new Date(now - 60_000).toISOString(),
      entitledFeatures: [
        CommercialFeatureKey.CORE_PATIENTS,
        'not-a-feature' as CommercialFeatureKey,
      ],
      licenseToken: 'tok',
      activatedAt: '2026-01-01T00:00:00.000Z',
    });
    putLicense(fresh);
    putPreview(proSnapshot({ licenseToken: 'preview' }));
    expect(preview.readCommercialAccessSnapshot().licenseToken).toBe('tok');

    putLicense(proSnapshot({ verificationSource: 'offline-dev-key', lastVerifiedAt: undefined }));
    expect(preview.readCommercialAccessSnapshot().verificationSource).toBe('offline-dev-key');

    storage.removeItem(PREVIEW_KEY);
    putLicense(proSnapshot({ verificationSource: 'local-preview' }));
    expect(preview.readCommercialAccessSnapshot().verificationSource).toBe('local-preview');

    putLicense(proSnapshot({ verificationSource: undefined, licenseToken: 'drop' }));
    expect(preview.readCommercialAccessSnapshot().tier).toBe(CommercialTier.FREE);

    putLicense({ ...proSnapshot(), verificationSource: 'other' });
    expect(preview.readCommercialAccessSnapshot().tier).toBe(CommercialTier.FREE);

    putLicense(proSnapshot({ lastVerifiedAt: undefined }));
    expect(preview.readCommercialAccessSnapshot().tier).toBe(CommercialTier.FREE);

    putLicense(proSnapshot({ lastVerifiedAt: 'not-a-date' }));
    expect(preview.readCommercialAccessSnapshot().tier).toBe(CommercialTier.FREE);

    putLicense(
      proSnapshot({
        lastVerifiedAt: new Date(now - 73 * 60 * 60 * 1000).toISOString(),
      })
    );
    expect(preview.readCommercialAccessSnapshot().tier).toBe(CommercialTier.FREE);
  });

  it('rejects malformed license payloads and storage failures', () => {
    storage.setItem(LICENSE_KEY, '{');
    expect(preview.readCommercialAccessSnapshot().tier).toBe(CommercialTier.FREE);
    storage.setItem(LICENSE_KEY, 'null');
    expect(preview.readCommercialAccessSnapshot().tier).toBe(CommercialTier.FREE);
    storage.setItem(LICENSE_KEY, '"text"');
    expect(preview.readCommercialAccessSnapshot().tier).toBe(CommercialTier.FREE);
    storage.setItem(LICENSE_KEY, '[]');
    expect(preview.readCommercialAccessSnapshot().tier).toBe(CommercialTier.FREE);
    putLicense({ tier: 'free' });
    expect(preview.readCommercialAccessSnapshot().tier).toBe(CommercialTier.FREE);
    putLicense({
      tier: CommercialTier.FREE,
      paymentModel: 'nope',
      isEnforcementEnabled: true,
      entitledFeatures: [],
    });
    expect(preview.readCommercialAccessSnapshot().verificationSource).toBe('local-preview');
    putLicense({
      tier: CommercialTier.PRO,
      paymentModel: CommercialPaymentModel.SUBSCRIPTION,
      isEnforcementEnabled: 'yes',
      entitledFeatures: [],
    });
    expect(preview.readCommercialAccessSnapshot().tier).toBe(CommercialTier.FREE);
    putLicense({
      tier: CommercialTier.PRO,
      paymentModel: CommercialPaymentModel.SUBSCRIPTION,
      isEnforcementEnabled: false,
      entitledFeatures: 'all',
    });
    expect(preview.readCommercialAccessSnapshot().tier).toBe(CommercialTier.FREE);

    const originalGetItem = storage.getItem.bind(storage);
    storage.getItem = (key: string): string | null => {
      if (key === LICENSE_KEY) {
        throw new Error('disk');
      }
      return originalGetItem(key);
    };
    expect(preview.readCommercialAccessSnapshot().tier).toBe(CommercialTier.FREE);
    storage.getItem = originalGetItem;
  });

  it('rejects a tier or payment model that is undefined after the value check', () => {
    const tiers = CommercialTier as unknown as Record<string, string | undefined>;
    const models = CommercialPaymentModel as unknown as Record<string, string | undefined>;
    tiers.EXTRA = undefined;
    try {
      putLicense({
        tier: undefined,
        paymentModel: CommercialPaymentModel.NOT_CONFIGURED,
        isEnforcementEnabled: true,
        entitledFeatures: [],
      });
      expect(preview.readCommercialAccessSnapshot().tier).toBe(CommercialTier.FREE);
    } finally {
      delete tiers.EXTRA;
    }
    models.EXTRA = undefined;
    try {
      putLicense({
        tier: CommercialTier.PRO,
        paymentModel: undefined,
        isEnforcementEnabled: true,
        entitledFeatures: [],
      });
      expect(preview.readCommercialAccessSnapshot().tier).toBe(CommercialTier.FREE);
    } finally {
      delete models.EXTRA;
    }
  });

  it('reads preview storage in dev and ignores it when preview is disabled', () => {
    expect(preview.readCommercialAccessSnapshot()).toMatchObject({
      tier: CommercialTier.FREE,
      paymentModel: CommercialPaymentModel.NOT_CONFIGURED,
      isEnforcementEnabled: true,
      verificationSource: 'local-preview',
    });

    putPreview(
      proSnapshot({
        verificationSource: 'local-preview',
        licenseToken: 4 as unknown as string,
        activatedAt: 5 as unknown as string,
        lastVerifiedAt: 6 as unknown as string,
        entitledFeatures: [CommercialFeatureKey.CORE_APPOINTMENTS, 'nope' as CommercialFeatureKey],
      })
    );
    const parsed = preview.readCommercialAccessSnapshot();
    expect(parsed.tier).toBe(CommercialTier.PRO);
    expect(parsed.licenseToken).toBeUndefined();
    expect(parsed.activatedAt).toBeUndefined();
    expect(parsed.lastVerifiedAt).toBeUndefined();
    expect(parsed.entitledFeatures).toEqual([CommercialFeatureKey.CORE_APPOINTMENTS]);

    putPreview({
      ...proSnapshot({ tier: CommercialTier.FREE, isEnforcementEnabled: false }),
      entitledFeatures: [CommercialFeatureKey.ADVANCED_SYNC],
    });
    expect(preview.readCommercialAccessSnapshot()).toMatchObject({
      tier: CommercialTier.FREE,
      isEnforcementEnabled: true,
      entitledFeatures: [
        CommercialFeatureKey.CORE_PATIENTS,
        CommercialFeatureKey.CORE_APPOINTMENTS,
      ],
    });

    putPreview({ tier: 'not-a-tier' });
    expect(preview.readCommercialAccessSnapshot().tier).toBe(CommercialTier.FREE);

    storage.setItem(PREVIEW_KEY, '{');
    expect(preview.readCommercialAccessSnapshot().tier).toBe(CommercialTier.FREE);
    expect(console.error).toHaveBeenCalled();

    storage.clear();
    putPreview(proSnapshot());
    expect(locked.readCommercialAccessSnapshot().verificationSource).toBe('local-preview');
    expect(locked.readCommercialAccessSnapshot().tier).toBe(CommercialTier.FREE);
  });

  it('checks view and feature access', () => {
    const open = proSnapshot({ isEnforcementEnabled: false, entitledFeatures: [] });
    expect(preview.canAccessView(open, 'quotes-history')).toBe(true);
    expect(preview.canAccessFeature(open, CommercialFeatureKey.ADVANCED_SYNC)).toBe(true);
    const enforced = proSnapshot({
      isEnforcementEnabled: true,
      entitledFeatures: [CommercialFeatureKey.ADVANCED_QUOTES_HISTORY],
    });
    expect(preview.canAccessView(enforced, 'patients')).toBe(true);
    expect(preview.canAccessView(enforced, 'quotes-history')).toBe(true);
    expect(preview.canAccessView(enforced, 'invoice-history')).toBe(false);
    expect(preview.canAccessFeature(enforced, CommercialFeatureKey.ADVANCED_QUOTES_HISTORY)).toBe(
      true
    );
    expect(preview.canAccessFeature(enforced, CommercialFeatureKey.ADVANCED_EXPORTS)).toBe(false);
  });

  it('writes a normalized preview only while preview is allowed', () => {
    preview.writeCommercialAccessSnapshot(
      proSnapshot({
        tier: CommercialTier.FREE,
        isEnforcementEnabled: false,
        entitledFeatures: [CommercialFeatureKey.ADVANCED_ANALYTICS],
      })
    );
    const saved = JSON.parse(storage.store[PREVIEW_KEY] ?? '{}') as CommercialAccessSnapshot;
    expect(saved.isEnforcementEnabled).toBe(true);
    expect(saved.entitledFeatures).toEqual([
      CommercialFeatureKey.CORE_PATIENTS,
      CommercialFeatureKey.CORE_APPOINTMENTS,
    ]);
    expect(dispatchEvent).toHaveBeenCalled();

    storage.clear();
    dispatchEvent.mockClear();
    preview.writeCommercialAccessSnapshot(proSnapshot());
    expect(JSON.parse(storage.store[PREVIEW_KEY] ?? '{}')).toMatchObject({
      tier: CommercialTier.PRO,
    });

    storage.clear();
    locked.writeCommercialAccessSnapshot(proSnapshot());
    expect(storage.store[PREVIEW_KEY]).toBeUndefined();
  });

  it('starts checkout and surfaces HTTP failures', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ url: 'https://pay.test', sessionId: 'sess_1' }));
    await expect(preview.startCheckout('ada@example.com')).resolves.toEqual({
      url: 'https://pay.test',
      sessionId: 'sess_1',
    });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://license.test/v1/billing/checkout-session');
    expect(init?.method).toBe('POST');

    fetchMock.mockResolvedValueOnce(jsonResponse({ error: 'CARD_DECLINED' }, false, 402));
    await expect(preview.startCheckout('ada@example.com')).rejects.toThrow('CARD_DECLINED');

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: async (): Promise<unknown> => {
        throw new Error('empty');
      },
    } as Response);
    await expect(preview.startCheckout('ada@example.com')).rejects.toThrow('HTTP_500');
    await expect(locked.startCheckout('ada@example.com')).rejects.toThrow(
      'LICENSE_SERVER_BASE_URL_NOT_CONFIGURED'
    );
  });

  it('activates an offline dev key or the license server', async () => {
    const randomUUID = jest
      .spyOn(crypto, 'randomUUID')
      .mockReturnValue('00000000-0000-4000-8000-000000000001');
    const offline = await preview.activateLicense('  dev-key  ');
    expect(offline.verificationSource).toBe('offline-dev-key');
    expect(offline.licenseToken).toBe('offline-dev-license-token');
    expect(offline.tier).toBe(CommercialTier.PRO);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(dispatchEvent).toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        token: 'mismatch',
        tier: CommercialTier.PRO,
        paymentModel: CommercialPaymentModel.SUBSCRIPTION,
        isEnforcementEnabled: true,
      })
    );
    await expect(preview.activateLicense('dev-kez')).resolves.toMatchObject({
      licenseToken: 'mismatch',
    });
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        token: 'activated',
        tier: CommercialTier.PRO,
        paymentModel: CommercialPaymentModel.SUBSCRIPTION,
        isEnforcementEnabled: true,
      })
    );
    const activated = await preview.activateLicense('x');
    expect(activated.licenseToken).toBe('activated');
    expect(activated.verificationSource).toBe('license-server');
    const deviceCall = fetchMock.mock.calls[fetchMock.mock.calls.length - 1]?.[1];
    const body = JSON.parse(String(deviceCall?.body)) as { deviceFingerprint: string };
    expect(body.deviceFingerprint).toBe('00000000-0000-4000-8000-000000000001');

    storage.setItem(DEVICE_KEY, 'existing-device');
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        token: 'again',
        tier: CommercialTier.PRO,
        paymentModel: CommercialPaymentModel.LIFETIME,
        isEnforcementEnabled: false,
      })
    );
    await preview.activateLicense('   ');
    const reused = JSON.parse(
      String(fetchMock.mock.calls[fetchMock.mock.calls.length - 1]?.[1]?.body)
    ) as {
      deviceFingerprint: string;
      licenseKey: string;
    };
    expect(reused.deviceFingerprint).toBe('existing-device');
    expect(reused.licenseKey).toBe('   ');
    await expect(locked.activateLicense('dev-key')).rejects.toThrow(
      'LICENSE_SERVER_BASE_URL_NOT_CONFIGURED'
    );
    randomUUID.mockRestore();
  });

  it('verifies a stored license or refreshes an offline dev token', async () => {
    expect(await preview.verifyLicense()).toBeNull();

    putLicense(
      proSnapshot({
        verificationSource: 'offline-dev-key',
        licenseToken: 'offline-dev-license-token',
      })
    );
    const refreshed = await preview.verifyLicense();
    expect(refreshed?.verificationSource).toBe('offline-dev-key');
    expect(fetchMock).not.toHaveBeenCalled();

    putLicense(
      proSnapshot({
        verificationSource: 'offline-dev-key',
        licenseToken: 'other-token',
      })
    );
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        token: 'verified',
        tier: CommercialTier.PRO,
        paymentModel: CommercialPaymentModel.LIFETIME,
      })
    );
    const verified = await preview.verifyLicense();
    expect(verified?.licenseToken).toBe('verified');
    expect(verified?.verificationSource).toBe('license-server');

    putLicense(proSnapshot({ licenseToken: undefined, verificationSource: 'license-server' }));
    expect(await preview.verifyLicense()).toBeNull();

    putLicense({ tier: 'not-a-tier' });
    expect(await preview.verifyLicense()).toBeNull();

    storage.setItem(LICENSE_KEY, '{');
    await expect(preview.verifyLicense()).rejects.toThrow(/JSON/);

    putLicense(proSnapshot());
    await expect(locked.verifyLicense()).rejects.toThrow('LICENSE_SERVER_BASE_URL_NOT_CONFIGURED');
  });
});
