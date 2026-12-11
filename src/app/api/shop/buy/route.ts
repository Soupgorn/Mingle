import { route, requireString, rpc } from '@/lib/server/request';

export const POST = route(async ({ db, input, userId }) => {
  const itemId = requireString(input.itemId, 'item-id');
  const purchase = await rpc(db, 'buy_item', { p_user: userId, p_item: itemId });
  return { purchase };
});
