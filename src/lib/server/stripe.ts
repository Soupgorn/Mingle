import 'server-only';
import Stripe from 'stripe';
import { HttpError } from './auth';

let client: Stripe | undefined;

export function stripeClient(): Stripe {
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) throw new HttpError(503, 'service-unconfigured');
  client ??= new Stripe(secret);
  return client;
}
