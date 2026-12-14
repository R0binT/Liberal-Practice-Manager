/**
 * IPC handlers for data export/import operations
 */

import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import path from 'node:path';

import {
  decryptLpmBackupUtf8,
  encryptLpmBackupUtf8,
  isLpmBackupPayload,
  LPM_BACKUP_FILE_EXTENSION,
  LpmBackupPasswordError,
  type AppDataSnapshot,
} from '@practice-manager/application';
import { app, dialog } from 'electron';

// Lazy load ExcelJS - it's a heavy library, only load when needed
let ExcelJS: typeof import('exceljs') | null = null;
import { CommercialFeatureKey } from '../../../shared/types';
import { ensureEntitled, ensureUnlocked } from '../../adapters/security';
import { dataBackupUseCases } from '../../composition/data-backup-use-cases-instance';
import { monthlyRevenueExportUseCases } from '../../composition/monthly-revenue-export-use-cases-instance';
import { IPC_CHANNELS } from '../../config/constants';
import { persistence } from '../../persistence';
import { createErrorResponse } from '../../utils/errors';
import { logger } from '../../utils/logger';
import { handleFromTrustedRenderer } from '../guards/trustedRenderer';

type MonthlyRevenueExportRequest = string[] | { monthKeys: string[]; patientQuery?: string };

type ExportMutablePayload = {
  practitioner?: { signaturePath?: string; [key: string]: unknown };
};

async function prepareExportPayload(data: AppDataSnapshot): Promise<unknown> {
  const exportPayload: unknown = JSON.parse(JSON.stringify(data));
  const exportMutable = exportPayload as ExportMutablePayload;
  if (
    exportMutable.practitioner?.signaturePath &&
    fs.existsSync(exportMutable.practitioner.signaturePath)
  ) {
    try {
      const signatureBuffer = await fsPromises.readFile(exportMutable.practitioner.signaturePath);
      const signatureBase64 = signatureBuffer.toString('base64');
      exportMutable.practitioner = {
        ...exportMutable.practitioner,
        signaturePath: `data:image/png;base64,${signatureBase64}`,
      };
    } catch (error) {
      logger.warn('Error reading signature file during export', { error });
      exportMutable.practitioner = {
        ...exportMutable.practitioner,
        signaturePath: undefined,
      };
    }
  }
  return exportPayload;
}

async function hydrateImportPayload(importPayload: unknown): Promise<AppDataSnapshot> {
  const importMutable = importPayload as ExportMutablePayload;
  if (
    importMutable.practitioner?.signaturePath &&
    importMutable.practitioner.signaturePath.startsWith('data:image')
  ) {
    const base64Data = importMutable.practitioner.signaturePath.replace(
      /^data:image\/\w+;base64,/,
      ''
    );
    const buffer = Buffer.from(base64Data, 'base64');
    const signaturePath = path.join(app.getPath('userData'), 'signature.png');
    await fsPromises.writeFile(signaturePath, buffer);
    importMutable.practitioner.signaturePath = signaturePath;
  }
  return importPayload as AppDataSnapshot;
}

