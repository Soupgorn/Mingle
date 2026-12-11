import { HttpError } from '@/lib/server/auth';
import { route, requireUuid, rpc } from '@/lib/server/request';

export const POST = route(async ({ db, input, userId }) => {
  const roomId = requireUuid(input.roomId, 'room-id');
  const cardId = requireUuid(input.cardId, 'card-id');
  try {
    const message = await rpc(db, 'send_group_icebreaker', {
      p_user: userId, p_room: roomId, p_card_id: cardId,
    });
    if (message?.error === 'card-already-sent') throw new HttpError(409, 'card-already-sent');
    return { message };
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    if (error.message.includes('not-member')) throw new HttpError(403, 'not-member');
    if (error.message.includes('peer-left')) throw new HttpError(409, 'peer-left');
    if (error.message.includes('invalid-card')) throw new HttpError(409, 'invalid-card');
    if (error.message.includes('rate-limited')) throw new HttpError(429, 'rate-limited');
    if (error.message.includes('card-already-sent')) throw new HttpError(409, 'card-already-sent');
    throw error;
  }
});
