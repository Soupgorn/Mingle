import { checkDatabase, HttpError } from '@/lib/server/auth';
import { route } from '@/lib/server/request';

export const POST = route(async ({ db, userId }) => {
  const { data: current, error: currentError } = await db.from('profiles').select('safety_ack_at').eq('id', userId).maybeSingle();
  checkDatabase(currentError);
  if (!current) throw new HttpError(404, 'profile-not-found');
  if (current.safety_ack_at) return { safety_ack_at: current.safety_ack_at };

  const { data: updated, error } = await db.from('profiles').update({ safety_ack_at: new Date().toISOString() })
    .eq('id', userId).is('safety_ack_at', null).select('safety_ack_at').maybeSingle();
  checkDatabase(error);
  if (updated?.safety_ack_at) return { safety_ack_at: updated.safety_ack_at };
  const { data: afterRetry, error: retryError } = await db.from('profiles').select('safety_ack_at').eq('id', userId).maybeSingle();
  checkDatabase(retryError);
  if (afterRetry?.safety_ack_at) return { safety_ack_at: afterRetry.safety_ack_at };
  throw new HttpError(404, 'profile-not-found');
});
