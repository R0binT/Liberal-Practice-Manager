import type { IpcMainInvokeEvent } from 'electron';
import { BrowserWindow, ipcMain } from 'electron';

import { assertTrustedRendererCall, handleFromTrustedRenderer } from '../trustedRenderer';

jest.mock('electron', () => ({
  BrowserWindow: {
    fromWebContents: jest.fn(),
  },
  ipcMain: {
    handle: jest.fn(),
  },
}));

const fromWebContents = BrowserWindow.fromWebContents as jest.MockedFunction<
  typeof BrowserWindow.fromWebContents
>;
const ipcHandle = ipcMain.handle as jest.MockedFunction<typeof ipcMain.handle>;

type FakeFrame = { url?: string };

const makeEvent = (frame: FakeFrame | null, mainFrame: FakeFrame): IpcMainInvokeEvent =>
  ({
    sender: { mainFrame },
    senderFrame: frame,
  }) as unknown as IpcMainInvokeEvent;

const liveWindow = (): { isDestroyed: () => boolean } => ({
  isDestroyed: () => false,
});

describe('assertTrustedRendererCall', () => {
  it('blocks an unknown or destroyed window', () => {
    const frame = { url: 'file://app/index.html' };
    fromWebContents.mockReturnValue(null);
    expect(() => assertTrustedRendererCall(makeEvent(frame, frame), 'patients:list')).toThrow(
      'Unauthorized IPC caller'
    );

    fromWebContents.mockReturnValue({
      isDestroyed: () => true,
    } as unknown as BrowserWindow);
    expect(() => assertTrustedRendererCall(makeEvent(frame, frame), 'patients:list')).toThrow(
      'Unauthorized IPC caller'
    );
  });

  it('blocks a missing frame and a frame that is not the main frame', () => {
    fromWebContents.mockReturnValue(liveWindow() as unknown as BrowserWindow);
    const mainFrame = { url: 'file://app/index.html' };
    expect(() => assertTrustedRendererCall(makeEvent(null, mainFrame), 'ch')).toThrow(
      'Unauthorized IPC caller'
    );
    expect(() =>
      assertTrustedRendererCall(makeEvent({ url: 'file://app/index.html' }, mainFrame), 'ch')
    ).toThrow('Unauthorized IPC caller');
    expect(() => assertTrustedRendererCall(makeEvent({}, mainFrame), 'ch')).toThrow(
      'Unauthorized IPC caller'
    );
  });

  it('allows file and local dev frame URLs and blocks everything else', () => {
    fromWebContents.mockReturnValue(liveWindow() as unknown as BrowserWindow);
    const allowed = [
      'file://app/index.html',
      'http://localhost:5173',
      'https://localhost:3000/index.html',
      'http://127.0.0.1:9/',
      'HTTP://LOCALHOST:1/app',
    ];
    for (const url of allowed) {
      const frame = { url };
      expect(() => assertTrustedRendererCall(makeEvent(frame, frame), 'ch')).not.toThrow();
    }
    const blocked = { url: 'https://evil.example/app' };
    expect(() => assertTrustedRendererCall(makeEvent(blocked, blocked), 'ch')).toThrow(
      'Unauthorized IPC caller'
    );
    const blank = { url: '' };
    expect(() => assertTrustedRendererCall(makeEvent(blank, blank), 'ch')).toThrow(
      'Unauthorized IPC caller'
    );
  });
});

describe('handleFromTrustedRenderer', () => {
  it('checks the caller and forwards the handler result', async () => {
    const frame = { url: 'file://app/index.html' };
    fromWebContents.mockReturnValue(liveWindow() as unknown as BrowserWindow);
    const handler = jest.fn((_event: IpcMainInvokeEvent, value: string) => `ok:${value}`);
    handleFromTrustedRenderer('channel', handler);
    const registration = ipcHandle.mock.calls[0];
    if (!registration) {
      throw new Error('expected ipcMain.handle registration');
    }
    const [channel, wrapped] = registration;
    expect(channel).toBe('channel');
    const event = makeEvent(frame, frame);
    await expect(wrapped(event, 'a')).resolves.toBe('ok:a');
    expect(handler).toHaveBeenCalledWith(event, 'a');
  });

  it('does not call the handler when the caller is rejected', async () => {
    fromWebContents.mockReturnValue(null);
    const handler = jest.fn();
    handleFromTrustedRenderer('channel', handler);
    const registration = ipcHandle.mock.calls[0];
    if (!registration) {
      throw new Error('expected ipcMain.handle registration');
    }
    const wrapped = registration[1];
    const frame = { url: 'file://app/index.html' };
    await expect(wrapped(makeEvent(frame, frame))).rejects.toThrow('Unauthorized IPC caller');
    expect(handler).not.toHaveBeenCalled();
  });
});
