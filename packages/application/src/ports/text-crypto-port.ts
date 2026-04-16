/**
 * Symmetric helpers for small meta fields (e.g. email custom signature at rest).
 */
export type TextCryptoPort = {
  readonly encrypt: (plainText: string) => string;
  readonly decrypt: (cipherText: string) => string;
};
