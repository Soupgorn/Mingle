import { checkDatabase, HttpError } from '@/lib/server/auth';
import { defaultAlias, readProfile, validatedAlias, validatedAvatar, validatedRegistrationAvatar } from '@/lib/server/profile';
import { route } from '@/lib/server/request';

export const POST = route(async ({ db, input, userId }) => {
  if (input.expectedUserId !== undefined && input.expectedUserId !== userId) {
    throw new HttpError(409, 'registration-session-changed');
  }
  const existing = await readProfile(db, userId);
  if (existing) return { profile: existing };
  const registering = input.alias !== undefined;
  const hasBase = input.avatar != null && typeof input.avatar === 'object' && 'base' in input.avatar;
  const alias = registering ? validatedAlias(input.alias) : defaultAlias();
  const avatar = registering || hasBase
    ? validatedRegistrationAvatar(input.avatar, { legacyPreview: !registering })
    : validatedAvatar(input.avatar === undefined ? {} : input.avatar);
  const { error } = await db.from('profiles').upsert(
    { id: userId, alias, avatar },
    { onConflict: 'id', ignoreDuplicates: true },
  );
  checkDatabase(error);
  const profile = await readProfile(db, userId);
  if (!profile) throw new HttpError(404, 'profile-not-found');
  return { profile };
}, { checkTab: false });
