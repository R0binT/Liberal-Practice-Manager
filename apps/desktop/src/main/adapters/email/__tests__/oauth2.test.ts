import 'electron';

jest.mock('electron', () => {
  const openExternal = jest.fn();
  (globalThis as { __oauthOpenExternal?: jest.Mock }).__oauthOpenExternal = openExternal;
  return { shell: { openExternal } };
});

jest.mock('../../../utils/logger', () => ({
  logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() },
}));

type MockResponse = {
  writeHead: jest.Mock;
  end: jest.Mock;
};

type RequestHandler = (request: { url?: string }, response: MockResponse) => Promise<void> | void;

type OAuthState = {
  handler?: RequestHandler;
  errorHandler?: (error: Error) => void;
  close: jest.Mock;
};

const state: OAuthState = {
  close: jest.fn(),
};

jest.mock('node:http', () => ({
  createServer: (handler: RequestHandler) => {
    state.handler = handler;
    return {
      listen: (_port: number, _host: string, callback: () => void): void => {
        callback();
      },
      address: (): { port: number } => ({ port: 4321 }),
      close: (): void => {
        state.close();
      },
      on: (event: string, errorHandler: (error: Error) => void): void => {
        if (event === 'error') {
          state.errorHandler = errorHandler;
        }
      },
    };
  },
}));

type OAuthModule = typeof import('../oauth2');

type TokenBody = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
};

const httpResponse = (
  status: number,
  body: unknown
): { ok: boolean; status: number; text: () => Promise<string>; json: () => Promise<unknown> } => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  json: async () => body,
});

const installFetch = (impl: (url: string) => Promise<ReturnType<typeof httpResponse>>): void => {
  global.fetch = (async (input: Parameters<typeof fetch>[0]) =>
    impl(String(input))) as typeof fetch;
};

const response = (): MockResponse => ({
  writeHead: jest.fn(),
  end: jest.fn(),
});

const loadOAuth = async (): Promise<OAuthModule> => {
  jest.resetModules();
  return import('../oauth2');
};

