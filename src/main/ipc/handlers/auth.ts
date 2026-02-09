/**
 * IPC handlers for authentication operations
 */

import { ipcMain } from 'electron';

import type { AuthSetupInput, AuthVerifyInput, AuthChangeInput, AuthConfig, AuthStatus } from '../../../shared/types';
import { IPC_CHANNELS } from '../../config/constants';
import { dbManager } from '../../services/data';
import { auditService } from '../../services/audit/audit';
import { cryptoService } from '../../services/security/crypto';
import { logger } from '../../utils/logger';

const AUTH_CONFIG_KEY = 'auth_config';

function getAuthConfig(): AuthConfig | null {
  const raw = dbManager.getMetaValue(AUTH_CONFIG_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthConfig;
  } catch {
    return null;
  }
}

function saveAuthConfig(config: AuthConfig): void {
  dbManager.setMetaValue(AUTH_CONFIG_KEY, JSON.stringify(config));
}

export function registerAuthHandlers(): void {
  // Check if auth is configured
  ipcMain.handle(IPC_CHANNELS.AUTH_IS_SETUP, async (): Promise<AuthStatus> => {
    try {
      const config = getAuthConfig();
      if (!config) {
        return { configured: false };
      }
      return { configured: true, type: config.type };
    } catch (error) {
      logger.error('Failed to check auth setup', error);
      return { configured: false };
    }
  });

  // First-time setup
  ipcMain.handle(IPC_CHANNELS.AUTH_SETUP, async (_event, input: AuthSetupInput): Promise<{ success: boolean; error?: string }> => {
    try {
      const existing = getAuthConfig();
      if (existing) {
        return { success: false, error: 'Authentication is already configured' };
      }

      // Generate salts
      const authSalt = cryptoService.generateSalt();
      const encryptionSalt = cryptoService.generateSalt();

      // Hash the credential for authentication
      const hash = cryptoService.hashPassword(input.credential, authSalt);

      // Derive encryption key
      const encryptionKey = cryptoService.deriveKey(input.credential, encryptionSalt);

      // Create canary to verify key on future logins
      const canary = cryptoService.createCanary(encryptionKey);

      // Save config
      const config: AuthConfig = {
        type: input.type,
        hash,
        salt: authSalt.toString('base64'),
        encryptionSalt: encryptionSalt.toString('base64'),
        canary,
      };
      saveAuthConfig(config);

      // Set session key
      cryptoService.setSessionKey(encryptionKey);

      // Encrypt existing unencrypted patient data
      migrateExistingDataToEncrypted(encryptionKey);

      logger.info('Authentication setup complete', { type: input.type });
      return { success: true };
    } catch (error) {
      logger.error('Failed to setup authentication', error);
      return { success: false, error: 'Failed to setup authentication' };
    }
  });

  // Verify credentials (login)
  ipcMain.handle(IPC_CHANNELS.AUTH_VERIFY, async (_event, input: AuthVerifyInput): Promise<{ success: boolean; error?: string }> => {
    try {
      const config = getAuthConfig();
      if (!config) {
        return { success: false, error: 'Authentication not configured' };
      }

      const authSalt = Buffer.from(config.salt, 'base64');
      const isValid = cryptoService.verifyPassword(input.credential, authSalt, config.hash);

      if (!isValid) {
        return { success: false, error: 'Invalid credentials' };
      }

      // Derive and store session key
      const encryptionSalt = Buffer.from(config.encryptionSalt, 'base64');
      const encryptionKey = cryptoService.deriveKey(input.credential, encryptionSalt);

      // Verify canary to ensure the encryption key is correct
      if (!cryptoService.verifyCanary(config.canary, encryptionKey)) {
        return { success: false, error: 'Encryption key verification failed' };
      }

      cryptoService.setSessionKey(encryptionKey);
      auditService.log('login', 'auth');
      logger.info('Authentication verified successfully');
      return { success: true };
    } catch (error) {
      logger.error('Failed to verify authentication', error);
      return { success: false, error: 'Authentication verification failed' };
    }
  });

  // Change credentials
  ipcMain.handle(IPC_CHANNELS.AUTH_CHANGE, async (_event, input: AuthChangeInput): Promise<{ success: boolean; error?: string }> => {
    try {
      const config = getAuthConfig();
      if (!config) {
        return { success: false, error: 'Authentication not configured' };
      }

      // Verify current credential
      const currentSalt = Buffer.from(config.salt, 'base64');
      const isValid = cryptoService.verifyPassword(input.currentCredential, currentSalt, config.hash);
      if (!isValid) {
        return { success: false, error: 'Current credentials are invalid' };
      }

      // Derive old key
      const oldEncSalt = Buffer.from(config.encryptionSalt, 'base64');
      const oldKey = cryptoService.deriveKey(input.currentCredential, oldEncSalt);

      // Generate new salts
      const newAuthSalt = cryptoService.generateSalt();
      const newEncSalt = cryptoService.generateSalt();

      // Hash new credential
      const newHash = cryptoService.hashPassword(input.newCredential, newAuthSalt);

      // Derive new key
      const newKey = cryptoService.deriveKey(input.newCredential, newEncSalt);

      // Re-encrypt all data with new key
      reEncryptAllData(oldKey, newKey);

      // Create new canary
      const newCanary = cryptoService.createCanary(newKey);

      // Save new config
      const newConfig: AuthConfig = {
        type: input.newType ?? config.type,
        hash: newHash,
        salt: newAuthSalt.toString('base64'),
        encryptionSalt: newEncSalt.toString('base64'),
        canary: newCanary,
      };
      saveAuthConfig(newConfig);

      // Update session key
      cryptoService.setSessionKey(newKey);

      auditService.log('update', 'auth', undefined, 'Credentials changed');
      logger.info('Authentication credentials changed successfully');
      return { success: true };
    } catch (error) {
      logger.error('Failed to change authentication credentials', error);
      return { success: false, error: 'Failed to change credentials' };
    }
  });

  // Lock (clear session key)
  ipcMain.handle(IPC_CHANNELS.AUTH_LOCK, async (): Promise<{ success: boolean }> => {
    auditService.log('logout', 'auth');
    cryptoService.clearSessionKey();
    logger.info('Application locked');
    return { success: true };
  });
}

