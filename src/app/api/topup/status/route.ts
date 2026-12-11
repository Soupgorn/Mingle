import { checkDatabase, HttpError } from '@/lib/server/auth';
import { route } from '@/lib/server/request';

export const GET = route(async ({ db, userId, request }) => {
  const sessionId = new URL(request.url).searchParams.get('session_id');
  if (!sessionId || !/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId)) {
    throw new HttpError(422, 'invalid-session-id');
  }

  const { data: topup, error: topupError } = await db.from('topups')
    .select('status').eq('stripe_session_id', sessionId).eq('user_id', userId).maybeSingle();
  checkDatabase(topupError);
  if (topup?.status !== 'paid') return { status: 'pending' as const };

  const { data: wallet, error: walletError } = await db.from('wallets')
    .select('balance').eq('user_id', userId).maybeSingle();
  checkDatabase(walletError);
  return { status: 'paid' as const, balance: wallet?.balance ?? 0 };
});
