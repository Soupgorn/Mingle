import { route, rpc } from '@/lib/server/request';

export const GET = route(async ({ db, userId }) =>
  rpc(db, 'group_state', { p_user: userId }));
