/**
 * IPC handlers for PDF generation and saving
 */

import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import path from 'node:path';

import { app, BrowserWindow } from 'electron';

import type { CreateInvoiceInput } from '../../../shared/types/invoice';
import type { BillingInfo, PDFGenerationResult } from '../../../shared/types/pdf';
import type { CreateQuoteInput } from '../../../shared/types/quote';
import { auditService } from '../../adapters/audit/audit';
import { ensureUnlocked } from '../../adapters/security';
import { IPC_CHANNELS } from '../../config/constants';
import { persistence } from '../../persistence';
import { createErrorResponse, getErrorMessage } from '../../utils/errors';
import { logger } from '../../utils/logger';
import { handleFromTrustedRenderer } from '../guards/trustedRenderer';

// Lazy load PDF services - they import heavy libraries (PDFKit, LaTeX)
let pdfServices: typeof import('../../adapters/pdf') | null = null;

let mainWindow: BrowserWindow | null = null;

const MANAGED_TEMP_PDF_NAME = /^(facture|devis|invoice)_[\w-]+\.pdf$/i;

function isManagedTempPdfPath(filePath: string): boolean {
  const resolvedPath = path.resolve(filePath);
  const tempDir = path.resolve(app.getPath('temp'));
  const fileName = path.basename(resolvedPath);
  return resolvedPath.startsWith(`${tempDir}${path.sep}`) && MANAGED_TEMP_PDF_NAME.test(fileName);
}

async function doesPathExist(filePath: string): Promise<boolean> {
  try {
    await fsPromises.access(filePath, fs.constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export function setMainWindow(window: BrowserWindow | null): void {
  mainWindow = window;
}

type FocusMainWindowOptions = Readonly<{
  /**
   * After Windows Hello / UserConsentVerifier the shell often leaves focus on a hidden
   * PowerShell console or blocks foreground restore — repeat focus + steal on Windows.
   */
  aggressiveWindowsFocus: boolean;
}>;

const focusMainWindowCore = (options: FocusMainWindowOptions): void => {
  const applyFocus = (): void => {
    try {
      const win = mainWindow;
      if (!win || win.isDestroyed()) {
        return;
      }
      if (win.isMinimized()) {
        win.restore();
      }
      win.show();
      if (process.platform === 'win32') {
        if (typeof win.moveTop === 'function') {
          win.moveTop();
        }
        try {
          app.focus({ steal: true });
        } catch {
          /* Electron / OS may reject steal; ignore */
        }
      }
      win.focus();
      if (!win.webContents.isDestroyed()) {
        win.webContents.focus();
      }
    } catch (error) {
      logger.warn('focusMainWindow failed (non-fatal)', {
        detail: error instanceof Error ? error.message : String(error),
      });
    }
  };
  applyFocus();
  if (options.aggressiveWindowsFocus && process.platform === 'win32') {
    setTimeout(() => {
      applyFocus();
    }, 200);
    setTimeout(() => {
      applyFocus();
    }, 600);
  }
};

/**
 * Brings the main window to the foreground and returns focus to the web contents.
 * Needed after system credential UI (Windows Hello, etc.) so the app accepts input again.
 */
export function focusMainWindow(): void {
  focusMainWindowCore({ aggressiveWindowsFocus: false });
}

/** Call after Windows UserConsentVerifier / Hello completes (unlock or enable OS unlock). */
export function focusMainWindowAfterSystemCredential(): void {
  focusMainWindowCore({ aggressiveWindowsFocus: true });
}

export function registerPDFHandlers(): void {
  handleFromTrustedRenderer(
    IPC_CHANNELS.PDF_GENERATE,
    async (_event, billingInfo: BillingInfo, useLatex = true): Promise<PDFGenerationResult> => {
      try {
        ensureUnlocked();
        logger.info('Starting PDF generation', { useLatex });

        // Lazy load PDF services only when needed
        if (!pdfServices) {
          pdfServices = await import('../../adapters/pdf');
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

  handleFromTrustedRenderer(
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
        ensureUnlocked();
        logger.info('Starting PDF save dialog', { hasInvoiceData: !!invoiceData });

        if (!isManagedTempPdfPath(sourcePath)) {
          logger.warn('Rejected PDF save for unmanaged temp path');
          return { success: false, error: 'Invalid source PDF file' };
        }

        if (!(await doesPathExist(sourcePath))) {
          logger.error('Source file does not exist', undefined, { sourcePath });
          return { success: false, error: 'Source PDF file not found' };
        }

        // Lazy load PDF services if not already loaded
        if (!pdfServices) {
          pdfServices = await import('../../adapters/pdf');
        }

        // Generate default filename from invoice data if available, or from source path for quotes
        let defaultPath: string | undefined;
        if (invoiceData && invoiceData.patientId != null) {
          const patient = persistence.getPatientById(invoiceData.patientId);
          if (patient) {
            const invoiceDate = existingInvoiceId
              ? persistence.getInvoiceById(existingInvoiceId)?.createdAt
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
        await fsPromises.copyFile(sourcePath, targetPath);

        // Save quote to history if quoteData is provided
        if (quoteData) {
          if (existingQuoteId) {
            // Update existing quote (resave scenario)
            persistence.updateQuote(existingQuoteId, {
              ...quoteData,
              savedPath: targetPath,
            });
            auditService.log('update', 'quote', existingQuoteId);
          } else {
            // Create new quote (new quote scenario)
            const created = persistence.createQuote({
              ...quoteData,
              savedPath: targetPath,
            });
            auditService.log('create', 'quote', created.id);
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
            persistence.updateInvoice(existingInvoiceId, {
              ...invoiceData,
              savedPath: targetPath,
            });
            auditService.log('update', 'invoice', existingInvoiceId);
            invoiceId = existingInvoiceId;
          } else {
            // Create new invoice (new invoice scenario)
            const newInvoice = persistence.createInvoice({
              ...invoiceData,
              savedPath: targetPath,
            });
            auditService.log('create', 'invoice', newInvoice.id);
            invoiceId = newInvoice.id;
          }

          // Regenerate PDF with correct invoice ID and date
          if (invoiceId) {
            const invoice = persistence.getInvoiceById(invoiceId);
            if (invoice) {
              const patient = invoice.patientId
                ? persistence.getPatientById(invoice.patientId)
                : undefined;
              const practitioner = persistence.getPractitioner();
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
                  recipientDisplayFields: invoice.recipientDisplayFields,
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

                await fsPromises.copyFile(newTempPath, targetPath);

                // Clean up only the newly generated temp file here.
                // `sourcePath` is the preview temp PDF and is cleaned up in the outer `finally`.
                try {
                  if (await doesPathExist(newTempPath)) {
                    await fsPromises.unlink(newTempPath);
                  }
                } catch {
                  // Ignore errors when deleting temp file
                }
              }
            }
          }
        } else {
          // No invoice data, just copy the file
          await fsPromises.copyFile(sourcePath, targetPath);
        }

        return { success: true, path: targetPath };
      } catch (error) {
        logger.error('PDF save failed', error);
        return createErrorResponse(error);
      } finally {
        // `sourcePath` is a temp PDF generated for preview; always remove it,
        // even when the user cancels the save dialog.
        try {
          if (isManagedTempPdfPath(sourcePath) && (await doesPathExist(sourcePath))) {
            await fsPromises.unlink(sourcePath);
          }
        } catch {
          // Ignore cleanup errors
        }
      }
    }
  );
}
