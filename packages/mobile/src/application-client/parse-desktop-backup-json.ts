import type { AppDataSnapshot } from '@practice-manager/application';

/**
 * Validates and parses JSON produced by the desktop app’s full export (`exportData` / backup IPC).
 * Values are **already decrypted** on desktop before JSON serialization — mobile stores them as plaintext SQLite.
 */
export const parseDesktopBackupJson = (json: string): AppDataSnapshot => {
  let root: unknown;
  try {
    root = JSON.parse(json) as unknown;
  } catch {
    throw new Error('Le fichier n’est pas un JSON valide.');
  }
  if (root == null || typeof root !== 'object' || Array.isArray(root)) {
    throw new Error('Le JSON doit être un objet (sauvegarde complète).');
  }
  const record = root as Record<string, unknown>;
  if (!Array.isArray(record.patients)) {
    throw new Error('Champ « patients » manquant ou invalide.');
  }
  return root as AppDataSnapshot;
};