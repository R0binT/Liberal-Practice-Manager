import type { FileOperationResult } from '../../shared/types/common';
import type { CreateInvoiceInput } from '../../shared/types/invoice';
import type { BillingInfo, PDFGenerationResult } from '../../shared/types/pdf';
import type { CreateQuoteInput } from '../../shared/types/quote';

export const generatePdf = async (
  billingInfo: BillingInfo,
  useLatex?: boolean
): Promise<PDFGenerationResult> => window.electronAPI.pdf.generate(billingInfo, useLatex);

export const savePdf = async (
  sourcePath: string,
  invoiceData?: CreateInvoiceInput,
  existingInvoiceId?: number,
  quoteData?: CreateQuoteInput,
  existingQuoteId?: number
): Promise<FileOperationResult> =>
  window.electronAPI.pdf.save(
    sourcePath,
    invoiceData,
    existingInvoiceId,
    quoteData,
    existingQuoteId
  );
