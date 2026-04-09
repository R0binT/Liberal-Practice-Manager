/**
 * Keeps legacy `.dark-mode` (CSS variable overrides) and Tailwind `dark` in sync on <html>.
 */
export function applyDarkModeToDocument(enabled: boolean): void {
  const root = document.documentElement;
  if (enabled) {
    root.classList.add('dark-mode', 'dark');
  } else {
    root.classList.remove('dark-mode', 'dark');
  }
  window.dispatchEvent(
    new CustomEvent<{ enabled: boolean }>('dark-mode-changed', { detail: { enabled } })
  );
}
