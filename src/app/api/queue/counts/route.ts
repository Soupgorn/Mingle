import { route, rpc } from '@/lib/server/request';

export const GET = route(async ({ db, userId }) => ({
  counts: await rpc(db, 'queue_counts', { p_user: userId }),
}));
