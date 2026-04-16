import type { FileOperationResult } from '../../shared/types/common';

export const exportAppData = async (): Promise<FileOperationResult> =>
  window.electronAPI.data.export();

export const importAppData = async (): Promise<FileOperationResult> =>
  window.electronAPI.data.import();

export const exportMonthlyRevenueByMonths = async (
  request: string[] | { monthKeys: string[]; patientQuery?: string }
): Promise<FileOperationResult> => window.electronAPI.data.exportMonthlyRevenueByMonths(request);

export const subscribeDbReady = (callback: () => void): (() => void) =>
  window.electronAPI.onDbReady(callback);
