import { checkDatabase } from '@/lib/server/auth';
import { defaultAlias, readProfile, validatedAvatar } from '@/lib/server/profile';
import { route } from '@/lib/server/request';

export const POST = route(async ({ db, input, userId }) => {
  const existing = await readProfile(db, userId);
  if (existing) return { profile: existing };
  const avatar = input.avatar === undefined ? validatedAvatar({}) : validatedAvatar(input.avatar);
  const { error } = await db.from('profiles').upsert(
    { id: userId, alias: defaultAlias(), avatar },
    { onConflict: 'id', ignoreDuplicates: true },
  );
  checkDatabase(error);
  return { profile: await readProfile(db, userId) };
}, { checkTab: false });
