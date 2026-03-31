/**
 * OAuth2 service for provider authentication.
 *
 * Supports Gmail and Microsoft accounts.
 */

import crypto from 'node:crypto';
import http from 'node:http';
import { URL } from 'node:url';

import { shell } from 'electron';

import type { EmailProvider } from '../../../shared/types/email';
import { logger } from '../../utils/logger';

type OAuthProvider = 'gmail' | 'microsoft';

interface OAuthProviderConfig {
  authUrl: string;
  tokenUrl: string;
  userInfoUrl: string;
  revokeUrl: string;
  scopes: string[];
  clientId: string;
  clientSecret: string;
}

const OAUTH_PROVIDER_CONFIG: Record<OAuthProvider, OAuthProviderConfig> = {
  gmail: {
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    userInfoUrl: 'https://www.googleapis.com/oauth2/v2/userinfo',
    revokeUrl: 'https://oauth2.googleapis.com/revoke',
    scopes: [
      'https://mail.google.com/',
      'https://www.googleapis.com/auth/gmail.settings.basic',
      'https://www.googleapis.com/auth/calendar.events',
      'email',
    ],
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  },
  microsoft: {
    authUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    userInfoUrl: 'https://graph.microsoft.com/v1.0/me',
    revokeUrl:
      'https://login.microsoftonline.com/common/oauth2/v2.0/logout?post_logout_redirect_uri=https://localhost',
    scopes: [
      'offline_access',
      'openid',
      'email',
      'profile',
      'https://outlook.office.com/SMTP.Send',
      'https://graph.microsoft.com/Calendars.ReadWrite',
    ],
    clientId: process.env.MICROSOFT_CLIENT_ID || '',
    clientSecret: process.env.MICROSOFT_CLIENT_SECRET || '',
  },
};

export interface OAuth2Tokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

export interface OAuth2Result {
  success: boolean;
  provider?: OAuthProvider;
  email?: string;
  tokens?: OAuth2Tokens;
  error?: string;
}

export async function startOAuth2Flow(provider: OAuthProvider): Promise<OAuth2Result> {
  const providerConfig = OAUTH_PROVIDER_CONFIG[provider];
  if (!providerConfig.clientId || !providerConfig.clientSecret) {
    const credentialsLabel =
      provider === 'gmail'
        ? 'GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET'
        : 'MICROSOFT_CLIENT_ID / MICROSOFT_CLIENT_SECRET';
    return {
      success: false,
      error: `OAuth2 credentials are not configured for ${provider}. Set ${credentialsLabel}.`,
    };
  }

  return new Promise<OAuth2Result>(resolve => {
    const state = crypto.randomBytes(16).toString('hex');
    let resolved = false;

    const server = http.createServer(async (req, res) => {
      if (resolved) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<html><body><p>Already processed. You can close this tab.</p></body></html>');
        return;
      }

      const url = new URL(req.url || '/', 'http://127.0.0.1');
      if (url.pathname !== '/callback') {
        res.writeHead(404);
        res.end('Not found');
        return;
      }

      const code = url.searchParams.get('code');
      const returnedState = url.searchParams.get('state');
      const error = url.searchParams.get('error');
      if (error) {
        resolved = true;
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(
          '<html><body><h2>Authentification annulée</h2><p>Vous pouvez fermer cet onglet.</p></body></html>'
        );
        cleanup();
        resolve({ success: false, error: `${provider} auth error: ${error}` });
        return;
      }

      if (!code || returnedState !== state) {
        resolved = true;
        res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(
          '<html><body><h2>Erreur</h2><p>Requête invalide. Vous pouvez fermer cet onglet.</p></body></html>'
        );
        cleanup();
        resolve({ success: false, error: 'Invalid callback parameters' });
        return;
      }

      try {
        const port = (server.address() as { port: number }).port;
        const redirectUri = `http://127.0.0.1:${port}/callback`;
        const tokens = await exchangeCodeForTokens(provider, code, redirectUri);
        const email = await getUserEmail(provider, tokens.accessToken);
        resolved = true;
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(
          `<html><body><h2>Connexion réussie !</h2><p>Compte connecté : ${email}</p><p>Vous pouvez fermer cet onglet et revenir à l'application.</p></body></html>`
        );
        cleanup();
        resolve({ success: true, provider, email, tokens });
      } catch (err) {
        resolved = true;
        const message = err instanceof Error ? err.message : 'Token exchange failed';
        logger.error('OAuth2 token exchange failed', err);
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(
          `<html><body><h2>Erreur</h2><p>${message}</p><p>Vous pouvez fermer cet onglet.</p></body></html>`
        );
        cleanup();
        resolve({ success: false, error: message });
      }
    });

    const timeout = setTimeout(
      () => {
        if (!resolved) {
          resolved = true;
          cleanup();
          resolve({ success: false, error: 'Authentication timed out' });
        }
      },
      5 * 60 * 1000
    );

    function cleanup(): void {
      clearTimeout(timeout);
      try {
        server.close();
      } catch {
        // ignore
      }
    }

    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as { port: number }).port;
      const redirectUri = `http://127.0.0.1:${port}/callback`;
      const authUrl = new URL(providerConfig.authUrl);
      authUrl.searchParams.set('client_id', providerConfig.clientId);
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('scope', providerConfig.scopes.join(' '));
      authUrl.searchParams.set('access_type', 'offline');
      authUrl.searchParams.set('prompt', 'consent');
      authUrl.searchParams.set('state', state);
      logger.info('Opening browser for OAuth2 authorization', { provider, port });
      shell.openExternal(authUrl.toString());
    });

    server.on('error', err => {
      if (!resolved) {
        resolved = true;
        cleanup();
        resolve({ success: false, error: `Server error: ${err.message}` });
      }
    });
  });
}

