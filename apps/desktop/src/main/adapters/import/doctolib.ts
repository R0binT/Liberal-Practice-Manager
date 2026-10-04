import type { Patient, BillingSession } from '../../../shared/types';
import { PaymentStatus, PaymentMethod } from '../../../shared/types';

interface CSVRow {
  [key: string]: string;
}

/**
 * Start of the reconciliation window in local time (12 months back).
 *
 * Note: this window does NOT filter which CSV rows get imported (all rows are
 * imported regardless of age). It only limits which existing sessions can be
 * retargeted when a Doctolib appointment moves. The deletion list uses the
 * date span of the imported file instead.
 */
export function getDoctolibAppointmentImportCutoffDate(reference: Date = new Date()): Date {
  const y = reference.getFullYear();
  const m = reference.getMonth();
  return new Date(y - 1, m, 1, 0, 0, 0, 0);
}

export function isAppointmentDateInDoctolibImportWindow(
  dateIso: string,
  reference: Date = new Date()
): boolean {
  const t = new Date(dateIso).getTime();
  if (Number.isNaN(t)) {
    return false;
  }
  return t >= getDoctolibAppointmentImportCutoffDate(reference).getTime();
}

/**
 * Parse CSV file content into rows
 */
function parseCSV(content: string): CSVRow[] {
  const lines = content.split('\n').filter(line => line.trim());
  if (lines.length === 0) return [];

  // Detect delimiter (comma or semicolon)
  const firstLine = lines[0];
  const delimiter = firstLine.includes(';') ? ';' : ',';

  // Parse header
  const headers = firstLine.split(delimiter).map(h => h.trim().replace(/^"|"$/g, ''));

  // Parse rows
  const rows: CSVRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(delimiter).map(v => v.trim().replace(/^"|"$/g, ''));
    if (values.length === headers.length && values.some(v => v)) {
      const row: CSVRow = {};
      headers.forEach((header, index) => {
        row[header] = values[index] || '';
      });
      rows.push(row);
    }
  }

  return rows;
}

/**
 * Normalize column names (case-insensitive, remove accents, handle variations)
 */
function normalizeColumnName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Remove accents
    .trim();
}

/**
 * Find column index by normalized name
 */
function findColumn(columns: string[], searchTerms: string[]): string | null {
  const normalizedColumns = columns.map(normalizeColumnName);
  for (const term of searchTerms) {
    const normalizedTerm = normalizeColumnName(term);
    // Try exact match first
    let index = normalizedColumns.findIndex(col => col === normalizedTerm);
    if (index >= 0) {
      return columns[index];
    }
    // Then try contains match
    index = normalizedColumns.findIndex(
      col => col.includes(normalizedTerm) || normalizedTerm.includes(col)
    );
    if (index >= 0) {
      return columns[index];
    }
  }
  return null;
}

/**
 * Exact column match only. A contains search would treat "Id" as "Doctolib Patient ID".
 */
function findExactColumn(columns: string[], columnName: string): string | null {
  const target = normalizeColumnName(columnName);
  const index = columns.findIndex(column => normalizeColumnName(column) === target);
  return index >= 0 ? columns[index] : null;
}

/**
 * Parse date string (handles various formats including Doctolib YYYY-MM-DD)
 */
function parseDate(dateStr: string): string | undefined {
  if (!dateStr || !dateStr.trim()) return undefined;

  // Try YYYY-MM-DD format (Doctolib format)
  const isoMatch = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const [, year, month, day] = isoMatch;
    const parsed = new Date(parseInt(year, 10), parseInt(month, 10) - 1, parseInt(day, 10));
    if (!isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }

  // Try to parse various date formats
  const date = new Date(dateStr);
  if (!isNaN(date.getTime())) {
    return date.toISOString();
  }

  // Try DD/MM/YYYY or DD-MM-YYYY
  const parts = dateStr.split(/[/-]/);
  if (parts.length === 3) {
    // Check if it's YYYY-MM-DD or DD/MM/YYYY
    if (parts[0].length === 4) {
      // YYYY-MM-DD format
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const parsed = new Date(year, month, day);
      if (!isNaN(parsed.getTime())) {
        return parsed.toISOString();
      }
    } else {
      // DD/MM/YYYY format
      const day = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const year = parseInt(parts[2], 10);
      const parsed = new Date(year, month, day);
      if (!isNaN(parsed.getTime())) {
        return parsed.toISOString();
      }
    }
  }

  return undefined;
}

