import AsyncStorage from '@react-native-async-storage/async-storage';

const OPTIONAL_APP_PASSPHRASE_KEY = 'mobile-optional-app-passphrase-v1';

/**
 * Interim UX only (ADR 0007 debt): storing a passphrase here does **not** encrypt the SQLite database.
 * It adds an extra prompt after device biometrics before showing patient data.
 */
export const loadOptionalAppPassphrase = async (): Promise<string | null> => {
  const value = await AsyncStorage.getItem(OPTIONAL_APP_PASSPHRASE_KEY);
  if (value == null || value.trim() === '') {
    return null;
  }
  return value;
};

export const saveOptionalAppPassphrase = async (passphrase: string): Promise<void> => {
  const trimmed = passphrase.trim();
  if (trimmed === '') {
    await AsyncStorage.removeItem(OPTIONAL_APP_PASSPHRASE_KEY);
    return;
  }
  await AsyncStorage.setItem(OPTIONAL_APP_PASSPHRASE_KEY, trimmed);
};

export const clearOptionalAppPassphrase = async (): Promise<void> => {
  await AsyncStorage.removeItem(OPTIONAL_APP_PASSPHRASE_KEY);
};

export const verifyOptionalAppPassphrase = async (candidate: string): Promise<boolean> => {
  const stored = await loadOptionalAppPassphrase();
  if (stored == null) {
    return true;
  }
  return stored === candidate;
};