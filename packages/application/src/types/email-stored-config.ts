/**
 * Email account row as persisted for outbound mail (desktop SQLite meta keys).
 */
export type StoredEmailOAuth2Config = {
  readonly provider: string;
  readonly authType: 'oauth2' | 'appPassword';
  readonly email: string;
  readonly secret: string;
} | null;
