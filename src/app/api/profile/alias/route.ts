import { checkDatabase, HttpError } from '@/lib/server/auth';
import { updateProfile, validatedAlias } from '@/lib/server/profile';
import { route } from '@/lib/server/request';

export const POST = route(async ({ db, input, userId }) => {
  const alias = validatedAlias(input.alias);
  const { data, error } = await db.from('room_members').select('room_id')
    .eq('user_id', userId).is('left_at', null).limit(1);
  checkDatabase(error);
  if (data?.length) throw new HttpError(409, 'in-room');
  return updateProfile(db, userId, { alias });
});
