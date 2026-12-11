import { filterMessage } from '@/lib/filter';
import { HttpError } from '@/lib/server/auth';
import { route, rpc, requireString, requireUuid } from '@/lib/server/request';

export const POST = route(async ({ db, input, userId }) => {
  const roomId = requireUuid(input.roomId, 'room-id');
  const result = filterMessage(requireString(input.text, 'text'));
  if (!result.ok) throw new HttpError(422, result.error);
  const message = await rpc(db, 'send_message', {
    p_user: userId, p_room: roomId, p_text: result.text,
  });
  return { message };
});
