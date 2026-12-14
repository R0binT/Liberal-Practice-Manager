import type { AppDataSnapshot } from '@practice-manager/application';

import { getDataBackupUseCases } from '@/composition/root';

import { parseDesktopBackupJson } from './parse-desktop-backup-json';

export { parseDesktopBackupJson } from './parse-desktop-backup-json';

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
