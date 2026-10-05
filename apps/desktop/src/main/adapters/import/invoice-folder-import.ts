import path from 'node:path';

import type { BillingSession } from '@practice-manager/shared';

export const INVOICE_FOLDER_META_KEY = 'invoiceImportFolder';

const INVOICE_FILE_PATTERN = /^facture_(\d{4}-\d{2}-\d{2})_(.+)\.pdf$/i;
const IDENTIFIER_PATTERN = /facture-(\d{4})-(\d+)/i;
const TOTAL_PATTERN = /Total\s+(?:HT\s*:|excl\.\s*VAT:)\s*([0-9][0-9\s.,]*)/i;
const SESSION_PATTERN =
  /(?:Consultation psychologique|Psychology consultation)\s+(\d{1,2}\s+[A-Za-z]+\s+\d{4})\s+([0-9][0-9\s.,]*)/gi;
const DOCUMENT_DATE_PATTERN = /Date\s*:\s*(\d{1,2}\s+[A-Za-z]+\s+\d{4})/i;
const RECIPIENT_PATTERN = /DESTINATAIRE\s+([^\n\r]+)/i;

const MONTHS: Readonly<Record<string, number>> = {
  janvier: 1,
  fevrier: 2,
  mars: 3,
  avril: 4,
  mai: 5,
  juin: 6,
  juillet: 7,
  aout: 8,
  septembre: 9,
  octobre: 10,
  novembre: 11,
  decembre: 12,
  january: 1,
  february: 2,
  march: 3,
  april: 4,
  may: 5,
  june: 6,
  july: 7,
  august: 8,
  september: 9,
  october: 10,
  november: 11,
  december: 12,
};

export type InvoiceFolderPatient = {
  readonly id: number;
  readonly firstName: string;
  readonly lastName: string;
};

export type InvoiceFolderExisting = {
  readonly savedPath?: string;
  readonly invoiceIdentifier?: string;
};

export type InvoiceFolderFile = {
  readonly absolutePath: string;
  readonly fileName: string;
  readonly text: string;
};

export type InvoiceFolderCreation = {
  readonly absolutePath: string;
  readonly patientId?: number;
  readonly patientName?: string;
  readonly invoiceIdentifier?: string;
  readonly createdAt: string;
  readonly totalAmount: number;
  readonly totalDuration: number;
  readonly periodStart?: string;
  readonly periodEnd?: string;
  readonly sessions: BillingSession[];
};

export type InvoiceFolderPlan = {
  readonly creations: readonly InvoiceFolderCreation[];
  readonly skippedExistingCount: number;
  readonly unreadableFileNames: readonly string[];
};

type PersonName = {
  readonly firstName: string;
  readonly lastName: string;
};

/** Case- and slash-insensitive path key used to see if a file is already stored. */
export const normalizeInvoicePath = (filePath: string): string =>
  path.resolve(filePath).replace(/\\/g, '/').toLowerCase();

/** `FACTURE-2026-7` and `facture-2026-007` become the same stored identifier. */
export const canonicalInvoiceIdentifier = (raw: string): string | undefined => {
  const match = IDENTIFIER_PATTERN.exec(raw);
  if (!match) {
    return undefined;
  }
  const serial = match[2].padStart(3, '0');
  return `facture-${match[1]}-${serial}`;
};

export const buildInvoiceFolderImportPlan = (input: {
  readonly files: readonly InvoiceFolderFile[];
  readonly existing: readonly InvoiceFolderExisting[];
  readonly patients: readonly InvoiceFolderPatient[];
}): InvoiceFolderPlan => {
  const knownPaths = new Set(
    input.existing
      .map(invoice => invoice.savedPath)
      .filter((savedPath): savedPath is string => Boolean(savedPath))
      .map(normalizeInvoicePath)
  );
  const knownIdentifiers = new Set(
    input.existing
      .map(invoice => invoice.invoiceIdentifier)
      .filter((identifier): identifier is string => Boolean(identifier))
      .map(identifier => canonicalInvoiceIdentifier(identifier) ?? identifier.toLowerCase())
  );
  const creations: InvoiceFolderCreation[] = [];
  const unreadableFileNames: string[] = [];
  let skippedExistingCount = 0;
  const files = [...input.files].sort((left, right) => left.fileName.localeCompare(right.fileName));
  for (const file of files) {
    const outcome = classifyFile(file, input.patients, knownPaths, knownIdentifiers);
    if (outcome.kind === 'skip') {
      skippedExistingCount += 1;
      continue;
    }
    if (outcome.kind === 'unreadable') {
      unreadableFileNames.push(file.fileName);
      continue;
    }
    if (outcome.kind === 'create') {
      creations.push(outcome.creation);
    }
  }
  return { creations, skippedExistingCount, unreadableFileNames };
};

