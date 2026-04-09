import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { app, dialog, BrowserWindow } from 'electron';
import PDFDocument from 'pdfkit';

import type { BillingSession } from '../../../shared/types';
import { PaymentMethod, PaymentStatus } from '../../../shared/types';
import type { BillingInfo, RecipientDisplayFields } from '../../../shared/types/pdf';
import { DEFAULT_RECIPIENT_DISPLAY_FIELDS } from '../../../shared/types/pdf';

// Get font paths - prioritize local Calibri fonts in the project
function getFontPaths(): { regular: string; bold: string } | null {
  // Try multiple locations in order of preference:

  // 1. Build output directory (development)
  const buildFontsPath = path.join(__dirname, 'fonts');
  const buildCalibriRegular = path.join(buildFontsPath, 'calibri.ttf');
  const buildCalibriBold = path.join(buildFontsPath, 'calibrib.ttf');

  if (fs.existsSync(buildCalibriRegular) && fs.existsSync(buildCalibriBold)) {
    return { regular: buildCalibriRegular, bold: buildCalibriBold };
  }

  // 2. Source directory (development)
  const srcFontsPath = path.join(__dirname, '..', 'main', 'fonts');
  const srcCalibriRegular = path.join(srcFontsPath, 'calibri.ttf');
  const srcCalibriBold = path.join(srcFontsPath, 'calibrib.ttf');

  if (fs.existsSync(srcCalibriRegular) && fs.existsSync(srcCalibriBold)) {
    return { regular: srcCalibriRegular, bold: srcCalibriBold };
  }

  // 3. Electron resources directory (production - extraResource)
  try {
    const appPath = app.getAppPath();
    const resourcesPath = path.join(appPath, '..', 'resources');

    // Check in resources/src/main/fonts/ (where extraResource puts them)
    const resourcesFontsPath = path.join(resourcesPath, 'src', 'main', 'fonts');
    const resourcesCalibriRegular = path.join(resourcesFontsPath, 'calibri.ttf');
    const resourcesCalibriBold = path.join(resourcesFontsPath, 'calibrib.ttf');

    if (fs.existsSync(resourcesCalibriRegular) && fs.existsSync(resourcesCalibriBold)) {
      return { regular: resourcesCalibriRegular, bold: resourcesCalibriBold };
    }

    // Also try directly in resources root
    const resourcesRootRegular = path.join(resourcesPath, 'calibri.ttf');
    const resourcesRootBold = path.join(resourcesPath, 'calibrib.ttf');

    if (fs.existsSync(resourcesRootRegular) && fs.existsSync(resourcesRootBold)) {
      return { regular: resourcesRootRegular, bold: resourcesRootBold };
    }
  } catch (error) {
    // Ignore errors when checking resources path
  }

  // 4. Final fallback: try system fonts (Windows Calibri)
  const platform = os.platform();
  if (platform === 'win32') {
    const windowsFontsPath = path.join(process.env.SYSTEMROOT || 'C:\\Windows', 'Fonts');
    const systemCalibriRegular = path.join(windowsFontsPath, 'calibri.ttf');
    const systemCalibriBold = path.join(windowsFontsPath, 'calibrib.ttf');

    if (fs.existsSync(systemCalibriRegular) && fs.existsSync(systemCalibriBold)) {
      return { regular: systemCalibriRegular, bold: systemCalibriBold };
    }
  }

  return null;
}

// Note: Font registration is now done directly in generateBillingPDF
// This function is kept for backwards compatibility but is no longer used
function _registerFonts(doc: PDFKit.PDFDocument): boolean {
  const fontPaths = getFontPaths();

  if (fontPaths) {
    try {
      // Verify font files exist before registering
      if (fs.existsSync(fontPaths.regular) && fs.existsSync(fontPaths.bold)) {
        doc.registerFont('Calibri', fontPaths.regular);
        doc.registerFont('Calibri-Bold', fontPaths.bold);
        return true;
      }
    } catch (error) {
      console.warn('Could not register Calibri fonts:', error);
      return false;
    }
  }

  return false;
}

// BillingInfo is now imported from shared/types/pdf - no need to redefine it here

