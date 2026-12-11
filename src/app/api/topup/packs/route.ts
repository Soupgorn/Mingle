import { checkDatabase } from '@/lib/server/auth';
import { route } from '@/lib/server/request';

const packs = [
  { id: 'pack-100', coins: 100, amount_thb: 35 },
  { id: 'pack-330', coins: 330, amount_thb: 99 },
  { id: 'pack-700', coins: 700, amount_thb: 199 },
];

export const GET = route(async ({ db, userId }) => {
  const { data: wallet, error } = await db.from('wallets').select('balance').eq('user_id', userId).maybeSingle();
  checkDatabase(error);
  return { packs, balance: wallet?.balance ?? 0 };
});
