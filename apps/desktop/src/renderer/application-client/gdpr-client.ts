import type { FileOperationResult } from '../../shared/types/common';
import type {
  AuditLogEntry,
  AuditLogFilters,
  DpiaData,
  RetentionPreview,
  RetentionSettings,
  RopaData,
} from '../../shared/types/gdpr';

export const exportGdprPatientData = async (patientId: number): Promise<FileOperationResult> =>
  window.electronAPI.gdpr.exportPatientData(patientId);

export const deleteGdprPatientData = async (
  patientId: number
): Promise<{ success: boolean; error?: string }> =>
  window.electronAPI.gdpr.deletePatientData(patientId);

export const getGdprAuditLog = async (filters?: AuditLogFilters): Promise<AuditLogEntry[]> =>
  window.electronAPI.gdpr.getAuditLog(filters);

export const getGdprAuditLogCount = async (filters?: AuditLogFilters): Promise<number> =>
  window.electronAPI.gdpr.getAuditLogCount(filters);

export const getGdprRetentionSettings = async (): Promise<RetentionSettings> =>
  window.electronAPI.gdpr.getRetentionSettings();

export const updateGdprRetentionSettings = async (
  settings: RetentionSettings
): Promise<{ success: boolean; error?: string }> =>
  window.electronAPI.gdpr.updateRetentionSettings(settings);

export const getGdprRetentionPreview = async (): Promise<RetentionPreview> =>
  window.electronAPI.gdpr.getRetentionPreview();

export const applyGdprRetention = async (): Promise<{
  success: boolean;
  error?: string;
  purgedLogs?: number;
}> => window.electronAPI.gdpr.applyRetention();

export const getGdprDpia = async (): Promise<DpiaData | null> => window.electronAPI.gdpr.getDpia();

export const saveGdprDpia = async (data: DpiaData): Promise<{ success: boolean; error?: string }> =>
  window.electronAPI.gdpr.saveDpia(data);

export const getGdprRopa = async (): Promise<RopaData | null> => window.electronAPI.gdpr.getRopa();

export const saveGdprRopa = async (data: RopaData): Promise<{ success: boolean; error?: string }> =>
  window.electronAPI.gdpr.saveRopa(data);