// PDF strings by locale (fr | en)
const PDF_STRINGS = {
  fr: {
    vatNote: 'TVA non applicable, article 293 B du Code Général des Impôts',
    totalExclVat: 'Total HT : ',
    consultation: 'Consultation psychologique',
    payment: 'PAIEMENT :',
    paymentConditions: 'CONDITIONS DE PAIEMENT :',
    legalInformation: 'INFORMATIONS LÉGALES :',
    validityPeriod: (days: number) =>
      `Validité : Ce devis est valable ${days} jour(s) à compter de la date d'émission.`,
    datesAnd: ' et ',
    description: 'DESCRIPTION',
    date: 'DATE',
    unitPrice: 'Prix unitaire',
    amountHT: 'Montant HT',
    dateLabel: 'Date : ',
  },
  en: {
    vatNote: 'VAT not applicable, Article 293 B of the French General Tax Code',
    totalExclVat: 'Total excl. VAT: ',
    consultation: 'Psychology consultation',
    payment: 'PAYMENT:',
    paymentConditions: 'PAYMENT CONDITIONS:',
    legalInformation: 'LEGAL INFORMATION:',
    validityPeriod: (days: number) =>
      `Validity period: This quote is valid for ${days} day(s) from the date of issue.`,
    datesAnd: ' and ',
    description: 'DESCRIPTION',
    date: 'DATE',
    unitPrice: 'Unit price',
    amountHT: 'Amount excl. VAT',
    dateLabel: 'Date: ',
  },
} as const;

function getPdfStrings(locale?: string) {
  return locale?.startsWith('fr') ? PDF_STRINGS.fr : PDF_STRINGS.en;
}

// Generate invoice number in format YY-MM (e.g., 25-01 for January 2025)
function generateInvoiceNumber(invoiceDate?: string): string {
  const date = invoiceDate ? new Date(invoiceDate) : new Date();
  const year = date.getFullYear().toString().slice(-2); // Last 2 digits of year
  const month = (date.getMonth() + 1).toString().padStart(2, '0'); // Month with leading zero
  return `${year}-${month}`;
}

// Generate payment conditions text from sessions
// Returns an array of payment strings, one per payment method (merged)
function generatePaymentConditions(sessions: BillingSession[], locale?: string): string[] {
  const paidSessions = sessions.filter(
    s => s.paymentStatus === PaymentStatus.PAID && s.paidAt && s.paymentMethod
  );

  if (paidSessions.length === 0) {
    return [];
  }

  // Group by payment method only
  const paymentMethodLabels: Record<PaymentMethod, string> = {
    cash: 'espèces',
    credit_card: 'carte bancaire',
    check: 'chèque',
    bank_transfer: 'virement',
    other: 'autre moyen',
  };

  // Group sessions by payment method only
  const paymentGroups = new Map<PaymentMethod, Date[]>();

  paidSessions.forEach(session => {
    if (session.paidAt && session.paymentMethod) {
      const paymentDate = new Date(session.paidAt);

      if (!paymentGroups.has(session.paymentMethod)) {
        paymentGroups.set(session.paymentMethod, []);
      }

      // Add date if not already present (to avoid duplicates)
      const dates = paymentGroups.get(session.paymentMethod)!;
      const dateKey = paymentDate.toISOString().split('T')[0]; // YYYY-MM-DD
      if (!dates.some(d => d.toISOString().split('T')[0] === dateKey)) {
        dates.push(paymentDate);
      }
    }
  });

  // Convert groups to payment strings, sorted by earliest date for each method
  const paymentStrings: string[] = [];

  Array.from(paymentGroups.entries())
    .sort(([_methodA, datesA], [_methodB, datesB]) => {
      // Sort by earliest date in each group
      const earliestA = Math.min(...datesA.map(d => d.getTime()));
      const earliestB = Math.min(...datesB.map(d => d.getTime()));
      return earliestA - earliestB;
    })
    .forEach(([method, dates]) => {
      // Sort dates within the group
      dates.sort((a, b) => a.getTime() - b.getTime());

      const methodText = paymentMethodLabels[method];

      // Format dates
      const dateLocale = locale?.startsWith('fr') ? 'fr-FR' : 'en-GB';
      const formattedDates = dates.map(date => {
        return date.toLocaleDateString(dateLocale, {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        });
      });

      // Create payment string with all dates
      if (formattedDates.length === 1) {
        paymentStrings.push(`Paiement par ${methodText} le ${formattedDates[0]}`);
      } else {
        const datesAnd = getPdfStrings(locale).datesAnd;
        const datesText =
          formattedDates.slice(0, -1).join(', ') +
          datesAnd +
          formattedDates[formattedDates.length - 1];
        paymentStrings.push(`Paiement par ${methodText} le ${datesText}`);
      }
    });

  return paymentStrings;
}

