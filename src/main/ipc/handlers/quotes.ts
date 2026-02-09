/**
 * IPC handlers for quote operations
 */

import { ipcMain } from 'electron';

import { dbManager } from '../../services/data';
// Lazy load PDF services - they import heavy libraries
let pdfServices: typeof import('../../services/pdf') | null = null;
import { IPC_CHANNELS } from '../../config/constants';
import { auditService } from '../../services/audit/audit';
import { createErrorResponse, getErrorMessage } from '../../utils/errors';
import { logger } from '../../utils/logger';
import type { BillingInfo } from '../../../shared/types/pdf';
import type { UpdateQuoteInput } from '../../../shared/types/quote';

export function registerQuoteHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.QUOTES_GET_ALL, async () => {
    try {
      logger.debug('Getting all quotes');
      return dbManager.getAllQuotes();
    } catch (error) {
      logger.error('Failed to get all quotes', error);
      throw error;
    }
  });

  ipcMain.handle(IPC_CHANNELS.QUOTES_GET_BY_ID, async (_event, id: number) => {
    try {
      logger.debug('Getting quote by ID', { id });
      return dbManager.getQuoteById(id);
    } catch (error) {
      logger.error('Failed to get quote by ID', error, { id });
      throw error;
    }
  });

  ipcMain.handle(IPC_CHANNELS.QUOTES_GET_NEXT_IDENTIFIER, async () => {
    try {
      logger.debug('Getting next quote identifier');
      return dbManager.getNextQuoteIdentifier();
    } catch (error) {
      logger.error('Failed to get next quote identifier', error);
      throw error;
    }
  });

  ipcMain.handle(
    IPC_CHANNELS.QUOTES_UPDATE,
    async (_event, id: number, quote: UpdateQuoteInput) => {
      try {
        logger.info('Updating quote', { id });
        const updated = dbManager.updateQuote(id, quote);
        auditService.log('update', 'quote', id);
        return updated;
      } catch (error) {
        logger.error('Failed to update quote', error, { id });
        throw error;
      }
    }
  );

  ipcMain.handle(IPC_CHANNELS.QUOTES_DELETE, async (_event, id: number) => {
    try {
      logger.info('Deleting quote', { id });
      const result = dbManager.deleteQuote(id);
      auditService.log('delete', 'quote', id);
      return result;
    } catch (error) {
      logger.error('Failed to delete quote', error, { id });
      throw error;
    }
  });

  ipcMain.handle(IPC_CHANNELS.QUOTES_REGENERATE, async (_event, quoteId: number) => {
    try {
      logger.info('Regenerating quote PDF', { quoteId });

      // Lazy load PDF services
      if (!pdfServices) {
        pdfServices = await import('../../services/pdf');
      }

      const quote = dbManager.getQuoteById(quoteId);
      if (!quote) {
        return createErrorResponse(new Error('Quote not found'));
      }

      // Get patient or use manual recipient
      const patient = quote.patientId ? dbManager.getPatientById(quote.patientId) : undefined;
      const practitioner = dbManager.getPractitioner();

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
