import { checkBan, selectedInterests, selectedLocation } from '@/lib/server/queue';
import { route, rpc } from '@/lib/server/request';

export const POST = route(async ({ db, input, userId }) => {
  const location = selectedLocation(input.location);
  const interests = selectedInterests(input.interests);
  await checkBan(db, userId);
  return rpc(db, 'find_match', { p_user: userId, p_location: location, p_interests: interests });
});
