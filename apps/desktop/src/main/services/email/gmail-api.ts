/**
 * Gmail API helpers - fetch user's signature from Gmail settings.
 *
 * The signature is configured in Gmail (Settings > General > Signature)
 * and can be retrieved via users.settings.sendAs API.
 */

import { logger } from '../../utils/logger';

import { refreshAccessToken } from './oauth2';

const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users';

export interface GmailSendAs {
  sendAsEmail: string;
  signature?: string;
  isDefault?: boolean;
  isPrimary?: boolean;
}

/**
 * Fetch the user's Gmail signature for their default send-as address.
 * Returns null if no signature is configured or if the API call fails.
 *
 * Note: Users must have reconnected their Gmail account after the
 * gmail.settings.basic scope was added to use this feature.
 */
export async function fetchGmailSignature(
  userEmail: string,
  refreshToken: string
): Promise<string | null> {
  try {
    const { accessToken } = await refreshAccessToken('gmail', refreshToken);

    // List all send-as aliases to find the default/primary
    const listRes = await fetch(`${GMAIL_API_BASE}/me/settings/sendAs`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!listRes.ok) {
      const text = await listRes.text();
      logger.warn('Failed to fetch Gmail sendAs list', {
        status: listRes.status,
        error: text,
      });
      return null;
    }

    const listData = (await listRes.json()) as { sendAs?: GmailSendAs[] };
    const sendAsList = listData.sendAs ?? [];

    // Find the send-as that matches the user's email (default or primary)
    const sendAs =
      sendAsList.find(s => s.sendAsEmail === userEmail && (s.isDefault || s.isPrimary)) ??
      sendAsList.find(s => s.isDefault || s.isPrimary) ??
      sendAsList[0];

    if (!sendAs?.signature?.trim()) {
      return null;
    }

    return sendAs.signature.trim();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.warn('Could not fetch Gmail signature', { error: message });
    return null;
  }
}