const withEnv = async (
  values: Readonly<Record<string, string | undefined>>,
  run: (oauth: OAuthModule) => Promise<void>
): Promise<void> => {
  const previous = new Map<string, string | undefined>();
  for (const [key, value] of Object.entries(values)) {
    previous.set(key, process.env[key]);
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
  try {
    await run(await loadOAuth());
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
};

const configuredEnv = {
  GOOGLE_CLIENT_ID: 'google-id',
  GOOGLE_CLIENT_SECRET: 'google-secret',
  MICROSOFT_CLIENT_ID: 'ms-id',
  MICROSOFT_CLIENT_SECRET: 'ms-secret',
} as const;

const openExternalMock = (): jest.Mock => {
  const candidate = (globalThis as { __oauthOpenExternal?: jest.Mock }).__oauthOpenExternal;
  if (!candidate) {
    throw new Error('oauth openExternal mock missing');
  }
  return candidate;
};

const lastOpenedUrl = (): string => {
  const calls = openExternalMock().mock.calls;
  const last = calls[calls.length - 1] as readonly unknown[] | undefined;
  return String(last?.[0]);
};

const openCallback = async (query: string): Promise<MockResponse> => {
  const handler = state.handler;
  if (!handler) {
    throw new Error('oauth server was not started');
  }
  const pending = response();
  await handler({ url: `/callback?${query}` }, pending);
  return pending;
};

describe('oauth2', () => {
  beforeEach(() => {
    state.handler = undefined;
    state.errorHandler = undefined;
    state.close.mockReset();
    openExternalMock().mockReset();
  });

  afterEach(() => {
    state.errorHandler?.(new Error('test cleanup'));
    jest.useRealTimers();
  });

  it('refuses to start when provider credentials are missing', async () => {
    await withEnv(
      {
        GOOGLE_CLIENT_ID: undefined,
        GOOGLE_CLIENT_SECRET: undefined,
        MICROSOFT_CLIENT_ID: 'ms-id',
        MICROSOFT_CLIENT_SECRET: 'ms-secret',
      },
      async oauth => {
        const actual = await oauth.startOAuth2Flow('gmail');
        expect(actual.success).toBe(false);
        expect(actual.error).toContain('GOOGLE_CLIENT_ID');
      }
    );
    await withEnv(
      {
        GOOGLE_CLIENT_ID: 'google-id',
        GOOGLE_CLIENT_SECRET: 'google-secret',
        MICROSOFT_CLIENT_ID: undefined,
        MICROSOFT_CLIENT_SECRET: undefined,
      },
      async oauth => {
        const actual = await oauth.startOAuth2Flow('microsoft');
        expect(actual.error).toContain('MICROSOFT_CLIENT_ID');
        expect(oauth.isOAuth2Configured('gmail')).toBe(true);
        expect(oauth.isOAuth2Configured('microsoft')).toBe(false);
        expect(oauth.isOAuth2Configured('icloud')).toBe(true);
        expect(oauth.isOAuth2Configured('yahoo')).toBe(true);
        expect(oauth.isOAuth2Configured('aol')).toBe(true);
      }
    );
  });

  it('exchanges a callback for tokens and reads each user-info shape', async () => {
    await withEnv(configuredEnv, async oauth => {
      jest.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);
      const profiles: readonly Record<string, string>[] = [
        { email: 'ada@example.com' },
        { mail: 'ada@outlook.com' },
        { userPrincipalName: 'ada@contoso.com' },
      ];
      for (const [index, profile] of profiles.entries()) {
        installFetch(async url => {
          if (url.includes('/token')) {
            return httpResponse(200, {
              access_token: 'access',
              refresh_token: 'refresh',
              expires_in: 3600,
            } satisfies TokenBody);
          }
          return httpResponse(200, profile);
        });
        const provider = index === 0 ? 'gmail' : 'microsoft';
        const pending = oauth.startOAuth2Flow(provider);
        const opened = String(lastOpenedUrl());
        const stateValue = new URL(opened).searchParams.get('state') ?? '';
        const page = await openCallback(`code=abc&state=${stateValue}`);
        await expect(pending).resolves.toMatchObject({
          success: true,
          provider,
          email: Object.values(profile)[0],
          tokens: {
            accessToken: 'access',
            refreshToken: 'refresh',
            expiresAt: 1_700_000_000_000 + 3_600_000,
          },
        });
        expect(page.end).toHaveBeenCalledWith(expect.stringContaining('Connexion réussie'));
        const again = response();
        await state.handler?.({ url: '/callback?code=abc&state=again' }, again);
        expect(again.end).toHaveBeenCalledWith(expect.stringContaining('Already processed'));
      }
      expect(oauth.getOAuth2ClientCredentials('gmail').tokenUrl).toContain('googleapis');
      expect(oauth.getOAuth2ClientCredentials('microsoft').clientId).toBe('ms-id');
      jest.spyOn(Date, 'now').mockRestore();
    });
  });

  it('rejects invalid callbacks, token errors, and user-info failures', async () => {
    await withEnv(configuredEnv, async oauth => {
      const start = async (): Promise<ReturnType<OAuthModule['startOAuth2Flow']>> =>
        oauth.startOAuth2Flow('gmail');

      let pending = start();
      let opened = String(lastOpenedUrl());
      let stateValue = new URL(opened).searchParams.get('state') ?? '';
      let page = await openCallback('error=access_denied');
      await expect(pending).resolves.toEqual({
        success: false,
        error: 'gmail auth error: access_denied',
      });
      expect(page.writeHead).toHaveBeenCalledWith(200, {
        'Content-Type': 'text/html; charset=utf-8',
      });

      pending = start();
      page = await openCallback('code=abc&state=nope');
      await expect(pending).resolves.toMatchObject({ error: 'Invalid callback parameters' });
      expect(page.writeHead).toHaveBeenCalledWith(400, {
        'Content-Type': 'text/html; charset=utf-8',
      });

      pending = start();
      opened = String(lastOpenedUrl());
      stateValue = new URL(opened).searchParams.get('state') ?? '';
      page = await openCallback(`state=${stateValue}`);
      await expect(pending).resolves.toMatchObject({ error: 'Invalid callback parameters' });

      const notFound = response();
      pending = start();
      await state.handler?.({ url: '/health' }, notFound);
      expect(notFound.writeHead).toHaveBeenCalledWith(404);
      await state.handler?.({}, response());
      page = await openCallback('error=stop');
      await expect(pending).resolves.toMatchObject({ success: false });

      installFetch(async url => {
        if (url.includes('/token')) {
          return httpResponse(400, 'bad-token');
        }
        return httpResponse(200, { email: 'ada@example.com' });
      });
      pending = start();
      opened = String(lastOpenedUrl());
      page = await openCallback(
        `code=abc&state=${new URL(opened).searchParams.get('state') ?? ''}`
      );
      await expect(pending).resolves.toMatchObject({
        success: false,
        error: 'Token exchange failed (400): bad-token',
      });
      expect(page.end).toHaveBeenCalledWith(expect.stringContaining('bad-token'));

      installFetch(async () => httpResponse(200, { access_token: 'access', expires_in: 10 }));
      pending = start();
      opened = String(lastOpenedUrl());
      await openCallback(`code=abc&state=${new URL(opened).searchParams.get('state') ?? ''}`);
      await expect(pending).resolves.toMatchObject({
        error: 'No refresh token received. Make sure consent is requested.',
      });

      installFetch(async url => {
        if (url.includes('/token')) {
          return httpResponse(200, {
            access_token: 'access',
            refresh_token: 'refresh',
            expires_in: 10,
          });
        }
        return httpResponse(401, {});
      });
      pending = start();
      opened = String(lastOpenedUrl());
      await openCallback(`code=abc&state=${new URL(opened).searchParams.get('state') ?? ''}`);
      await expect(pending).resolves.toMatchObject({ error: 'Failed to get user info (401)' });

      installFetch(async url => {
        if (url.includes('/token')) {
          return httpResponse(200, {
            access_token: 'access',
            refresh_token: 'refresh',
            expires_in: 10,
          });
        }
        return httpResponse(200, { email: '' });
      });
      pending = start();
      opened = String(lastOpenedUrl());
      await openCallback(`code=abc&state=${new URL(opened).searchParams.get('state') ?? ''}`);
      await expect(pending).resolves.toMatchObject({
        error: 'Email not found in user info response',
      });

      installFetch(async () => {
        throw new Error('network down');
      });
      pending = start();
      opened = String(lastOpenedUrl());
      await openCallback(`code=abc&state=${new URL(opened).searchParams.get('state') ?? ''}`);
      await expect(pending).resolves.toMatchObject({ error: 'network down' });

      installFetch(async () => {
        throw 'boom';
      });
      pending = start();
      opened = String(lastOpenedUrl());
      page = await openCallback(
        `code=abc&state=${new URL(opened).searchParams.get('state') ?? ''}`
      );
      await expect(pending).resolves.toMatchObject({ error: 'Token exchange failed' });
      expect(page.end).toHaveBeenCalledWith(expect.stringContaining('Token exchange failed'));
    });
  });

  it('times out, reports a server error, and ignores a late server error', async () => {
    await withEnv(configuredEnv, async oauth => {
      jest.useFakeTimers();
      const timedOut = oauth.startOAuth2Flow('gmail');
      await jest.advanceTimersByTimeAsync(5 * 60 * 1000);
      await expect(timedOut).resolves.toEqual({
        success: false,
        error: 'Authentication timed out',
      });
      installFetch(async url => {
        if (url.includes('/token')) {
          return httpResponse(200, {
            access_token: 'access',
            refresh_token: 'refresh',
            expires_in: 10,
          });
        }
        return httpResponse(200, { email: 'ada@example.com' });
      });
      const finished = oauth.startOAuth2Flow('gmail');
      const finishedUrl = lastOpenedUrl();
      await openCallback(`code=abc&state=${new URL(finishedUrl).searchParams.get('state') ?? ''}`);
      await expect(finished).resolves.toMatchObject({ success: true });
      await jest.advanceTimersByTimeAsync(5 * 60 * 1000);
      jest.useRealTimers();

      const failed = oauth.startOAuth2Flow('microsoft');
      state.errorHandler?.(new Error('EADDRINUSE'));
      await expect(failed).resolves.toEqual({
        success: false,
        error: 'Server error: EADDRINUSE',
      });

      installFetch(async url => {
        if (url.includes('/token')) {
          return httpResponse(200, {
            access_token: 'access',
            refresh_token: 'refresh',
            expires_in: 10,
          });
        }
        return httpResponse(200, { email: 'ada@example.com' });
      });
      state.close.mockImplementation(() => {
        throw new Error('already closed');
      });
      const pending = oauth.startOAuth2Flow('gmail');
      const opened = String(lastOpenedUrl());
      await openCallback(`code=abc&state=${new URL(opened).searchParams.get('state') ?? ''}`);
      await expect(pending).resolves.toMatchObject({ success: true });
      state.errorHandler?.(new Error('late'));
      await expect(pending).resolves.toMatchObject({ success: true });
    });
  });

  it('ignores the timeout after the browser flow already finished', async () => {
    await withEnv(configuredEnv, async oauth => {
      jest.useFakeTimers();
      const clearTimeoutSpy = jest
        .spyOn(global, 'clearTimeout')
        .mockImplementation(() => undefined);
      installFetch(async url => {
        if (url.includes('/token')) {
          return httpResponse(200, {
            access_token: 'access',
            refresh_token: 'refresh',
            expires_in: 10,
          });
        }
        return httpResponse(200, { email: 'ada@example.com' });
      });
      const finished = oauth.startOAuth2Flow('gmail');
      const finishedUrl = lastOpenedUrl();
      await openCallback(`code=abc&state=${new URL(finishedUrl).searchParams.get('state') ?? ''}`);
      await expect(finished).resolves.toMatchObject({ success: true });
      await jest.advanceTimersByTimeAsync(5 * 60 * 1000);
      clearTimeoutSpy.mockRestore();
      jest.useRealTimers();
    });
  });

  it('refreshes and revokes tokens', async () => {
    await withEnv(configuredEnv, async oauth => {
      jest.spyOn(Date, 'now').mockReturnValue(50);
      installFetch(async () =>
        httpResponse(200, { access_token: 'next', expires_in: 5 } satisfies TokenBody)
      );
      await expect(oauth.refreshAccessToken('gmail', 'refresh')).resolves.toEqual({
        accessToken: 'next',
        expiresAt: 50 + 5_000,
      });
      installFetch(async () => httpResponse(401, 'expired'));
      await expect(oauth.refreshAccessToken('microsoft', 'refresh')).rejects.toThrow(
        'Token refresh failed (401): expired'
      );
      const fetchMock = jest.fn(async (_input: Parameters<typeof fetch>[0]) =>
        httpResponse(200, {})
      );
      global.fetch = fetchMock as unknown as typeof fetch;
      await oauth.revokeToken('gmail', 'access token');
      expect(String(fetchMock.mock.calls[0]?.[0])).toContain('token=access%20token');
      global.fetch = (async () => {
        throw new Error('offline');
      }) as typeof fetch;
      await expect(oauth.revokeToken('microsoft', 'access')).resolves.toBeUndefined();
      jest.spyOn(Date, 'now').mockRestore();
    });
  });
});