export function registerDataHandlers(): void {
  handleFromTrustedRenderer(IPC_CHANNELS.DATA_EXPORT, async () => {
    try {
      ensureUnlocked();
      ensureEntitled(CommercialFeatureKey.ADVANCED_EXPORTS);
      await persistence.ensureInitialized();
      logger.info('Starting data export');
      const data = dataBackupUseCases.exportFullSnapshot();

      const result = await dialog.showSaveDialog({
        title: 'Export data',
        defaultPath: path.join(
          app.getPath('documents'),
          `liberal-practice-manager-export-${new Date().toISOString().split('T')[0]}.json`
        ),
        filters: [
          { name: 'JSON', extensions: ['json'] },
          { name: 'All files', extensions: ['*'] },
        ],
      });

      if (result.canceled || !result.filePath) {
        logger.info('Data export cancelled by user');
        return { success: false, cancelled: true };
      }

      const exportPayload = await prepareExportPayload(data);

      await fsPromises.writeFile(result.filePath, JSON.stringify(exportPayload, null, 2), 'utf-8');
      dataBackupUseCases.logFullDataExport();
      logger.info('Data export successful', { path: result.filePath });
      return { success: true, path: result.filePath };
    } catch (error) {
      logger.error('Data export failed', error);
      return createErrorResponse(error);
    }
  });

  handleFromTrustedRenderer(IPC_CHANNELS.DATA_IMPORT, async () => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      logger.info('Starting data import');

      const result = await dialog.showOpenDialog({
        title: 'Import data',
        filters: [
          { name: 'JSON', extensions: ['json'] },
          { name: 'All files', extensions: ['*'] },
        ],
        properties: ['openFile'],
      });

      if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
        logger.info('Data import cancelled by user');
        return { success: false, cancelled: true };
      }

      const filePath = result.filePaths[0];
      const fileContent = await fsPromises.readFile(filePath, 'utf-8');
      const importPayload: unknown = JSON.parse(fileContent);
      const snapshot = await hydrateImportPayload(importPayload);

      dataBackupUseCases.importFullSnapshot(snapshot);
      dataBackupUseCases.logFullDataImport();
      logger.info('Data import successful');
      return { success: true };
    } catch (error) {
      logger.error('Data import failed', error);
      return createErrorResponse(error);
    }
  });

  handleFromTrustedRenderer(
    IPC_CHANNELS.DATA_EXPORT_ENCRYPTED,
    async (_event, password: string) => {
      try {
        ensureUnlocked();
        ensureEntitled(CommercialFeatureKey.ADVANCED_EXPORTS);
        await persistence.ensureInitialized();
        logger.info('Starting encrypted data export');
        const data = dataBackupUseCases.exportFullSnapshot();
        const exportPayload = await prepareExportPayload(data);
        const jsonUtf8 = JSON.stringify(exportPayload);
        const encrypted = encryptLpmBackupUtf8(jsonUtf8, password);

        const result = await dialog.showSaveDialog({
          title: 'Export encrypted backup',
          defaultPath: path.join(
            app.getPath('documents'),
            `liberal-practice-manager-${new Date().toISOString().split('T')[0]}.${LPM_BACKUP_FILE_EXTENSION}`
          ),
          filters: [
            { name: 'LPM backup', extensions: [LPM_BACKUP_FILE_EXTENSION] },
            { name: 'All files', extensions: ['*'] },
          ],
        });

        if (result.canceled || !result.filePath) {
          logger.info('Encrypted data export cancelled by user');
          return { success: false, cancelled: true };
        }

        await fsPromises.writeFile(result.filePath, encrypted);
        dataBackupUseCases.logFullDataExport();
        logger.info('Encrypted data export successful', { path: result.filePath });
        return { success: true, path: result.filePath };
      } catch (error) {
        logger.error('Encrypted data export failed', error);
        return createErrorResponse(error);
      }
    }
  );

  handleFromTrustedRenderer(
    IPC_CHANNELS.DATA_IMPORT_ENCRYPTED,
    async (_event, password: string) => {
      try {
        ensureUnlocked();
        await persistence.ensureInitialized();
        logger.info('Starting encrypted data import');

        const result = await dialog.showOpenDialog({
          title: 'Import encrypted backup',
          filters: [
            { name: 'LPM backup', extensions: [LPM_BACKUP_FILE_EXTENSION] },
            { name: 'All files', extensions: ['*'] },
          ],
          properties: ['openFile'],
        });

        if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
          logger.info('Encrypted data import cancelled by user');
          return { success: false, cancelled: true };
        }

        const filePath = result.filePaths[0];
        const fileBuffer = await fsPromises.readFile(filePath);
        if (!isLpmBackupPayload(fileBuffer)) {
          return { success: false, error: 'LPM_BACKUP_INVALID_FORMAT' };
        }

        let jsonUtf8: string;
        try {
          jsonUtf8 = decryptLpmBackupUtf8(fileBuffer, password);
        } catch (error) {
          if (error instanceof LpmBackupPasswordError) {
            return { success: false, error: error.message };
          }
          throw error;
        }

        const importPayload: unknown = JSON.parse(jsonUtf8);
        const snapshot = await hydrateImportPayload(importPayload);
        dataBackupUseCases.importFullSnapshot(snapshot);
        dataBackupUseCases.logFullDataImport();
        logger.info('Encrypted data import successful');
        return { success: true };
      } catch (error) {
        logger.error('Encrypted data import failed', error);
        return createErrorResponse(error);
      }
    }
  );

  handleFromTrustedRenderer(
    IPC_CHANNELS.DATA_EXPORT_MONTHLY_REVENUE_BY_MONTHS,
    async (_event, request: MonthlyRevenueExportRequest) => {
      try {
        ensureUnlocked();
        ensureEntitled(CommercialFeatureKey.ADVANCED_ANALYTICS);
        await persistence.ensureInitialized();
        const monthKeys = Array.isArray(request) ? request : request.monthKeys;
        const patientQuery = (Array.isArray(request) ? '' : (request.patientQuery ?? ''))
          .trim()
          .toLowerCase();
        logger.info('Starting monthly revenue Excel export by months', {
          monthCount: monthKeys.length,
          months: monthKeys,
          hasPatientFilter: patientQuery.length > 0,
        });

        if (!ExcelJS) {
          ExcelJS = await import('exceljs');
        }

        const plan = monthlyRevenueExportUseCases.buildExportPlan(monthKeys, patientQuery);
        if (!plan.ok) {
          return { success: false, error: plan.error };
        }

        if (!ExcelJS) {
          throw new Error('ExcelJS not loaded');
        }
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Monthly Revenue');

        worksheet.columns = [
          { header: 'Month', key: 'month', width: 20 },
          { header: 'Patient', key: 'patient', width: 30 },
          { header: 'Number of appointments', key: 'appointments', width: 22 },
          { header: 'Amount (€)', key: 'amount', width: 18 },
        ];

        worksheet.getRow(1).font = { bold: true };
        worksheet.getRow(1).fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFE0E0E0' },
        };

        for (const row of plan.summaryRows) {
          if (row.kind === 'month_header') {
            const monthHeaderRow = worksheet.addRow({
              month: row.monthLabel,
              patient: '',
              appointments: '',
              amount: '',
            });
            monthHeaderRow.font = { bold: true };
            monthHeaderRow.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'FFF0F0F0' },
            };
          } else if (row.kind === 'patient') {
            worksheet.addRow({
              month: '',
              patient: row.patientName,
              appointments: row.appointments,
              amount: row.amount,
            });
          } else if (row.kind === 'subtotal') {
            const subtotalRow = worksheet.addRow({
              month: '',
              patient: `Subtotal ${row.monthLabel}`,
              appointments: row.appointments,
              amount: row.amount,
            });
            subtotalRow.font = { bold: true };
            subtotalRow.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'FFE8E8E8' },
            };
          } else if (row.kind === 'spacer') {
            worksheet.addRow({ month: '', patient: '', appointments: '', amount: '' });
          } else if (row.kind === 'grand_total') {
            const totalRow = worksheet.addRow({
              month: 'GRAND TOTAL',
              patient: '',
              appointments: row.appointments,
              amount: row.amount,
            });
            totalRow.font = { bold: true, size: 12 };
            totalRow.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'FFD0D0D0' },
            };
          }
        }

        const detailSheet = workbook.addWorksheet('Invoice Detail');
        detailSheet.columns = [
          { header: 'Date', key: 'date', width: 12 },
          { header: 'Identifier', key: 'identifier', width: 20 },
          { header: 'Patient', key: 'patient', width: 25 },
          { header: 'Amount (€)', key: 'amount', width: 15 },
          { header: 'Status', key: 'status', width: 15 },
          { header: 'Payment method', key: 'paymentMethod', width: 20 },
        ];

        detailSheet.getRow(1).font = { bold: true };
        detailSheet.getRow(1).fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFE0E0E0' },
        };

        for (const inv of plan.detailRows) {
          detailSheet.addRow({
            date: inv.date,
            identifier: inv.identifier,
            patient: inv.patient,
            amount: inv.amount,
            status: inv.status,
            paymentMethod: inv.paymentMethod,
          });
        }

        const saveResult = await dialog.showSaveDialog({
          title: 'Export monthly revenue',
          defaultPath: path.join(
            app.getPath('documents'),
            `monthly-revenue-${new Date().toISOString().split('T')[0]}.xlsx`
          ),
          filters: [
            { name: 'Excel', extensions: ['xlsx'] },
            { name: 'All files', extensions: ['*'] },
          ],
        });

        if (saveResult.canceled || !saveResult.filePath) {
          logger.info('Monthly revenue export cancelled by user');
          return { success: false, cancelled: true };
        }

        await workbook.xlsx.writeFile(saveResult.filePath);
        logger.info('Monthly revenue export successful', { path: saveResult.filePath });
        return { success: true, path: saveResult.filePath };
      } catch (error) {
        logger.error('Monthly revenue export failed', error);
        return createErrorResponse(error);
      }
    }
  );
}
