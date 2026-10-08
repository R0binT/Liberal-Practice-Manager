import path from 'node:path';

import {
  buildInvoiceFolderImportPlan,
  canonicalInvoiceIdentifier,
  normalizeInvoicePath,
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
    expect(canonicalInvoiceIdentifier('not-an-invoice')).toBeUndefined();
    expect(normalizeInvoicePath('C:/Factures/A.pdf').endsWith('/factures/a.pdf')).toBe(true);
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

  it('reads English totals, several sessions, and a recipient when the file name is ambiguous', () => {
    const text = [
      'FACTURE-2026-8',
      'DESTINATAIRE',
      'Élodie François',
      'Date : 10 March 2026',
      'Psychology consultation 10 March 2026 1,234.56',
      'Psychology consultation 2 March 2026 10.00',
      'Psychology consultation 2 March 2026 10.00',
      'Psychology consultation 4 Foo 2026 10.00',
      'Total excl. VAT: 1,244.56',
    ].join('\n');
    const plan = buildInvoiceFolderImportPlan({
      files: [file('facture_2026-03-10_unknown_person.pdf', text), file('scan.pdf', text)],
      existing: [{ savedPath: '' }, { invoiceIdentifier: 'CUSTOM-ID' }],
      patients: [{ id: 8, firstName: 'Élodie', lastName: 'François' }],
    });

    expect(plan.creations).toHaveLength(1);
    expect(plan.skippedExistingCount).toBe(1);
    expect(plan.creations[0]).toMatchObject({
      patientId: 8,
      patientName: 'Élodie François',
      invoiceIdentifier: 'facture-2026-008',
      periodStart: '2026-03-02',
      periodEnd: '2026-03-10',
      totalAmount: 1244.56,
      totalDuration: 0,
    });
    expect(plan.creations[0]?.sessions).toHaveLength(2);
  });

  it('falls back to the file date and a single session when the PDF lines do not add up', () => {
    const text = [
      'DESTINATAIRE Ada',
      'Date : 31 February 2026',
      'Consultation psychologique 4 mars 2026 10,00 €',
      'Total HT : 1 070,50 €',
    ].join('\n');
    const plan = buildInvoiceFolderImportPlan({
      files: [file('FACTURE_2026-03-04_ada.pdf', text)],
      existing: [],
      patients: [],
    });

    expect(plan.unreadableFileNames).toEqual([]);
    expect(plan.creations[0]).toMatchObject({
      createdAt: '2026-03-04T12:00:00.000Z',
      totalAmount: 1070.5,
    });
    expect(plan.creations[0]?.patientId).toBeUndefined();
    expect(plan.creations[0]?.patientName).toBeUndefined();
    expect(plan.creations[0]?.invoiceIdentifier).toBeUndefined();
    expect(plan.creations[0]?.sessions).toHaveLength(1);
  });

  it('links a unique recipient and keeps the file name when two patients share it', () => {
    const text = [
      'FACTURE-2026-009',
      'DESTINATAIRE  Camille   Martin',
      'Date : 4 mars 2026',
      'Total HT : 70,00 €',
    ].join('\n');
    const unique = buildInvoiceFolderImportPlan({
      files: [file('notes-facture.pdf', text)],
      existing: [],
      patients: [patients[0]],
    });
    const ambiguous = buildInvoiceFolderImportPlan({
      files: [file('facture_2026-03-04_other_name.pdf', text)],
      existing: [],
      patients,
    });

    expect(unique.creations[0]?.patientId).toBe(4);
    expect(unique.creations[0]?.patientName).toBe('Camille Martin');
    expect(ambiguous.creations[0]?.patientId).toBeUndefined();
    expect(ambiguous.creations[0]?.patientName).toBe('other name');
  });

  it('reads a European thousands separator', () => {
    const plan = buildInvoiceFolderImportPlan({
      files: [
        file('facture_2026-03-04_ada_lovelace.pdf', 'Date : 4 mars 2026\nTotal HT : 1.234,56 €'),
      ],
      existing: [],
      patients: [],
    });
    expect(plan.creations[0]?.totalAmount).toBe(1234.56);
  });

  it('reports files whose date or total cannot be read', () => {
    const plan = buildInvoiceFolderImportPlan({
      files: [
        file('facture_2026-02-31_ada_lovelace.pdf', 'Total HT : 1.2.3'),
        file('mystery.pdf', 'FACTURE-2026-010\nDate : 4 mars 2026\nTotal HT : 0,00 €'),
        file('later.pdf', 'FACTURE-2026-011\nTotal HT : 12,00 €\nDate : 4 Pluviose 2026'),
      ],
      existing: [],
      patients: [],
    });

    expect(plan.unreadableFileNames).toEqual(['facture_2026-02-31_ada_lovelace.pdf', 'later.pdf']);
    expect(plan.creations).toHaveLength(1);
    expect(plan.creations[0]).toMatchObject({
      totalAmount: 0,
      invoiceIdentifier: 'facture-2026-010',
      createdAt: '2026-03-04T12:00:00.000Z',
    });
    expect(plan.creations[0]?.patientName).toBeUndefined();
  });
});