type FileOutcome =
  | { readonly kind: 'ignore' }
  | { readonly kind: 'skip' }
  | { readonly kind: 'unreadable' }
  | { readonly kind: 'create'; readonly creation: InvoiceFolderCreation };

const classifyFile = (
  file: InvoiceFolderFile,
  patients: readonly InvoiceFolderPatient[],
  knownPaths: Set<string>,
  knownIdentifiers: Set<string>
): FileOutcome => {
  if (!isInvoicePdf(file)) {
    return { kind: 'ignore' };
  }
  const pathKey = normalizeInvoicePath(file.absolutePath);
  if (knownPaths.has(pathKey)) {
    return { kind: 'skip' };
  }
  const folded = foldAccents(file.text);
  const invoiceIdentifier = canonicalInvoiceIdentifier(folded);
  if (invoiceIdentifier && knownIdentifiers.has(invoiceIdentifier)) {
    knownPaths.add(pathKey);
    return { kind: 'skip' };
  }
  const totalAmount = readTotalAmount(folded);
  const invoiceDate = readInvoiceDate(folded, file.fileName);
  if (totalAmount === undefined || invoiceDate === undefined) {
    return { kind: 'unreadable' };
  }
  const creation = toCreation(file, patients, folded, totalAmount, invoiceDate, invoiceIdentifier);
  knownPaths.add(pathKey);
  if (invoiceIdentifier) {
    knownIdentifiers.add(invoiceIdentifier);
  }
  return { kind: 'create', creation };
};

const isInvoicePdf = (file: InvoiceFolderFile): boolean => {
  const fileName = file.fileName.toLowerCase();
  if (!fileName.endsWith('.pdf') || fileName.startsWith('devis_')) {
    return false;
  }
  if (fileName.startsWith('facture_')) {
    return true;
  }
  return IDENTIFIER_PATTERN.test(foldAccents(file.text));
};

const toCreation = (
  file: InvoiceFolderFile,
  patients: readonly InvoiceFolderPatient[],
  folded: string,
  totalAmount: number,
  invoiceDate: string,
  invoiceIdentifier: string | undefined
): InvoiceFolderCreation => {
  const person = resolvePerson(file.fileName, folded, patients);
  const sessions = buildSessions(folded, invoiceDate, totalAmount, person?.patientId ?? 0);
  const dates = sessions.map(session => session.date.slice(0, 10)).sort();
  return {
    absolutePath: file.absolutePath,
    ...(person?.patientId !== undefined ? { patientId: person.patientId } : {}),
    ...(person?.patientName ? { patientName: person.patientName } : {}),
    ...(invoiceIdentifier ? { invoiceIdentifier } : {}),
    createdAt: `${invoiceDate}T12:00:00.000Z`,
    totalAmount,
    totalDuration: sessions.reduce((sum, session) => sum + session.duration, 0),
    ...(dates[0] ? { periodStart: dates[0] } : {}),
    ...(dates[dates.length - 1] ? { periodEnd: dates[dates.length - 1] } : {}),
    sessions,
  };
};

const resolvePerson = (
  fileName: string,
  folded: string,
  patients: readonly InvoiceFolderPatient[]
): { patientId?: number; patientName?: string } | undefined => {
  const fromFile = readFileName(fileName)?.name;
  const fromPdf = readRecipient(folded);
  const matched = findUniquePatient(patients, fromFile) ?? findUniquePatient(patients, fromPdf);
  if (matched) {
    return {
      patientId: matched.id,
      patientName: `${matched.firstName} ${matched.lastName}`.trim(),
    };
  }
  const fallback = fromFile ?? fromPdf;
  if (!fallback) {
    return undefined;
  }
  return { patientName: `${fallback.firstName} ${fallback.lastName}`.trim() };
};

