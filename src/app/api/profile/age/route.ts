import { HttpError } from '@/lib/server/auth';
import { readProfile, updateProfile } from '@/lib/server/profile';
import { route } from '@/lib/server/request';

export const POST = route(async ({ db, userId }) => {
  const profile = await readProfile(db, userId);
  if (!profile) throw new HttpError(404, 'profile-not-found');
  if (profile.age_confirmed_at) return { profile };
  return updateProfile(db, userId, { age_confirmed_at: new Date().toISOString() });
});
