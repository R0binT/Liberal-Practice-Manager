export const showItemInFolder = async (filePath: string): Promise<void> =>
  window.electronAPI.shell.showItemInFolder(filePath);

export const focusMainWindow = async (): Promise<void> =>
  window.electronAPI.shell.focusMainWindow();