/**
 * Parse datetime string (handles Doctolib format: DD/MM/YYYY and time like "12h30")
 */
function parseDateTime(dateStr: string, timeStr?: string): string | undefined {
  if (!dateStr || !dateStr.trim()) return undefined;

  // Handle Doctolib date format: DD/MM/YYYY
  const dateMatch = dateStr.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (!dateMatch) return undefined;

  const [, day, month, year] = dateMatch;
  let hour = 0;
  let minute = 0;

  // Handle Doctolib time format: "12h30" or "17h30"
  if (timeStr && timeStr.trim()) {
    const timeMatch = timeStr.match(/(\d{1,2})h(\d{2})?/);
    if (timeMatch) {
      hour = parseInt(timeMatch[1], 10);
      minute = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
    }
  }

  const parsed = new Date(
    parseInt(year, 10),
    parseInt(month, 10) - 1,
    parseInt(day, 10),
    hour,
    minute
  );

  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString();
  }

  return undefined;
}

/**
 * Import patients from CSV (Doctolib format)
 */
export function importPatientsFromCSV(csvContent: string): Patient[] {
  const rows = parseCSV(csvContent);
  if (rows.length === 0) return [];

  const columns = Object.keys(rows[0]);
  const patients: Patient[] = [];

  for (const row of rows) {
    // Find columns (case-insensitive, handle French/English, including Doctolib format)
    const idCol = findColumn(columns, [
      'id',
      'doctolib id',
      'doctolib_id',
      'patient id',
      'patient_id',
    ]);
    const firstNameCol = findColumn(columns, [
      'first_name',
      'prenom',
      'firstname',
      'first name',
      'prénom',
      'prénom du patient',
    ]);
    const lastNameCol = findColumn(columns, [
      'last_name',
      'nom',
      'lastname',
      'last name',
      'name',
      'nom du patient',
    ]);
    const emailCol = findColumn(columns, ['email', 'e-mail', 'courriel', 'email du patient']);
    const phoneCol = findColumn(columns, [
      'phone_number',
      'telephone',
      'phone',
      'téléphone',
      'tel',
      'téléphone portable',
    ]);
    const birthDateCol = findColumn(columns, [
      'birthdate',
      'date de naissance',
      'birthdate',
      'birth date',
      'naissance',
    ]);
    const addressCol = findColumn(columns, ['address', 'adresse', 'adresse']);
    const cityCol = findColumn(columns, ['city', 'ville']);
    const postalCodeCol = findColumn(columns, [
      'zipcode',
      'code postal',
      'postal code',
      'cp',
      'zip',
    ]);
    const ssnCol = findColumn(columns, [
      'numero securite sociale',
      'social security',
      'ssn',
      'n° sécurité sociale',
    ]);

    const doctolibId = idCol ? (row[idCol] || '').trim() : undefined;
    const firstName = firstNameCol ? (row[firstNameCol] || '').trim() : '';
    const lastName = lastNameCol ? (row[lastNameCol] || '').trim() : '';

    // Skip if no name
    if (!firstName && !lastName) continue;

    const patient: Patient = {
      firstName: firstName || 'Inconnu',
      lastName: lastName || 'Inconnu',
      email: emailCol ? (row[emailCol] || '').trim() || undefined : undefined,
      phone: phoneCol ? (row[phoneCol] || '').trim() || undefined : undefined,
      dateOfBirth: birthDateCol ? parseDate(row[birthDateCol]) : undefined,
      address: addressCol ? (row[addressCol] || '').trim() || undefined : undefined,
      city: cityCol ? (row[cityCol] || '').trim() || undefined : undefined,
      postalCode: postalCodeCol ? (row[postalCodeCol] || '').trim() || undefined : undefined,
      socialSecurityNumber: ssnCol ? (row[ssnCol] || '').trim() || undefined : undefined,
      doctolibId: doctolibId || undefined,
    };

    patients.push(patient);
  }

  return patients;
}

/**
 * Import appointments from CSV (Doctolib format)
 * Note: Requires patients to be imported first to match by name or Doctolib ID
 */
