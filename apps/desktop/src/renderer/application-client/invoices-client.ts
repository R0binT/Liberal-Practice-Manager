import type {
  Invoice,
  InvoiceListPageResult,
  InvoiceListQuery,
  UpdateInvoiceInput,
} from '../../shared/types/invoice';
import type { PDFGenerationResult } from '../../shared/types/pdf';

export const getNextInvoiceIdentifier = async (): Promise<string> =>
  window.electronAPI.invoices.getNextIdentifier();

export const listInvoicesPage = async (query: InvoiceListQuery): Promise<InvoiceListPageResult> =>
  window.electronAPI.invoices.listPage(query);

export const getInvoiceById = async (id: number): Promise<Invoice | undefined> =>
  window.electronAPI.invoices.getById(id);

export const updateInvoice = async (id: number, invoice: UpdateInvoiceInput): Promise<Invoice> =>
  window.electronAPI.invoices.update(id, invoice);

export const deleteInvoice = async (id: number): Promise<boolean> =>
  window.electronAPI.invoices.delete(id);

export const regenerateInvoice = async (invoiceId: number): Promise<PDFGenerationResult> =>
  window.electronAPI.invoices.regenerate(invoiceId);
