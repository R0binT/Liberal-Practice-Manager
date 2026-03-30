/**
 * Keeps legacy `.dark-mode` (CSS variable overrides) and Tailwind `dark` in sync on <html>.
 */
export function applyDarkModeToDocument(enabled: boolean): void {
  const root = document.documentElement;
  if (enabled) {
    root.classList.add('dark-mode', 'dark');
    return;
  }
  root.classList.remove('dark-mode', 'dark');
}
