import { route, rpc } from '@/lib/server/request';

export const POST = route(async ({ db, userId }) => rpc(db, 'leave_queue', { p_user: userId }));