const findUniquePatient = (
  patients: readonly InvoiceFolderPatient[],
  name: PersonName | undefined
): InvoiceFolderPatient | undefined => {
  if (!name) {
    return undefined;
  }
  const key = nameKey(name.firstName, name.lastName);
  const matches = patients.filter(patient => nameKey(patient.firstName, patient.lastName) === key);
  return matches.length === 1 ? matches[0] : undefined;
};

const buildSessions = (
  folded: string,
  invoiceDate: string,
  totalAmount: number,
  patientId: number
): BillingSession[] => {
  const parsed = readConsultationSessions(folded, patientId);
  const parsedSum = parsed.reduce((sum, session) => sum + session.price, 0);
  if (parsed.length > 0 && Math.abs(parsedSum - totalAmount) < 0.02) {
    return parsed;
  }
  return [sessionOn(invoiceDate, totalAmount, patientId)];
};

const readConsultationSessions = (folded: string, patientId: number): BillingSession[] => {
  const sessions: BillingSession[] = [];
  const seen = new Set<string>();
  for (const match of folded.matchAll(SESSION_PATTERN)) {
    const date = parseLongDate(match[1]);
    const price = parseAmount(match[2]);
    if (!date || price === undefined) {
      continue;
    }
    const key = `${date}:${price.toFixed(2)}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    sessions.push(sessionOn(date, price, patientId));
  }
  return sessions;
};

const sessionOn = (date: string, price: number, patientId: number): BillingSession => ({
  patientId,
  date: `${date}T12:00:00.000Z`,
  duration: 0,
  price,
});

const readTotalAmount = (folded: string): number | undefined => {
  const match = TOTAL_PATTERN.exec(folded);
  return match ? parseAmount(match[1]) : undefined;
};

const readInvoiceDate = (folded: string, fileName: string): string | undefined => {
  const fromText = DOCUMENT_DATE_PATTERN.exec(folded);
  if (fromText) {
    const parsed = parseLongDate(fromText[1]);
    if (parsed) {
      return parsed;
    }
  }
  return readFileName(fileName)?.date;
};

const readFileName = (fileName: string): { date: string; name?: PersonName } | undefined => {
  const match = INVOICE_FILE_PATTERN.exec(fileName);
  if (!match || !isIsoDate(match[1])) {
    return undefined;
  }
  const parts = match[2]
    .split('_')
    .map(part => part.trim())
    .filter(part => part.length > 0);
  if (parts.length < 2) {
    return { date: match[1] };
  }
  return {
    date: match[1],
    name: { firstName: parts[0], lastName: parts.slice(1).join(' ') },
  };
};

const readRecipient = (folded: string): PersonName | undefined => {
  const match = RECIPIENT_PATTERN.exec(folded);
  if (!match) {
    return undefined;
  }
  const parts = match[1]
    .trim()
    .split(/\s+/)
    .filter(part => part.length > 0);
  if (parts.length < 2) {
    return undefined;
  }
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
};

const parseAmount = (raw: string): number | undefined => {
  const cleaned = raw.replace(/[\s\u00a0]/g, '');
  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');
  let normalized = cleaned;
  if (lastComma >= 0 && lastDot >= 0) {
    normalized =
      lastComma > lastDot
        ? cleaned.replace(/\./g, '').replace(',', '.')
        : cleaned.replace(/,/g, '');
  } else if (lastComma >= 0) {
    normalized = cleaned.replace(',', '.');
  }
  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0) {
    return undefined;
  }
  return Math.round(value * 100) / 100;
};

const parseLongDate = (raw: string): string | undefined => {
  const match = /^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/.exec(foldAccents(raw).trim());
  if (!match) {
    return undefined;
  }
  const month = MONTHS[match[2].toLowerCase()];
  if (!month) {
    return undefined;
  }
  const day = Number(match[1]);
  const year = Number(match[3]);
  const iso = `${year.toString().padStart(4, '0')}-${month.toString().padStart(2, '0')}-${day
    .toString()
    .padStart(2, '0')}`;
  return isIsoDate(iso) ? iso : undefined;
};

const isIsoDate = (value: string): boolean => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
};

const nameKey = (firstName: string, lastName: string): string =>
  foldAccents(`${firstName} ${lastName}`)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const foldAccents = (value: string): string =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
