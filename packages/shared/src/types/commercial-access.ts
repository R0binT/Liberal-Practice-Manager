import type { ViewName } from './common';

export const CommercialFeatureKey = {
  CORE_PATIENTS: 'core-patients',
  CORE_APPOINTMENTS: 'core-appointments',
  ADVANCED_BILLING_HISTORY: 'advanced-billing-history',
  ADVANCED_QUOTES_HISTORY: 'advanced-quotes-history',
  ADVANCED_ANALYTICS: 'advanced-analytics',
  ADVANCED_EXPORTS: 'advanced-exports',
  ADVANCED_SYNC: 'advanced-sync',
} as const;

export type CommercialFeatureKey = (typeof CommercialFeatureKey)[keyof typeof CommercialFeatureKey];

export const CommercialTier = {
  FREE: 'free',
  PRO: 'pro',
} as const;

export type CommercialTier = (typeof CommercialTier)[keyof typeof CommercialTier];

export const CommercialPaymentModel = {
  NOT_CONFIGURED: 'not-configured',
  SUBSCRIPTION: 'subscription',
  LIFETIME: 'lifetime',
} as const;

export type CommercialPaymentModel =
  (typeof CommercialPaymentModel)[keyof typeof CommercialPaymentModel];

export interface CommercialAccessSnapshot {
  readonly tier: CommercialTier;
  readonly paymentModel: CommercialPaymentModel;
  readonly isEnforcementEnabled: boolean;
  readonly entitledFeatures: readonly CommercialFeatureKey[];
  readonly licenseToken?: string;
  readonly activatedAt?: string;
  readonly lastVerifiedAt?: string;
  readonly verificationSource?: 'local-preview' | 'license-server' | 'offline-dev-key';
}

export const VIEW_FEATURE_REQUIREMENTS: Readonly<Partial<Record<ViewName, CommercialFeatureKey>>> = {
  'quotes-history': CommercialFeatureKey.ADVANCED_QUOTES_HISTORY,
  'invoice-history': CommercialFeatureKey.ADVANCED_BILLING_HISTORY,
  'monthly-revenue': CommercialFeatureKey.ADVANCED_ANALYTICS,
  'email-config': CommercialFeatureKey.ADVANCED_SYNC,
  reminders: CommercialFeatureKey.ADVANCED_SYNC,
} as const;
