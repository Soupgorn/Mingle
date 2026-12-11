import { updateProfile } from '@/lib/server/profile';
import { route, requireFlag } from '@/lib/server/request';

export const POST = route(async ({ db, input, userId }) =>
  updateProfile(db, userId, { ai_enabled: requireFlag(input.enabled, 'enabled') }),
);