export interface ImportAppointmentsFromCSVResult {
  appointments: Omit<BillingSession, 'id' | 'createdAt'>[];
  skippedNoPatient: number;
  skippedInvalidRow: number;
  /** Every appointment id in the file, including rows whose patient is not in the app. */
  importedDoctolibAppointmentIds: ReadonlySet<string>;
  /** Parsed start dates for those rows. Defines the period this file covers. */
  importedAppointmentDates: readonly string[];
}

export function importAppointmentsFromCSV(
  csvContent: string,
  existingPatients: Patient[]
): ImportAppointmentsFromCSVResult {
  const rows = parseCSV(csvContent);
  if (rows.length === 0) {
    console.log('No rows found in CSV');
    return {
      appointments: [],
      skippedNoPatient: 0,
      skippedInvalidRow: 0,
      importedDoctolibAppointmentIds: new Set<string>(),
      importedAppointmentDates: [],
    };
  }

  const columns = Object.keys(rows[0]);
  console.log('CSV columns:', columns);
  console.log('Number of existing patients:', existingPatients.length);

  const appointments: Omit<BillingSession, 'id' | 'createdAt'>[] = [];

  // Create maps for quick lookup: by Doctolib ID (most reliable) and by name (fallback)
  const patientMapByDoctolibId = new Map<string, Patient>();
  const patientMapByName = new Map<string, Patient>();

  existingPatients.forEach(patient => {
    // Map by Doctolib ID (most reliable)
    if (patient.doctolibId) {
      patientMapByDoctolibId.set(patient.doctolibId, patient);
    }

    // Map by name (fallback for patients without Doctolib ID)
    const firstName = (patient.firstName || '').trim();
    const lastName = (patient.lastName || '').trim();

    // Normalize: lowercase, remove accents, trim
    const normalize = (str: string) =>
      str
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();

    const normalizedFirst = normalize(firstName);
    const normalizedLast = normalize(lastName);

    // Key 1: "first last"
    const key1 = `${normalizedFirst} ${normalizedLast}`;
    if (!patientMapByName.has(key1)) {
      patientMapByName.set(key1, patient);
    }

    // Key 2: "last first" (in case order is different)
    const key2 = `${normalizedLast} ${normalizedFirst}`;
    if (!patientMapByName.has(key2)) {
      patientMapByName.set(key2, patient);
    }
  });

  console.log('Patient map by Doctolib ID size:', patientMapByDoctolibId.size);
  console.log('Patient map by name size:', patientMapByName.size);

  let skippedNoPatient = 0;
  let skippedInvalidRow = 0;
  let matchedCount = 0;
  const importedDoctolibAppointmentIds = new Set<string>();
  const importedAppointmentDates: string[] = [];

  for (const row of rows) {
    // Find columns (including Doctolib format)
    const appointmentIdCol = findExactColumn(columns, 'id');
    const dateCol = findColumn(columns, [
      'date de début',
      'date',
      'date rendez-vous',
      'appointment date',
    ]);
    const timeCol = findColumn(columns, ['début', 'heure', 'time', 'horaire']);
    const patientIdCol = findColumn(columns, [
      'doctolib patient id',
      'doctolib_patient_id',
      'patient id',
      'patient_id',
      'id patient',
      'id_patient',
    ]);
    const firstNameCol = findColumn(columns, [
      'prénom du patient',
      'prenom',
      'firstname',
      'first name',
      'prénom',
      'first_name',
    ]);
    const lastNameCol = findColumn(columns, [
      'nom du patient',
      'nom',
      'lastname',
      'last name',
      'last_name',
    ]);
    const durationCol = findColumn(columns, [
      'durée du rdv',
      'duree',
      'duration',
      'durée',
      'durée du rdv',
    ]);
    const priceCol = findColumn(columns, [
      'honoraires total réglé',
      'honoraires espèces',
      'prix',
      'price',
      'montant',
      'amount',
      'tarif',
    ]);
    const statusCol = findColumn(columns, ['statut', 'status', 'état', 'etat']);

    const dateStr = dateCol ? row[dateCol] : '';
    const timeStr = timeCol ? row[timeCol] : '';
    const rawAppointmentId = appointmentIdCol ? (row[appointmentIdCol] || '').trim() : '';
    const doctolibAppointmentId = rawAppointmentId.length > 0 ? rawAppointmentId : undefined;
    const scopedDate = parseDateTime(dateStr, timeStr);
    if (doctolibAppointmentId && scopedDate) {
      importedDoctolibAppointmentIds.add(doctolibAppointmentId);
      importedAppointmentDates.push(scopedDate);
    }

    // Build patient name from columns
    const firstName = firstNameCol ? (row[firstNameCol] || '').trim() : '';
    const lastName = lastNameCol ? (row[lastNameCol] || '').trim() : '';

    if (!dateStr || !firstName || !lastName) {
      skippedInvalidRow++;
      continue;
    }

    // Normalize patient name for matching
    const normalize = (str: string) =>
      str
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();

    // Priority 1: Try to find patient by Doctolib ID (most reliable)
    let patient: Patient | undefined;
    const doctolibPatientId = patientIdCol ? (row[patientIdCol] || '').trim() : '';

    if (doctolibPatientId) {
      patient = patientMapByDoctolibId.get(doctolibPatientId);
    }

    // Priority 2: Fallback to name matching if no Doctolib ID match
    if (!patient) {
      const normalizedFirst = normalize(firstName);
      const normalizedLast = normalize(lastName);
      const patientKey1 = `${normalizedFirst} ${normalizedLast}`;
      const patientKey2 = `${normalizedLast} ${normalizedFirst}`;

      // Find patient by name (try both orders)
      patient = patientMapByName.get(patientKey1) || patientMapByName.get(patientKey2);
    }

    if (!patient || !patient.id) {
      skippedNoPatient++;
      const idInfo = doctolibPatientId ? ` (Doctolib ID: ${doctolibPatientId})` : '';
      console.log(`Patient not found: ${firstName} ${lastName}${idInfo}`);
      continue;
    }

    // Ensure patient.id is a number
    const patientId = patient.id;
    if (typeof patientId !== 'number') {
      skippedInvalidRow++;
      console.log(`Patient ID is not a number for: ${firstName} ${lastName}`);
      continue;
    }

    matchedCount++;

    const dateTime = scopedDate;
    if (!dateTime) {
      skippedInvalidRow++;
      console.log(`Could not parse date/time for appointment: ${dateStr} ${timeStr}`);
      continue;
    }

    // Parse duration (default 45 minutes if not specified)
    let duration = 45;
    if (durationCol && row[durationCol]) {
      const durationStr = row[durationCol].replace(/[^\d]/g, '');
      if (durationStr) {
        duration = parseInt(durationStr, 10) || 45;
      }
    }

    // Parse price (default 60 euros if not specified, matching the default in CreateAppointmentModal)
    // Try multiple price columns (Doctolib has separate columns for different payment methods)
    let price = 60; // Default price: 60 euros
    const priceCols = [
      priceCol,
      findColumn(columns, ['honoraires total réglé', 'honoraires total', 'total réglé']),
      findColumn(columns, ['honoraires espèces', 'espèces']),
      findColumn(columns, ['honoraires cb', 'carte bancaire']),
      findColumn(columns, ['honoraires chèques', 'chèques']),
    ].filter(Boolean) as string[];

    for (const col of priceCols) {
      if (col && row[col] && row[col].trim()) {
        const priceStr = row[col].replace(/[^\d,.]/g, '').replace(',', '.');
        if (priceStr) {
          const parsedPrice = parseFloat(priceStr);
          if (parsedPrice > 0) {
            price = parsedPrice;
            break; // Use first non-zero price found
          }
        }
      }
    }

    // "Absent excusé" and "Absent non excusé" mean the patient did not attend.
    // A cancelled appointment is a different Doctolib status and is usually absent from the file.
    const status = statusCol ? (row[statusCol] || '').trim().toLowerCase() : '';
    const isNoShow =
      status.includes('absent excusé') ||
      status.includes('absent non excusé') ||
      status.includes('absent excuse') ||
      status.includes('absent non excuse');
    const isCancelled =
      !isNoShow &&
      ['annulé', 'annule', 'cancelled', 'canceled'].some(cancelledStatus =>
        status.includes(cancelledStatus)
      );
    const isUnpaid = isNoShow || isCancelled;

    const appointment: Omit<BillingSession, 'id' | 'createdAt'> = {
      patientId: patientId, // Use the validated patientId
      date: dateTime,
      duration,
      price,
      cancelled: isCancelled,
      noShow: isNoShow,
      paymentStatus: isUnpaid ? PaymentStatus.UNPAID : PaymentStatus.PAID,
      paymentMethod: isUnpaid ? undefined : PaymentMethod.CASH,
      paidAt: isUnpaid ? undefined : dateTime,
      ...(doctolibAppointmentId ? { doctolibAppointmentId } : {}),
    };

    appointments.push(appointment);
  }

  console.log(
    `Import summary: ${matchedCount} matched, ${skippedNoPatient} skipped (no patient), ${skippedInvalidRow} skipped (invalid row), ${appointments.length} ready to import`
  );
  return {
    appointments,
    skippedNoPatient,
    skippedInvalidRow,
    importedDoctolibAppointmentIds,
    importedAppointmentDates,
  };
}

