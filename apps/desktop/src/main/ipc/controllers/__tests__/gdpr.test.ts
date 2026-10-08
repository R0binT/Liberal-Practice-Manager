jest.mock('../../guards/trustedRenderer', () => {
  const capture = jest.requireActual('./capture-handlers') as typeof import('./capture-handlers');
  return {
    handleFromTrustedRenderer: (channel: string, handler: IpcHandler): void => {
      capture.recordHandler(channel, handler);
    },
  };
});

jest.mock('node:fs', () => ({
  writeFileSync: jest.fn(),
}));

jest.mock('electron', () => ({
  app: { getPath: jest.fn(() => 'C:\\docs') },
  dialog: { showSaveDialog: jest.fn() },
}));

jest.mock('../../../adapters/security', () => ({
  ensureUnlocked: jest.fn(),
}));

jest.mock('../../../composition/gdpr-use-cases-instance', () => ({
  gdprUseCases: {
    getAuditLog: jest.fn(),
    getAuditLogCount: jest.fn(),
    buildPatientDataExportPayload: jest.fn(),
    logPortabilityExport: jest.fn(),
    erasePatientData: jest.fn(),
    loadRetentionSettings: jest.fn(),
    saveRetentionSettings: jest.fn(),
    getRetentionPreview: jest.fn(),
    applyRetentionCleanup: jest.fn(),
    getDpia: jest.fn(),
    saveDpia: jest.fn(),
    getRopa: jest.fn(),
    saveRopa: jest.fn(),
  },
}));

jest.mock('../../../persistence', () => ({
  persistence: { ensureInitialized: jest.fn() },
}));

