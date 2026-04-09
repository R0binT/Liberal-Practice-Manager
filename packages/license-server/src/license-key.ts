import crypto from 'node:crypto';

const LICENSE_PREFIX = 'LPM';

export interface GeneratedLicenseKey {
  readonly clearKey: string;
  readonly keyPrefix: string;
}

const randomSegment = (size: number): string => crypto.randomBytes(size).toString('hex').toUpperCase();

export const generateLicenseKey = (): GeneratedLicenseKey => {
  const partA = randomSegment(3);
  const partB = randomSegment(3);
  const partC = randomSegment(3);
  const clearKey = `${LICENSE_PREFIX}-${partA}-${partB}-${partC}`;
  return {
    clearKey,
    keyPrefix: `${LICENSE_PREFIX}-${partA}`,
  };
};
