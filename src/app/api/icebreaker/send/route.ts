import { filterMessage } from '@/lib/filter';
import { HttpError } from '@/lib/server/auth';
import { activeRoom } from '@/lib/server/icebreaker/room';
import { route, rpc, requireUuid } from '@/lib/server/request';

export const POST = route(async ({ db, input, userId }) => {
  const roomId = requireUuid(input.roomId, 'room-id');
  const cardId = requireUuid(input.cardId, 'card-id');
  const room = await activeRoom(db, roomId, userId);
  const card = room.icebreaker?.find(item => item.id === cardId && item.source !== 'more');
  if (!card) throw new HttpError(409, 'invalid-card');

  const filtered = filterMessage(card.text);
  if (!filtered.ok || filtered.text !== card.text) throw new HttpError(422, 'invalid-card');
  const message = await rpc(db, 'send_icebreaker', {
    p_user: userId, p_room: roomId, p_card_id: cardId, p_text: filtered.text,
  });
  return { message };
});
