/**
 * IPC handlers for invoice operations
 */

import { ipcMain } from 'electron';

import type { InvoiceListQuery, UpdateInvoiceInput } from '../../../shared/types/invoice';
import type { BillingInfo } from '../../../shared/types/pdf';
import { IPC_CHANNELS } from '../../config/constants';
import { auditService } from '../../services/audit/audit';
import { dbManager } from '../../services/data';
import { ensureUnlocked } from '../../services/security';
import { createErrorResponse, getErrorMessage } from '../../utils/errors';
import { logger } from '../../utils/logger';

// Lazy load PDF services - they import heavy libraries
let pdfServices: typeof import('../../services/pdf') | null = null;

export function registerInvoiceHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.INVOICES_LIST_PAGE, async (_event, raw: unknown) => {
    try {
      ensureUnlocked();
      const q = raw as Partial<InvoiceListQuery>;
      const query: InvoiceListQuery = {
        patientId:
          typeof q.patientId === 'number' && Number.isFinite(q.patientId) ? q.patientId : undefined,
        patientNameQuery: typeof q.patientNameQuery === 'string' ? q.patientNameQuery : '',
        createdFrom: typeof q.createdFrom === 'string' ? q.createdFrom : '',
        createdTo: typeof q.createdTo === 'string' ? q.createdTo : '',
        page: typeof q.page === 'number' && Number.isFinite(q.page) ? q.page : 0,
        pageSize: typeof q.pageSize === 'number' && Number.isFinite(q.pageSize) ? q.pageSize : 25,
      };
      logger.debug('Listing invoices page', { page: query.page, pageSize: query.pageSize });
      auditService.log('read', 'invoice', undefined, 'Retrieved paginated invoice list');
      return dbManager.listInvoicesPage({
        patientId: query.patientId,
        patientNameQuery: query.patientNameQuery,
        createdFrom: query.createdFrom,
        createdTo: query.createdTo,
        page: query.page,
        pageSize: query.pageSize,
      });
    } catch (error) {
      logger.error('Failed to list invoices page', error);
      throw error;
    }
  });

  ipcMain.handle(IPC_CHANNELS.INVOICES_GET_BY_ID, async (_event, id: number) => {
    try {
      ensureUnlocked();
      logger.debug('Getting invoice by ID', { id });
      auditService.log('read', 'invoice', id, 'Retrieved invoice');
      return dbManager.getInvoiceById(id);
    } catch (error) {
      logger.error('Failed to get invoice by ID', error, { id });
      throw error;
    }
  });

  ipcMain.handle(IPC_CHANNELS.INVOICES_GET_NEXT_IDENTIFIER, async () => {
    try {
      ensureUnlocked();
      logger.debug('Getting next invoice identifier');
      return dbManager.getNextInvoiceIdentifier();
    } catch (error) {
      logger.error('Failed to get next invoice identifier', error);
      throw error;
    }
  });

  ipcMain.handle(
    IPC_CHANNELS.INVOICES_UPDATE,
    async (_event, id: number, invoice: UpdateInvoiceInput) => {
      try {
        ensureUnlocked();
        logger.info('Updating invoice', { id });
        const updated = dbManager.updateInvoice(id, invoice);
        auditService.log('update', 'invoice', id);
        return updated;
      } catch (error) {
        logger.error('Failed to update invoice', error, { id });
        throw error;
      }
    }
  );

  ipcMain.handle(IPC_CHANNELS.INVOICES_DELETE, async (_event, id: number) => {
    try {
      ensureUnlocked();
      logger.info('Deleting invoice', { id });
      const result = dbManager.deleteInvoice(id);
      auditService.log('delete', 'invoice', id);
      return result;
    } catch (error) {
      logger.error('Failed to delete invoice', error, { id });
      throw error;
    }
  });

  ipcMain.handle(IPC_CHANNELS.INVOICES_REGENERATE, async (_event, invoiceId: number) => {
    try {
      ensureUnlocked();
      logger.info('Regenerating invoice', { invoiceId });

      const invoice = dbManager.getInvoiceById(invoiceId);
      if (!invoice) {
        return { success: false, error: 'Invoice not found' };
      }

      const patient = invoice.patientId ? dbManager.getPatientById(invoice.patientId) : undefined;
      if (!patient && !invoice.manualRecipient) {
        return { success: false, error: 'Invoice has no patient or manual recipient' };
      }

      const practitioner = dbManager.getPractitioner();
      const psychologistInfo = practitioner
        ? {
            name: practitioner.name,
            title: practitioner.title,
            address: practitioner.address
              ? `${practitioner.address}${practitioner.postalCode && practitioner.city ? `, ${practitioner.postalCode} ${practitioner.city}` : ''}`.trim()
              : undefined,
            phone: practitioner.phone,
            email: practitioner.email,
            siret: practitioner.siret,
            adeli: practitioner.adeli,
          }
        : undefined;

      const billingInfo: BillingInfo = {
        patient: patient || undefined,
        manualRecipient: invoice.manualRecipient,
        recipientTopInfoSegments: invoice.recipientTopInfoSegments?.length
          ? invoice.recipientTopInfoSegments
          : undefined,
        recipientDisplayFields: invoice.recipientDisplayFields,
        sessions: invoice.sessions,
        totalAmount: invoice.totalAmount,
        totalDuration: invoice.totalDuration,
        periodStart: invoice.periodStart,
        periodEnd: invoice.periodEnd,
        psychologistInfo,
        signaturePath: practitioner?.signaturePath,
        invoiceId: invoice.id,
        invoiceDate: invoice.createdAt,
        invoiceIdentifier: invoice.invoiceIdentifier,
      };

      // Lazy load PDF services only when needed
      if (!pdfServices) {
        pdfServices = await import('../../services/pdf');
      }

      // Try LaTeX first, fallback to PDFKit
      let tempPath: string;
      try {
        tempPath = await pdfServices.generateBillingPDFWithLatex(billingInfo);
      } catch (latexError) {
        logger.warn('LaTeX generation failed, falling back to PDFKit', {
          error: getErrorMessage(latexError),
        });
        tempPath = await pdfServices.generateBillingPDF(billingInfo);
      }

      return { success: true, path: tempPath };
    } catch (error) {
      logger.error('Failed to regenerate invoice', error, { invoiceId });
      return createErrorResponse(error);
    }
  });
}
