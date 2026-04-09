export type LicenseStatus = 'pending' | 'active' | 'revoked' | 'expired';
export type PaymentStatus = 'paid' | 'failed' | 'pending';

export interface CustomerRecord {
  readonly id: string;
  readonly email: string;
  readonly stripeCustomerId: string | null;
}

export interface LicenseRecord {
  readonly id: string;
  readonly customerId: string;
  readonly plan: 'pro';
  readonly status: LicenseStatus;
  readonly paymentModel: 'lifetime';
  readonly maxDevices: number;
  readonly licenseKeyPrefix: string;
}

export interface ActivationRecord {
  readonly id: string;
  readonly licenseId: string;
  readonly deviceFingerprintHash: string;
  readonly isCurrent: boolean;
}

export interface VerifyTokenPayload {
  readonly licenseId: string;
  readonly tier: 'pro';
  readonly paymentModel: 'lifetime';
  readonly deviceBinding: string;
  readonly keyVersion: string;
  readonly exp: number;
}
