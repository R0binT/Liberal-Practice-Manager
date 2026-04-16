/**
 * IPC handlers for Doctolib import operations
 */

import fs from 'node:fs';

import { ipcMain, dialog } from 'electron';

import type {
  ImportResult,
  Patient,
  BillingSession,
  PatientImportMatch,
  MissingAppointmentFromImport,
} from '../../../shared/types';
import { auditService } from '../../adapters/audit/audit';
import {
  getDoctolibAppointmentImportCutoffDate,
  importPatientsFromCSV,
  importAppointmentsFromCSV,
  isAppointmentDateInDoctolibImportWindow,
} from '../../adapters/import';
import { ensureUnlocked } from '../../adapters/security';
import { IPC_CHANNELS } from '../../config/constants';
import { persistence } from '../../persistence';
import { getErrorMessage } from '../../utils/errors';
import { logger } from '../../utils/logger';

export function registerDoctolibHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.DOCTOLIB_IMPORT_PATIENTS, async () => {
    try {
      ensureUnlocked();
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

  ipcMain.handle(IPC_CHANNELS.DOCTOLIB_IMPORT_APPOINTMENTS, async () => {
    try {
      ensureUnlocked();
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
      try {
        appointments = importAppointmentsFromCSV(csvContent, existingPatients);
      } catch (error) {
        logger.error('Failed to parse appointments from CSV', error);
        return {
          success: false,
          error: `Error parsing CSV: ${getErrorMessage(error)}`,
        } as ImportResult;
      }

      if (appointments.length === 0) {
        logger.info('No appointments found in CSV file');
        return {
          success: true,
          imported: 0,
          updated: 0,
        } as ImportResult;
      }

      const cutoff = getDoctolibAppointmentImportCutoffDate();
      const dateFrom = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(cutoff.getDate()).padStart(2, '0')}`;
      const pageSize = 100;
      const existingInImportWindow: (BillingSession & { patient: Patient })[] = [];
      let scanPage = 0;
      let scanTotal = 0;
      for (;;) {
        const pageResult = persistence.listBillingSessionsPage({
          patientNameQuery: '',
          dateFrom,
          dateTo: '',
          page: scanPage,
          pageSize,
        });
        scanTotal = pageResult.totalCount;
        for (const s of pageResult.sessions) {
          if (s.date && isAppointmentDateInDoctolibImportWindow(s.date)) {
            existingInImportWindow.push(s);
          }
        }
        if (pageResult.sessions.length === 0 || (scanPage + 1) * pageSize >= scanTotal) {
          break;
        }
        scanPage += 1;
      }
      const TOLERANCE_MS = 5 * 60 * 1000; // 5 minutes, same as findBillingSessionByPatientAndDate
      const importedMatchKey = (patientId: number, dateStr: string) => {
        const t = new Date(dateStr).getTime();
        return `${patientId}:${Math.floor(t / TOLERANCE_MS)}`;
      };
      const matchedKeys = new Set<string>();
      for (const appointment of appointments) {
        if (appointment.patientId && appointment.date) {
          matchedKeys.add(importedMatchKey(appointment.patientId, appointment.date));
        }
      }

      // Import appointments into database
      let importedCount = 0;
      let updatedCount = 0;
      let errorCount = 0;

      for (const appointment of appointments) {
        try {
          // Validate appointment data
          if (!appointment.patientId || typeof appointment.patientId !== 'number') {
            logger.warn('Invalid appointment: missing or invalid patientId', { appointment });
            errorCount++;
            continue;
          }

          if (!appointment.date) {
            logger.warn('Invalid appointment: missing date', { appointment });
            errorCount++;
            continue;
          }

          // Check if appointment already exists (same patient and date within 5 minutes)
          const existingSession = persistence.findBillingSessionByPatientAndDate(
            appointment.patientId,
            appointment.date
          );

          if (existingSession && existingSession.id) {
            // Update existing appointment
            persistence.updateBillingSession(existingSession.id, {
              duration: appointment.duration,
              price: appointment.price,
              cancelled: appointment.cancelled,
              paymentStatus: appointment.paymentStatus,
              paymentMethod: appointment.paymentMethod,
              paidAt: appointment.paidAt,
            });
            auditService.log('update', 'billing_session', existingSession.id, 'Doctolib import');
            updatedCount++;
          } else {
            // Create new appointment
            const created = persistence.createBillingSession(appointment);
            auditService.log('create', 'billing_session', created.id, 'Doctolib import');
            importedCount++;
          }
        } catch (error) {
          logger.error('Error importing appointment', error, {
            patientId: appointment.patientId,
            date: appointment.date,
          });
          errorCount++;
        }
      }

      // Sessions in the sync window that existed before import but had no matching row in the CSV
      const toNumericSessionId = (raw: number | bigint | undefined): number | undefined => {
        if (raw === undefined) {
          return undefined;
        }
        const n = typeof raw === 'bigint' ? Number(raw) : raw;
        return Number.isFinite(n) && n > 0 ? n : undefined;
      };
      const missingFromImport: MissingAppointmentFromImport[] = existingInImportWindow
        .filter(s => {
          const id = toNumericSessionId(s.id);
          if (id === undefined) {
            return false;
          }
          const key = importedMatchKey(s.patientId, s.date);
          return !matchedKeys.has(key);
        })
        .map(s => ({
          id: toNumericSessionId(s.id)!,
          patientId: s.patientId,
          date: s.date,
          duration: s.duration,
          price: s.price,
          patient: {
            id: s.patient.id ?? 0,
            firstName: s.patient.firstName,
            lastName: s.patient.lastName,
          },
        }));

      const importResult: ImportResult = {
        success: true,
        imported: importedCount,
        updated: updatedCount,
        errors: errorCount > 0 ? errorCount : undefined,
        ...(missingFromImport.length > 0 && { missingFromImport }),
      };

      logger.info('Doctolib appointments import completed', {
        imported: importResult.imported,
        updated: importResult.updated,
        errors: importResult.errors,
        missingFromImportCount: missingFromImport.length,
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
  ipcMain.handle(
    IPC_CHANNELS.DOCTOLIB_PROCESS_PATIENT,
    async (_event, patient: Patient, existingPatientId: number | null, shouldMerge: boolean) => {
      try {
        ensureUnlocked();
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
}
