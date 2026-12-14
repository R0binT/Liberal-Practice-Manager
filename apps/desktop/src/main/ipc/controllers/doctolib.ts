/**
 * IPC handlers for Doctolib import operations
 */

import fs from 'node:fs';

import { dialog } from 'electron';

import {
  CommercialFeatureKey,
  PaymentStatus,
  paymentFieldsForReimport,
} from '../../../shared/types';
import type {
  ImportResult,
  Patient,
  BillingSession,
  PatientImportMatch,
} from '../../../shared/types';
import { auditService } from '../../adapters/audit/audit';
import {
  importPatientsFromCSV,
  importAppointmentsFromCSV,
  getDoctolibImportPeriod,
  isDoctolibAppointmentRemovedInImport,
  matchImportedAppointment,
  pairUnmatchedMovedAppointments,
  rememberImportedAppointment,
  validateCSVType,
  type CSVValidationResult,
  type ExistingAppointmentIdentity,
  type ImportedAppointmentIdentity,
} from '../../adapters/import';
import { ensureEntitled, ensureUnlocked } from '../../adapters/security';
import { IPC_CHANNELS } from '../../config/constants';
import { persistence } from '../../persistence';
import { getErrorMessage } from '../../utils/errors';
import { logger } from '../../utils/logger';
import { DOCTOLIB_CLEANUP_DELETE_SQL, planDoctolibCleanup } from '../doctolib-cleanup-plan';
import { handleFromTrustedRenderer } from '../guards/trustedRenderer';

export interface DoctolibCleanupOptions {
  deletePatients?: boolean;
  deleteAppointments?: boolean;
  deleteInvoices?: boolean;
  deleteQuotes?: boolean;
}

export interface DoctolibCleanupResult {
  success: boolean;
  deletedPatients: number;
  deletedAppointments: number;
  deletedInvoices: number;
  deletedQuotes: number;
  deletedCalendarMappings: number;
  deletedReminderLogs: number;
  error?: string;
}