export async function generateBillingPDF(billingInfo: BillingInfo): Promise<string> {
  return new Promise((resolve, reject) => {
    const locale = billingInfo.locale ?? 'fr';
    const strings = getPdfStrings(locale);

    // Store original working directory outside try block so it's accessible in catch
    const originalCwd = process.cwd();

    try {
      // Get font paths first to verify they exist
      const fontPaths = getFontPaths();
      if (!fontPaths) {
        throw new Error(
          'Could not find Calibri fonts. Please ensure calibri.ttf and calibrib.ttf are in src/main/fonts/'
        );
      }

      // Verify font files exist
      if (!fs.existsSync(fontPaths.regular) || !fs.existsSync(fontPaths.bold)) {
        throw new Error(
          `Calibri font files not found. Regular: ${fontPaths.regular}, Bold: ${fontPaths.bold}`
        );
      }

      // Workaround for PDFKit trying to access standard fonts
      // PDFKit looks for standard fonts in a 'data' directory relative to process.cwd()
      // In production, the app runs from an ASAR archive (read-only), so we need to
      // create the data directory in a writable location

      // Check if we're running from an ASAR archive
      const isAsar = app.getAppPath().includes('.asar');

      // Determine where to create the data directory
      let dataDir: string;
      let targetCwd: string;

      if (isAsar) {
        // In production (ASAR): use userData directory (writable)
        // PDFKit looks for 'data' directory relative to process.cwd()
        const userDataPath = app.getPath('userData');
        dataDir = path.join(userDataPath, 'data');
        targetCwd = userDataPath;
      } else {
        // In development: use build directory
        const buildDir = __dirname;
        dataDir = path.join(buildDir, 'data');
        targetCwd = buildDir;
      }

      // Create data directory if it doesn't exist (prevents PDFKit error)
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }

      // Create a minimal Helvetica.afm file to prevent PDFKit from throwing an error
      // PDFKit will still use our registered fonts, but won't crash looking for this file
      const helveticaAfmPath = path.join(dataDir, 'Helvetica.afm');
      if (!fs.existsSync(helveticaAfmPath)) {
        // Minimal AFM file content - just enough to prevent file read errors
        // PDFKit won't actually use this since we register custom fonts immediately
        const minimalAfm = `StartFontMetrics 4.1
Comment Generated
FontName Helvetica
FullName Helvetica
FamilyName Helvetica
Weight Medium
ItalicAngle 0
IsFixedPitch false
CharacterSet StandardEncoding
FontBBox -166 -225 1000 931
CapHeight 718
XHeight 523
Descender -207
Ascender 718
StdHW 100
StdVW 100
StartCharMetrics 1
C 32 ; WX 278 ; N space ; B 0 0 0 0 ;
EndCharMetrics
EndFontMetrics
`;
        fs.writeFileSync(helveticaAfmPath, minimalAfm);
      }

      // Change to target directory (where data directory exists)
      // This allows PDFKit to find the data directory
      process.chdir(targetCwd);

      try {
        // Register fonts BEFORE creating the document
        // This is critical - we need to register fonts before PDFDocument constructor
        // However, PDFKit requires a document instance to register fonts
        // So we'll create the document and immediately register fonts

        const doc = new PDFDocument({ margin: 50, size: 'A4' });

        // Register Calibri fonts immediately - this must happen before any text operations
        try {
          doc.registerFont('Calibri', fontPaths.regular);
          doc.registerFont('Calibri-Bold', fontPaths.bold);

          // Immediately set Calibri as the default font
          // This prevents PDFKit from trying to use standard fonts
          doc.font('Calibri').fontSize(12);
        } catch (error) {
          // Restore working directory before throwing
          process.chdir(originalCwd);
          const errorMessage = error instanceof Error ? error.message : String(error);
          throw new Error(
            `Failed to register Calibri fonts: ${errorMessage}. Font paths: Regular=${fontPaths.regular}, Bold=${fontPaths.bold}`
          );
        }

        // Use Calibri fonts
        const fontRegular = 'Calibri';
        const fontBold = 'Calibri-Bold';

        const chunks: Buffer[] = [];

        doc.on('data', chunk => chunks.push(chunk));
        doc.on('end', () => {
          try {
            // Restore working directory
            process.chdir(originalCwd);

            const pdfBuffer = Buffer.concat(chunks);

            // Generate filename with date and patient name
            const invoiceDate = billingInfo.invoiceDate
              ? new Date(billingInfo.invoiceDate)
              : new Date();
            const dateStr = invoiceDate.toISOString().split('T')[0]; // YYYY-MM-DD format

            // Sanitize patient name for filename (replace spaces and special characters)
            const patientName = billingInfo.patient
              ? `${billingInfo.patient.firstName}_${billingInfo.patient.lastName}`
              : billingInfo.manualRecipient?.name || 'recipient';
            const sanitizedPatientName = patientName
              .replace(/\s+/g, '_') // Replace spaces with underscores
              .replace(/[^a-zA-Z0-9_-]/g, '') // Remove special characters except _ and -
              .toLowerCase();

            // Use appropriate prefix based on document type
            const isQuote = billingInfo.documentType === 'quote';
            const filePrefix = isQuote ? 'devis' : 'facture';
            const fileName = `${filePrefix}_${dateStr}_${sanitizedPatientName}.pdf`;
            const tempPath = path.join(app.getPath('temp'), fileName);
            fs.writeFileSync(tempPath, pdfBuffer);
            resolve(tempPath);
          } catch (error) {
            // Restore working directory on error
            try {
              process.chdir(originalCwd);
            } catch {
              // Ignore errors when restoring
            }
            reject(error);
          }
        });
        doc.on('error', error => {
          // Restore working directory on error
          try {
            process.chdir(originalCwd);
          } catch {
            // Ignore errors when restoring
          }
          reject(error);
        });

        // Sort sessions by date
        const nonCancelledSessions = billingInfo.sessions.filter(s => s.cancelled !== true);
        const sortedSessions = [...nonCancelledSessions].sort(
          (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
        );

        let currentY = 50;
        const pageWidth = doc.page.width;
        const margin = 50;
        const contentWidth = pageWidth - margin * 2;

        // Generate invoice number
        const _invoiceNumber = generateInvoiceNumber(billingInfo.invoiceDate);

        // Blue color for headings (matching design)
        const blueColor = '#00a3c4'; // Blue/teal color for headings

        // Determine title based on document type
        let titleText: string;
        if (billingInfo.documentType === 'quote') {
          // For quotes, use invoiceIdentifier (which contains quoteIdentifier) if available
          titleText = billingInfo.invoiceIdentifier
            ? billingInfo.invoiceIdentifier.toUpperCase()
            : 'DEVIS';
        } else if (billingInfo.invoiceIdentifier) {
          titleText = billingInfo.invoiceIdentifier.toUpperCase();
        } else {
          titleText = 'FACTURE';
        }
        console.log('PDF Generator - Title text:', titleText);
        doc.fillColor(blueColor).fontSize(24).font(fontBold).text(titleText, margin, currentY, {
          align: 'center',
          width: contentWidth,
        });
        currentY += 60; // Space after title

        // Two-column layout: EMETTEUR (left) and DESTINATAIRE (right)
        const columnWidth = (contentWidth - 20) / 2; // 20px gap between columns
        const leftX = margin;
        const rightX = margin + columnWidth + 20;

        // Left column: EMETTEUR
        const _emitterStartY = currentY;
        const columnStartY = currentY; // Save for both columns to align

        doc.fillColor(blueColor).fontSize(12).font(fontBold).text('EMETTEUR', leftX, currentY);
        currentY += 20;

        if (billingInfo.psychologistInfo) {
          const psy = billingInfo.psychologistInfo;

          doc.fillColor('black'); // Ensure all practitioner info is black

          if (psy.name) {
            doc.font(fontBold).fontSize(11).fillColor('black').text(psy.name, leftX, currentY);
            currentY += 15;
          }

          if (psy.title) {
            doc.font(fontRegular).fontSize(10).fillColor('black').text(psy.title, leftX, currentY);
            currentY += 15;
          }

          if (psy.address) {
            doc
              .font(fontRegular)
              .fontSize(10)
              .fillColor('black')
              .text(psy.address, leftX, currentY);
            currentY += 15;
          }

          if (psy.phone) {
            doc.font(fontRegular).fontSize(10).fillColor('black').text(psy.phone, leftX, currentY);
            currentY += 15;
          }

          if (psy.email) {
            doc.font(fontRegular).fontSize(10).fillColor('black').text(psy.email, leftX, currentY);
            currentY += 15;
          }
        }

        // Right column: DESTINATAIRE - aligned with EMETTEUR at fixed position
        currentY = columnStartY;

        doc.fillColor(blueColor).fontSize(12).font(fontBold).text('DESTINATAIRE', rightX, currentY);
        currentY += 20;

        // Optional text just under DESTINATAIRE (bold only; same font as recipient)
        if (billingInfo.recipientTopInfoSegments?.length) {
          billingInfo.recipientTopInfoSegments.forEach(line => {
            line.forEach((seg, i) => {
              const isLast = i === line.length - 1;
              doc
                .font(seg.bold ? fontBold : fontRegular)
                .fontSize(10)
                .fillColor('black');
              if (i === 0) {
                doc.text(seg.text, rightX, currentY, { continued: !isLast });
              } else {
                doc.text(seg.text, { continued: !isLast });
              }
            });
            currentY += 14;
          });
          currentY += 8;
        }

        // Use patient or manual recipient - respect recipientDisplayFields when patient is selected
        const df: RecipientDisplayFields =
          billingInfo.patient && billingInfo.recipientDisplayFields
            ? { ...DEFAULT_RECIPIENT_DISPLAY_FIELDS, ...billingInfo.recipientDisplayFields }
            : {
                name: true,
                address: true,
                postalCodeCity: true,
                phone: true,
                email: true,
                socialSecurityNumber: true,
                dateOfBirth: true,
              };

        const recipientName = billingInfo.patient
          ? `${billingInfo.patient.firstName} ${billingInfo.patient.lastName}`
          : billingInfo.manualRecipient?.name || '';

        if (recipientName && df.name !== false) {
          doc.fillColor('black').font(fontBold).fontSize(10).text(recipientName, rightX, currentY);
          currentY += 15;
        }

        const recipientAddress =
          billingInfo.patient?.address || billingInfo.manualRecipient?.address;
        if (recipientAddress && df.address !== false) {
          doc
            .font(fontRegular)
            .fontSize(10)
            .fillColor('black')
            .text(recipientAddress, rightX, currentY);
          currentY += 15;
        }

        const recipientPostalCode =
          billingInfo.patient?.postalCode || billingInfo.manualRecipient?.postalCode;
        const recipientCity = billingInfo.patient?.city || billingInfo.manualRecipient?.city;
        if (recipientPostalCode && recipientCity && df.postalCodeCity !== false) {
          doc
            .font(fontRegular)
            .fontSize(10)
            .fillColor('black')
            .text(`${recipientPostalCode} ${recipientCity}`, rightX, currentY);
          currentY += 15;
        }

        // Additional recipient fields (only for patient, when explicitly enabled)
        if (billingInfo.patient) {
          if (df.phone && billingInfo.patient.phone) {
            doc
              .font(fontRegular)
              .fontSize(10)
              .fillColor('black')
              .text(billingInfo.patient.phone, rightX, currentY);
            currentY += 15;
          }
          if (df.email && billingInfo.patient.email) {
            doc
              .font(fontRegular)
              .fontSize(10)
              .fillColor('black')
              .text(billingInfo.patient.email, rightX, currentY);
            currentY += 15;
          }
          if (df.socialSecurityNumber && billingInfo.patient.socialSecurityNumber) {
            doc
              .font(fontRegular)
              .fontSize(10)
              .fillColor('black')
              .text(billingInfo.patient.socialSecurityNumber, rightX, currentY);
            currentY += 15;
          }
          if (df.dateOfBirth && billingInfo.patient.dateOfBirth) {
            const dob = new Date(billingInfo.patient.dateOfBirth);
            const dateLocale = locale.startsWith('fr') ? 'fr-FR' : 'en-GB';
            const formattedDob = dob.toLocaleDateString(dateLocale, {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            });
            doc
              .font(fontRegular)
              .fontSize(10)
              .fillColor('black')
              .text(formattedDob, rightX, currentY);
            currentY += 15;
          }
        }

        // Date at fixed position below emitter info
        const invoiceDate = billingInfo.invoiceDate
          ? new Date(billingInfo.invoiceDate)
          : new Date();
        const dateLocale = locale.startsWith('fr') ? 'fr-FR' : 'en-GB';
        const formattedDate = invoiceDate.toLocaleDateString(dateLocale, {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        });

        // Fixed Y position for date (below emitter section)
        const dateY = 220; // Fixed position
        doc.fillColor(blueColor).font(fontBold).fontSize(12).text(strings.dateLabel, leftX, dateY);
        doc
          .fillColor('black')
          .font(fontRegular)
          .text(formattedDate, leftX + doc.widthOfString(strings.dateLabel), dateY);

        // Table starts at fixed position (below both columns)
        // Fixed position to ensure consistent spacing regardless of content
        const tableStartY = 280; // Fixed Y position for table start
        currentY = tableStartY;
        const _tableWidth = contentWidth;

        // Adjust column widths based on document type
        const isQuote = billingInfo.documentType === 'quote';
        const colWidths = isQuote
          ? [280, 140, 175] // DESCRIPTION, Prix unitaire, Montant HT (no DATE) - increased last column width
          : [200, 100, 100, 95]; // DESCRIPTION, DATE, Prix unitaire, Montant HT

        const colX = isQuote
          ? [margin, margin + colWidths[0], margin + colWidths[0] + colWidths[1]]
          : [
              margin,
              margin + colWidths[0],
              margin + colWidths[0] + colWidths[1],
              margin + colWidths[0] + colWidths[1] + colWidths[2],
            ];

        // Table header - just text (no visible box lines)
        doc
          .fillColor(blueColor)
          .fontSize(12)
          .font(fontBold)
          .text(strings.description, colX[0] + 5, tableStartY + 8);
        if (!isQuote) {
          doc.text(strings.date, colX[1] + 5, tableStartY + 8);
        }
        doc.text(strings.unitPrice, colX[isQuote ? 1 : 2] + 5, tableStartY + 8);
        doc.text(strings.amountHT, colX[isQuote ? 2 : 3] + 5, tableStartY + 8);

        currentY = tableStartY + 30;
        doc.fillColor('black');

        // Function to add footer (SIRET and ADELI) to current page
        const addFooter = () => {
          if (!billingInfo.psychologistInfo) return;

          const psy = billingInfo.psychologistInfo;
          const footerY = doc.page.height - 80;
          let footerTextY = footerY;

          if (psy.siret) {
            doc
              .fillColor('black')
              .font(fontBold)
              .fontSize(10)
              .text(`SIRET : ${psy.siret}`, margin, footerTextY, {
                align: 'center',
                width: contentWidth,
              });
            footerTextY += 12;
          }

          if (psy.adeli) {
            doc.font(fontRegular).fontSize(10).text(`N°ADELI: ${psy.adeli}`, margin, footerTextY, {
              align: 'center',
              width: contentWidth,
            });
          }
        };

        // Add footer to first page
        addFooter();

        // Track pages to add footer to all of them
        const pages: PDFKit.PDFPage[] = [doc.page];
        let sessionCount = 0;
        const maxSessionsPerPage = 7; // Maximum sessions per page
        const rowHeight = 25; // Height of each table row
        const headerHeight = 30; // Height of table header

        // Table rows
        sortedSessions.forEach((session, index) => {
          // Check if we need a new page:
          // 1. If more than 7 sessions and this is the 8th one (or more)
          // 2. If currentY would exceed page bounds (leave room for total/signature)
          const wouldExceedPage = currentY + rowHeight > 650; // Leave space at bottom
          const shouldCreateNewPage = sessionCount >= maxSessionsPerPage || wouldExceedPage;

          if (shouldCreateNewPage && index > 0) {
            // Create new page and add footer immediately
            doc.addPage();
            pages.push(doc.page);
            currentY = tableStartY; // Start at table position
            sessionCount = 0;

            // Re-add table header on new page
            doc
              .fillColor(blueColor)
              .fontSize(12)
              .font(fontBold)
              .text(strings.description, colX[0] + 5, currentY + 8);
            if (!isQuote) {
              doc.text(strings.date, colX[1] + 5, currentY + 8);
            }
            doc.text(strings.unitPrice, colX[isQuote ? 1 : 2] + 5, currentY + 8);
            doc.text(strings.amountHT, colX[isQuote ? 2 : 3] + 5, currentY + 8);
            currentY += headerHeight;
            doc.fillColor('black');

            // Add footer to this new page immediately
            addFooter();
          }

          // Handle quantity for quotes
          const quantity = isQuote ? (session.quantity ?? 1) : 1;
          const unitPrice = session.price;
          const totalPrice = unitPrice * quantity;
          let description = strings.consultation;
          if (isQuote) {
            // Add duration for quotes
            if (session.duration) {
              description += ` (${session.duration} min)`;
            }
            // Add quantity if > 1
            if (quantity > 1) {
              description += ` (x${quantity})`;
            }
          }

          doc
            .font(fontRegular)
            .fontSize(10)
            .fillColor('black')
            .text(description, colX[0] + 5, currentY + 5);

          if (!isQuote) {
            const date = new Date(session.date);
            const dateLocale = locale.startsWith('fr') ? 'fr-FR' : 'en-GB';
            const dateText = date.toLocaleDateString(dateLocale, {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
            });
            doc.text(dateText, colX[1] + 5, currentY + 5);
          }

          doc.text(`${unitPrice.toFixed(2)}`, colX[isQuote ? 1 : 2] + 5, currentY + 5);
          doc.text(`${totalPrice.toFixed(2)}`, colX[isQuote ? 2 : 3] + 5, currentY + 5);

          currentY += 25;
          sessionCount++;
        });

        // Total HT, TVA note, payment conditions, and signature should be on the LAST page
        // If we're on a new page that was just created and is mostly empty,
        // we should put these elements on the previous page instead
        // But actually, we want them on the current last page, so we'll keep them here
        // Just make sure we have enough space

        // If currentY is too low (we're on a new mostly-empty page),
        // we might want to go back to previous page, but that's complex
        // Instead, ensure we have minimum space
        if (currentY < 200) {
          currentY = 200; // Minimum position to ensure content fits
        }

        // Total HT - right aligned with blue label
        // Fixed position for total (after table)
        const totalY = currentY + 40;
        const totalAmountText = billingInfo.totalAmount.toFixed(2).replace('.', ',');

        // Calculate positions for right alignment
        doc.font(fontBold).fontSize(11);
        const labelText = strings.totalExclVat;
        const valueText = `${totalAmountText} €`;
        const labelWidth = doc.widthOfString(labelText);
        const valueWidth = doc.widthOfString(valueText);
        const totalWidth = labelWidth + valueWidth;
        const startX = margin + contentWidth - totalWidth;

        doc.fillColor(blueColor).text(labelText, startX, totalY);
        doc
          .fillColor('black')
          .font(fontBold)
          .text(valueText, startX + labelWidth, totalY);

        // Fixed positions for sections after total
        // VAT note at fixed position
        const tvaNoteY = totalY + 40; // Fixed position after total
        doc
          .font(fontRegular)
          .fontSize(9)
          .fillColor('black')
          .text(strings.vatNote, margin, tvaNoteY, {
            align: 'right',
            width: contentWidth,
          });

        // Quote-specific legal information
        let legalInfoY = tvaNoteY + 40;
        if (isQuote) {
          doc
            .fillColor(blueColor)
            .font(fontBold)
            .fontSize(12)
            .text(strings.legalInformation, margin, legalInfoY);
          legalInfoY += 25;

          doc.fillColor('black').font(fontRegular).fontSize(10);

          if (billingInfo.quoteValidityDays) {
            const validityText = strings.validityPeriod(billingInfo.quoteValidityDays);
            doc.text(validityText, margin, legalInfoY);
            legalInfoY += 20;
          }

          if (billingInfo.paymentConditions) {
            legalInfoY += 10; // Extra space before payment conditions
            doc
              .fillColor(blueColor)
              .font(fontBold)
              .fontSize(12)
              .text(strings.paymentConditions, margin, legalInfoY);
            legalInfoY += 25;

            doc.fillColor('black').font(fontRegular).fontSize(10);

            // Split payment conditions by newlines and display each line
            const paymentLines = billingInfo.paymentConditions.split('\n');
            paymentLines.forEach(line => {
              if (line.trim()) {
                doc.text(line.trim(), margin, legalInfoY);
                legalInfoY += 20;
              }
            });
          }
        }

        // Payment conditions at fixed position (if any paid sessions) - only for invoices
        const paymentConditions = !isQuote ? generatePaymentConditions(sortedSessions, locale) : [];
        const paymentStartY = isQuote ? legalInfoY : tvaNoteY + 40; // Fixed position after TVA note or legal info
        let paymentY = paymentStartY;

        if (paymentConditions.length > 0) {
          doc
            .fillColor(blueColor)
            .font(fontBold)
            .fontSize(12)
            .text(strings.payment, margin, paymentY);
          paymentY += 30;
          doc.fillColor('black').font(fontRegular);

          // Display each payment on its own line
          // Max width for payment text so it wraps and doesn't overlap with signature (250px on the right)
          const paymentTextWidth = contentWidth - 270;

          paymentConditions.forEach((paymentText, index) => {
            doc.text(paymentText, margin, paymentY, { width: paymentTextWidth });
            paymentY += 20; // Space between payment lines
            // Extra line break after 2nd payment when there are more than 2 (avoids overlap with signature)
            if (index === 1 && paymentConditions.length > 2) {
              paymentY += 15;
            }
          });
        }

        // Signature at bottom right (if available)
        // Fixed size: 250px width, 100px height (maintains aspect ratio, scales to fit)
        if (billingInfo.signaturePath && fs.existsSync(billingInfo.signaturePath)) {
          try {
            const signatureY = doc.page.height - 280; // Lower position (smaller value = lower down)
            const signatureX = margin + contentWidth - 250; // Right side, 250px width for signature
            const signatureWidth = 250; // Fixed width (increased from 150px)
            const signatureHeight = 100; // Fixed height (increased from 60px)

            // Use fit option to scale image to fit within the specified dimensions
            // This ensures the signature always has the same size regardless of source image size
            doc.image(billingInfo.signaturePath, signatureX, signatureY, {
              fit: [signatureWidth, signatureHeight], // Fit within these dimensions, maintaining aspect ratio
              align: 'right',
            });
          } catch (error) {
            console.error('Error adding signature to PDF:', error);
            // Continue without signature if there's an error
          }
        }

        // Footer has already been added to all pages during creation
        // No need to switch pages - footer is added when each page is created

        doc.end();
      } catch (error) {
        // Restore working directory on error
        try {
          process.chdir(originalCwd);
        } catch {
          // Ignore errors when restoring
        }
        reject(error);
      }
    } catch (error) {
      // Restore working directory on outer error
      try {
        process.chdir(originalCwd);
      } catch {
        // Ignore errors when restoring
      }
      reject(error);
    }
  });
}

