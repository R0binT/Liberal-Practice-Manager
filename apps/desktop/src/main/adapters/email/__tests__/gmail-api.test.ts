import { logger } from '../../../utils/logger';
import { fetchGmailSignature } from '../gmail-api';
import { refreshAccessToken } from '../oauth2';

jest.mock('../oauth2', () => ({
  refreshAccessToken: jest.fn(),
}));

jest.mock('../../../utils/logger', () => ({
  logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() },
}));

const refreshMock = jest.mocked(refreshAccessToken);
const loggerMock = jest.mocked(logger);

type SendAs = {
  readonly sendAsEmail: string;
  readonly signature?: string;
  readonly isDefault?: boolean;
  readonly isPrimary?: boolean;
};

const jsonResponse = (status: number, body: unknown): Response =>
  ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
    json: async () => body,
  }) as Response;

describe('fetchGmailSignature', () => {
  beforeEach(() => {
    refreshMock.mockReset();
    loggerMock.warn.mockReset();
    refreshMock.mockResolvedValue({ accessToken: 'token', expiresAt: 1 });
  });

  it('returns null when the send-as list cannot be read', async () => {
    global.fetch = (async () => jsonResponse(403, { error: 'denied' })) as typeof fetch;
    await expect(fetchGmailSignature('ada@example.com', 'refresh')).resolves.toBeNull();
    expect(loggerMock.warn).toHaveBeenCalledWith(
      'Failed to fetch Gmail sendAs list',
      expect.objectContaining({ status: 403 })
    );
  });

  it('returns null when no alias has a signature', async () => {
    global.fetch = (async () => jsonResponse(200, {})) as typeof fetch;
    await expect(fetchGmailSignature('ada@example.com', 'refresh')).resolves.toBeNull();
    global.fetch = (async () =>
      jsonResponse(200, {
        sendAs: [{ sendAsEmail: 'ada@example.com', signature: '   ', isDefault: true }],
      })) as typeof fetch;
    await expect(fetchGmailSignature('ada@example.com', 'refresh')).resolves.toBeNull();
  });

  it('prefers the matching default alias, then any default, then the first alias', async () => {
    const sendAs: readonly SendAs[] = [
      { sendAsEmail: 'other@example.com', signature: ' first ', isPrimary: false },
      { sendAsEmail: 'ada@example.com', signature: ' match ', isDefault: true },
      { sendAsEmail: 'primary@example.com', signature: ' primary ', isPrimary: true },
    ];
    global.fetch = (async () => jsonResponse(200, { sendAs })) as typeof fetch;
    await expect(fetchGmailSignature('ada@example.com', 'refresh')).resolves.toBe('match');

    global.fetch = (async () =>
      jsonResponse(200, {
        sendAs: [
          { sendAsEmail: 'ada@example.com', signature: 'not-default' },
          { sendAsEmail: 'other@example.com', signature: ' fallback ', isDefault: true },
        ],
      })) as typeof fetch;
    await expect(fetchGmailSignature('ada@example.com', 'refresh')).resolves.toBe('fallback');

    global.fetch = (async () =>
      jsonResponse(200, {
        sendAs: [{ sendAsEmail: 'other@example.com', signature: ' only ', isPrimary: true }],
      })) as typeof fetch;
    await expect(fetchGmailSignature('missing@example.com', 'refresh')).resolves.toBe('only');
  });

  it('returns null when the token refresh throws', async () => {
    refreshMock.mockRejectedValueOnce(new Error('invalid_grant'));
    await expect(fetchGmailSignature('ada@example.com', 'refresh')).resolves.toBeNull();
    refreshMock.mockRejectedValueOnce('boom');
    await expect(fetchGmailSignature('ada@example.com', 'refresh')).resolves.toBeNull();
    expect(loggerMock.warn).toHaveBeenCalledWith(
      'Could not fetch Gmail signature',
      expect.objectContaining({ error: 'invalid_grant' })
    );
    expect(loggerMock.warn).toHaveBeenCalledWith(
      'Could not fetch Gmail signature',
      expect.objectContaining({ error: 'boom' })
    );
  });
});
