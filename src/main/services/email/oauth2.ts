/**
 * Google OAuth2 service for Gmail authentication.
 *
 * Implements the OAuth2 Authorization Code flow for desktop apps:
 * 1. Starts a local HTTP server to receive the callback
 * 2. Opens the user's browser to Google's consent screen
 * 3. Exchanges the authorization code for tokens
 * 4. Retrieves the user's email from the userinfo endpoint
 *
 * Requires a Google Cloud project with the Gmail API enabled
 * and OAuth2 credentials (Desktop application type).
 */

import crypto from 'node:crypto';
import http from 'node:http';
import { URL } from 'node:url';

import { shell } from 'electron';

import { logger } from '../../utils/logger';

// ---------------------------------------------------------------------------
// Google OAuth2 endpoints
// ---------------------------------------------------------------------------
const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v2/userinfo';
const GOOGLE_REVOKE_URL = 'https://oauth2.googleapis.com/revoke';

// ---------------------------------------------------------------------------
// Scopes required for sending email via Gmail SMTP + reading user email + signature
// ---------------------------------------------------------------------------
const SCOPES = [
  'https://mail.google.com/', // Gmail SMTP access
  'https://www.googleapis.com/auth/gmail.settings.basic', // Read send-as settings (signature)
  'email', // User email address
];

// ---------------------------------------------------------------------------
// OAuth2 Client credentials
// Replace these with your own from Google Cloud Console:
//   1. Go to https://console.cloud.google.com/
//   2. Create a project (or select existing)
//   3. Enable the Gmail API
//   4. Go to Credentials → Create Credentials → OAuth client ID
//   5. Application type: Desktop application
//   6. Copy Client ID and Client Secret below
// ---------------------------------------------------------------------------
const CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';

export interface OAuth2Tokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // timestamp in ms
}

export interface OAuth2Result {
  success: boolean;
  email?: string;
  tokens?: OAuth2Tokens;
  error?: string;
}

/**
 * Start the OAuth2 authorization flow.
 *
 * Opens the user's browser to Google's consent screen and waits
 * for the authorization code callback on a local HTTP server.
 */
export async function startOAuth2Flow(): Promise<OAuth2Result> {
  if (!CLIENT_ID || !CLIENT_SECRET) {
    return {
      success: false,
      error:
        'Google OAuth2 credentials are not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET environment variables.',
    };
  }

  return new Promise<OAuth2Result>(resolve => {
    const state = crypto.randomBytes(16).toString('hex');
    let resolved = false;

    // Create a local HTTP server to receive the OAuth2 callback
    const server = http.createServer(async (req, res) => {
      if (resolved) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<html><body><p>Already processed. You can close this tab.</p></body></html>');
        return;
      }

      const url = new URL(req.url || '/', `http://127.0.0.1`);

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
        resolve({ success: false, error: `Google auth error: ${error}` });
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

      // Exchange the authorization code for tokens
      try {
        const port = (server.address() as { port: number }).port;
        const redirectUri = `http://127.0.0.1:${port}/callback`;
        const tokens = await exchangeCodeForTokens(code, redirectUri);
        const email = await getUserEmail(tokens.accessToken);

        resolved = true;
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(
          `<html><body><h2>Connexion réussie !</h2><p>Compte connecté : ${email}</p><p>Vous pouvez fermer cet onglet et revenir à l'application.</p></body></html>`
        );
        cleanup();
        resolve({ success: true, email, tokens });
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

    // Timeout after 5 minutes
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

    function cleanup() {
      clearTimeout(timeout);
      try {
        server.close();
      } catch {
        // ignore
      }
    }

    // Listen on a random available port
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as { port: number }).port;
      const redirectUri = `http://127.0.0.1:${port}/callback`;

      const authUrl = new URL(GOOGLE_AUTH_URL);
      authUrl.searchParams.set('client_id', CLIENT_ID);
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('scope', SCOPES.join(' '));
      authUrl.searchParams.set('access_type', 'offline');
      authUrl.searchParams.set('prompt', 'consent');
      authUrl.searchParams.set('state', state);

      logger.info('Opening browser for OAuth2 authorization', { port });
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

/**
 * Exchange an authorization code for access and refresh tokens.
 */
async function exchangeCodeForTokens(code: string, redirectUri: string): Promise<OAuth2Tokens> {
  const body = new URLSearchParams({
    code,
    client_id: CLIENT_ID,
    client_secret: CLIENT_SECRET,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
  });

  const response = await fetch(GOOGLE_TOKEN_URL, {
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
    throw new Error(
      'No refresh token received. Make sure prompt=consent and access_type=offline are set.'
    );
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
}

/**
 * Refresh an access token using a stored refresh token.
 */
export async function refreshAccessToken(
  refreshToken: string
): Promise<{ accessToken: string; expiresAt: number }> {
  const body = new URLSearchParams({
    refresh_token: refreshToken,
    client_id: CLIENT_ID,
    client_secret: CLIENT_SECRET,
    grant_type: 'refresh_token',
  });

  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Token refresh failed (${response.status}): ${text}`);
  }

  const data = (await response.json()) as {
    access_token: string;
    expires_in: number;
  };

  return {
    accessToken: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
}

/**
 * Get the authenticated user's email address.
 */
async function getUserEmail(accessToken: string): Promise<string> {
  const response = await fetch(GOOGLE_USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new Error(`Failed to get user info (${response.status})`);
  }

  const data = (await response.json()) as { email?: string };
  if (!data.email) {
    throw new Error('Email not found in user info response');
  }

  return data.email;
}

/**
 * Revoke a refresh token (used when disconnecting the account).
 */
export async function revokeToken(token: string): Promise<void> {
  try {
    await fetch(`${GOOGLE_REVOKE_URL}?token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
  } catch (err) {
    logger.error('Failed to revoke token', err);
    // Non-critical — the token will expire on its own
  }
}

/**
 * Returns the Client ID and Secret availability for diagnostics.
 */
export function isOAuth2Configured(): boolean {
  return Boolean(CLIENT_ID && CLIENT_SECRET);
}

export { CLIENT_ID, CLIENT_SECRET };
