/**
 * IPC handlers for invoice operations
 */

import type { InvoiceListQuery, UpdateInvoiceInput } from '../../../shared/types/invoice';
import type { BillingInfo } from '../../../shared/types/pdf';
import { ensureUnlocked } from '../../adapters/security';
import { invoiceUseCases } from '../../composition/invoice-use-cases-instance';
import { IPC_CHANNELS } from '../../config/constants';
import { persistence } from '../../persistence';
import { createErrorResponse, getErrorMessage, rethrowIpcError } from '../../utils/errors';
import { logger } from '../../utils/logger';
import { handleFromTrustedRenderer } from '../guards/trustedRenderer';

// Lazy load PDF services - they import heavy libraries
let pdfServices: typeof import('../../adapters/pdf') | null = null;

export function registerInvoiceHandlers(): void {
  handleFromTrustedRenderer(IPC_CHANNELS.INVOICES_LIST_PAGE, async (_event, raw: unknown) => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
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
      return invoiceUseCases.listInvoicesPage({
        patientId: query.patientId,
        patientNameQuery: query.patientNameQuery,
        createdFrom: query.createdFrom,
        createdTo: query.createdTo,
        page: query.page,
        pageSize: query.pageSize,
      });
    } catch (error) {
      logger.error('Failed to list invoices page', error);
      rethrowIpcError(error);
    }
  });

  handleFromTrustedRenderer(IPC_CHANNELS.INVOICES_GET_BY_ID, async (_event, id: number) => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      logger.debug('Getting invoice by ID', { id });
      return invoiceUseCases.getInvoiceById(id);
    } catch (error) {
      logger.error('Failed to get invoice by ID', error, { id });
      rethrowIpcError(error);
    }
  });

  handleFromTrustedRenderer(IPC_CHANNELS.INVOICES_GET_NEXT_IDENTIFIER, async () => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      logger.debug('Getting next invoice identifier');
      return invoiceUseCases.getNextInvoiceIdentifier();
    } catch (error) {
      logger.error('Failed to get next invoice identifier', error);
      rethrowIpcError(error);
    }
  });

  handleFromTrustedRenderer(
    IPC_CHANNELS.INVOICES_UPDATE,
    async (_event, id: number, invoice: UpdateInvoiceInput) => {
      try {
        ensureUnlocked();
        await persistence.ensureInitialized();
        logger.info('Updating invoice', { id });
        return invoiceUseCases.updateInvoice(id, invoice);
      } catch (error) {
        logger.error('Failed to update invoice', error, { id });
        rethrowIpcError(error);
      }
    }
  );

  handleFromTrustedRenderer(IPC_CHANNELS.INVOICES_DELETE, async (_event, id: number) => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      logger.info('Deleting invoice', { id });
      return invoiceUseCases.deleteInvoice(id);
    } catch (error) {
      logger.error('Failed to delete invoice', error, { id });
      rethrowIpcError(error);
    }
  });

  handleFromTrustedRenderer(IPC_CHANNELS.INVOICES_REGENERATE, async (_event, invoiceId: number) => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      logger.info('Regenerating invoice', { invoiceId });

      const invoice = persistence.getInvoiceById(invoiceId);
      if (!invoice) {
        return { success: false, error: 'Invoice not found' };
      }

      const patient = invoice.patientId ? persistence.getPatientById(invoice.patientId) : undefined;
      if (!patient && !invoice.manualRecipient) {
        return { success: false, error: 'Invoice has no patient or manual recipient' };
      }

      const practitioner = persistence.getPractitioner();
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
        pdfServices = await import('../../adapters/pdf');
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
