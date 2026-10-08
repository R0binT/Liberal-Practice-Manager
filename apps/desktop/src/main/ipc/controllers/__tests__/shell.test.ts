jest.mock('../../guards/trustedRenderer', () => {
  const capture = jest.requireActual('./capture-handlers') as typeof import('./capture-handlers');
  return {
    handleFromTrustedRenderer: (channel: string, handler: IpcHandler): void => {
      capture.recordHandler(channel, handler);
    },
  };
});

jest.mock('electron', () => ({
  shell: { showItemInFolder: jest.fn() },
}));

jest.mock('../pdf', () => ({
  focusMainWindow: jest.fn(),
}));

jest.mock('../../../utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import { shell } from 'electron';

import { IPC_CHANNELS } from '../../../config/constants';
import { focusMainWindow } from '../pdf';
import { registerShellHandlers } from '../shell';

import { defaultEvent, invokeHandler, mockedFn, type IpcHandler } from './capture-handlers';

registerShellHandlers();

const showItemInFolder = mockedFn(shell.showItemInFolder);
const focusMainWindowMock = mockedFn(focusMainWindow);

describe('shell IPC handlers', () => {
  it('focuses the main window', async () => {
    await invokeHandler(IPC_CHANNELS.WINDOW_FOCUS_MAIN);
    expect(focusMainWindowMock).toHaveBeenCalledTimes(1);
  });

  it('shows the file in its folder', async () => {
    await invokeHandler(IPC_CHANNELS.SHELL_SHOW_ITEM_IN_FOLDER, 'C:\\docs\\a.pdf');
    expect(showItemInFolder).toHaveBeenCalledWith('C:\\docs\\a.pdf');
  });

  it('looks up handlers and uses the default sender', async () => {
    expect(defaultEvent.sender.isDestroyed()).toBe(false);
    defaultEvent.sender.send('channel', null);
    await expect(invokeHandler('missing:channel')).rejects.toThrow(
      'Missing IPC handler for missing:channel'
    );
  });

  it('rethrows when showing the folder fails', async () => {
    showItemInFolder.mockImplementation(() => {
      throw new Error('no folder');
    });
    await expect(
      invokeHandler(IPC_CHANNELS.SHELL_SHOW_ITEM_IN_FOLDER, 'C:\\docs\\a.pdf')
    ).rejects.toThrow('no folder');
  });
});
