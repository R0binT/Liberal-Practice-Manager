import Stripe from 'stripe';

import { config } from '../config.js';

export const stripe = new Stripe(config.STRIPE_SECRET_KEY);

export const createCheckoutSession = async (email: string): Promise<{ url: string; sessionId: string }> => {
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    customer_email: email,
    line_items: [
      {
        price: config.STRIPE_PRICE_ID_PRO_LIFETIME,
        quantity: 1,
      },
    ],
    success_url: `${config.APP_PUBLIC_BASE_URL}/license/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${config.APP_PUBLIC_BASE_URL}/license/cancelled`,
    metadata: {
      product: 'lpm-pro-lifetime',
    },
  });
  if (!session.url) {
    throw new Error('Stripe checkout session URL missing');
  }
  return { url: session.url, sessionId: session.id };
};
