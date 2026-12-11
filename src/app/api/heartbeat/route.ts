import { route, rpc, requireFlag, requireUuid } from '@/lib/server/request';

export const POST = route(async ({ db, input, userId }) => {
  const typing = input.typing === undefined ? false : requireFlag(input.typing, 'typing');
  const roomId = input.roomId == null ? undefined : requireUuid(input.roomId, 'room-id');
  return rpc(db, 'heartbeat', { p_user: userId, p_typing: typing, ...(roomId && { p_room: roomId }) });
});
