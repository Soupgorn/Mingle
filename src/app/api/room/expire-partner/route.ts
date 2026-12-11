import { route, rpc, requireUuid } from '@/lib/server/request';

export const POST = route(async ({ db, input, userId }) => rpc(db, 'expire_partner', {
  p_user: userId, p_room: requireUuid(input.roomId, 'room-id'),
}));
