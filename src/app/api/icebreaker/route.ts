import { HttpError } from '@/lib/server/auth';
import { openDeck } from '@/lib/server/icebreaker/room';
import { route, requireUuid } from '@/lib/server/request';

export const POST = route(async ({ db, input, userId }) => {
  const roomId = requireUuid(input.roomId, 'room-id');
  if (input.mode !== 'open' && input.mode !== 'more') throw new HttpError(422, 'invalid-mode');
  return openDeck(db, roomId, userId, input.mode);
});
