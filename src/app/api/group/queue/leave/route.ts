import { route, rpc } from '@/lib/server/request';

export const POST = route(async ({ db, userId }) =>
  rpc(db, 'group_state', { p_user: userId, p_cancel: true }));