/**
 * Import both patients and appointments from CSV files
 */
export function importFromDoctolib(
  patientsCSV: string,
  appointmentsCSV: string
): {
  patients: Patient[];
  appointments: Omit<BillingSession, 'id' | 'createdAt'>[];
} {
  const patients = importPatientsFromCSV(patientsCSV);
  const { appointments } = importAppointmentsFromCSV(appointmentsCSV, patients);
  return { patients, appointments };
}

/**
 * Type of CSV file detected
 */
export type DoctolibCSVType = 'patients' | 'appointments' | 'unknown';

/**
 * Result of CSV type detection with confidence level
 */
export interface CSVTypeDetectionResult {
  type: DoctolibCSVType;
  confidence: 'high' | 'medium' | 'low';
  reasons: string[];
  detectedColumns: string[];
}

/**
 * Columns that are specific to patient CSV files
 */
const PATIENT_SPECIFIC_COLUMNS = [
  'date de naissance',
  'birthdate',
  'birth date',
  'naissance',
  'numero securite sociale',
  'social security',
  'n° sécurité sociale',
  'ssn',
  'adresse',
  'address',
  'ville',
  'city',
  'code postal',
  'zipcode',
  'postal code',
  'cp',
];

/**
 * Columns that are specific to appointment CSV files
 */
