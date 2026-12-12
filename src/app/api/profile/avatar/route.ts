import { patchAvatar, validatedAvatar, validatedAvatarPatch } from '@/lib/server/profile';
import { route } from '@/lib/server/request';

export const POST = route(async ({ db, input, userId }) => {
  const patch = input.avatarPatch === undefined
    ? validatedAvatar(input.avatar)
    : validatedAvatarPatch(input.avatarPatch);
  return patchAvatar(db, userId, patch);
});
