/**
 * IPC handlers for PDF generation and saving
 */

import fs from 'node:fs';
import path from 'node:path';

import { ipcMain, app, BrowserWindow } from 'electron';

import type { CreateInvoiceInput } from '../../../shared/types/invoice';
import type { BillingInfo, PDFGenerationResult } from '../../../shared/types/pdf';
import type { CreateQuoteInput } from '../../../shared/types/quote';
import { dbManager } from '../../services/data';
// Lazy load PDF services - they import heavy libraries (PDFKit, LaTeX)
let pdfServices: typeof import('../../services/pdf') | null = null;
import { IPC_CHANNELS } from '../../config/constants';
import { createErrorResponse, getErrorMessage } from '../../utils/errors';
import { logger } from '../../utils/logger';

let mainWindow: BrowserWindow | null = null;

export function setMainWindow(window: BrowserWindow | null): void {
  mainWindow = window;
}

export function registerPDFHandlers(): void {
  ipcMain.handle(
    IPC_CHANNELS.PDF_GENERATE,
    async (_event, billingInfo: BillingInfo, useLatex = true): Promise<PDFGenerationResult> => {
      try {
        logger.info('Starting PDF generation', { useLatex });

        // Lazy load PDF services only when needed
        if (!pdfServices) {
          pdfServices = await import('../../services/pdf');
        }

        let tempPath: string;

        if (useLatex) {
          // Try LaTeX first, fallback to PDFKit if LaTeX is not available
          try {
            logger.debug('Attempting LaTeX generation');
            tempPath = await pdfServices.generateBillingPDFWithLatex(billingInfo);
            logger.info('LaTeX generation successful', { path: tempPath });
          } catch (latexError) {
            logger.warn('LaTeX generation failed, falling back to PDFKit', {
              error: getErrorMessage(latexError),
            });
            try {
              logger.debug('Attempting PDFKit generation');
              tempPath = await pdfServices.generateBillingPDF(billingInfo);
              logger.info('PDFKit generation successful', { path: tempPath });
            } catch (pdfkitError) {
              logger.error('PDFKit generation also failed', pdfkitError);
              throw pdfkitError;
            }
          }
        } else {
          logger.debug('Using PDFKit directly');
          tempPath = await pdfServices.generateBillingPDF(billingInfo);
          logger.info('PDFKit generation successful', { path: tempPath });
        }

        if (!tempPath) {
          logger.error('No temp path generated');
          return { success: false, error: 'No PDF path generated' };
        }

        return { success: true, path: tempPath };
      } catch (error) {
        logger.error('PDF generation failed', error);
        return createErrorResponse(error);
      }
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.PDF_SAVE,
    async (
      _event,
      sourcePath: string,
      invoiceData?: CreateInvoiceInput,
      existingInvoiceId?: number,
      quoteData?: CreateQuoteInput,
      existingQuoteId?: number
    ) => {
      try {
        logger.info('Starting PDF save dialog', { sourcePath, hasInvoiceData: !!invoiceData });

        if (!fs.existsSync(sourcePath)) {
          logger.error('Source file does not exist', undefined, { sourcePath });
          return { success: false, error: 'Source PDF file not found' };
        }

        // Lazy load PDF services if not already loaded
        if (!pdfServices) {
          pdfServices = await import('../../services/pdf');
        }

        // Generate default filename from invoice data if available, or from source path for quotes
        let defaultPath: string | undefined;
        if (invoiceData && invoiceData.patientId != null) {
          const patient = dbManager.getPatientById(invoiceData.patientId);
          if (patient) {
            const invoiceDate = existingInvoiceId
              ? dbManager.getInvoiceById(existingInvoiceId)?.createdAt
              : new Date().toISOString();
            const fileName = pdfServices.generatePDFFileName(patient, invoiceDate);
            defaultPath = path.join(app.getPath('documents'), fileName);
            logger.debug('Generated default path', { defaultPath });
          }
        } else {
          // For quotes (no invoiceData), use the source filename if it's a devis
          // Otherwise use a default filename
          const sourceFileName = path.basename(sourcePath);
          if (sourceFileName.startsWith('devis_')) {
            defaultPath = path.join(app.getPath('documents'), sourceFileName);
          } else {
            // Fallback: use current date
            const dateStr = new Date().toISOString().split('T')[0];
            defaultPath = path.join(app.getPath('documents'), `devis_${dateStr}.pdf`);
          }
          logger.debug('Generated default path for quote', { defaultPath });
        }

        logger.debug('Opening save dialog');
        const targetPath = await pdfServices.savePDFDialog(defaultPath, mainWindow || undefined);

        if (!targetPath) {
          logger.info('User cancelled save dialog');
          return { success: false, cancelled: true };
        }

        logger.info('Save dialog completed', { targetPath });

        // Copy file to target location
        fs.copyFileSync(sourcePath, targetPath);

        // Save quote to history if quoteData is provided
        if (quoteData) {
          let quoteId: number | undefined = existingQuoteId;
          if (existingQuoteId) {
            // Update existing quote (resave scenario)
            dbManager.updateQuote(existingQuoteId, {
              ...quoteData,
              savedPath: targetPath,
            });
            quoteId = existingQuoteId;
          } else {
            // Create new quote (new quote scenario)
            const newQuote = dbManager.createQuote({
              ...quoteData,
              savedPath: targetPath,
            });
            quoteId = newQuote.id;
          }

          return {
            success: true,
            path: targetPath,
          };
        }

        // Save invoice to history if invoiceData is provided
        let invoiceId: number | undefined = existingInvoiceId;
        if (invoiceData) {
          if (existingInvoiceId) {
            // Update existing invoice (resave scenario)
            dbManager.updateInvoice(existingInvoiceId, {
              ...invoiceData,
              savedPath: targetPath,
            });
            invoiceId = existingInvoiceId;
          } else {
            // Create new invoice (new invoice scenario)
            const newInvoice = dbManager.createInvoice({
              ...invoiceData,
              savedPath: targetPath,
            });
            invoiceId = newInvoice.id;
          }

          // Regenerate PDF with correct invoice ID and date
          if (invoiceId) {
            const invoice = dbManager.getInvoiceById(invoiceId);
            if (invoice) {
              const patient = invoice.patientId
                ? dbManager.getPatientById(invoice.patientId)
                : undefined;
              const practitioner = dbManager.getPractitioner();
              if (practitioner && (patient || invoice.manualRecipient)) {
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
                  patient: patient || undefined,
                  manualRecipient: invoice.manualRecipient,
                  recipientTopInfoSegments: invoice.recipientTopInfoSegments?.length
                    ? invoice.recipientTopInfoSegments
                    : undefined,
                  sessions: invoice.sessions,
                  totalAmount: invoice.totalAmount,
                  totalDuration: invoice.totalDuration,
                  periodStart: invoice.periodStart,
                  periodEnd: invoice.periodEnd,
                  psychologistInfo,
                  signaturePath: practitioner.signaturePath,
                  invoiceId: invoice.id,
                  invoiceDate: invoice.createdAt,
                  invoiceIdentifier: invoice.invoiceIdentifier,
                };

                // Regenerate with correct invoice number (try LaTeX first, fallback to PDFKit)
                let newTempPath: string;
                try {
                  newTempPath = await pdfServices.generateBillingPDFWithLatex(billingInfo);
                } catch (latexError) {
                  logger.warn('LaTeX generation failed, falling back to PDFKit', {
                    error: getErrorMessage(latexError),
                  });
                  newTempPath = await pdfServices.generateBillingPDF(billingInfo);
                }

                fs.copyFileSync(newTempPath, targetPath);

                // Clean up temp files
                try {
                  if (fs.existsSync(newTempPath)) {
                    fs.unlinkSync(newTempPath);
                  }
                } catch {
                  // Ignore errors when deleting temp file
                }
                try {
                  if (fs.existsSync(sourcePath)) {
                    fs.unlinkSync(sourcePath);
                  }
                } catch {
                  // Ignore errors when deleting temp file
                }
              }
            }
          }
        } else {
          // No invoice data, just copy the file
          fs.copyFileSync(sourcePath, targetPath);
          // Clean up temp file
          try {
            if (fs.existsSync(sourcePath)) {
              fs.unlinkSync(sourcePath);
            }
          } catch {
            // Ignore errors when deleting temp file
          }
        }

        return { success: true, path: targetPath };
      } catch (error) {
        logger.error('PDF save failed', error);
        return createErrorResponse(error);
      }
    }
  );
}
