import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { checkDatabase, HttpError, serviceClient } from '@/lib/server/auth';
import { stripeClient } from '@/lib/server/stripe';

export const runtime = 'nodejs';

const packs = {
  'pack-100': { coins: 100, amountThb: 35 },
  'pack-330': { coins: 330, amountThb: 99 },
  'pack-700': { coins: 700, amountThb: 199 },
} as const;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function readRawBody(request: Request): Promise<string> {
  const reader = request.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 1_048_576) {
        await reader.cancel();
        throw new HttpError(413, 'request-too-large');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

export async function POST(request: Request) {
  let event: Stripe.Event;
  try {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret) throw new HttpError(503, 'service-unconfigured');
    const signature = request.headers.get('stripe-signature');
    if (!signature) throw new HttpError(400, 'missing-signature');
    event = stripeClient().webhooks.constructEvent(await readRawBody(request), signature, secret);
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.code }, error.status);
    return json({ error: 'invalid-signature' }, 400);
  }

  if (event.type !== 'checkout.session.completed') return json({ received: true });
  const session = event.data.object as Stripe.Checkout.Session;
  const metadata = session.metadata;
  const packId = metadata?.pack_id;
  if (session.mode !== 'payment' || session.payment_status !== 'paid' || !metadata?.user_id ||
      !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(metadata.user_id) ||
      !packId || !Object.hasOwn(packs, packId)) {
    return json({ error: 'invalid-checkout-session' }, 400);
  }
  const pack = packs[packId as keyof typeof packs];
  if (metadata.coins !== String(pack.coins) || metadata.amount_thb !== String(pack.amountThb) ||
      session.amount_total !== pack.amountThb * 100 || session.currency !== 'thb' ||
      session.client_reference_id !== metadata.user_id) {
    return json({ error: 'checkout-session-mismatch' }, 400);
  }

  try {
    const { error } = await serviceClient().rpc('credit_topup', {
      p_session_id: session.id,
      p_user: metadata.user_id,
      p_pack: packId,
      p_coins: pack.coins,
      p_amount_thb: pack.amountThb,
    });
    checkDatabase(error);
    return json({ received: true });
  } catch {
    return json({ error: 'credit-failed' }, 500);
  }
}
