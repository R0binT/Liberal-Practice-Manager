import { pool } from '../db.js';
import { generateLicenseKey } from '../license-key.js';
import { hashLicenseKey, issueSignedToken, sha256, verifyLicenseKeyHash, verifySignedToken } from '../security.js';
import type { ActivationRecord, CustomerRecord, LicenseRecord, VerifyTokenPayload } from '../types.js';

interface ActivateResult {
  readonly status: 'ok' | 'device_limit_reached' | 'invalid_key' | 'inactive_license';
  readonly token?: string;
}

interface VerifyResult {
  readonly status: 'ok' | 'invalid' | 'revoked' | 'device_mismatch';
  readonly token?: string;
}

const mapCustomer = (row: Record<string, unknown>): CustomerRecord => ({
  id: row.id as string,
  email: row.email as string,
  stripeCustomerId: (row.stripe_customer_id as string | null) ?? null,
});

const mapLicense = (row: Record<string, unknown>): LicenseRecord => ({
  id: row.id as string,
  customerId: row.customer_id as string,
  plan: 'pro',
  status: row.status as LicenseRecord['status'],
  paymentModel: 'lifetime',
  maxDevices: row.max_devices as number,
  licenseKeyPrefix: row.license_key_prefix as string,
});

const mapActivation = (row: Record<string, unknown>): ActivationRecord => ({
  id: row.id as string,
  licenseId: row.license_id as string,
  deviceFingerprintHash: row.device_fingerprint_hash as string,
  isCurrent: row.is_current as boolean,
});

export const ensureCustomer = async (
  email: string,
  stripeCustomerId: string | null
): Promise<CustomerRecord> => {
  const upserted = await pool.query(
    `
      INSERT INTO customers(email, stripe_customer_id)
      VALUES ($1, $2)
      ON CONFLICT(email)
      DO UPDATE SET stripe_customer_id = COALESCE(EXCLUDED.stripe_customer_id, customers.stripe_customer_id)
      RETURNING *
    `,
    [email, stripeCustomerId]
  );
  return mapCustomer(upserted.rows[0] as Record<string, unknown>);
};

export const createPaidLicense = async (customerId: string): Promise<{ key: string; license: LicenseRecord }> => {
  const generated = generateLicenseKey();
  const hash = await hashLicenseKey(generated.clearKey);
  const result = await pool.query(
    `
      INSERT INTO licenses(customer_id, license_key_hash, license_key_prefix, plan, payment_model, status, max_devices)
      VALUES ($1, $2, $3, 'pro', 'lifetime', 'active', 1)
      RETURNING *
    `,
    [customerId, hash, generated.keyPrefix]
  );
  await insertAuditEvent('license.created', {
    customerId,
    licenseId: (result.rows[0] as Record<string, unknown>).id as string,
    metadata: { keyPrefix: generated.keyPrefix },
  });
  return { key: generated.clearKey, license: mapLicense(result.rows[0] as Record<string, unknown>) };
};

const listLicensesForActivation = async (): Promise<LicenseRecord[]> => {
  const result = await pool.query(`SELECT * FROM licenses WHERE status = 'active'`);
  return result.rows.map((row: unknown) => mapLicense(row as Record<string, unknown>));
};

const getLicenseHashById = async (licenseId: string): Promise<string | null> => {
  const result = await pool.query(`SELECT license_key_hash FROM licenses WHERE id = $1`, [licenseId]);
  if (result.rowCount === 0) {
    return null;
  }
  return (result.rows[0] as Record<string, unknown>).license_key_hash as string;
};

const listActiveActivations = async (licenseId: string): Promise<ActivationRecord[]> => {
  const result = await pool.query(
    `SELECT * FROM license_activations WHERE license_id = $1 AND is_current = true`,
    [licenseId]
  );
  return result.rows.map((row: unknown) => mapActivation(row as Record<string, unknown>));
};

const touchActivation = async (activationId: string): Promise<void> => {
  await pool.query(`UPDATE license_activations SET last_seen_at = NOW() WHERE id = $1`, [activationId]);
};

const createActivation = async (licenseId: string, deviceFingerprintHash: string): Promise<void> => {
  await pool.query(
    `
      INSERT INTO license_activations (license_id, device_fingerprint_hash, is_current)
      VALUES ($1, $2, true)
      ON CONFLICT (license_id, device_fingerprint_hash)
      DO UPDATE SET is_current = true, last_seen_at = NOW()
    `,
    [licenseId, deviceFingerprintHash]
  );
};

