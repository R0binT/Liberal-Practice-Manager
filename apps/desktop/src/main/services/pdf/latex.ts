import { exec } from 'child_process';
import fs from 'node:fs';
import path from 'path';
import { promisify } from 'util';

import { app } from 'electron';

import { PaymentMethod, PaymentStatus } from '../../../shared/types';
import type { BillingSession } from '../../../shared/types/index';
import type {
  BillingInfo,
  RecipientDisplayFields,
  RecipientTopInfoSegment,
} from '../../../shared/types/pdf';
import { DEFAULT_RECIPIENT_DISPLAY_FIELDS } from '../../../shared/types/pdf';

const execAsync = promisify(exec);

// BillingInfo is now imported from shared/types/pdf

const LATEX_STRINGS = {
  fr: {
    vatNote: 'TVA non applicable, article 293 B du Code Général des Impôts',
    totalExclVat: 'Total HT :',
    consultation: 'Consultation psychologique',
    unitPrice: 'Prix unitaire',
    amountHT: 'Montant HT',
    legalInformation: 'INFORMATIONS LÉGALES :',
    validityPeriod: (days: number) =>
      `Validité : Ce devis est valable ${days} jour(s) à compter de la date d'émission.`,
    paymentConditions: 'CONDITIONS DE PAIEMENT :',
    payment: 'PAIEMENT :',
    datesAnd: ' et ',
  },
  en: {
    vatNote: 'VAT not applicable, Article 293 B of the French General Tax Code',
    totalExclVat: 'Total excl. VAT:',
    consultation: 'Psychology consultation',
    unitPrice: 'Unit price',
    amountHT: 'Amount excl. VAT',
    legalInformation: 'LEGAL INFORMATION:',
    validityPeriod: (days: number) =>
      `Validity period: This quote is valid for ${days} day(s) from the date of issue.`,
    paymentConditions: 'PAYMENT CONDITIONS:',
    payment: 'PAYMENT:',
    datesAnd: ' and ',
  },
} as const;

function getLatexStrings(locale?: string) {
  return locale?.startsWith('fr') ? LATEX_STRINGS.fr : LATEX_STRINGS.en;
}

// Escape LaTeX special characters
function escapeLatex(text: string): string {
  if (!text) return '';
  return text
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/{/g, '\\{')
    .replace(/}/g, '\\}')
    .replace(/\$/g, '\\$')
    .replace(/_/g, '\\_')
    .replace(/\^/g, '\\textasciicircum{}')
    .replace(/#/g, '\\#')
    .replace(/&/g, '\\&')
    .replace(/%/g, '\\%')
    .replace(/~/g, '\\textasciitilde{}');
}

// Generate payment conditions text from sessions
function generatePaymentConditions(sessions: BillingSession[], locale?: string): string[] {
  const paidSessions = sessions.filter(
    s => s.paymentStatus === PaymentStatus.PAID && s.paidAt && s.paymentMethod
  );

  if (paidSessions.length === 0) {
    return [];
  }

  const paymentMethodLabels: Record<PaymentMethod, string> = {
    [PaymentMethod.CASH]: 'espèces',
    [PaymentMethod.CREDIT_CARD]: 'carte bancaire',
    [PaymentMethod.CHECK]: 'chèque',
    [PaymentMethod.BANK_TRANSFER]: 'virement',
    [PaymentMethod.OTHER]: 'autre moyen',
  };

  const paymentGroups = new Map<PaymentMethod, Date[]>();

  paidSessions.forEach(session => {
    if (session.paidAt && session.paymentMethod) {
      const paymentDate = new Date(session.paidAt);

      if (!paymentGroups.has(session.paymentMethod)) {
        paymentGroups.set(session.paymentMethod, []);
      }

      const dates = paymentGroups.get(session.paymentMethod)!;
      const dateKey = paymentDate.toISOString().split('T')[0];
      if (!dates.some(d => d.toISOString().split('T')[0] === dateKey)) {
        dates.push(paymentDate);
      }
    }
  });

  const paymentStrings: string[] = [];

  Array.from(paymentGroups.entries())
    .sort(([_methodA, datesA], [_methodB, datesB]) => {
      const earliestA = Math.min(...datesA.map(d => d.getTime()));
      const earliestB = Math.min(...datesB.map(d => d.getTime()));
      return earliestA - earliestB;
    })
    .forEach(([method, dates]) => {
      dates.sort((a, b) => a.getTime() - b.getTime());

      const methodText = paymentMethodLabels[method];

      const dateLocale = locale?.startsWith('fr') ? 'fr-FR' : 'en-GB';
      const formattedDates = dates.map(date => {
        return date.toLocaleDateString(dateLocale, {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        });
      });

      const datesAnd = getLatexStrings(locale).datesAnd;
      if (formattedDates.length === 1) {
        paymentStrings.push(`Paiement par ${methodText} le ${formattedDates[0]}`);
      } else {
        const datesText =
          formattedDates.slice(0, -1).join(', ') +
          datesAnd +
          formattedDates[formattedDates.length - 1];
        paymentStrings.push(`Paiement par ${methodText} le ${datesText}`);
      }
    });

  return paymentStrings;
}