const APPOINTMENT_SPECIFIC_COLUMNS = [
  'date de début',
  'début',
  'heure',
  'durée du rdv',
  'duree',
  'duration',
  'durée',
  'honoraires total réglé',
  'honoraires espèces',
  'honoraires cb',
  'honoraires chèques',
  'statut',
  'status',
  'état',
  'etat',
  'doctolib patient id',
  'id patient',
  'prénom du patient',
  'nom du patient',
];

/**
 * Columns that are common to both CSV types (not helpful for detection)
 */
const _COMMON_COLUMNS = [
  'id',
  'email',
  'e-mail',
  'telephone',
  'phone',
  'téléphone',
  'prenom',
  'prénom',
  'firstname',
  'first name',
  'first_name',
  'nom',
  'lastname',
  'last name',
  'last_name',
  'name',
];

/**
 * Detects whether a CSV file contains patient data or appointment data
 * based on the column headers present in the file.
 *
 * This helps prevent import errors where users accidentally swap the files.
 */
export function detectCSVType(csvContent: string): CSVTypeDetectionResult {
  const lines = csvContent.split('\n').filter(line => line.trim());
  if (lines.length === 0) {
    return {
      type: 'unknown',
      confidence: 'low',
      reasons: ['Le fichier CSV est vide'],
      detectedColumns: [],
    };
  }

  const firstLine = lines[0];
  const delimiter = firstLine.includes(';') ? ';' : ',';
  const headers = firstLine.split(delimiter).map(h => h.trim().replace(/^"|"$/g, '').toLowerCase());

  const normalizedHeaders = headers.map(h =>
    h
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
  );

  const matchedPatientColumns: string[] = [];
  const matchedAppointmentColumns: string[] = [];

  for (const header of normalizedHeaders) {
    for (const patientCol of PATIENT_SPECIFIC_COLUMNS) {
      const normalizedPatientCol = patientCol
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      if (header.includes(normalizedPatientCol) || normalizedPatientCol.includes(header)) {
        if (!matchedPatientColumns.includes(header)) {
          matchedPatientColumns.push(header);
        }
      }
    }

    for (const appointmentCol of APPOINTMENT_SPECIFIC_COLUMNS) {
      const normalizedAppointmentCol = appointmentCol
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      if (header.includes(normalizedAppointmentCol) || normalizedAppointmentCol.includes(header)) {
        if (!matchedAppointmentColumns.includes(header)) {
          matchedAppointmentColumns.push(header);
        }
      }
    }
  }

  const patientScore = matchedPatientColumns.length;
  const appointmentScore = matchedAppointmentColumns.length;
  const reasons: string[] = [];

  if (patientScore === 0 && appointmentScore === 0) {
    return {
      type: 'unknown',
      confidence: 'low',
      reasons: [
        'Aucune colonne caractéristique détectée',
        `Colonnes présentes: ${headers.slice(0, 5).join(', ')}${headers.length > 5 ? '...' : ''}`,
      ],
      detectedColumns: headers,
    };
  }

  if (patientScore > appointmentScore) {
    const scoreDiff = patientScore - appointmentScore;
    const confidence: 'high' | 'medium' | 'low' =
      scoreDiff >= 3 ? 'high' : scoreDiff >= 1 ? 'medium' : 'low';

    reasons.push(`${patientScore} colonne(s) spécifique(s) aux patients détectée(s)`);
    if (matchedPatientColumns.length > 0) {
      reasons.push(`Colonnes patients: ${matchedPatientColumns.join(', ')}`);
    }
    if (appointmentScore > 0) {
      reasons.push(`Attention: ${appointmentScore} colonne(s) de rendez-vous aussi présente(s)`);
    }

    return {
      type: 'patients',
      confidence,
      reasons,
      detectedColumns: headers,
    };
  }

  if (appointmentScore > patientScore) {
    const scoreDiff = appointmentScore - patientScore;
    const confidence: 'high' | 'medium' | 'low' =
      scoreDiff >= 3 ? 'high' : scoreDiff >= 1 ? 'medium' : 'low';

    reasons.push(`${appointmentScore} colonne(s) spécifique(s) aux rendez-vous détectée(s)`);
    if (matchedAppointmentColumns.length > 0) {
      reasons.push(`Colonnes RDV: ${matchedAppointmentColumns.join(', ')}`);
    }
    if (patientScore > 0) {
      reasons.push(`Attention: ${patientScore} colonne(s) de patients aussi présente(s)`);
    }

    return {
      type: 'appointments',
      confidence,
      reasons,
      detectedColumns: headers,
    };
  }

  return {
    type: 'unknown',
    confidence: 'low',
    reasons: [
      `Scores égaux: ${patientScore} colonnes patients, ${appointmentScore} colonnes RDV`,
      'Impossible de déterminer le type de fichier avec certitude',
    ],
    detectedColumns: headers,
  };
}

