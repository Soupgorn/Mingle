import { updateProfile, validatedAvatar } from '@/lib/server/profile';
import { route } from '@/lib/server/request';

export const POST = route(async ({ db, input, userId }) =>
  updateProfile(db, userId, { avatar: validatedAvatar(input.avatar) }),
);
