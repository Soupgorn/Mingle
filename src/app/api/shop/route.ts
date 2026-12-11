import { route } from '@/lib/server/request';
import { checkDatabase } from '@/lib/server/auth';

export const GET = route(async ({ db, userId }) => {
  const [{ data: items, error: itemsError }, { data: wallet, error: walletError },
    { data: inventory, error: inventoryError }, { data: profile, error: profileError }] = await Promise.all([
    db.from('items').select('id,slot,name,image,price_coins,source').eq('active', true).order('slot').order('id'),
    db.from('wallets').select('balance').eq('user_id', userId).maybeSingle(),
    db.from('inventory').select('item_id').eq('user_id', userId),
    db.from('profiles').select('avatar').eq('id', userId).maybeSingle(),
  ]);
  checkDatabase(itemsError);
  checkDatabase(walletError);
  checkDatabase(inventoryError);
  checkDatabase(profileError);
  const owned = new Set(inventory?.map(item => item.item_id) ?? []);
  const avatar = profile?.avatar ?? {};
  return {
    items: (items ?? []).map(item => ({
      ...item,
      owned: item.source === 'free' || owned.has(item.id),
      equipped: avatar[item.slot] === item.id,
    })),
    balance: wallet?.balance ?? 0,
  };
});
