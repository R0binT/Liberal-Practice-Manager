import test from 'node:test';
import assert from 'node:assert/strict';

process.env.DATABASE_URL = process.env.DATABASE_URL ?? 'postgres://local/test';
process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY ?? 'sk_test_dummy';
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET ?? 'whsec_dummy';
process.env.STRIPE_PRICE_ID_PRO_LIFETIME = process.env.STRIPE_PRICE_ID_PRO_LIFETIME ?? 'price_dummy';
process.env.APP_PUBLIC_BASE_URL = process.env.APP_PUBLIC_BASE_URL ?? 'https://example.com';
process.env.LICENSE_SIGNING_KEY =
  process.env.LICENSE_SIGNING_KEY ?? '01234567890123456789012345678901';

test('sha256 returns stable digest', async () => {
  const { sha256 } = await import('../security.js');
  const digestA = sha256('device-1');
  const digestB = sha256('device-1');
  assert.equal(digestA, digestB);
  assert.equal(digestA.length, 64);
});

test('signed token can be verified', async () => {
  const { issueSignedToken, sha256, verifySignedToken } = await import('../security.js');
  const token = issueSignedToken({
    licenseId: '00000000-0000-4000-8000-000000000001',
    tier: 'pro',
    paymentModel: 'lifetime',
    deviceBinding: sha256('fingerprint'),
    keyVersion: 'v1',
  });
  const payload = verifySignedToken(token);
  assert.ok(payload);
  assert.equal(payload?.tier, 'pro');
});
