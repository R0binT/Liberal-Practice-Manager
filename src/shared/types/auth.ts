/**
 * Authentication types for GDPR-compliant access control
 */

export type AuthType = 'password' | 'pin';

/**
 * Authentication configuration stored in meta table
 */
export interface AuthConfig {
  type: AuthType;
  hash: string;           // scrypt hash of the password/PIN
  salt: string;           // base64 salt for password hashing
  encryptionSalt: string; // base64 salt for PBKDF2 key derivation
  canary: string;         // encrypted canary value to verify decryption key
}

/**
 * Input for setting up authentication for the first time
 */
export interface AuthSetupInput {
  type: AuthType;
  credential: string; // password or PIN
}

/**
 * Input for verifying authentication
 */
export interface AuthVerifyInput {
  credential: string;
}

/**
 * Input for changing authentication credentials
 */
export interface AuthChangeInput {
  currentCredential: string;
  newCredential: string;
  newType?: AuthType;
}

/**
 * Auth status response
 */
export interface AuthStatus {
  configured: boolean;
  type?: AuthType;
}