const buildToken = (licenseId: string, deviceFingerprintHash: string): string =>
  issueSignedToken({
    licenseId,
    tier: 'pro',
    paymentModel: 'lifetime',
    deviceBinding: deviceFingerprintHash,
    keyVersion: 'v1',
  });

export const activateLicense = async (
  licenseKey: string,
  deviceFingerprint: string
): Promise<ActivateResult> => {
  const candidateLicenses = await listLicensesForActivation();
  let matchedLicense: LicenseRecord | null = null;
  for (const license of candidateLicenses) {
    const hash = await getLicenseHashById(license.id);
    if (!hash) {
      continue;
    }
    if (await verifyLicenseKeyHash(licenseKey, hash)) {
      matchedLicense = license;
      break;
    }
  }
  if (!matchedLicense) {
    return { status: 'invalid_key' };
  }
  if (matchedLicense.status !== 'active') {
    return { status: 'inactive_license' };
  }
  const deviceHash = sha256(deviceFingerprint);
  const activeDevices = await listActiveActivations(matchedLicense.id);
  const existingDevice = activeDevices.find(activation => activation.deviceFingerprintHash === deviceHash);
  if (existingDevice) {
    await touchActivation(existingDevice.id);
    return { status: 'ok', token: buildToken(matchedLicense.id, deviceHash) };
  }
  if (activeDevices.length >= matchedLicense.maxDevices) {
    return { status: 'device_limit_reached' };
  }
  await createActivation(matchedLicense.id, deviceHash);
  await insertAuditEvent('license.activated', {
    customerId: matchedLicense.customerId,
    licenseId: matchedLicense.id,
    metadata: { deviceHash },
  });
  return { status: 'ok', token: buildToken(matchedLicense.id, deviceHash) };
};

export const verifyLicense = async (token: string, deviceFingerprint: string): Promise<VerifyResult> => {
  const payload = verifySignedToken(token);
  if (!payload) {
    return { status: 'invalid' };
  }
  const deviceHash = sha256(deviceFingerprint);
  if (payload.deviceBinding !== deviceHash) {
    return { status: 'device_mismatch' };
  }
  const license = await pool.query(`SELECT * FROM licenses WHERE id = $1`, [payload.licenseId]);
  if (license.rowCount === 0) {
    return { status: 'invalid' };
  }
  const licenseRow = mapLicense(license.rows[0] as Record<string, unknown>);
  if (licenseRow.status !== 'active') {
    return { status: 'revoked' };
  }
  const activation = await pool.query(
    `SELECT * FROM license_activations WHERE license_id = $1 AND device_fingerprint_hash = $2 AND is_current = true`,
    [licenseRow.id, deviceHash]
  );
  if (activation.rowCount === 0) {
    return { status: 'device_mismatch' };
  }
  await touchActivation((activation.rows[0] as Record<string, unknown>).id as string);
  return { status: 'ok', token: buildToken(licenseRow.id, deviceHash) };
};

export const revokeLicense = async (licenseId: string): Promise<void> => {
  await pool.query(`UPDATE licenses SET status = 'revoked', updated_at = NOW() WHERE id = $1`, [licenseId]);
  await pool.query(`UPDATE license_activations SET is_current = false WHERE license_id = $1`, [licenseId]);
  await insertAuditEvent('license.revoked', { licenseId, customerId: null, metadata: {} });
};

export const resolveTokenPayload = (token: string): VerifyTokenPayload | null => verifySignedToken(token);

export const insertPayment = async (params: {
  stripeSessionId: string;
  stripePaymentIntentId: string | null;
  amount: number;
  currency: string;
  status: 'paid' | 'failed' | 'pending';
  customerId: string;
  licenseId: string;
}): Promise<void> => {
  await pool.query(
    `
      INSERT INTO payments (stripe_session_id, stripe_payment_intent_id, amount, currency, status, customer_id, license_id)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (stripe_session_id) DO NOTHING
    `,
    [
      params.stripeSessionId,
      params.stripePaymentIntentId,
      params.amount,
      params.currency,
      params.status,
      params.customerId,
      params.licenseId,
    ]
  );
};

export const insertAuditEvent = async (eventType: string, params: {
  licenseId: string | null;
  customerId: string | null;
  metadata: Record<string, unknown>;
}): Promise<void> => {
  await pool.query(
    `
      INSERT INTO audit_events(event_type, license_id, customer_id, metadata_json)
      VALUES ($1, $2, $3, $4::jsonb)
    `,
    [eventType, params.licenseId, params.customerId, JSON.stringify(params.metadata)]
  );
};
