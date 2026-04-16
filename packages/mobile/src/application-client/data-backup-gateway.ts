import type { AppDataSnapshot } from '@practice-manager/application';

import { getDataBackupUseCases } from '@/composition/root';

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

export const importFullSnapshot = async (snapshot: AppDataSnapshot): Promise<void> => {
  const useCases = await getDataBackupUseCases();
  useCases.importFullSnapshot(snapshot);
};

export const importDesktopBackupJson = async (json: string): Promise<void> => {
  const snapshot = parseDesktopBackupJson(json);
  await importFullSnapshot(snapshot);
};

export const exportFullSnapshot = async (): Promise<AppDataSnapshot> => {
  const useCases = await getDataBackupUseCases();
  return useCases.exportFullSnapshot();
};
