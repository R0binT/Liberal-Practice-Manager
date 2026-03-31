import { BrowserWindow, ipcMain } from 'electron';
import type { IpcMainInvokeEvent } from 'electron';

import { logger } from '../../utils/logger';

type TrustedInvokeHandler<TArgs extends unknown[], TResult> = (
  event: IpcMainInvokeEvent,
  ...args: TArgs
) => Promise<TResult> | TResult;

const DEV_FRAME_URL_PATTERN = /^https?:\/\/(?:localhost|127\.0\.0\.1):\d+\/?/i;

function isAllowedFrameUrl(frameUrl: string): boolean {
  return frameUrl.startsWith('file://') || DEV_FRAME_URL_PATTERN.test(frameUrl);
}

export function assertTrustedRendererCall(event: IpcMainInvokeEvent, channel: string): void {
  const senderWindow = BrowserWindow.fromWebContents(event.sender);
  const senderFrame = event.senderFrame;
  const frameUrl = senderFrame?.url ?? '';

  if (!senderWindow || senderWindow.isDestroyed()) {
    logger.warn('Blocked IPC call from unknown webContents window', { channel, frameUrl });
    throw new Error('Unauthorized IPC caller');
  }

  if (!senderFrame || senderFrame !== event.sender.mainFrame) {
    logger.warn('Blocked IPC call from non-main frame', { channel, frameUrl });
    throw new Error('Unauthorized IPC caller');
  }

  if (!isAllowedFrameUrl(frameUrl)) {
    logger.warn('Blocked IPC call from untrusted frame URL', { channel, frameUrl });
    throw new Error('Unauthorized IPC caller');
  }
}

export function handleFromTrustedRenderer<TArgs extends unknown[], TResult>(
  channel: string,
  handler: TrustedInvokeHandler<TArgs, TResult>
): void {
  ipcMain.handle(channel, async (event, ...args: TArgs) => {
    assertTrustedRendererCall(event, channel);
    return handler(event, ...args);
  });
}
