import type { ViewName } from './common';

export const CommercialFeatureKey = {
  CORE_PATIENTS: 'core-patients',
  CORE_APPOINTMENTS: 'core-appointments',
  ADVANCED_BILLING: 'advanced-billing',
  ADVANCED_QUOTES: 'advanced-quotes',
  ADVANCED_ANALYTICS: 'advanced-analytics',
  ADVANCED_EXPORTS: 'advanced-exports',
  ADVANCED_SYNC: 'advanced-sync',
  ADVANCED_GDPR: 'advanced-gdpr',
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
}

export const VIEW_FEATURE_REQUIREMENTS: Readonly<Partial<Record<ViewName, CommercialFeatureKey>>> = {
  billing: CommercialFeatureKey.ADVANCED_BILLING,
  quotes: CommercialFeatureKey.ADVANCED_QUOTES,
  'quotes-history': CommercialFeatureKey.ADVANCED_QUOTES,
  'invoice-history': CommercialFeatureKey.ADVANCED_BILLING,
  'monthly-revenue': CommercialFeatureKey.ADVANCED_ANALYTICS,
  settings: CommercialFeatureKey.ADVANCED_EXPORTS,
  'email-config': CommercialFeatureKey.ADVANCED_SYNC,
  gdpr: CommercialFeatureKey.ADVANCED_GDPR,
} as const;