/**
 * Validates that a CSV file matches the expected type.
 * Returns validation result with warnings or errors.
 */
export interface CSVValidationResult {
  isValid: boolean;
  expectedType: DoctolibCSVType;
  detectedType: DoctolibCSVType;
  confidence: 'high' | 'medium' | 'low';
  message: string;
  warnings: string[];
}

export function validateCSVType(
  csvContent: string,
  expectedType: 'patients' | 'appointments'
): CSVValidationResult {
  const detection = detectCSVType(csvContent);
  const warnings: string[] = [];

  if (detection.type === 'unknown') {
    return {
      isValid: false,
      expectedType,
      detectedType: detection.type,
      confidence: detection.confidence,
      message: `Impossible de déterminer le type de fichier CSV. ${detection.reasons.join('. ')}`,
      warnings: detection.reasons,
    };
  }

  if (detection.type !== expectedType) {
    const typeLabels = {
      patients: 'patients',
      appointments: 'rendez-vous',
    };
    return {
      isValid: false,
      expectedType,
      detectedType: detection.type,
      confidence: detection.confidence,
      message: `ERREUR: Vous essayez d'importer un fichier de ${typeLabels[detection.type]} comme fichier de ${typeLabels[expectedType]}. Veuillez vérifier que vous avez sélectionné le bon fichier.`,
      warnings: detection.reasons,
    };
  }

  if (detection.confidence === 'low') {
    warnings.push(
      'Confiance faible dans la détection du type de fichier. Veuillez vérifier les données.'
    );
  }

  return {
    isValid: true,
    expectedType,
    detectedType: detection.type,
    confidence: detection.confidence,
    message: `Fichier de ${expectedType === 'patients' ? 'patients' : 'rendez-vous'} détecté correctement.`,
    warnings,
  };
}
