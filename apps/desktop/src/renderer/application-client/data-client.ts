import type { FileOperationResult } from '../../shared/types/common';
import type {
  InvoiceFolderChooseResult,
  InvoiceFolderGetResult,
  InvoiceFolderImportResult,
} from '../../shared/types/invoice-folder';

export const exportAppData = async (): Promise<FileOperationResult> =>
  window.electronAPI.data.export();

export const importAppData = async (): Promise<FileOperationResult> =>
  window.electronAPI.data.import();

export const exportEncryptedAppData = async (password: string): Promise<FileOperationResult> =>
  window.electronAPI.data.exportEncrypted(password);

export const importEncryptedAppData = async (password: string): Promise<FileOperationResult> =>
  window.electronAPI.data.importEncrypted(password);

export const exportMonthlyRevenueByMonths = async (
  request: string[] | { monthKeys: string[]; patientQuery?: string }
): Promise<FileOperationResult> => window.electronAPI.data.exportMonthlyRevenueByMonths(request);

export const getInvoiceFolder = async (): Promise<InvoiceFolderGetResult> =>
  window.electronAPI.data.getInvoiceFolder();

export const chooseInvoiceFolder = async (): Promise<InvoiceFolderChooseResult> =>
  window.electronAPI.data.chooseInvoiceFolder();

export const importInvoiceFolder = async (): Promise<InvoiceFolderImportResult> =>
  window.electronAPI.data.importInvoiceFolder();

export const subscribeDbReady = (callback: () => void): (() => void) =>
  window.electronAPI.onDbReady(callback);
