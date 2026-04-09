import crypto from 'node:crypto';

import express, { type Request, type Response } from 'express';
import helmet from 'helmet';
import Stripe from 'stripe';
import { z } from 'zod';

import { config } from './config.js';
import { runMigrations } from './db.js';
import {
  activateLicense,
  createPaidLicense,
  ensureCustomer,
  insertAuditEvent,
  insertPayment,
  resolveTokenPayload,
  revokeLicense,
  verifyLicense,
} from './services/license-service.js';
import { createCheckoutSession, stripe } from './services/stripe-service.js';

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const rateLimitState = new Map<string, RateLimitEntry>();

const getRateLimitKey = (req: Request): string =>
  req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() || req.ip || 'unknown';

const checkRateLimit = (key: string, max: number): boolean => {
  const now = Date.now();
  const existing = rateLimitState.get(key);
  if (!existing || existing.resetAt < now) {
    rateLimitState.set(key, { count: 1, resetAt: now + config.RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (existing.count >= max) {
    return false;
  }
  existing.count += 1;
  return true;
};

const jsonParser = express.json({ limit: '1mb' });
const rawStripeParser = express.raw({ type: 'application/json', limit: '1mb' });

const checkoutSchema = z.object({
  email: z.string().email(),
});

const activateSchema = z.object({
  licenseKey: z.string().min(10),
  deviceFingerprint: z.string().min(8),
  appVersion: z.string().min(1),
});

const verifySchema = z.object({
  token: z.string().min(10),
  deviceFingerprint: z.string().min(8),
});

const adminRevokeSchema = z.object({
  licenseId: z.string().uuid(),
});

const createAdminApiMiddleware = () => (req: Request, res: Response, next: () => void): void => {
  if (!config.ADMIN_API_KEY) {
    res.status(403).json({ error: 'ADMIN_DISABLED' });
    return;
  }
  const provided = req.headers['x-admin-api-key']?.toString() ?? '';
  const expected = config.ADMIN_API_KEY;
  const valid =
    provided.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(provided, 'utf8'), Buffer.from(expected, 'utf8'));
  if (!valid) {
    res.status(401).json({ error: 'UNAUTHORIZED' });
    return;
  }
  next();
};

export const buildServer = async (): Promise<express.Express> => {
  await runMigrations();
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({ ok: true });
  });

  app.post('/v1/billing/checkout-session', jsonParser, async (req: Request, res: Response) => {
    const parsed = checkoutSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'INVALID_INPUT' });
      return;
    }
    const result = await createCheckoutSession(parsed.data.email);
    res.status(200).json(result);
  });

  app.post('/v1/billing/stripe-webhook', rawStripeParser, async (req: Request, res: Response) => {
    const signature = req.headers['stripe-signature'];
    if (!signature || typeof signature !== 'string') {
      res.status(400).json({ error: 'MISSING_SIGNATURE' });
      return;
    }
    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(req.body, signature, config.STRIPE_WEBHOOK_SECRET);
    } catch (error) {
      res.status(400).json({ error: 'INVALID_SIGNATURE', message: (error as Error).message });
      return;
    }

    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session;
      const email = session.customer_details?.email ?? session.customer_email;
      if (!email) {
        res.status(400).json({ error: 'EMAIL_REQUIRED' });
        return;
      }
      const stripeCustomerId =
        typeof session.customer === 'string' ? session.customer : session.customer?.id ?? null;
      const customer = await ensureCustomer(email, stripeCustomerId);
      const { key, license } = await createPaidLicense(customer.id);
      await insertPayment({
        stripeSessionId: session.id,
        stripePaymentIntentId:
          typeof session.payment_intent === 'string' ? session.payment_intent : null,
        amount: session.amount_total ?? 0,
        currency: session.currency ?? 'eur',
        status: 'paid',
        customerId: customer.id,
        licenseId: license.id,
      });
      await insertAuditEvent('billing.payment_succeeded', {
        customerId: customer.id,
        licenseId: license.id,
        metadata: { stripeSessionId: session.id, keyPrefix: license.licenseKeyPrefix },
      });
      // TODO: send email through your existing transactional email provider.
      console.info(`[license] Generated key for ${email}: ${key}`);
    }

    res.status(200).json({ received: true });
  });

  app.post('/v1/licenses/activate', jsonParser, async (req: Request, res: Response) => {
    const key = `activate:${getRateLimitKey(req)}`;
    if (!checkRateLimit(key, config.RATE_LIMIT_MAX_ACTIVATE)) {
      res.status(429).json({ error: 'RATE_LIMITED' });
      return;
    }
    const parsed = activateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'INVALID_INPUT' });
      return;
    }
    const result = await activateLicense(parsed.data.licenseKey, parsed.data.deviceFingerprint);
    if (result.status === 'invalid_key') {
      res.status(401).json({ error: 'INVALID_LICENSE_KEY' });
      return;
    }
    if (result.status === 'inactive_license') {
      res.status(403).json({ error: 'INACTIVE_LICENSE' });
      return;
    }
    if (result.status === 'device_limit_reached') {
      res.status(409).json({ error: 'DEVICE_LIMIT_REACHED' });
      return;
    }
    res.status(200).json({
      token: result.token,
      tier: 'pro',
      paymentModel: 'lifetime',
      isEnforcementEnabled: true,
    });
  });

  app.post('/v1/licenses/verify', jsonParser, async (req: Request, res: Response) => {
    const key = `verify:${getRateLimitKey(req)}`;
    if (!checkRateLimit(key, config.RATE_LIMIT_MAX_VERIFY)) {
      res.status(429).json({ error: 'RATE_LIMITED' });
      return;
    }
    const parsed = verifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'INVALID_INPUT' });
      return;
    }
    const result = await verifyLicense(parsed.data.token, parsed.data.deviceFingerprint);
    if (result.status === 'ok') {
      const payload = resolveTokenPayload(result.token ?? '');
      res.status(200).json({
        token: result.token,
        tier: payload?.tier ?? 'pro',
        paymentModel: payload?.paymentModel ?? 'lifetime',
      });
      return;
    }
    const httpStatus = result.status === 'revoked' ? 403 : 401;
    res.status(httpStatus).json({ error: result.status.toUpperCase() });
  });

  app.post(
    '/v1/licenses/admin/revoke',
    jsonParser,
    createAdminApiMiddleware(),
    async (req: Request, res: Response) => {
      const parsed = adminRevokeSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'INVALID_INPUT' });
        return;
      }
      await revokeLicense(parsed.data.licenseId);
      res.status(200).json({ ok: true });
    }
  );

  return app;
};
