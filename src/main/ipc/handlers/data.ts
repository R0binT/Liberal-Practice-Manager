/**
 * IPC handlers for data export/import operations
 */

import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import path from 'node:path';

import { app, dialog } from 'electron';

// Lazy load ExcelJS - it's a heavy library, only load when needed
let ExcelJS: typeof import('exceljs') | null = null;
import type { BillingSession, Patient } from '../../../shared/types';
import { IPC_CHANNELS } from '../../config/constants';
import { auditService } from '../../services/audit/audit';
import { dbManager } from '../../services/data';
import { ensureUnlocked } from '../../services/security';
import { createErrorResponse } from '../../utils/errors';
import { logger } from '../../utils/logger';
import { handleFromTrustedRenderer } from '../guards/trustedRenderer';

export function registerDataHandlers(): void {
  handleFromTrustedRenderer(IPC_CHANNELS.DATA_EXPORT, async () => {
    try {
      ensureUnlocked();
      logger.info('Starting data export');
      const data = dbManager.exportData();

      // Show save dialog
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

      // Handle signature path - convert to base64 if it exists
      const exportData = { ...data };
      if (
        exportData.practitioner?.signaturePath &&
        fs.existsSync(exportData.practitioner.signaturePath)
      ) {
        try {
          const signatureBuffer = await fsPromises.readFile(exportData.practitioner.signaturePath);
          const signatureBase64 = signatureBuffer.toString('base64');
          exportData.practitioner = {
            ...exportData.practitioner,
            signaturePath: `data:image/png;base64,${signatureBase64}`,
          };
        } catch (error) {
          logger.warn('Error reading signature file during export', { error });
          exportData.practitioner = {
            ...exportData.practitioner,
            signaturePath: undefined,
          };
        }
      }

      // Write the data to file
      await fsPromises.writeFile(result.filePath, JSON.stringify(exportData, null, 2), 'utf-8');
      auditService.log('export', 'system', undefined, 'Full data export');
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
      logger.info('Starting data import');

      // Show open dialog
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
      const importData = JSON.parse(fileContent);

      // Handle signature - if it's base64, save it to a file
      if (
        importData.practitioner?.signaturePath &&
        importData.practitioner.signaturePath.startsWith('data:image')
      ) {
        const base64Data = importData.practitioner.signaturePath.replace(
          /^data:image\/\w+;base64,/,
          ''
        );
        const buffer = Buffer.from(base64Data, 'base64');
        const signaturePath = path.join(app.getPath('userData'), 'signature.png');
        await fsPromises.writeFile(signaturePath, buffer);
        importData.practitioner.signaturePath = signaturePath;
      }

      dbManager.importData(importData);
      auditService.log('import', 'system', undefined, 'Full data import');
      logger.info('Data import successful');
      return { success: true };
    } catch (error) {
      logger.error('Data import failed', error);
      return createErrorResponse(error);
    }
  });

  handleFromTrustedRenderer(
    IPC_CHANNELS.DATA_EXPORT_MONTHLY_REVENUE,
    async (_event, invoiceIds: number[]) => {
      try {
        ensureUnlocked();
        logger.info('Starting monthly revenue Excel export', { invoiceCount: invoiceIds.length });

        // Lazy load ExcelJS only when needed
        if (!ExcelJS) {
          ExcelJS = await import('exceljs');
        }

        // Get all appointments (billing sessions) - this matches what the view shows
        const allAppointments = dbManager.getAllBillingSessions();

        // Get all invoices for the detail sheet
        const allInvoices = dbManager.getAllInvoices();
        const selectedInvoices = allInvoices.filter(inv => inv.id && invoiceIds.includes(inv.id));

        // Group appointments by month and patient (matching the view logic)
        const monthlyData: {
          [monthKey: string]: {
            appointments: (BillingSession & { patient: Patient })[];
            total: number;
            totalAppointments: number;
          };
        } = {};
        const patientMonthlyData: {
          [monthKey: string]: { [patientName: string]: { amount: number; appointments: number } };
        } = {};

        // Process all appointments (not just invoiced ones), but exclude cancelled ones
        allAppointments.forEach(appointment => {
          // Skip cancelled appointments for revenue calculation
          if (appointment.cancelled) {
            return;
          }

          const date = new Date(appointment.date);
          const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
          const patientName = `${appointment.patient.firstName} ${appointment.patient.lastName}`;

          if (!monthlyData[monthKey]) {
            monthlyData[monthKey] = { appointments: [], total: 0, totalAppointments: 0 };
          }

          monthlyData[monthKey].appointments.push(appointment);
          monthlyData[monthKey].total += appointment.price;
          monthlyData[monthKey].totalAppointments += 1;

          // Group by patient per month
          if (!patientMonthlyData[monthKey]) {
            patientMonthlyData[monthKey] = {};
          }
          if (!patientMonthlyData[monthKey][patientName]) {
            patientMonthlyData[monthKey][patientName] = { amount: 0, appointments: 0 };
          }
          patientMonthlyData[monthKey][patientName].amount += appointment.price;
          patientMonthlyData[monthKey][patientName].appointments += 1;
        });

        // Filter monthly data to only selected months based on invoice dates
        // Get month keys from selected invoices to determine which months to include
        const selectedMonthKeys = new Set<string>();
        selectedInvoices.forEach(invoice => {
          const date = invoice.periodEnd
            ? new Date(invoice.periodEnd)
            : invoice.periodStart
              ? new Date(invoice.periodStart)
              : new Date(invoice.createdAt);
          const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
          selectedMonthKeys.add(monthKey);
        });

        // Also include months from appointments that fall in the same months as selected invoices
        // This ensures we capture all appointments in those months, not just invoiced ones
        const filteredMonthlyData: typeof monthlyData = {};
        Object.keys(monthlyData).forEach(monthKey => {
          if (selectedMonthKeys.has(monthKey)) {
            filteredMonthlyData[monthKey] = monthlyData[monthKey];
          }
        });

        if (Object.keys(filteredMonthlyData).length === 0) {
          return { success: false, error: 'No data for selected months' };
        }

        // Sort months chronologically
        const sortedMonths = Object.keys(filteredMonthlyData).sort();

        // Create Excel workbook
        if (!ExcelJS) throw new Error('ExcelJS not loaded');
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Monthly Revenue');

        // Set column headers
        worksheet.columns = [
          { header: 'Month', key: 'month', width: 20 },
          { header: 'Patient', key: 'patient', width: 30 },
          { header: 'Number of appointments', key: 'appointments', width: 22 },
          { header: 'Amount (€)', key: 'amount', width: 18 },
        ];

        // Style header row
        worksheet.getRow(1).font = { bold: true };
        worksheet.getRow(1).fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFE0E0E0' },
        };

        // Add rows with patient breakdown per month
        let _rowNumber = 2;
        sortedMonths.forEach(monthKey => {
          const date = new Date(`${monthKey}-01`);
          const monthLabel = date.toLocaleDateString('en-US', { year: 'numeric', month: 'long' });
          const data = filteredMonthlyData[monthKey];
          const patientData = patientMonthlyData[monthKey];

          // Sort patients alphabetically for this month
          const sortedPatients = Object.keys(patientData).sort();

          // Add month header row
          const monthHeaderRow = worksheet.addRow({
            month: monthLabel,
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
          _rowNumber++;

          // Add patient rows for this month
          sortedPatients.forEach(patientName => {
            const patientInfo = patientData[patientName];
            worksheet.addRow({
              month: '',
              patient: patientName,
              appointments: patientInfo.appointments,
              amount: patientInfo.amount.toFixed(2),
            });
            _rowNumber++;
          });

          // Add subtotal row for this month
          const subtotalRow = worksheet.addRow({
            month: '',
            patient: `Subtotal ${monthLabel}`,
            appointments: data.totalAppointments,
            amount: data.total.toFixed(2),
          });
          subtotalRow.font = { bold: true };
          subtotalRow.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFE8E8E8' },
          };
          _rowNumber++;

          // Add empty row for spacing
          worksheet.addRow({ month: '', patient: '', appointments: '', amount: '' });
          _rowNumber++;
        });

        // Add grand total row (from filtered monthly data)
        const grandTotal = Object.values(filteredMonthlyData).reduce(
          (sum, month) => sum + month.total,
          0
        );
        const grandTotalAppointments = Object.values(filteredMonthlyData).reduce(
          (sum, month) => sum + month.totalAppointments,
          0
        );
        const totalRow = worksheet.addRow({
          month: 'GRAND TOTAL',
          patient: '',
          appointments: grandTotalAppointments,
          amount: grandTotal.toFixed(2),
        });
        totalRow.font = { bold: true, size: 12 };
        totalRow.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFD0D0D0' },
        };

        // Add detail sheet with all invoices
        const detailSheet = workbook.addWorksheet('Invoice Detail');
        detailSheet.columns = [
          { header: 'Date', key: 'date', width: 12 },
          { header: 'Identifier', key: 'identifier', width: 20 },
          { header: 'Patient', key: 'patient', width: 25 },
          { header: 'Amount (€)', key: 'amount', width: 15 },
          { header: 'Status', key: 'status', width: 15 },
          { header: 'Payment method', key: 'paymentMethod', width: 20 },
        ];

        // Style detail header row
        detailSheet.getRow(1).font = { bold: true };
        detailSheet.getRow(1).fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFE0E0E0' },
        };

        // Sort invoices by date (using periodEnd/periodStart for consistency)
        const sortedInvoices = [...selectedInvoices].sort((a, b) => {
          const dateA = a.periodEnd
            ? new Date(a.periodEnd)
            : a.periodStart
              ? new Date(a.periodStart)
              : new Date(a.createdAt);
          const dateB = b.periodEnd
            ? new Date(b.periodEnd)
            : b.periodStart
              ? new Date(b.periodStart)
              : new Date(b.createdAt);
          return dateA.getTime() - dateB.getTime();
        });

        sortedInvoices.forEach(invoice => {
          // Use periodEnd if available, otherwise createdAt for display
          const date = invoice.periodEnd
            ? new Date(invoice.periodEnd)
            : invoice.periodStart
              ? new Date(invoice.periodStart)
              : new Date(invoice.createdAt);
          const status = invoice.paymentStatus === 'paid' ? 'Paid' : 'Pending';
          const paymentMethod = invoice.paymentMethod
            ? invoice.paymentMethod === 'cash'
              ? 'Cash'
              : invoice.paymentMethod === 'credit_card'
                ? 'Credit card'
                : invoice.paymentMethod === 'check'
                  ? 'Check'
                  : invoice.paymentMethod === 'bank_transfer'
                    ? 'Bank transfer'
                    : 'Other'
            : '-';

          detailSheet.addRow({
            date: date.toLocaleDateString('en-US'),
            identifier: invoice.invoiceIdentifier || '-',
            patient: invoice.patientName,
            amount: invoice.totalAmount.toFixed(2),
            status,
            paymentMethod,
          });
        });

        // Show save dialog
        const result = await dialog.showSaveDialog({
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

        if (result.canceled || !result.filePath) {
          logger.info('Monthly revenue export cancelled by user');
          return { success: false, cancelled: true };
        }

        // Write Excel file
        await workbook.xlsx.writeFile(result.filePath);
        logger.info('Monthly revenue export successful', { path: result.filePath });
        return { success: true, path: result.filePath };
      } catch (error) {
        logger.error('Monthly revenue export failed', error);
        return createErrorResponse(error);
      }
    }
  );

  // New handler that accepts month keys directly (matching the view selection)
  handleFromTrustedRenderer(
    IPC_CHANNELS.DATA_EXPORT_MONTHLY_REVENUE_BY_MONTHS,
    async (_event, monthKeys: string[]) => {
      try {
        ensureUnlocked();
        logger.info('Starting monthly revenue Excel export by months', {
          monthCount: monthKeys.length,
          months: monthKeys,
        });

        // Lazy load ExcelJS only when needed
        if (!ExcelJS) {
          ExcelJS = await import('exceljs');
        }

        if (monthKeys.length === 0) {
          return { success: false, error: 'No months selected' };
        }

        const selectedMonthKeysSet = new Set(monthKeys);

        // Get all appointments (billing sessions) - this matches what the view shows
        const allAppointments = dbManager.getAllBillingSessions();

        // Get all invoices for the detail sheet
        const allInvoices = dbManager.getAllInvoices();

        // Group appointments by month and patient (matching the view logic)
        const monthlyData: {
          [monthKey: string]: {
            appointments: (BillingSession & { patient: Patient })[];
            total: number;
            totalAppointments: number;
          };
        } = {};
        const patientMonthlyData: {
          [monthKey: string]: { [patientName: string]: { amount: number; appointments: number } };
        } = {};

        // Process all appointments, but only include selected months and exclude cancelled ones
        allAppointments.forEach(appointment => {
          // Skip cancelled appointments for revenue calculation
          if (appointment.cancelled) {
            return;
          }

          const date = new Date(appointment.date);
          const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

          // Only process appointments in selected months
          if (!selectedMonthKeysSet.has(monthKey)) {
            return;
          }

          const patientName = `${appointment.patient.firstName} ${appointment.patient.lastName}`;

          if (!monthlyData[monthKey]) {
            monthlyData[monthKey] = { appointments: [], total: 0, totalAppointments: 0 };
          }

          monthlyData[monthKey].appointments.push(appointment);
          monthlyData[monthKey].total += appointment.price;
          monthlyData[monthKey].totalAppointments += 1;

          // Group by patient per month
          if (!patientMonthlyData[monthKey]) {
            patientMonthlyData[monthKey] = {};
          }
          if (!patientMonthlyData[monthKey][patientName]) {
            patientMonthlyData[monthKey][patientName] = { amount: 0, appointments: 0 };
          }
          patientMonthlyData[monthKey][patientName].amount += appointment.price;
          patientMonthlyData[monthKey][patientName].appointments += 1;
        });

        if (Object.keys(monthlyData).length === 0) {
          return { success: false, error: 'No appointments found for selected months' };
        }

        // Sort months chronologically
        const sortedMonths = Object.keys(monthlyData).sort();

        // Create Excel workbook
        if (!ExcelJS) throw new Error('ExcelJS not loaded');
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Monthly Revenue');

        // Set column headers
        worksheet.columns = [
          { header: 'Month', key: 'month', width: 20 },
          { header: 'Patient', key: 'patient', width: 30 },
          { header: 'Number of appointments', key: 'appointments', width: 22 },
          { header: 'Amount (€)', key: 'amount', width: 18 },
        ];

        // Style header row
        worksheet.getRow(1).font = { bold: true };
        worksheet.getRow(1).fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFE0E0E0' },
        };

        // Add rows with patient breakdown per month
        let _rowNumber = 2;
        sortedMonths.forEach(monthKey => {
          const date = new Date(`${monthKey}-01`);
          const monthLabel = date.toLocaleDateString('en-US', { year: 'numeric', month: 'long' });
          const data = monthlyData[monthKey];
          const patientData = patientMonthlyData[monthKey];

          // Sort patients alphabetically for this month
          const sortedPatients = Object.keys(patientData).sort();

          // Add month header row
          const monthHeaderRow = worksheet.addRow({
            month: monthLabel,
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
          _rowNumber++;

          // Add patient rows for this month
          sortedPatients.forEach(patientName => {
            const patientInfo = patientData[patientName];
            worksheet.addRow({
              month: '',
              patient: patientName,
              appointments: patientInfo.appointments,
              amount: patientInfo.amount.toFixed(2),
            });
            _rowNumber++;
          });

          // Add subtotal row for this month
          const subtotalRow = worksheet.addRow({
            month: '',
            patient: `Subtotal ${monthLabel}`,
            appointments: data.totalAppointments,
            amount: data.total.toFixed(2),
          });
          subtotalRow.font = { bold: true };
          subtotalRow.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFE8E8E8' },
          };
          _rowNumber++;

          // Add empty row for spacing
          worksheet.addRow({ month: '', patient: '', appointments: '', amount: '' });
          _rowNumber++;
        });

        // Add grand total row
        const grandTotal = Object.values(monthlyData).reduce((sum, month) => sum + month.total, 0);
        const grandTotalAppointments = Object.values(monthlyData).reduce(
          (sum, month) => sum + month.totalAppointments,
          0
        );
        const totalRow = worksheet.addRow({
          month: 'GRAND TOTAL',
          patient: '',
          appointments: grandTotalAppointments,
          amount: grandTotal.toFixed(2),
        });
        totalRow.font = { bold: true, size: 12 };
        totalRow.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFD0D0D0' },
        };

        // Add detail sheet with invoices from selected months
        const detailSheet = workbook.addWorksheet('Invoice Detail');
        detailSheet.columns = [
          { header: 'Date', key: 'date', width: 12 },
          { header: 'Identifier', key: 'identifier', width: 20 },
          { header: 'Patient', key: 'patient', width: 25 },
          { header: 'Amount (€)', key: 'amount', width: 15 },
          { header: 'Status', key: 'status', width: 15 },
          { header: 'Payment method', key: 'paymentMethod', width: 20 },
        ];

        // Style detail header row
        detailSheet.getRow(1).font = { bold: true };
        detailSheet.getRow(1).fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFE0E0E0' },
        };

        // Filter invoices to selected months and sort by date
        const invoicesInSelectedMonths = allInvoices.filter(invoice => {
          const date = invoice.periodEnd
            ? new Date(invoice.periodEnd)
            : invoice.periodStart
              ? new Date(invoice.periodStart)
              : new Date(invoice.createdAt);
          const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
          return selectedMonthKeysSet.has(monthKey);
        });

        const sortedInvoices = [...invoicesInSelectedMonths].sort((a, b) => {
          const dateA = a.periodEnd
            ? new Date(a.periodEnd)
            : a.periodStart
              ? new Date(a.periodStart)
              : new Date(a.createdAt);
          const dateB = b.periodEnd
            ? new Date(b.periodEnd)
            : b.periodStart
              ? new Date(b.periodStart)
              : new Date(b.createdAt);
          return dateA.getTime() - dateB.getTime();
        });

        sortedInvoices.forEach(invoice => {
          // Use periodEnd if available, otherwise createdAt for display
          const date = invoice.periodEnd
            ? new Date(invoice.periodEnd)
            : invoice.periodStart
              ? new Date(invoice.periodStart)
              : new Date(invoice.createdAt);
          const status = invoice.paymentStatus === 'paid' ? 'Paid' : 'Pending';
          const paymentMethod = invoice.paymentMethod
            ? invoice.paymentMethod === 'cash'
              ? 'Cash'
              : invoice.paymentMethod === 'credit_card'
                ? 'Credit card'
                : invoice.paymentMethod === 'check'
                  ? 'Check'
                  : invoice.paymentMethod === 'bank_transfer'
                    ? 'Bank transfer'
                    : 'Other'
            : '-';

          detailSheet.addRow({
            date: date.toLocaleDateString('en-US'),
            identifier: invoice.invoiceIdentifier || '-',
            patient: invoice.patientName,
            amount: invoice.totalAmount.toFixed(2),
            status,
            paymentMethod,
          });
        });

        // Show save dialog
        const result = await dialog.showSaveDialog({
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

        if (result.canceled || !result.filePath) {
          logger.info('Monthly revenue export cancelled by user');
          return { success: false, cancelled: true };
        }

        // Write Excel file
        await workbook.xlsx.writeFile(result.filePath);
        logger.info('Monthly revenue export successful', { path: result.filePath });
        return { success: true, path: result.filePath };
      } catch (error) {
        logger.error('Monthly revenue export failed', error);
        return createErrorResponse(error);
      }
    }
  );
}
