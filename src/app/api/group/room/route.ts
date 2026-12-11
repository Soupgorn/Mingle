import { filterMessage } from '@/lib/filter';
import { hashUserId } from '@/lib/hmac';
import { checkDatabase, HttpError } from '@/lib/server/auth';
import { requireString, requireUuid, route, rpc } from '@/lib/server/request';

const actions = new Set(['send', 'leave', 'block', 'report', 'heartbeat']);
const reasons = new Set(['abusive', 'sexual', 'spam', 'underage', 'other']);

export const GET = route(async ({ db, request, userId }) => {
  const params = new URL(request.url).searchParams;
  const roomId = requireUuid(params.get('roomId'), 'room-id');
  const after = params.get('after') ?? '0';
  if (!/^\d{1,19}$/.test(after) || BigInt(after) > BigInt('9223372036854775807')) {
    throw new HttpError(422, 'invalid-after');
  }
  return rpc(db, 'group_room_action', { p_user: userId, p_room: roomId, p_action: 'read', p_after: after });
});

export const POST = route(async ({ db, input, userId }) => {
  const roomId = requireUuid(input.roomId, 'room-id');
  const action = requireString(input.action, 'action');
  if (!actions.has(action)) throw new HttpError(422, 'invalid-action');
  const args: Record<string, unknown> = { p_user: userId, p_room: roomId, p_action: action };

  if (action === 'send') {
    const filtered = filterMessage(requireString(input.text, 'text'));
    if (!filtered.ok) throw new HttpError(422, filtered.error);
    args.p_text = filtered.text;
  }
  if (action === 'block' || action === 'report') {
    args.p_target = requireUuid(input.targetId, 'target-id');
  }
  if (action === 'report') {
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
    const { data: own, error: ownError } = await db.from('group_members')
      .select('id').eq('room_id', roomId).eq('user_id', userId).is('left_at', null).maybeSingle();
    checkDatabase(ownError);
    if (!own) throw new HttpError(403, 'not-member');

    const { data: peer, error: peerError } = await db.from('group_members')
      .select('user_id').eq('room_id', roomId).eq('id', args.p_target).neq('user_id', userId).maybeSingle();
    checkDatabase(peerError);
    if (!peer) throw new HttpError(403, 'not-member');
    if (!process.env.HMAC_SECRET) throw new HttpError(503, 'moderation-unconfigured');
    Object.assign(args, {
      p_reason: reason, p_detail: detail, p_reporter_hash: hashUserId(userId),
      p_reported_hash: hashUserId(peer.user_id),
    });
  }
  const result = await rpc(db, 'group_room_action', args);
  if (result?.status === 'left' || result?.status === 'ended') throw new HttpError(409, 'peer-left');
  return result;
});
