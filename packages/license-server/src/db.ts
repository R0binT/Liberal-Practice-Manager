import { Pool } from 'pg';

import { config } from './config.js';

export const pool = new Pool({
  connectionString: config.DATABASE_URL,
});

export const runMigrations = async (): Promise<void> => {
  await pool.query(`
    CREATE EXTENSION IF NOT EXISTS pgcrypto;

    CREATE TABLE IF NOT EXISTS customers (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email TEXT NOT NULL UNIQUE,
      stripe_customer_id TEXT UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS licenses (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      license_key_hash TEXT NOT NULL UNIQUE,
      license_key_prefix TEXT NOT NULL,
      plan TEXT NOT NULL CHECK (plan IN ('pro')),
      payment_model TEXT NOT NULL CHECK (payment_model IN ('lifetime')),
      status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'revoked', 'expired')),
      max_devices INTEGER NOT NULL DEFAULT 1,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_licenses_customer_id ON licenses(customer_id);
    CREATE INDEX IF NOT EXISTS idx_licenses_status ON licenses(status);
    CREATE INDEX IF NOT EXISTS idx_licenses_prefix ON licenses(license_key_prefix);

    CREATE TABLE IF NOT EXISTS license_activations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      license_id UUID NOT NULL REFERENCES licenses(id) ON DELETE CASCADE,
      device_fingerprint_hash TEXT NOT NULL,
      activated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      is_current BOOLEAN NOT NULL DEFAULT TRUE
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_license_activations_license_device
      ON license_activations(license_id, device_fingerprint_hash);
    CREATE INDEX IF NOT EXISTS idx_license_activations_license_id
      ON license_activations(license_id);
    CREATE INDEX IF NOT EXISTS idx_license_activations_is_current
      ON license_activations(is_current);

    CREATE TABLE IF NOT EXISTS payments (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      stripe_session_id TEXT UNIQUE,
      stripe_payment_intent_id TEXT,
      amount INTEGER NOT NULL,
      currency TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('paid', 'failed', 'pending')),
      customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      license_id UUID REFERENCES licenses(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_payments_customer_id ON payments(customer_id);

    CREATE TABLE IF NOT EXISTS audit_events (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      event_type TEXT NOT NULL,
      license_id UUID REFERENCES licenses(id) ON DELETE SET NULL,
      customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
      metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_audit_events_created_at ON audit_events(created_at DESC);
  `);
};
