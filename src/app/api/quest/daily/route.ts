import { HttpError, checkDatabase } from '@/lib/server/auth';
import { route, rpc } from '@/lib/server/request';

export const GET = route(async ({ db, userId }) => {
  const day = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const { data, error } = await db.from('daily_quest_progress')
    .select('own_message,peer_message,claimed_at').eq('user_id', userId).eq('quest_date', day).maybeSingle();
  checkDatabase(error);
  const own = Boolean(data?.own_message);
  const peer = Boolean(data?.peer_message);
  return { own, peer, complete: own && peer, claimed: Boolean(data?.claimed_at), reward: 300 };
});

export const POST = route(async ({ db, userId }) => {
  try { return { claim: await rpc(db, 'claim_daily_quest', { p_user: userId }) }; }
  catch (error) {
    if (error instanceof Error && error.message.includes('quest-not-ready')) throw new HttpError(409, 'quest-not-ready');
    if (error instanceof Error && error.message.includes('quest-already-claimed')) throw new HttpError(409, 'quest-already-claimed');
    throw error;
  }
});
