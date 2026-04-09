import {
  ViewName as SharedViewName,
  type ApiResponse,
  type FileOperationResult,
  type ImportResult,
  type MissingAppointmentFromImport,
  type PatientImportMatch,
} from '@practice-manager/shared';

export const ViewName = {
  ...SharedViewName,
  SECURITY: 'security',
  BACKUP_RESTORE: 'backup-restore',
} as const;

export type ViewName = (typeof ViewName)[keyof typeof ViewName];
export type {
  ApiResponse,
  FileOperationResult,
  ImportResult,
  MissingAppointmentFromImport,
  PatientImportMatch,
};
