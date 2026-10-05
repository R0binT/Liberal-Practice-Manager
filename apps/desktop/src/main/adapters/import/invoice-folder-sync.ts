import fsPromises from 'node:fs/promises';
import path from 'node:path';

import { logger } from '../../utils/logger';
import { auditService } from '../audit/audit';
import { dbManager } from '../persistence/database';

import {
  INVOICE_FOLDER_META_KEY,
  buildInvoiceFolderImportPlan,
  type InvoiceFolderCreation,
} from './invoice-folder-import';
import { extractPdfText } from './invoice-pdf-text';

export type InvoiceFolderImportResult = {
  readonly success: boolean;
  readonly error?: string;
  readonly createdCount: number;
  readonly skippedExistingCount: number;
  readonly unreadableFileNames: readonly string[];
};

const MAX_PDF_BYTES = 20_000_000;

/** Folder remembered from Import / Export settings. Empty when the user has not chosen one. */
export const getStoredInvoiceFolder = (): string | null => {
  const value = dbManager.getMetaValue(INVOICE_FOLDER_META_KEY)?.trim();
  return value ? value : null;
};

export const storeInvoiceFolder = (folderPath: string): void => {
  dbManager.setMetaValue(INVOICE_FOLDER_META_KEY, path.resolve(folderPath));
};

/**
 * Creates invoice rows for PDF files in the folder that are not already in the app.
 * Files already linked by path or invoice number are left untouched.
 */
export const importMissingInvoicesFromFolder = async (
  folderPath: string
): Promise<InvoiceFolderImportResult> => {
  const folder = path.resolve(folderPath);
  let isDirectory = false;
  try {
    const stats = await fsPromises.stat(folder);
    isDirectory = stats.isDirectory();
  } catch {
    return failedImport('Invoice folder was not found');
  }
  if (!isDirectory) {
    return failedImport('Invoice folder is not a directory');
  }
  const files = await readInvoiceFiles(folder);
  const patients = dbManager
    .getAllPatients()
    .flatMap(patient =>
      typeof patient.id === 'number'
        ? [{ id: patient.id, firstName: patient.firstName, lastName: patient.lastName }]
        : []
    );
  const plan = buildInvoiceFolderImportPlan({
    files,
    existing: dbManager.listInvoiceImportKeys(),
    patients,
  });
  return persistPlan(plan.creations, plan.skippedExistingCount, plan.unreadableFileNames);
};

const persistPlan = (
  creations: readonly InvoiceFolderCreation[],
  skippedExistingCount: number,
  unreadableFileNames: readonly string[]
): InvoiceFolderImportResult => {
  let createdCount = 0;
  const unreadable = [...unreadableFileNames];
  for (const creation of creations) {
    try {
      const created = dbManager.createImportedInvoice({
        ...(creation.patientId !== undefined ? { patientId: creation.patientId } : {}),
        ...(creation.patientName ? { patientName: creation.patientName } : {}),
        sessions: creation.sessions,
        totalAmount: creation.totalAmount,
        totalDuration: creation.totalDuration,
        ...(creation.periodStart ? { periodStart: creation.periodStart } : {}),
        ...(creation.periodEnd ? { periodEnd: creation.periodEnd } : {}),
        ...(creation.invoiceIdentifier ? { invoiceIdentifier: creation.invoiceIdentifier } : {}),
        createdAt: creation.createdAt,
        savedPath: creation.absolutePath,
      });
      if (typeof created.id === 'number') {
        auditService.log('create', 'invoice', created.id);
      }
      createdCount += 1;
    } catch (error) {
      logger.error('Failed to import invoice file', error);
      unreadable.push(path.basename(creation.absolutePath));
    }
  }
  return {
    success: true,
    createdCount,
    skippedExistingCount,
    unreadableFileNames: unreadable,
  };
};

const readInvoiceFiles = async (
  folder: string
): Promise<{ absolutePath: string; fileName: string; text: string }[]> => {
  const dirents = await fsPromises.readdir(folder, { withFileTypes: true });
  const files: { absolutePath: string; fileName: string; text: string }[] = [];
  for (const dirent of dirents) {
    if (!dirent.isFile() || !isReadableInvoiceName(dirent.name)) {
      continue;
    }
    const absolutePath = path.join(folder, dirent.name);
    const stats = await fsPromises.stat(absolutePath);
    const text =
      stats.size > MAX_PDF_BYTES ? '' : extractPdfText(await fsPromises.readFile(absolutePath));
    files.push({ absolutePath, fileName: dirent.name, text });
  }
  return files;
};

const isReadableInvoiceName = (fileName: string): boolean => {
  const lower = fileName.toLowerCase();
  return lower.endsWith('.pdf') && !lower.startsWith('devis_');
};

const failedImport = (error: string): InvoiceFolderImportResult => ({
  success: false,
  error,
  createdCount: 0,
  skippedExistingCount: 0,
  unreadableFileNames: [],
});
