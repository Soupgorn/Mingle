import { HttpError } from '@/lib/server/auth';
import { route, requireUuid, rpc } from '@/lib/server/request';

export const GET = route(async ({ db, request, userId }) => {
  const roomId = requireUuid(new URL(request.url).searchParams.get('roomId'), 'room-id');
  try {
    return await rpc(db, 'group_daily_quest_progress_for', { p_user: userId, p_room: roomId });
  } catch (error) {
    if (error instanceof Error && error.message.includes('not-member')) throw new HttpError(403, 'not-member');
    throw error;
  }
});

export const POST = route(async ({ db, input, userId }) => {
  const roomId = requireUuid(input.roomId, 'room-id');
  try {
    const claim = await rpc(db, 'claim_group_daily_quest', { p_user: userId, p_room: roomId });
    return { claim };
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    if (error.message.includes('quest-not-ready')) throw new HttpError(409, 'quest-not-ready');
    if (error.message.includes('quest-already-claimed')) throw new HttpError(409, 'quest-already-claimed');
    if (error.message.includes('not-member')) throw new HttpError(403, 'not-member');
    throw error;
  }
});