async function exchangeCodeForTokens(
  provider: OAuthProvider,
  code: string,
  redirectUri: string
): Promise<OAuth2Tokens> {
  const providerConfig = OAUTH_PROVIDER_CONFIG[provider];
  const body = new URLSearchParams({
    code,
    client_id: providerConfig.clientId,
    client_secret: providerConfig.clientSecret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
  });
  const response = await fetch(providerConfig.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Token exchange failed (${response.status}): ${text}`);
  }

  const data = (await response.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
  };
  if (!data.refresh_token) {
    throw new Error('No refresh token received. Make sure consent is requested.');
  }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
}

export async function refreshAccessToken(
  provider: OAuthProvider,
  refreshToken: string
): Promise<{ accessToken: string; expiresAt: number }> {
  const providerConfig = OAUTH_PROVIDER_CONFIG[provider];
  const body = new URLSearchParams({
    refresh_token: refreshToken,
    client_id: providerConfig.clientId,
    client_secret: providerConfig.clientSecret,
    grant_type: 'refresh_token',
  });
  const response = await fetch(providerConfig.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Token refresh failed (${response.status}): ${text}`);
  }
  const data = (await response.json()) as { access_token: string; expires_in: number };
  return {
    accessToken: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
}

async function getUserEmail(provider: OAuthProvider, accessToken: string): Promise<string> {
  const providerConfig = OAUTH_PROVIDER_CONFIG[provider];
  const response = await fetch(providerConfig.userInfoUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw new Error(`Failed to get user info (${response.status})`);
  }
  const data = (await response.json()) as {
    email?: string;
    mail?: string;
    userPrincipalName?: string;
  };
  const email = data.email ?? data.mail ?? data.userPrincipalName;
  if (!email) {
    throw new Error('Email not found in user info response');
  }
  return email;
}

export async function revokeToken(provider: OAuthProvider, token: string): Promise<void> {
  try {
    const providerConfig = OAUTH_PROVIDER_CONFIG[provider];
    await fetch(`${providerConfig.revokeUrl}?token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
  } catch (err) {
    logger.error('Failed to revoke token', err);
  }
}

export function isOAuth2Configured(provider: EmailProvider): boolean {
  if (provider !== 'gmail' && provider !== 'microsoft') {
    return true;
  }
  const oauthProvider: OAuthProvider = provider;
  const providerConfig = OAUTH_PROVIDER_CONFIG[oauthProvider];
  return Boolean(providerConfig.clientId && providerConfig.clientSecret);
}

export function getOAuth2ClientCredentials(provider: OAuthProvider): {
  clientId: string;
  clientSecret: string;
  tokenUrl: string;
} {
  const providerConfig = OAUTH_PROVIDER_CONFIG[provider];
  return {
    clientId: providerConfig.clientId,
    clientSecret: providerConfig.clientSecret,
    tokenUrl: providerConfig.tokenUrl,
  };
}
