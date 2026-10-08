/**
 * IPC handlers for quote operations
 */

import type { BillingInfo } from '../../../shared/types/pdf';
import type { QuoteListQuery, UpdateQuoteInput } from '../../../shared/types/quote';
import { ensureUnlocked } from '../../adapters/security';
import { quoteUseCases } from '../../composition/quote-use-cases-instance';
import { IPC_CHANNELS } from '../../config/constants';
import { persistence } from '../../persistence';
import { createErrorResponse, getErrorMessage, rethrowIpcError } from '../../utils/errors';
import { logger } from '../../utils/logger';
import { handleFromTrustedRenderer } from '../guards/trustedRenderer';

// Lazy load PDF services - they import heavy libraries
let pdfServices: typeof import('../../adapters/pdf') | null = null;

export function registerQuoteHandlers(): void {
  handleFromTrustedRenderer(IPC_CHANNELS.QUOTES_LIST_PAGE, async (_event, raw: unknown) => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      const q = raw as Partial<QuoteListQuery>;
      const query: QuoteListQuery = {
        patientNameQuery: typeof q.patientNameQuery === 'string' ? q.patientNameQuery : '',
        createdFrom: typeof q.createdFrom === 'string' ? q.createdFrom : '',
        createdTo: typeof q.createdTo === 'string' ? q.createdTo : '',
        page: typeof q.page === 'number' && Number.isFinite(q.page) ? q.page : 0,
        pageSize: typeof q.pageSize === 'number' && Number.isFinite(q.pageSize) ? q.pageSize : 25,
      };
      logger.debug('Listing quotes page', { page: query.page, pageSize: query.pageSize });
      return quoteUseCases.listQuotesPage(query);
    } catch (error) {
      logger.error('Failed to list quotes page', error);
      rethrowIpcError(error);
    }
  });

  handleFromTrustedRenderer(IPC_CHANNELS.QUOTES_GET_BY_ID, async (_event, id: number) => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      logger.debug('Getting quote by ID', { id });
      return quoteUseCases.getQuoteById(id);
    } catch (error) {
      logger.error('Failed to get quote by ID', error, { id });
      rethrowIpcError(error);
    }
  });

  handleFromTrustedRenderer(IPC_CHANNELS.QUOTES_GET_NEXT_IDENTIFIER, async () => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      logger.debug('Getting next quote identifier');
      return quoteUseCases.getNextQuoteIdentifier();
    } catch (error) {
      logger.error('Failed to get next quote identifier', error);
      rethrowIpcError(error);
    }
  });

  handleFromTrustedRenderer(
    IPC_CHANNELS.QUOTES_UPDATE,
    async (_event, id: number, quote: UpdateQuoteInput) => {
      try {
        ensureUnlocked();
        await persistence.ensureInitialized();
        logger.info('Updating quote', { id });
        return quoteUseCases.updateQuote(id, quote);
      } catch (error) {
        logger.error('Failed to update quote', error, { id });
        rethrowIpcError(error);
      }
    }
  );

  handleFromTrustedRenderer(IPC_CHANNELS.QUOTES_DELETE, async (_event, id: number) => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      logger.info('Deleting quote', { id });
      return quoteUseCases.deleteQuote(id);
    } catch (error) {
      logger.error('Failed to delete quote', error, { id });
      rethrowIpcError(error);
    }
  });

  handleFromTrustedRenderer(IPC_CHANNELS.QUOTES_REGENERATE, async (_event, quoteId: number) => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      logger.info('Regenerating quote PDF', { quoteId });

      // Lazy load PDF services
      if (!pdfServices) {
        pdfServices = await import('../../adapters/pdf');
      }

      const quote = persistence.getQuoteById(quoteId);
      if (!quote) {
        return createErrorResponse(new Error('Quote not found'));
      }

      // Get patient or use manual recipient
      const patient = quote.patientId ? persistence.getPatientById(quote.patientId) : undefined;
      const practitioner = persistence.getPractitioner();

      if (!practitioner) {
        return createErrorResponse(new Error('Practitioner information not found'));
      }

      const psychologistInfo = {
        name: practitioner.name,
        title: practitioner.title,
        address: practitioner.address
          ? `${practitioner.address}${practitioner.postalCode && practitioner.city ? `, ${practitioner.postalCode} ${practitioner.city}` : ''}`.trim()
          : undefined,
        phone: practitioner.phone,
        email: practitioner.email,
        siret: practitioner.siret,
        adeli: practitioner.adeli,
      };

      const billingInfo: BillingInfo = {
        patient,
        manualRecipient: quote.manualRecipient,
        recipientDisplayFields: quote.recipientDisplayFields,
        sessions: quote.sessions,
        totalAmount: quote.totalAmount,
        totalDuration: quote.totalDuration,
        psychologistInfo,
        signaturePath: practitioner.signaturePath,
        invoiceId: quote.id,
        invoiceDate: quote.createdAt,
        invoiceIdentifier: quote.quoteIdentifier,
        documentType: 'quote',
        quoteValidityDays: quote.quoteValidityDays,
        paymentConditions: quote.paymentConditions,
      };

      // Regenerate with correct quote number (try LaTeX first, fallback to PDFKit)
      let newTempPath: string;
      try {
        newTempPath = await pdfServices.generateBillingPDFWithLatex(billingInfo);
      } catch (latexError) {
        logger.warn('LaTeX generation failed, falling back to PDFKit', {
          error: getErrorMessage(latexError),
        });
        newTempPath = await pdfServices.generateBillingPDF(billingInfo);
      }

      return {
        success: true,
        path: newTempPath,
      };
    } catch (error) {
      logger.error('Failed to regenerate quote', error, { quoteId });
      return createErrorResponse(error);
    }
  });
}
