import crypto from 'node:crypto';

import argon2 from 'argon2';

import { config } from './config.js';
import type { VerifyTokenPayload } from './types.js';

const base64Url = (buffer: Buffer): string =>
  buffer
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');

const signHmac = (value: string): string =>
  base64Url(crypto.createHmac('sha256', config.LICENSE_SIGNING_KEY).update(value).digest());

export const sha256 = (value: string): string =>
  crypto.createHash('sha256').update(value, 'utf8').digest('hex');

export const hashLicenseKey = async (licenseKey: string): Promise<string> =>
  argon2.hash(licenseKey, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

export const verifyLicenseKeyHash = async (
  licenseKey: string,
  hash: string
): Promise<boolean> => argon2.verify(hash, licenseKey);

export const issueSignedToken = (payload: Omit<VerifyTokenPayload, 'exp'>): string => {
  const exp = Math.floor(Date.now() / 1000) + config.TOKEN_TTL_SECONDS;
  const fullPayload: VerifyTokenPayload = { ...payload, exp };
  const encodedPayload = base64Url(Buffer.from(JSON.stringify(fullPayload), 'utf8'));
  const signature = signHmac(encodedPayload);
  return `${encodedPayload}.${signature}`;
};

export const verifySignedToken = (token: string): VerifyTokenPayload | null => {
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [encodedPayload, signature] = parts;
  const expectedSignature = signHmac(encodedPayload);
  const expectedBuffer = Buffer.from(expectedSignature, 'utf8');
  const signatureBuffer = Buffer.from(signature, 'utf8');
  if (
    expectedBuffer.length !== signatureBuffer.length ||
    !crypto.timingSafeEqual(expectedBuffer, signatureBuffer)
  ) {
    return null;
  }
  const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as
    | VerifyTokenPayload
    | undefined;
  if (!payload || payload.exp < Math.floor(Date.now() / 1000)) {
    return null;
  }
  return payload;
};