jest.mock('../../../utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import fs from 'node:fs';
import path from 'node:path';

import { app, dialog } from 'electron';

import { ensureUnlocked } from '../../../adapters/security';
import { gdprUseCases } from '../../../composition/gdpr-use-cases-instance';
import { IPC_CHANNELS } from '../../../config/constants';
import { persistence } from '../../../persistence';
import { registerGdprHandlers } from '../gdpr';

import { invokeHandler, mockedFn, type IpcHandler } from './capture-handlers';

registerGdprHandlers();

const ensureUnlockedMock = mockedFn(ensureUnlocked);
const ensureInitialized = mockedFn(persistence.ensureInitialized);
const getAuditLog = mockedFn(gdprUseCases.getAuditLog);
const getAuditLogCount = mockedFn(gdprUseCases.getAuditLogCount);
const buildExport = mockedFn(gdprUseCases.buildPatientDataExportPayload);
const erasePatient = mockedFn(gdprUseCases.erasePatientData);
const loadRetention = mockedFn(gdprUseCases.loadRetentionSettings);
const saveRetention = mockedFn(gdprUseCases.saveRetentionSettings);
const previewRetention = mockedFn(gdprUseCases.getRetentionPreview);
const applyRetention = mockedFn(gdprUseCases.applyRetentionCleanup);
const getDpia = mockedFn(gdprUseCases.getDpia);
const saveDpia = mockedFn(gdprUseCases.saveDpia);
const getRopa = mockedFn(gdprUseCases.getRopa);
const saveRopa = mockedFn(gdprUseCases.saveRopa);
const showSaveDialog = mockedFn(dialog.showSaveDialog);
const writeFileSync = mockedFn(fs.writeFileSync);

const filters = { action: 'read' };
const settings = { retentionYears: 10 };
const exportPayload = { patient: { lastName: 'Lovelace', firstName: 'Ada' } };

describe('GDPR IPC handlers', () => {
  beforeEach(() => {
    ensureUnlockedMock.mockImplementation(() => undefined);
    ensureInitialized.mockResolvedValue(undefined);
    getAuditLog.mockReturnValue([{ id: 1 }]);
    getAuditLogCount.mockReturnValue(3);
    buildExport.mockReturnValue(exportPayload);
    erasePatient.mockReturnValue({ success: true });
    loadRetention.mockReturnValue(settings);
    previewRetention.mockReturnValue({ patients: 1 });
    applyRetention.mockReturnValue({ success: true, removed: 1 });
    getDpia.mockReturnValue({ status: 'draft' });
    getRopa.mockReturnValue({ activities: [] });
    showSaveDialog.mockResolvedValue({ canceled: false, filePath: 'C:\\out\\patient.json' });
    mockedFn(app.getPath).mockReturnValue(path.resolve('practice-documents'));
    writeFileSync.mockImplementation(() => undefined);
  });

  it('returns audit log reads and rethrows failures', async () => {
    await expect(invokeHandler(IPC_CHANNELS.GDPR_GET_AUDIT_LOG, filters)).resolves.toEqual([
      { id: 1 },
    ]);
    await expect(invokeHandler(IPC_CHANNELS.GDPR_GET_AUDIT_LOG_COUNT, filters)).resolves.toBe(3);
    ensureUnlockedMock.mockImplementation(() => {
      throw new Error('locked');
    });
    await expect(invokeHandler(IPC_CHANNELS.GDPR_GET_AUDIT_LOG, filters)).rejects.toThrow('locked');
    await expect(invokeHandler(IPC_CHANNELS.GDPR_GET_AUDIT_LOG_COUNT)).rejects.toThrow('locked');
  });

  it('exports patient data', async () => {
    await expect(invokeHandler(IPC_CHANNELS.GDPR_EXPORT_PATIENT_DATA, 4)).resolves.toEqual({
      success: true,
      path: 'C:\\out\\patient.json',
    });
    expect(writeFileSync).toHaveBeenCalled();
  });

  it('reports a missing patient, a cancelled export, and a failed write', async () => {
    buildExport.mockReturnValue(null);
    await expect(invokeHandler(IPC_CHANNELS.GDPR_EXPORT_PATIENT_DATA, 4)).resolves.toEqual({
      success: false,
      error: 'Patient not found',
    });
    buildExport.mockReturnValue(exportPayload);
    showSaveDialog.mockResolvedValue({ canceled: true, filePath: 'C:\\out\\patient.json' });
    await expect(invokeHandler(IPC_CHANNELS.GDPR_EXPORT_PATIENT_DATA, 4)).resolves.toEqual({
      success: false,
      cancelled: true,
    });
    showSaveDialog.mockResolvedValue({ canceled: false, filePath: '' });
    await expect(invokeHandler(IPC_CHANNELS.GDPR_EXPORT_PATIENT_DATA, 4)).resolves.toEqual({
      success: false,
      cancelled: true,
    });
    showSaveDialog.mockResolvedValue({ canceled: false, filePath: 'C:\\out\\patient.json' });
    writeFileSync.mockImplementation(() => {
      throw new Error('disk');
    });
    await expect(invokeHandler(IPC_CHANNELS.GDPR_EXPORT_PATIENT_DATA, 4)).resolves.toEqual({
      success: false,
      error: 'Export failed',
    });
  });

  it('erases patient data or reports the outcome', async () => {
    await expect(invokeHandler(IPC_CHANNELS.GDPR_DELETE_PATIENT_DATA, 4)).resolves.toEqual({
      success: true,
    });
    erasePatient.mockReturnValue({ success: false, error: 'still referenced' });
    await expect(invokeHandler(IPC_CHANNELS.GDPR_DELETE_PATIENT_DATA, 4)).resolves.toEqual({
      success: false,
      error: 'still referenced',
    });
    erasePatient.mockImplementation(() => {
      throw new Error('boom');
    });
    await expect(invokeHandler(IPC_CHANNELS.GDPR_DELETE_PATIENT_DATA, 4)).resolves.toEqual({
      success: false,
      error: 'Erasure failed',
    });
  });

  it('reads retention settings and rethrows failures', async () => {
    await expect(invokeHandler(IPC_CHANNELS.GDPR_GET_RETENTION_SETTINGS)).resolves.toEqual(
      settings
    );
    ensureUnlockedMock.mockImplementation(() => {
      throw new Error('locked');
    });
    await expect(invokeHandler(IPC_CHANNELS.GDPR_GET_RETENTION_SETTINGS)).rejects.toThrow('locked');
  });

  it('saves retention settings or returns a failure', async () => {
    await expect(
      invokeHandler(IPC_CHANNELS.GDPR_UPDATE_RETENTION_SETTINGS, settings)
    ).resolves.toEqual({
      success: true,
    });
    saveRetention.mockImplementation(() => {
      throw new Error('no');
    });
    await expect(
      invokeHandler(IPC_CHANNELS.GDPR_UPDATE_RETENTION_SETTINGS, settings)
    ).resolves.toEqual({
      success: false,
      error: 'Failed to save settings',
    });
  });

  it('previews retention and rethrows failures', async () => {
    await expect(invokeHandler(IPC_CHANNELS.GDPR_GET_RETENTION_PREVIEW)).resolves.toEqual({
      patients: 1,
    });
    loadRetention.mockImplementation(() => {
      throw new Error('locked');
    });
    await expect(invokeHandler(IPC_CHANNELS.GDPR_GET_RETENTION_PREVIEW)).rejects.toThrow('locked');
  });

  it('applies retention or returns a failure', async () => {
    await expect(invokeHandler(IPC_CHANNELS.GDPR_APPLY_RETENTION)).resolves.toEqual({
      success: true,
      removed: 1,
    });
    applyRetention.mockImplementation(() => {
      throw new Error('cleanup');
    });
    await expect(invokeHandler(IPC_CHANNELS.GDPR_APPLY_RETENTION)).resolves.toEqual({
      success: false,
      error: 'Retention cleanup failed',
    });
  });

  it('reads and saves the DPIA', async () => {
    await expect(invokeHandler(IPC_CHANNELS.GDPR_GET_DPIA)).resolves.toEqual({ status: 'draft' });
    await expect(invokeHandler(IPC_CHANNELS.GDPR_SAVE_DPIA, { status: 'done' })).resolves.toEqual({
      success: true,
    });
    ensureUnlockedMock.mockImplementation(() => {
      throw new Error('locked');
    });
    await expect(invokeHandler(IPC_CHANNELS.GDPR_GET_DPIA)).rejects.toThrow('locked');
    saveDpia.mockImplementation(() => {
      throw new Error('no');
    });
    ensureUnlockedMock.mockImplementation(() => undefined);
    await expect(invokeHandler(IPC_CHANNELS.GDPR_SAVE_DPIA, { status: 'done' })).resolves.toEqual({
      success: false,
      error: 'Failed to save DPIA',
    });
  });

  it('reads and saves the ROPA', async () => {
    await expect(invokeHandler(IPC_CHANNELS.GDPR_GET_ROPA)).resolves.toEqual({ activities: [] });
    await expect(invokeHandler(IPC_CHANNELS.GDPR_SAVE_ROPA, { activities: [] })).resolves.toEqual({
      success: true,
    });
    getRopa.mockImplementation(() => {
      throw new Error('locked');
    });
    await expect(invokeHandler(IPC_CHANNELS.GDPR_GET_ROPA)).rejects.toThrow('locked');
    saveRopa.mockImplementation(() => {
      throw new Error('no');
    });
    getRopa.mockReturnValue({ activities: [] });
    await expect(invokeHandler(IPC_CHANNELS.GDPR_SAVE_ROPA, {})).resolves.toEqual({
      success: false,
      error: 'Failed to save ROPA',
    });
  });
});
