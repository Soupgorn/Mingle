import { route, requireString } from '@/lib/server/request';
import { HttpError } from '@/lib/server/auth';
import { stripeClient } from '@/lib/server/stripe';

const packs = {
  'pack-100': { coins: 100, amountThb: 35, label: '100 Mingle Coins' },
  'pack-330': { coins: 330, amountThb: 99, label: '330 Mingle Coins' },
  'pack-700': { coins: 700, amountThb: 199, label: '700 Mingle Coins' },
} as const;

export const GET = route(async () => ({
  packs: Object.entries(packs).map(([id, pack]) => ({ id, coins: pack.coins, amountThb: pack.amountThb })),
}));

export const POST = route(async ({ input, userId, request }) => {
  const packId = requireString(input.packId, 'pack-id');
  if (!Object.hasOwn(packs, packId)) throw new HttpError(422, 'invalid-pack');
  const pack = packs[packId as keyof typeof packs];
  const session = await stripeClient().checkout.sessions.create({
    mode: 'payment',
    client_reference_id: userId,
    line_items: [{
      quantity: 1,
      price_data: {
        currency: 'thb',
        unit_amount: pack.amountThb * 100,
        product_data: {
          name: pack.label,
          description: `Top up ${pack.coins} Mingle Coins`,
          metadata: { pack_id: packId, coins: String(pack.coins) },
        },
      },
    }],
    metadata: {
      user_id: userId,
      pack_id: packId,
      coins: String(pack.coins),
      amount_thb: String(pack.amountThb),
    },
    success_url: `${new URL(request.url).origin}/topup?success=1&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${new URL(request.url).origin}/topup?cancel=1`,
  });
  if (!session.url) throw new HttpError(502, 'checkout-unavailable');
  return { url: session.url, sessionId: session.id };
});
