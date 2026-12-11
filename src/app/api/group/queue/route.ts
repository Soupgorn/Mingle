import { HttpError } from '@/lib/server/auth';
import { checkBan, selectedInterests, selectedLocation } from '@/lib/server/queue';
import { route, rpc } from '@/lib/server/request';

export const POST = route(async ({ db, input, userId }) => {
  const location = selectedLocation(input.location);
  const interests = selectedInterests(input.interests);
  const size = input.size;
  if (size !== 3 && size !== 4 && size !== 5) throw new HttpError(422, 'bad-selection');
  await checkBan(db, userId);
  return rpc(db, 'find_group', { p_user: userId, p_location: location, p_interests: interests, p_size: size });
});