/**
 * Encrypt existing unencrypted patient data during first-time auth setup.
 */
function migrateExistingDataToEncrypted(key: Buffer): void {
  const patients = dbManager.getAllPatients();
  for (const patient of patients) {
    if (!patient.id) continue;
    // Re-save each patient — the encryption happens in patientToRow when crypto is active
    // We need to encrypt the raw fields that are currently plain text
    const updates: Record<string, string | null> = {};
    if (patient.phone && !cryptoService.isEncrypted(patient.phone)) {
      updates.phone = cryptoService.encryptField(patient.phone, key);
    }
    if (patient.email && !cryptoService.isEncrypted(patient.email)) {
      updates.email = cryptoService.encryptField(patient.email, key);
    }
    if (patient.socialSecurityNumber && !cryptoService.isEncrypted(patient.socialSecurityNumber)) {
      updates.social_security_number = cryptoService.encryptField(patient.socialSecurityNumber, key);
    }
    if (patient.dateOfBirth && !cryptoService.isEncrypted(patient.dateOfBirth)) {
      updates.date_of_birth = cryptoService.encryptField(patient.dateOfBirth, key);
    }
    if (patient.address && !cryptoService.isEncrypted(patient.address)) {
      updates.address = cryptoService.encryptField(patient.address, key);
    }
    if (patient.notes && !cryptoService.isEncrypted(patient.notes)) {
      updates.notes = cryptoService.encryptField(patient.notes, key);
    }

    if (Object.keys(updates).length > 0) {
      const setClauses = Object.keys(updates).map(col => `${col} = ?`).join(', ');
      const values = Object.values(updates);
      dbManager.runRawUpdate(
        `UPDATE patients SET ${setClauses} WHERE id = ?`,
        [...values, patient.id]
      );
    }
  }

  // Encrypt billing session notes
  const allSessions = dbManager.getAllBillingSessions();
  for (const session of allSessions) {
    if (session.notes && !cryptoService.isEncrypted(session.notes)) {
      const encryptedNotes = cryptoService.encryptField(session.notes, key);
      dbManager.runRawUpdate(
        'UPDATE billing_sessions SET notes = ? WHERE id = ?',
        [encryptedNotes, session.id]
      );
    }
  }
}

/**
 * Re-encrypt all data with a new key (for password change).
 */
function reEncryptAllData(oldKey: Buffer, newKey: Buffer): void {
  const patients = dbManager.getAllPatients();
  for (const patient of patients) {
    if (!patient.id) continue;
    const updates: Record<string, string | null> = {};

    // Decrypt with old key, re-encrypt with new key
    const fieldsToReEncrypt = [
      { col: 'phone', value: patient.phone },
      { col: 'email', value: patient.email },
      { col: 'social_security_number', value: patient.socialSecurityNumber },
      { col: 'date_of_birth', value: patient.dateOfBirth },
      { col: 'address', value: patient.address },
      { col: 'notes', value: patient.notes },
    ];

    for (const field of fieldsToReEncrypt) {
      if (field.value) {
        // The rowToPatient already decrypted with old key (via session key),
        // so field.value is already plaintext. Just re-encrypt with new key.
        updates[field.col] = cryptoService.encryptField(field.value, newKey);
      }
    }

    if (Object.keys(updates).length > 0) {
      const setClauses = Object.keys(updates).map(col => `${col} = ?`).join(', ');
      const values = Object.values(updates);
      dbManager.runRawUpdate(
        `UPDATE patients SET ${setClauses} WHERE id = ?`,
        [...values, patient.id]
      );
    }
  }

  // Re-encrypt billing session notes
  const allSessions = dbManager.getAllBillingSessions();
  for (const session of allSessions) {
    if (session.notes) {
      const encryptedNotes = cryptoService.encryptField(session.notes, newKey);
      dbManager.runRawUpdate(
        'UPDATE billing_sessions SET notes = ? WHERE id = ?',
        [encryptedNotes, session.id]
      );
    }
  }
}
