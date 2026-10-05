import path from 'node:path';

import {
  buildInvoiceFolderImportPlan,
  canonicalInvoiceIdentifier,
  type InvoiceFolderFile,
  type InvoiceFolderPatient,
} from '../invoice-folder-import';

const patients: readonly InvoiceFolderPatient[] = [
  { id: 4, firstName: 'Camille', lastName: 'Martin' },
  { id: 5, firstName: 'Jean-Pierre', lastName: 'Dupont' },
  { id: 6, firstName: 'Camille', lastName: 'Martin' },
];

const invoiceText = `
FACTURE-2026-007
DESTINATAIRE
Camille Martin
Date : 4 mars 2026
Consultation psychologique 4 mars 2026 70,00 € 70,00 €
Total HT : 70,00 €
`;

const file = (fileName: string, text: string, folder = 'C:/factures'): InvoiceFolderFile => ({
  absolutePath: path.join(folder, fileName),
  fileName,
  text,
});

describe('canonicalInvoiceIdentifier', () => {
  it('pads the serial so FACTURE-2026-7 matches facture-2026-007', () => {
    expect(canonicalInvoiceIdentifier('FACTURE-2026-7')).toBe('facture-2026-007');
  });
});

describe('buildInvoiceFolderImportPlan', () => {
  it('creates a missing invoice and links the unique patient name from the file', () => {
    const plan = buildInvoiceFolderImportPlan({
      files: [
        file(
          'facture_2026-03-04_jean-pierre_dupont.pdf',
          invoiceText.replace('Camille Martin', 'Jean Pierre')
        ),
      ],
      existing: [],
      patients: [patients[1]],
    });

    expect(plan.skippedExistingCount).toBe(0);
    expect(plan.unreadableFileNames).toEqual([]);
    expect(plan.creations).toHaveLength(1);
    expect(plan.creations[0]).toMatchObject({
      patientId: 5,
      patientName: 'Jean-Pierre Dupont',
      invoiceIdentifier: 'facture-2026-007',
      createdAt: '2026-03-04T12:00:00.000Z',
      totalAmount: 70,
    });
    expect(plan.creations[0]?.sessions[0]?.price).toBe(70);
  });

  it('skips a file that is already stored by path or by invoice number', () => {
    const existingPath = path.join('C:/factures', 'facture_2026-03-04_camille_martin.pdf');
    const plan = buildInvoiceFolderImportPlan({
      files: [
        file('facture_2026-03-04_camille_martin.pdf', invoiceText),
        file('facture_2026-01-02_ada_lovelace.pdf', invoiceText, 'D:/autres'),
      ],
      existing: [{ savedPath: existingPath }, { invoiceIdentifier: 'FACTURE-2026-007' }],
      patients,
    });

    expect(plan.creations).toEqual([]);
    expect(plan.skippedExistingCount).toBe(2);
  });

  it('creates only the first file when two PDFs share an invoice number', () => {
    const plan = buildInvoiceFolderImportPlan({
      files: [
        file('facture_2026-03-04_ada_lovelace.pdf', invoiceText),
        file('facture_2026-03-05_ada_lovelace.pdf', invoiceText),
      ],
      existing: [],
      patients: [],
    });

    expect(plan.creations).toHaveLength(1);
    expect(plan.skippedExistingCount).toBe(1);
    expect(plan.creations[0]?.patientName).toBe('ada lovelace');
  });

  it('reports a facture PDF that has no readable total', () => {
    const plan = buildInvoiceFolderImportPlan({
      files: [file('facture_2026-03-04_ada_lovelace.pdf', 'FACTURE-2026-001\nDate : 4 mars 2026')],
      existing: [],
      patients: [],
    });

    expect(plan.creations).toEqual([]);
    expect(plan.unreadableFileNames).toEqual(['facture_2026-03-04_ada_lovelace.pdf']);
  });

  it('ignores quotes and unrelated PDFs', () => {
    const plan = buildInvoiceFolderImportPlan({
      files: [file('devis_2026-03-04_ada_lovelace.pdf', invoiceText), file('notes.pdf', 'hello')],
      existing: [],
      patients: [],
    });

    expect(plan.creations).toEqual([]);
    expect(plan.skippedExistingCount).toBe(0);
    expect(plan.unreadableFileNames).toEqual([]);
  });
});
