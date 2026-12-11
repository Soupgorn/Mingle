import { checkBan, selectedLocation } from '@/lib/server/queue';
import { route, rpc } from '@/lib/server/request';

export const POST = route(async ({ db, input, userId }) => {
  const location = selectedLocation(input.location);
  await checkBan(db, userId);
  return rpc(db, 'move_and_match', { p_user: userId, p_location: location });
});
