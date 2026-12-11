import { checkDatabase } from '@/lib/server/auth';
import { route, requireUuid } from '@/lib/server/request';

export const POST = route(async ({ db, input, userId }) => {
  const tabId = requireUuid(input.tabId, 'tab-id');
  const { error } = await db.from('sessions').upsert({
    user_id: userId, tab_id: tabId, updated_at: new Date().toISOString(),
  });
  checkDatabase(error);
  return { ok: true };
}, { checkTab: false });
