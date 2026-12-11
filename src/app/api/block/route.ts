import { route, rpc, requireUuid } from '@/lib/server/request';

export const POST = route(async ({ db, input, userId }) => rpc(db, 'block_peer', {
  p_user: userId, p_room: requireUuid(input.roomId, 'room-id'),
}));