export function registerDoctolibHandlers(): void {
  handleFromTrustedRenderer(IPC_CHANNELS.DOCTOLIB_IMPORT_PATIENTS, async () => {
    try {
      ensureUnlocked();
      ensureEntitled(CommercialFeatureKey.ADVANCED_SYNC);
      logger.info('Starting Doctolib patients import');

      const result = await dialog.showOpenDialog({
        title: 'Import patients from Doctolib',
        filters: [
          { name: 'CSV', extensions: ['csv'] },
          { name: 'All files', extensions: ['*'] },
        ],
        properties: ['openFile'],
      });

      if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
        logger.info('Doctolib patients import cancelled by user');
        return { success: false, cancelled: true } as ImportResult;
      }

      const filePath = result.filePaths[0];

      // Read the CSV file content
      let csvContent: string;
      try {
        csvContent = fs.readFileSync(filePath, 'utf-8');
      } catch (error) {
        logger.error('Failed to read CSV file', error);
        return {
          success: false,
          error: `Error reading file: ${getErrorMessage(error)}`,
        } as ImportResult;
      }

      if (!csvContent || csvContent.trim().length === 0) {
        logger.warn('CSV file is empty');
        return {
          success: false,
          error: 'Le fichier CSV est vide.',
        } as ImportResult;
      }

      // Validate CSV type before parsing
      const validation = validateCSVType(csvContent, 'patients');
      if (!validation.isValid) {
        logger.warn('CSV validation failed for patients import', {
          detectedType: validation.detectedType,
          message: validation.message,
        });
        return {
          success: false,
          error: validation.message,
          csvValidation: validation,
        } as ImportResult & { csvValidation: CSVValidationResult };
      }

      if (validation.warnings.length > 0) {
        logger.info('CSV validation warnings for patients import', {
          warnings: validation.warnings,
        });
      }

      // Parse patients from CSV
      let patients: Patient[];
      try {
        patients = importPatientsFromCSV(csvContent);
      } catch (error) {
        logger.error('Failed to parse patients from CSV', error);
        return {
          success: false,
          error: `Error parsing CSV: ${getErrorMessage(error)}`,
        } as ImportResult;
      }

      if (patients.length === 0) {
        logger.info('No patients found in CSV file');
        return {
          success: true,
          imported: 0,
          updated: 0,
        } as ImportResult;
      }

      // Find potential matches for each patient
      const matches: PatientImportMatch[] = [];

      for (const patient of patients) {
        try {
          let existingPatient: Patient | undefined;
          let matchType: 'doctolibId' | 'name' | 'none' = 'none';

          // Priority 1: Match by Doctolib ID if available (most reliable)
          if (patient.doctolibId) {
            existingPatient = persistence.findPatientByDoctolibId(patient.doctolibId);
            if (existingPatient) {
              matchType = 'doctolibId';
            }
          }

          // Priority 2: If no Doctolib ID match, try matching by name (case insensitive)
          if (!existingPatient) {
            const normalize = (str: string) =>
              (str || '')
                .toLowerCase()
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .trim();

            const normalizedFirstName = normalize(patient.firstName);
            const normalizedLastName = normalize(patient.lastName);

            // Find patients with matching name
            const allExistingPatients = persistence.getAllPatients();
            const nameMatches = allExistingPatients.filter(p => {
              const pFirst = normalize(p.firstName);
              const pLast = normalize(p.lastName);
              return pFirst === normalizedFirstName && pLast === normalizedLastName;
            });

            // If exactly one name match found, use it (user will confirm)
            if (nameMatches.length === 1) {
              existingPatient = nameMatches[0];
              matchType = 'name';
            }
          }

          matches.push({
            importedPatient: patient,
            existingPatient,
            matchType,
          });
        } catch (error) {
          logger.error('Error processing patient match', error, {
            firstName: patient.firstName,
            lastName: patient.lastName,
          });
        }
      }

      logger.info('Doctolib patients import matches found', {
        total: matches.length,
        doctolibMatches: matches.filter(m => m.matchType === 'doctolibId').length,
        nameMatches: matches.filter(m => m.matchType === 'name').length,
        noMatches: matches.filter(m => m.matchType === 'none').length,
      });

      return {
        success: true,
        matches,
      } as ImportResult;
    } catch (error) {
      logger.error('Doctolib patients import failed', error);
      return {
        success: false,
        error: getErrorMessage(error),
      } as ImportResult;
    }
  });

  handleFromTrustedRenderer(IPC_CHANNELS.DOCTOLIB_IMPORT_APPOINTMENTS, async () => {
    try {
      ensureUnlocked();
      ensureEntitled(CommercialFeatureKey.ADVANCED_SYNC);
      logger.info('Starting Doctolib appointments import');

      const result = await dialog.showOpenDialog({
        title: 'Import appointments from Doctolib',
        filters: [
          { name: 'CSV', extensions: ['csv'] },
          { name: 'All files', extensions: ['*'] },
        ],
        properties: ['openFile'],
      });

      if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
        logger.info('Doctolib appointments import cancelled by user');
        return { success: false, cancelled: true } as ImportResult;
      }

      const filePath = result.filePaths[0];

      // Read the CSV file content
      let csvContent: string;
      try {
        csvContent = fs.readFileSync(filePath, 'utf-8');
      } catch (error) {
        logger.error('Failed to read CSV file', error);
        return {
          success: false,
          error: `Error reading file: ${getErrorMessage(error)}`,
        } as ImportResult;
      }

      if (!csvContent || csvContent.trim().length === 0) {
        logger.warn('CSV file is empty');
        return {
          success: false,
          error: 'Le fichier CSV est vide.',
        } as ImportResult;
      }

      // Validate CSV type before parsing
      const validation = validateCSVType(csvContent, 'appointments');
      if (!validation.isValid) {
        logger.warn('CSV validation failed for appointments import', {
          detectedType: validation.detectedType,
          message: validation.message,
        });
        return {
          success: false,
          error: validation.message,
          csvValidation: validation,
        } as ImportResult & { csvValidation: CSVValidationResult };
      }

      if (validation.warnings.length > 0) {
        logger.info('CSV validation warnings for appointments import', {
          warnings: validation.warnings,
        });
      }

      // Remove orphan sessions (e.g. after incomplete cleanup) so they do not block re-import.
      // Orphans reference a deleted patient and are invisible in the UI (all queries JOIN patients).
      const removedOrphans = persistence.runRawUpdate(
        'DELETE FROM billing_sessions WHERE patient_id NOT IN (SELECT id FROM patients)',
        []
      );
      if (removedOrphans > 0) {
        logger.info('Removed orphan billing sessions before Doctolib import', {
          count: removedOrphans,
        });
        auditService.log(
          'delete',
          'billing_session',
          undefined,
          `Doctolib import - removed ${removedOrphans} orphan session(s)`
        );
      }

      // Get all existing patients from database
      const existingPatients = persistence.getAllPatients();

      if (existingPatients.length === 0) {
        logger.warn('No patients found in database. Please import patients first.');
        return {
          success: false,
          error: 'No patients found. Please import patients first.',
        } as ImportResult;
      }

      // Parse appointments from CSV
      let appointments: Omit<BillingSession, 'id' | 'createdAt'>[];
      let skippedNoPatient = 0;
      let skippedInvalidRow = 0;
      let importedDoctolibAppointmentIds: ReadonlySet<string> = new Set();
      let importedAppointmentDates: readonly string[] = [];
      try {
        const parsed = importAppointmentsFromCSV(csvContent, existingPatients);
        appointments = parsed.appointments;
        skippedNoPatient = parsed.skippedNoPatient;
        skippedInvalidRow = parsed.skippedInvalidRow;
        importedDoctolibAppointmentIds = parsed.importedDoctolibAppointmentIds;
        importedAppointmentDates = parsed.importedAppointmentDates;
      } catch (error) {
        logger.error('Failed to parse appointments from CSV', error);
        return {
          success: false,
          error: `Error parsing CSV: ${getErrorMessage(error)}`,
        } as ImportResult;
      }

      const totalSkipped = skippedNoPatient + skippedInvalidRow;

      if (appointments.length === 0) {
        logger.info('No appointments found in CSV file', {
          skippedNoPatient,
          skippedInvalidRow,
        });
        return {
          success: true,
          imported: 0,
          updated: 0,
          ...(totalSkipped > 0 && { skipped: totalSkipped }),
        } as ImportResult;
      }

      const allSessions = persistence.getAllBillingSessions();
      let knownSessions: ExistingAppointmentIdentity[] = [];
      for (const session of allSessions) {
        if (typeof session.id !== 'number' || session.id <= 0) {
          continue;
        }
        knownSessions.push({
          id: session.id,
          patientId: session.patientId,
          date: session.date,
          ...(session.doctolibAppointmentId
            ? { doctolibAppointmentId: session.doctolibAppointmentId }
            : {}),
          ...(session.importKeep === true ? { importKeep: true } : {}),
        });
      }
      const matchedSessionIds = new Set<number>();

      // Import appointments into database
      let importedCount = 0;
      let updatedCount = 0;
      let errorCount = 0;
      const pendingCreateIndexes: number[] = [];
      const identities: ImportedAppointmentIdentity[] = appointments.map(appointment => ({
        patientId: appointment.patientId,
        date: appointment.date,
        ...(appointment.doctolibAppointmentId
          ? { doctolibAppointmentId: appointment.doctolibAppointmentId }
          : {}),
      }));

      const applyImportedUpdate = (
        sessionId: number,
        appointment: (typeof appointments)[number],
        identity: ImportedAppointmentIdentity
      ): void => {
        const existing = allSessions.find(session => session.id === sessionId);
        const payment = paymentFieldsForReimport(existing, appointment);
        persistence.updateBillingSession(sessionId, {
          patientId: appointment.patientId,
          date: appointment.date,
          duration: appointment.duration,
          price: appointment.price,
          cancelled: appointment.cancelled === true,
          noShow: appointment.noShow === true,
          paymentStatus: payment.paymentStatus,
          paymentMethod: payment.paymentMethod,
          paidAt: payment.paidAt,
          importKeep: false,
          ...(appointment.doctolibAppointmentId
            ? { doctolibAppointmentId: appointment.doctolibAppointmentId }
            : {}),
        });
        auditService.log('update', 'billing_session', sessionId, 'Doctolib import');
        updatedCount++;
        matchedSessionIds.add(sessionId);
        knownSessions = rememberImportedAppointment(knownSessions, sessionId, identity);
      };

      appointments.forEach((appointment, index) => {
        try {
          if (!appointment.patientId || typeof appointment.patientId !== 'number') {
            logger.warn('Invalid appointment: missing or invalid patientId', { appointment });
            errorCount++;
            return;
          }
          if (!appointment.date) {
            logger.warn('Invalid appointment: missing date', { appointment });
            errorCount++;
            return;
          }
          const identity = identities[index];
          if (!identity) {
            errorCount++;
            return;
          }
          const match = matchImportedAppointment(identity, knownSessions);
          if (match.action === 'skip') {
            matchedSessionIds.add(match.sessionId);
            return;
          }
          if (match.action === 'update') {
            applyImportedUpdate(match.sessionId, appointment, identity);
            return;
          }
          pendingCreateIndexes.push(index);
        } catch (error) {
          logger.error('Error importing appointment', error, {
            patientId: appointment.patientId,
            date: appointment.date,
          });
          errorCount++;
        }
      });

      const movedPairs = pairUnmatchedMovedAppointments({
        incoming: identities,
        unmatchedIncomingIndexes: pendingCreateIndexes,
        sessions: knownSessions,
        matchedSessionIds,
        isMovableSession: () => true,
      });
      const movedIncomingIndexes = new Set(movedPairs.map(pair => pair.incomingIndex));
      for (const pair of movedPairs) {
        const appointment = appointments[pair.incomingIndex];
        const identity = identities[pair.incomingIndex];
        if (!appointment || !identity) {
          continue;
        }
        try {
          applyImportedUpdate(pair.sessionId, appointment, identity);
        } catch (error) {
          logger.error('Error updating moved appointment', error, {
            patientId: appointment.patientId,
            date: appointment.date,
          });
          errorCount++;
          movedIncomingIndexes.delete(pair.incomingIndex);
        }
      }

      for (const index of pendingCreateIndexes) {
        if (movedIncomingIndexes.has(index)) {
          continue;
        }
        const appointment = appointments[index];
        const identity = identities[index];
        if (!appointment || !identity) {
          continue;
        }
        try {
          const created = persistence.createBillingSession(appointment);
          auditService.log('create', 'billing_session', created.id, 'Doctolib import');
          importedCount++;
          if (typeof created.id === 'number' && created.id > 0) {
            matchedSessionIds.add(created.id);
            knownSessions = rememberImportedAppointment(knownSessions, created.id, identity);
          }
        } catch (error) {
          logger.error('Error importing appointment', error, {
            patientId: appointment.patientId,
            date: appointment.date,
          });
          errorCount++;
        }
      }

      // A stored Doctolib appointment whose date is covered by this file, and whose id
      // is gone, was cancelled on Doctolib. Cancel it here and do not ask in the modal.
      const importPeriod = getDoctolibImportPeriod(importedAppointmentDates);
      const removedSessions = importPeriod
        ? allSessions.filter(session =>
            isDoctolibAppointmentRemovedInImport(session, {
              importedDoctolibIds: importedDoctolibAppointmentIds,
              period: importPeriod,
              matchedSessionIds,
            })
          )
        : [];
      let cancelledFromDoctolibCount = 0;
      for (const session of removedSessions) {
        const sessionId = session.id;
        if (typeof sessionId !== 'number' || session.cancelled === true) {
          continue;
        }
        try {
          persistence.updateBillingSession(sessionId, {
            cancelled: true,
            noShow: false,
            paymentStatus: PaymentStatus.UNPAID,
            paymentMethod: undefined,
            paidAt: undefined,
          });
          auditService.log('update', 'billing_session', sessionId, 'Doctolib import - cancelled');
          updatedCount++;
          cancelledFromDoctolibCount++;
        } catch (error) {
          logger.error('Error cancelling appointment removed from Doctolib', error, {
            sessionId,
          });
          errorCount++;
        }
      }

      const importResult: ImportResult = {
        success: true,
        imported: importedCount,
        updated: updatedCount,
        errors: errorCount > 0 ? errorCount : undefined,
        ...(totalSkipped > 0 && { skipped: totalSkipped }),
      };

      logger.info('Doctolib appointments import completed', {
        imported: importResult.imported,
        updated: importResult.updated,
        skipped: totalSkipped,
        skippedNoPatient,
        skippedInvalidRow,
        errors: importResult.errors,
        cancelledFromDoctolibCount,
      });

      return importResult;
    } catch (error) {
      logger.error('Doctolib appointments import failed', error);
      return {
        success: false,
        error: getErrorMessage(error),
      } as ImportResult;
    }
  });

  // Handler to process a single patient with merge decision
  handleFromTrustedRenderer(
    IPC_CHANNELS.DOCTOLIB_PROCESS_PATIENT,
    async (_event, patient: Patient, existingPatientId: number | null, shouldMerge: boolean) => {
      try {
        ensureUnlocked();
        ensureEntitled(CommercialFeatureKey.ADVANCED_SYNC);
        if (shouldMerge && existingPatientId) {
          // Merge: update existing patient
          const existingPatient = persistence.getPatientById(existingPatientId);
          if (!existingPatient) {
            return {
              success: false,
              error: 'Existing patient not found',
            };
          }

          // Merge data: use imported data if available, otherwise keep existing
          persistence.updatePatient(existingPatientId, {
            email: patient.email || existingPatient.email,
            phone: patient.phone || existingPatient.phone,
            dateOfBirth: patient.dateOfBirth || existingPatient.dateOfBirth,
            address: patient.address || existingPatient.address,
            city: patient.city || existingPatient.city,
            postalCode: patient.postalCode || existingPatient.postalCode,
            socialSecurityNumber:
              patient.socialSecurityNumber || existingPatient.socialSecurityNumber,
            doctolibId: patient.doctolibId || existingPatient.doctolibId, // Preserve or set Doctolib ID
          });
          auditService.log('update', 'patient', existingPatientId, 'Doctolib import merge');

          logger.info('Patient merged', {
            existingId: existingPatientId,
            importedName: `${patient.firstName} ${patient.lastName}`,
          });

          return {
            success: true,
            action: 'merged',
          };
        } else {
          // Don't merge: create new patient
          const newPatient = persistence.createPatient({
            firstName: patient.firstName,
            lastName: patient.lastName,
            email: patient.email,
            phone: patient.phone,
            dateOfBirth: patient.dateOfBirth,
            address: patient.address,
            city: patient.city,
            postalCode: patient.postalCode,
            socialSecurityNumber: patient.socialSecurityNumber,
            doctolibId: patient.doctolibId,
          });
          auditService.log('create', 'patient', newPatient.id, 'Doctolib import');

          logger.info('New patient created', {
            id: newPatient.id,
            name: `${patient.firstName} ${patient.lastName}`,
          });

          return {
            success: true,
            action: 'created',
          };
        }
      } catch (error) {
        logger.error('Error processing patient', error, {
          firstName: patient.firstName,
          lastName: patient.lastName,
        });
        return {
          success: false,
          error: getErrorMessage(error),
        };
      }
    }
  );

  // Handler to validate CSV type before import
  handleFromTrustedRenderer(
    IPC_CHANNELS.DOCTOLIB_VALIDATE_CSV,
    async (_event, csvContent: string, expectedType: 'patients' | 'appointments') => {
      try {
        ensureUnlocked();
        ensureEntitled(CommercialFeatureKey.ADVANCED_SYNC);
        logger.info('Validating CSV type', { expectedType });

        if (!csvContent || csvContent.trim().length === 0) {
          return {
            isValid: false,
            expectedType,
            detectedType: 'unknown',
            confidence: 'low',
            message: 'Le fichier CSV est vide.',
            warnings: [],
          } as CSVValidationResult;
        }

        const validation = validateCSVType(csvContent, expectedType);
        logger.info('CSV validation result', {
          isValid: validation.isValid,
          expectedType,
          detectedType: validation.detectedType,
          confidence: validation.confidence,
        });

        return validation;
      } catch (error) {
        logger.error('CSV validation error', error);
        return {
          isValid: false,
          expectedType,
          detectedType: 'unknown',
          confidence: 'low',
          message: `Erreur lors de la validation: ${getErrorMessage(error)}`,
          warnings: [],
        } as CSVValidationResult;
      }
    }
  );

  // Handler to cleanup patient and appointment data for re-import (with selective options)
  handleFromTrustedRenderer(
    IPC_CHANNELS.DOCTOLIB_CLEANUP_IMPORT,
    async (_event, options?: DoctolibCleanupOptions) => {
      const emptyResult: DoctolibCleanupResult = {
        success: false,
        deletedPatients: 0,
        deletedAppointments: 0,
        deletedInvoices: 0,
        deletedQuotes: 0,
        deletedCalendarMappings: 0,
        deletedReminderLogs: 0,
      };
      try {
        ensureUnlocked();
        ensureEntitled(CommercialFeatureKey.ADVANCED_SYNC);
        await persistence.ensureInitialized();

        // Destructive operation: require explicit options (no delete-everything default).
        const deletePatients = options?.deletePatients === true;
        const deleteAppointments = options?.deleteAppointments === true;
        const deleteInvoices = options?.deleteInvoices === true;
        const deleteQuotes = options?.deleteQuotes === true;

        if (!deletePatients && !deleteAppointments && !deleteInvoices && !deleteQuotes) {
          return {
            ...emptyResult,
            error: 'Aucune donnée sélectionnée pour la suppression.',
          };
        }

        logger.info('Starting Doctolib import cleanup', {
          deletePatients,
          deleteAppointments,
          deleteInvoices,
          deleteQuotes,
        });

        // Patients cascade to appointments. Invoices and quotes follow their own checkbox.
        const plan = planDoctolibCleanup({
          deletePatients,
          deleteAppointments,
          deleteInvoices,
          deleteQuotes,
        });

        const result: DoctolibCleanupResult = persistence.runInTransaction(() => {
          const counts = { ...emptyResult };
          if (plan.deleteAppointments) {
            counts.deletedCalendarMappings = persistence.runRawUpdate(
              DOCTOLIB_CLEANUP_DELETE_SQL.calendarMappings,
              []
            );
            counts.deletedReminderLogs = persistence.runRawUpdate(
              DOCTOLIB_CLEANUP_DELETE_SQL.reminderLogs,
              []
            );
            counts.deletedAppointments = persistence.runRawUpdate(
              DOCTOLIB_CLEANUP_DELETE_SQL.appointments,
              []
            );
          }
          if (plan.deleteInvoices) {
            counts.deletedInvoices = persistence.runRawUpdate(
              DOCTOLIB_CLEANUP_DELETE_SQL.invoices,
              []
            );
          }
          if (plan.deleteQuotes) {
            counts.deletedQuotes = persistence.runRawUpdate(DOCTOLIB_CLEANUP_DELETE_SQL.quotes, []);
          }
          if (plan.deletePatients) {
            counts.deletedPatients = persistence.runRawUpdate(
              DOCTOLIB_CLEANUP_DELETE_SQL.patients,
              []
            );
          }
          counts.success = true;
          return counts;
        });

        // Audit outside the transaction so a failed cleanup leaves no misleading log entries.
        if (result.deletedAppointments > 0) {
          auditService.log(
            'delete',
            'billing_session',
            undefined,
            `Doctolib cleanup - ${result.deletedAppointments} session(s)`
          );
        }
        if (result.deletedInvoices > 0) {
          auditService.log(
            'delete',
            'invoice',
            undefined,
            `Doctolib cleanup - ${result.deletedInvoices} invoice(s)`
          );
        }
        if (result.deletedQuotes > 0) {
          auditService.log(
            'delete',
            'quote',
            undefined,
            `Doctolib cleanup - ${result.deletedQuotes} quote(s)`
          );
        }
        if (result.deletedPatients > 0) {
          auditService.log(
            'delete',
            'patient',
            undefined,
            `Doctolib cleanup - ${result.deletedPatients} patient(s)`
          );
        }

        logger.info('Doctolib import cleanup completed', {
          deletedPatients: result.deletedPatients,
          deletedAppointments: result.deletedAppointments,
          deletedInvoices: result.deletedInvoices,
          deletedQuotes: result.deletedQuotes,
        });

        return result;
      } catch (error) {
        logger.error('Doctolib import cleanup failed', error);
        return {
          ...emptyResult,
          error: getErrorMessage(error),
        };
      }
    }
  );

  handleFromTrustedRenderer(
    IPC_CHANNELS.DOCTOLIB_KEEP_MISSING_APPOINTMENTS,
    async (_event, ids: unknown) => {
      try {
        ensureUnlocked();
        ensureEntitled(CommercialFeatureKey.ADVANCED_SYNC);
        if (!Array.isArray(ids)) {
          return { success: false, error: 'Invalid appointment ids' };
        }
        const sessionIds = ids.filter(
          (id): id is number => typeof id === 'number' && Number.isInteger(id) && id > 0
        );
        const kept = persistence.markBillingSessionsKeptFromImport(sessionIds);
        for (const id of sessionIds) {
          auditService.log('update', 'billing_session', id, 'Doctolib import kept');
        }
        return { success: true, kept };
      } catch (error) {
        logger.error('Failed to keep appointments missing from Doctolib import', error);
        return { success: false, error: getErrorMessage(error) };
      }
    }
  );
}
