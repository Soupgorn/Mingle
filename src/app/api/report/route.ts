import { filterMessage } from '@/lib/filter';
import { hashUserId } from '@/lib/hmac';
import { checkDatabase, HttpError } from '@/lib/server/auth';
import { route, rpc, requireString, requireUuid } from '@/lib/server/request';

const reasons = new Set(['abusive', 'sexual', 'spam', 'underage', 'other']);

export const POST = route(async ({ db, input, userId }) => {
  const roomId = requireUuid(input.roomId, 'room-id');
  const reason = requireString(input.reason, 'reason');
  if (!reasons.has(reason)) throw new HttpError(422, 'invalid-reason');

  let detail: string | null = null;
  if (input.detail != null) {
    const text = requireString(input.detail, 'detail').trim();
    if (text) {
      const filtered = filterMessage(text);
      if (!filtered.ok) throw new HttpError(422, filtered.error);
      detail = filtered.text;
    }
  }

  const { data: own, error: ownError } = await db.from('room_members').select('slot').eq('room_id', roomId)
    .eq('user_id', userId).is('left_at', null).maybeSingle();
  checkDatabase(ownError);
  if (!own) throw new HttpError(403, 'not-member');

  const { data: peer, error: peerError } = await db.from('room_members').select('user_id').eq('room_id', roomId)
    .eq('slot', own.slot === 'a' ? 'b' : 'a').maybeSingle();
  checkDatabase(peerError);
  if (!peer) throw new HttpError(404, 'peer-not-found');
  if (!process.env.HMAC_SECRET) throw new HttpError(503, 'moderation-unconfigured');

  return rpc(db, 'report_peer', {
    p_user: userId, p_room: roomId, p_reason: reason, p_detail: detail,
    p_reporter_hash: hashUserId(userId), p_reported_hash: hashUserId(peer.user_id),
  });
});
