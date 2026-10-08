jest.mock('../../guards/trustedRenderer', () => {
  const capture = jest.requireActual('./capture-handlers') as typeof import('./capture-handlers');
  return {
    handleFromTrustedRenderer: (channel: string, handler: IpcHandler): void => {
      capture.recordHandler(channel, handler);
    },
  };
});

jest.mock('node:fs', () => ({
  existsSync: jest.fn(),
  readFileSync: jest.fn(),
  writeFileSync: jest.fn(),
  copyFileSync: jest.fn(),
}));

jest.mock('electron', () => ({
  app: { getPath: jest.fn(() => 'C:\\user') },
}));

jest.mock('../../../adapters/audit/audit', () => ({
  auditService: { log: jest.fn() },
}));

jest.mock('../../../adapters/security', () => ({
  ensureUnlocked: jest.fn(),
}));

jest.mock('../../../composition/practitioner-use-cases-instance', () => ({
  practitionerUseCases: {
    getPractitioner: jest.fn(),
    updatePractitioner: jest.fn(),
  },
}));

jest.mock('../../../persistence', () => ({
  persistence: {
    ensureInitialized: jest.fn(),
    getPractitioner: jest.fn(),
  },
}));

jest.mock('../../../utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import fs from 'node:fs';
import path from 'node:path';

import { app } from 'electron';

import { ensureUnlocked } from '../../../adapters/security';
import { practitionerUseCases } from '../../../composition/practitioner-use-cases-instance';
import { IPC_CHANNELS } from '../../../config/constants';
import { persistence } from '../../../persistence';
import { registerPractitionerHandlers } from '../practitioner';

import { invokeHandler, mockedFn, type IpcHandler } from './capture-handlers';

registerPractitionerHandlers();

const ensureUnlockedMock = mockedFn(ensureUnlocked);
const ensureInitialized = mockedFn(persistence.ensureInitialized);
const getPractitionerUseCase = mockedFn(practitionerUseCases.getPractitioner);
const updatePractitioner = mockedFn(practitionerUseCases.updatePractitioner);
const getPractitioner = mockedFn(persistence.getPractitioner);
const existsSync = mockedFn(fs.existsSync);
const readFileSync = mockedFn(fs.readFileSync);
const writeFileSync = mockedFn(fs.writeFileSync);
const copyFileSync = mockedFn(fs.copyFileSync);
const getPath = mockedFn(app.getPath);

const userData = path.resolve('practice-userData');
const signaturePath = path.join(userData, 'signature.png');
const originalPath = path.join(userData, 'signature-original.png');

describe('practitioner IPC handlers', () => {
  beforeEach(() => {
    ensureUnlockedMock.mockImplementation(() => undefined);
    ensureInitialized.mockResolvedValue(undefined);
    getPath.mockReturnValue(userData);
    getPractitionerUseCase.mockReturnValue({ name: 'Ada' });
    updatePractitioner.mockReturnValue({ name: 'Ada' });
    getPractitioner.mockReturnValue(null);
    existsSync.mockReturnValue(false);
    readFileSync.mockReturnValue(Buffer.from('png'));
  });

  it('returns the practitioner', async () => {
    await expect(invokeHandler(IPC_CHANNELS.PRACTITIONER_GET)).resolves.toEqual({ name: 'Ada' });
  });

  it('rethrows when reading the practitioner fails', async () => {
    ensureUnlockedMock.mockImplementation(() => {
      throw new Error('locked');
    });
    await expect(invokeHandler(IPC_CHANNELS.PRACTITIONER_GET)).rejects.toThrow('locked');
  });

  it('updates the practitioner without a signature', async () => {
    const practitioner = { name: 'Ada' };
    await expect(invokeHandler(IPC_CHANNELS.PRACTITIONER_UPDATE, practitioner)).resolves.toEqual({
      name: 'Ada',
    });
    expect(writeFileSync).not.toHaveBeenCalled();
  });

  it('saves a signature and the original data url', async () => {
    const practitioner: { name: string; signaturePath?: string } = { name: 'Ada' };
    await invokeHandler(
      IPC_CHANNELS.PRACTITIONER_UPDATE,
      practitioner,
      'data:image/png;base64,QQ==',
      'data:image/png;base64,Qg=='
    );
    expect(Buffer.isBuffer(writeFileSync.mock.calls[0]?.[1])).toBe(true);
    expect(Buffer.isBuffer(writeFileSync.mock.calls[1]?.[1])).toBe(true);
    expect(practitioner.signaturePath).toBe(signaturePath);
  });

  it('bootstraps the original signature from the current file', async () => {
    existsSync.mockImplementation(filePath => filePath === signaturePath);
    await invokeHandler(IPC_CHANNELS.PRACTITIONER_UPDATE, { name: 'Ada' }, 'QQ==');
    expect(copyFileSync).toHaveBeenCalledWith(signaturePath, originalPath);
  });

  it('does not bootstrap when the original file already exists', async () => {
    existsSync.mockImplementation(filePath => filePath === originalPath);
    await invokeHandler(IPC_CHANNELS.PRACTITIONER_UPDATE, { name: 'Ada' }, 'QQ==');
    expect(copyFileSync).not.toHaveBeenCalled();
  });

  it('does not bootstrap when neither signature file exists', async () => {
    existsSync.mockReturnValue(false);
    await invokeHandler(IPC_CHANNELS.PRACTITIONER_UPDATE, { name: 'Ada' }, 'QQ==');
    expect(copyFileSync).not.toHaveBeenCalled();
    expect(Buffer.isBuffer(writeFileSync.mock.calls[0]?.[1])).toBe(true);
  });

  it('rethrows when the update fails', async () => {
    updatePractitioner.mockImplementation(() => {
      throw new Error('update failed');
    });
    await expect(invokeHandler(IPC_CHANNELS.PRACTITIONER_UPDATE, { name: 'Ada' })).rejects.toThrow(
      'update failed'
    );
  });

  it('returns the signature as a data url', async () => {
    getPractitioner.mockReturnValue({ signaturePath });
    existsSync.mockImplementation(filePath => filePath === signaturePath);
    await expect(invokeHandler(IPC_CHANNELS.PRACTITIONER_GET_SIGNATURE)).resolves.toBe(
      `data:image/png;base64,${Buffer.from('png').toString('base64')}`
    );
  });

  it('returns null when the signature is missing', async () => {
    getPractitioner.mockReturnValue(null);
    await expect(invokeHandler(IPC_CHANNELS.PRACTITIONER_GET_SIGNATURE)).resolves.toBeNull();
    getPractitioner.mockReturnValue({ signaturePath: '' });
    await expect(invokeHandler(IPC_CHANNELS.PRACTITIONER_GET_SIGNATURE)).resolves.toBeNull();
    getPractitioner.mockReturnValue({ signaturePath });
    existsSync.mockReturnValue(false);
    await expect(invokeHandler(IPC_CHANNELS.PRACTITIONER_GET_SIGNATURE)).resolves.toBeNull();
  });

  it('returns null when reading the signature throws', async () => {
    ensureUnlockedMock.mockImplementation(() => {
      throw new Error('locked');
    });
    await expect(invokeHandler(IPC_CHANNELS.PRACTITIONER_GET_SIGNATURE)).resolves.toBeNull();
  });

  it('returns the original signature when the file exists', async () => {
    existsSync.mockImplementation(filePath => filePath === originalPath);
    await expect(invokeHandler(IPC_CHANNELS.PRACTITIONER_GET_SIGNATURE_ORIGINAL)).resolves.toBe(
      `data:image/png;base64,${Buffer.from('png').toString('base64')}`
    );
  });

  it('returns null when the original signature is missing or unreadable', async () => {
    existsSync.mockReturnValue(false);
    await expect(
      invokeHandler(IPC_CHANNELS.PRACTITIONER_GET_SIGNATURE_ORIGINAL)
    ).resolves.toBeNull();
    ensureUnlockedMock.mockImplementation(() => {
      throw new Error('locked');
    });
    await expect(
      invokeHandler(IPC_CHANNELS.PRACTITIONER_GET_SIGNATURE_ORIGINAL)
    ).resolves.toBeNull();
  });
});