// Helper function to generate filename from patient and date
export function generatePDFFileName(
  patient: { firstName: string; lastName: string },
  invoiceDate?: string
): string {
  const date = invoiceDate ? new Date(invoiceDate) : new Date();
  const dateStr = date.toISOString().split('T')[0]; // YYYY-MM-DD format

  // Sanitize patient name for filename (replace spaces and special characters)
  const patientName = `${patient.firstName}_${patient.lastName}`
    .replace(/\s+/g, '_') // Replace spaces with underscores
    .replace(/[^a-zA-Z0-9_-]/g, '') // Remove special characters except _ and -
    .toLowerCase();

  return `facture_${dateStr}_${patientName}.pdf`;
}

export async function savePDFDialog(
  defaultPath?: string,
  mainWindow?: BrowserWindow
): Promise<string | null> {
  // Use a better default filename if none provided
  const defaultFileName =
    defaultPath ||
    (() => {
      const dateStr = new Date().toISOString().split('T')[0];
      return path.join(app.getPath('documents'), `facture_${dateStr}.pdf`);
    })();

  console.log('[savePDFDialog] Opening save dialog with default path:', defaultFileName);

  // Get the main window to show the dialog (required for modal dialogs)
  // If not provided, try to get it from BrowserWindow
  const window = mainWindow || BrowserWindow.getAllWindows()[0];

  if (!window) {
    console.error('[savePDFDialog] No main window found, cannot show dialog');
    throw new Error('No main window available to show save dialog');
  }

  console.log('[savePDFDialog] Using window:', window.id);

  // Determine dialog title based on default filename
  const dialogTitle =
    defaultFileName && (defaultFileName.includes('quote') || defaultFileName.includes('devis'))
      ? 'Save quote'
      : 'Save invoice';

  const result = await dialog.showSaveDialog(window, {
    title: dialogTitle,
    defaultPath: defaultFileName,
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });

  console.log('[savePDFDialog] Dialog result:', result);

  if (result.canceled) {
    console.log('[savePDFDialog] User cancelled');
    return null;
  }

  console.log('[savePDFDialog] User selected path:', result.filePath);
  return result.filePath || null;
}