// Generate LaTeX template
function generateLatexTemplate(billingInfo: BillingInfo, timestamp: number): string {
  const locale = billingInfo.locale ?? 'fr';
  const strings = getLatexStrings(locale);
  const dateLocale = locale.startsWith('fr') ? 'fr-FR' : 'en-GB';

  const nonCancelledSessions = billingInfo.sessions.filter(s => s.cancelled !== true);
  const sortedSessions = [...nonCancelledSessions].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  const invoiceDate = billingInfo.invoiceDate ? new Date(billingInfo.invoiceDate) : new Date();
  const formattedDate = invoiceDate.toLocaleDateString(dateLocale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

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

  // Payment conditions only for invoices (from paid sessions)
  const paymentConditions =
    billingInfo.documentType !== 'quote' ? generatePaymentConditions(sortedSessions, locale) : [];

  // Recipient top info (bold only; text is black like rest of facture)
  function segmentToLatex(seg: RecipientTopInfoSegment): string {
    const s = escapeLatex(seg.text);
    return seg.bold ? `\\textbf{${s}}` : s;
  }
  const recipientTopInfoLatex = billingInfo.recipientTopInfoSegments?.length
    ? billingInfo.recipientTopInfoSegments
        .map(line => line.map(seg => segmentToLatex(seg)).join(''))
        .join(' \\\\\n')
    : '';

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

  const recipientNameLatex = billingInfo.patient
    ? df.name !== false
      ? `\\textbf{${escapeLatex(billingInfo.patient.firstName)} ${escapeLatex(billingInfo.patient.lastName)}}\\\\`
      : ''
    : billingInfo.manualRecipient?.name
      ? `\\textbf{${escapeLatex(billingInfo.manualRecipient.name)}}\\\\`
      : '';
  const recipientAddressLatex =
    df.address !== false && (billingInfo.patient?.address || billingInfo.manualRecipient?.address)
      ? `${escapeLatex(billingInfo.patient?.address || billingInfo.manualRecipient?.address || '')}\\\\`
      : '';
  const recipientPostalCityLatex =
    df.postalCodeCity !== false &&
    ((billingInfo.patient?.postalCode && billingInfo.patient?.city) ||
      (billingInfo.manualRecipient?.postalCode && billingInfo.manualRecipient?.city))
      ? `${escapeLatex((billingInfo.patient?.postalCode || billingInfo.manualRecipient?.postalCode || '') + ' ' + (billingInfo.patient?.city || billingInfo.manualRecipient?.city || ''))}`
      : '';
  const recipientPhoneLatex =
    billingInfo.patient && df.phone && billingInfo.patient.phone
      ? `${escapeLatex(billingInfo.patient.phone)}\\\\`
      : '';
  const recipientEmailLatex =
    billingInfo.patient && df.email && billingInfo.patient.email
      ? `${escapeLatex(billingInfo.patient.email)}\\\\`
      : '';
  const recipientSsLatex =
    billingInfo.patient && df.socialSecurityNumber && billingInfo.patient.socialSecurityNumber
      ? `${escapeLatex(billingInfo.patient.socialSecurityNumber)}\\\\`
      : '';
  const recipientDobLatex =
    billingInfo.patient && df.dateOfBirth && billingInfo.patient.dateOfBirth
      ? (() => {
          const dob = new Date(billingInfo.patient!.dateOfBirth!);
          return `${escapeLatex(dob.toLocaleDateString(dateLocale, { day: 'numeric', month: 'long', year: 'numeric' }))}`;
        })()
      : '';

  const latex = `\\documentclass[a4paper,11pt]{article}
\\usepackage[utf8]{inputenc}
\\usepackage[T1]{fontenc}
\\usepackage[french]{babel}
\\usepackage[margin=2cm]{geometry}
\\usepackage{graphicx}
\\usepackage{xcolor}
\\usepackage{array}
\\usepackage{longtable}
\\usepackage{lastpage}
\\usepackage{fancyhdr}

% Colors
\\definecolor{bluecolor}{RGB}{0,163,196}

% Header and footer
\\pagestyle{fancy}
\\fancyhf{}
\\cfoot{\\small SIRET : ${billingInfo.psychologistInfo?.siret || ''} \\quad N°ADELI: ${billingInfo.psychologistInfo?.adeli || ''}}
\\renewcommand{\\headrulewidth}{0pt}
\\renewcommand{\\footrulewidth}{0pt}

% Title
\\title{\\textcolor{bluecolor}{\\textbf{\\Huge ${escapeLatex(titleText)}}}}
\\date{}
\\author{}

\\begin{document}

\\maketitle
\\vspace{-2cm}

% Two-column layout for emitter and recipient
\\begin{minipage}[t]{0.48\\textwidth}
\\textcolor{bluecolor}{\\textbf{\\large EMETTEUR}}\\\\
${billingInfo.psychologistInfo?.name ? `\\textbf{${escapeLatex(billingInfo.psychologistInfo.name)}}\\\\` : ''}
${billingInfo.psychologistInfo?.title ? `${escapeLatex(billingInfo.psychologistInfo.title)}\\\\` : ''}
${billingInfo.psychologistInfo?.address ? `${escapeLatex(billingInfo.psychologistInfo.address)}\\\\` : ''}
${billingInfo.psychologistInfo?.phone ? `${escapeLatex(billingInfo.psychologistInfo.phone)}\\\\` : ''}
${billingInfo.psychologistInfo?.email ? `${escapeLatex(billingInfo.psychologistInfo.email)}` : ''}
\\end{minipage}
\\hfill
\\begin{minipage}[t]{0.48\\textwidth}
\\textcolor{bluecolor}{\\textbf{\\large DESTINATAIRE}}\\\\
${recipientTopInfoLatex ? `${recipientTopInfoLatex}\\\\ \\\\` : ''}
${recipientNameLatex}
${recipientAddressLatex}
${recipientPostalCityLatex}
${recipientPhoneLatex}
${recipientEmailLatex}
${recipientSsLatex}
${recipientDobLatex}
\\end{minipage}

\\vspace{1cm}

% Date
\\textcolor{bluecolor}{\\textbf{Date :}} ${escapeLatex(formattedDate)}

\\vspace{1.5cm}

% Table
${
  billingInfo.documentType === 'quote'
    ? `\\begin{longtable}{|p{7.5cm}|p{2.8cm}|p{3.2cm}|}
\\hline
\\rowcolor{bluecolor!20}
\\textbf{DESCRIPTION} & \\textbf{${escapeLatex(strings.unitPrice)}} & \\textbf{${escapeLatex(strings.amountHT)}}
\\\\
\\hline
\\endfirsthead
\\hline
\\rowcolor{bluecolor!20}
\\textbf{DESCRIPTION} & \\textbf{${escapeLatex(strings.unitPrice)}}
 & \\textbf{${escapeLatex(strings.amountHT)}}
\\\\
\\hline
\\endhead
${sortedSessions
  .map(session => {
    const quantity = session.quantity ?? 1;
    const unitPrice = session.price;
    const totalPrice = unitPrice * quantity;
    const durationText = session.duration ? ` (${session.duration} min)` : '';
    let description = `${strings.consultation}${durationText}`;
    if (quantity > 1) {
      description += ` (x${quantity})`;
    }
    return `${escapeLatex(description)} & ${unitPrice.toFixed(2)} € & ${totalPrice.toFixed(2)} € \\\\`;
  })
  .join('\n\\hline\n')}
\\hline
\\end{longtable}`
    : `\\begin{longtable}{|p{8cm}|p{3cm}|p{3cm}|p{3cm}|}
\\hline
\\rowcolor{bluecolor!20}
\\textbf{DESCRIPTION} & \\textbf{DATE} & \\textbf{${escapeLatex(strings.unitPrice)}} & \\textbf{${escapeLatex(strings.amountHT)}}
\\\\
\\hline
\\endfirsthead
\\hline
\\rowcolor{bluecolor!20}
\\textbf{DESCRIPTION} & \\textbf{DATE} & \\textbf{${escapeLatex(strings.unitPrice)}}
 & \\textbf{${escapeLatex(strings.amountHT)}}
\\\\
\\hline
\\endhead
${sortedSessions
  .map(session => {
    const sessionDate = new Date(session.date);
    const dateText = sessionDate.toLocaleDateString(dateLocale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    return `${escapeLatex(strings.consultation)} & ${escapeLatex(dateText)} & ${session.price.toFixed(2)} € & ${session.price.toFixed(2)} € \\\\`;
  })
  .join('\n\\hline\n')}
\\hline
\\end{longtable}`
}

\\vspace{1cm}

% Total
\\begin{flushright}
\\begin{tabular}{rl}
\\textbf{${escapeLatex(strings.totalExclVat)}} & \\textbf{${billingInfo.totalAmount.toFixed(2)} €}
\\end{tabular}
\\end{flushright}

\\vspace{0.5cm}

% TVA note
\\begin{flushright}
\\small ${escapeLatex(strings.vatNote)}
\\end{flushright}

${
  billingInfo.documentType === 'quote'
    ? `
\\vspace{1cm}

% Quote-specific legal information
\\textcolor{bluecolor}{\\textbf{\\large ${escapeLatex(strings.legalInformation)}}}\\\\

${billingInfo.quoteValidityDays ? `\\textbf{${escapeLatex(strings.validityPeriod(billingInfo.quoteValidityDays))}}\\\\` : ''}
${billingInfo.paymentConditions ? `\\vspace{0.5cm}\n\\textcolor{bluecolor}{\\textbf{\\large ${escapeLatex(strings.paymentConditions)}}}\\\\\n${escapeLatex(billingInfo.paymentConditions)}` : ''}
`
    : ''
}

${billingInfo.documentType !== 'quote' && paymentConditions.length > 0 ? `\\vspace{1cm}\n\\textcolor{bluecolor}{\\textbf{\\large ${escapeLatex(strings.payment)}}}\\\\\n${paymentConditions.map(p => escapeLatex(p)).join('\\\\\n')}` : ''}

${billingInfo.signaturePath ? `\\vspace{2cm}\n\\begin{flushright}\n\\includegraphics[width=6cm,height=2.5cm]{signature_${timestamp}${path.extname(billingInfo.signaturePath)}}\n\\end{flushright}` : ''}

\\end{document}`;

  return latex;
}

// Get TinyTeX path from bundled resources
function getBundledTinyTeXPath(): string | null {
  try {
    const appPath = app.getAppPath();
    console.log('[LaTeX] App path:', appPath);

    // In packaged app, resources are in appPath/../resources
    // In development, they might be in different locations
    // Also try app.getAppPath() which might point to resources directly
    let resourcesPath = path.join(appPath, '..', 'resources');
    console.log('[LaTeX] Resources path (method 1):', resourcesPath);
    console.log('[LaTeX] Resources path exists:', fs.existsSync(resourcesPath));

    // Alternative: try process.resourcesPath (Electron packaged app)
    const proc = process as NodeJS.Process & { resourcesPath?: string };
    if (!fs.existsSync(resourcesPath) && proc.resourcesPath) {
      resourcesPath = proc.resourcesPath;
      console.log('[LaTeX] Using process.resourcesPath:', resourcesPath);
    }

    // Check for TinyTeX in resources
    const tinytexPath = path.join(resourcesPath, 'tinytex');
    console.log('[LaTeX] TinyTeX path:', tinytexPath);
    console.log('[LaTeX] TinyTeX exists:', fs.existsSync(tinytexPath));

    // Determine binary path based on platform
    // TinyTeX structure: resources/tinytex/TinyTeX/bin/{platform}/pdflatex
    const platform = process.platform;
    const tinytexBase = path.join(tinytexPath, 'TinyTeX');
    console.log('[LaTeX] TinyTeX base:', tinytexBase);
    console.log('[LaTeX] TinyTeX base exists:', fs.existsSync(tinytexBase));

    // Check if TinyTeX subdirectory exists (new structure)
    const basePath = fs.existsSync(tinytexBase) ? tinytexBase : tinytexPath;
    console.log('[LaTeX] Using base path:', basePath);

    let pdflatexPath: string;

    if (platform === 'win32') {
      // Try both 'windows' and 'win32' directory names
      pdflatexPath = path.join(basePath, 'bin', 'windows', 'pdflatex.exe');
      console.log('[LaTeX] Trying path:', pdflatexPath);
      if (!fs.existsSync(pdflatexPath)) {
        pdflatexPath = path.join(basePath, 'bin', 'win32', 'pdflatex.exe');
        console.log('[LaTeX] Trying alternative path:', pdflatexPath);
      }
    } else if (platform === 'darwin') {
      pdflatexPath = path.join(basePath, 'bin', 'universal-darwin', 'pdflatex');
    } else {
      // Linux
      pdflatexPath = path.join(basePath, 'bin', 'x86_64-linux', 'pdflatex');
    }

    if (fs.existsSync(pdflatexPath)) {
      console.log('[LaTeX] Found pdflatex at:', pdflatexPath);
      return pdflatexPath;
    }

    console.log('[LaTeX] pdflatex not found at primary path, trying alternatives...');

    // Try alternative paths
    const altPaths = [
      path.join(basePath, 'bin', platform === 'win32' ? 'pdflatex.exe' : 'pdflatex'),
      path.join(basePath, 'pdflatex'),
      path.join(tinytexPath, 'bin', platform === 'win32' ? 'pdflatex.exe' : 'pdflatex'),
      path.join(tinytexPath, 'pdflatex'),
    ];

    for (const altPath of altPaths) {
      console.log('[LaTeX] Trying alternative:', altPath);
      if (fs.existsSync(altPath)) {
        console.log('[LaTeX] Found pdflatex at alternative path:', altPath);
        return altPath;
      }
    }

    console.log('[LaTeX] TinyTeX not found in bundled resources');
    return null;
  } catch (error) {
    console.error('[LaTeX] Error getting bundled TinyTeX path:', error);
    return null;
  }
}

// Check if LaTeX is available (bundled or system)
async function checkLatexInstalled(): Promise<{
  available: boolean;
  path?: string;
  bundled: boolean;
}> {
  console.log('[LaTeX] Checking for LaTeX installation...');

  // First check for bundled TinyTeX
  const bundledPath = getBundledTinyTeXPath();
  if (bundledPath) {
    console.log('[LaTeX] Found bundled TinyTeX, verifying...');
    try {
      // Verify it works
      const result = await execAsync(`"${bundledPath}" --version`, { timeout: 5000 });
      console.log('[LaTeX] Bundled TinyTeX works!', result.stdout.substring(0, 100));
      return { available: true, path: bundledPath, bundled: true };
    } catch (error) {
      console.warn('[LaTeX] Bundled TinyTeX found but verification failed:', error);
      // Bundled exists but doesn't work, try system
    }
  } else {
    console.log('[LaTeX] No bundled TinyTeX found');
  }

  // Fallback to system LaTeX
  try {
    const { stdout } = await execAsync('pdflatex --version');
    if (stdout.includes('pdfTeX') || stdout.includes('pdfLaTeX')) {
      return { available: true, path: 'pdflatex', bundled: false };
    }
  } catch {
    try {
      const { stdout } = await execAsync('xelatex --version');
      if (stdout.includes('XeTeX') || stdout.includes('XeLaTeX')) {
        return { available: true, path: 'xelatex', bundled: false };
      }
    } catch {
      // No LaTeX found
    }
  }

  return { available: false, bundled: false };
}

// Generate PDF from LaTeX
export async function generateBillingPDFWithLatex(billingInfo: BillingInfo): Promise<string> {
  // Check if LaTeX is available (bundled or system)
  const latexCheck = await checkLatexInstalled();
  if (!latexCheck.available) {
    throw new Error(
      'LaTeX is not available. The application should include TinyTeX, but it appears to be missing. Please reinstall the application or install MiKTeX (Windows) / TeX Live (Linux/Mac).'
    );
  }

  const pdflatexCommand = latexCheck.path || 'pdflatex';
  const isBundled = latexCheck.bundled;

  const tempDir = app.getPath('temp');
  const timestamp = Date.now();
  // Use appropriate prefix based on document type
  const filePrefix = billingInfo.documentType === 'quote' ? 'devis' : 'invoice';
  const texFile = path.join(tempDir, `${filePrefix}_${timestamp}.tex`);
  const pdfFile = path.join(tempDir, `${filePrefix}_${timestamp}.pdf`);

  // Copy signature to temp directory if it exists
  let signatureTempPath = '';
  if (billingInfo.signaturePath && fs.existsSync(billingInfo.signaturePath)) {
    try {
      const signatureExt = path.extname(billingInfo.signaturePath);
      const signatureName = `signature_${timestamp}${signatureExt}`;
      signatureTempPath = path.join(tempDir, signatureName);
      fs.copyFileSync(billingInfo.signaturePath, signatureTempPath);
    } catch (error) {
      console.error('Error copying signature:', error);
    }
  }

  try {
    // Generate LaTeX template
    const latexContent = generateLatexTemplate(billingInfo, timestamp);
    fs.writeFileSync(texFile, latexContent, 'utf8');

    // Compile LaTeX to PDF (run twice for references)
    // Change to temp directory so LaTeX can find the signature image
    const originalCwd = process.cwd();
    process.chdir(tempDir);

    try {
      // Use bundled TinyTeX if available, otherwise use system pdflatex
      const compileCommand = isBundled
        ? `"${pdflatexCommand}" -interaction=nonstopmode "${path.basename(texFile)}"`
        : `${pdflatexCommand} -interaction=nonstopmode "${path.basename(texFile)}"`;

      try {
        await execAsync(compileCommand);
        // Run again for references
        await execAsync(compileCommand);
      } catch (error) {
        // Check if PDF was still generated despite warnings
        if (!fs.existsSync(pdfFile)) {
          process.chdir(originalCwd);
          throw new Error(
            `Error during LaTeX compilation: ${error instanceof Error ? error.message : String(error)}`
          );
        }
      }
    } finally {
      process.chdir(originalCwd);
    }

    // Clean up auxiliary files
    const baseName = path.basename(texFile, '.tex');
    const auxFiles = [
      path.join(tempDir, `${baseName}.aux`),
      path.join(tempDir, `${baseName}.log`),
      path.join(tempDir, `${baseName}.out`),
    ];
    auxFiles.forEach(file => {
      if (fs.existsSync(file)) {
        try {
          fs.unlinkSync(file);
        } catch {
          // Ignore cleanup errors
        }
      }
    });

    // Delete .tex file
    if (fs.existsSync(texFile)) {
      try {
        fs.unlinkSync(texFile);
      } catch {
        // Ignore cleanup errors
      }
    }

    // Delete signature temp file
    if (signatureTempPath && fs.existsSync(signatureTempPath)) {
      try {
        fs.unlinkSync(signatureTempPath);
      } catch {
        // Ignore cleanup errors
      }
    }

    if (!fs.existsSync(pdfFile)) {
      throw new Error('The PDF could not be generated');
    }

    return pdfFile;
  } catch (error) {
    // Clean up on error
    if (fs.existsSync(texFile)) {
      try {
        fs.unlinkSync(texFile);
      } catch {
        // Ignore
      }
    }
    throw error;
  }
}
