import { checkDatabase, HttpError } from '@/lib/server/auth';
import { card, mockDeck } from '@/lib/server/icebreaker/deck';
import type { Card } from '@/lib/server/icebreaker/deck';
import { generateTopics } from '@/lib/server/icebreaker/openrouter';
import { prepareContextMessages } from '@/lib/server/icebreaker/context';
import { route, requireString, requireUuid, rpc } from '@/lib/server/request';

async function openGroupDeck(
  db: Parameters<typeof rpc>[0], userId: string, roomId: string, refresh: boolean,
) {
  let reservation: any;
  try {
    reservation = await rpc(db, 'reserve_group_icebreaker', {
      p_user: userId, p_room: roomId, p_refresh: refresh,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('not-member')) throw new HttpError(403, 'not-member');
    if (error instanceof Error && error.message.includes('peer-left')) throw new HttpError(409, 'peer-left');
    throw error;
  }
  if (reservation?.error === 'group-icebreaker-cooldown') {
    throw new HttpError(429, 'icebreaker-cooldown', { retryAfter: reservation.retryAfter ?? 30 });
  }

  if (!reservation.shouldGenerate) {
    return {
      cards: Array.isArray(reservation.cards) ? reservation.cards : [],
      generatedAt: reservation.generatedAt ?? null,
      pending: Boolean(reservation.pending),
      ...(reservation.pending ? { retryAfter: reservation.retryAfter ?? 3 } : {}),
    };
  }

  const location = requireString(reservation.location, 'location');
  const history: string[] = Array.isArray(reservation.history)
    ? reservation.history.filter((value: unknown): value is string => typeof value === 'string')
    : [];
  let cards: Card[] | null = null;
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) console.warn('[icebreaker-ai] missing-api-key');
  if (apiKey) {
    const { data: members, error: memberError } = await db.from('group_members').select('id,user_id,alias')
      .eq('room_id', roomId).order('id', { ascending: true });
    checkDatabase(memberError);
    const memberById = new Map((members ?? []).map(member => [member.id, member]));
    const { data: recentMessages, error: messageError } = await db.from('group_messages').select('member_id,text,kind')
      .eq('room_id', roomId).eq('kind', 'text').order('id', { ascending: false }).limit(20);
    if (messageError) console.warn('[icebreaker-ai] context-message-query-failed');
    const messages = !messageError && Array.isArray(recentMessages)
      ? prepareContextMessages(recentMessages.slice().reverse(), row => {
        const member = memberById.get(row.member_id ?? '');
        if (!member) return undefined;
        if (member.user_id === userId) return 'You';
        const index = members?.filter(item => item.user_id !== userId).findIndex(item => item.id === member.id) ?? -1;
        return index >= 0 ? String.fromCharCode(65 + index) : undefined;
      }, (members ?? []).map(member => member.alias))
      : [];
    const generated = await generateTopics(apiKey, {
      scene: location,
      messages,
      interests: [],
    }, history, (members ?? []).map(member => member.alias));
    const topics = generated.topics;
    if (generated.source === 'model') {
      const aiCards = topics.map(topic => card(topic.text, 'ai'));
      const aiTexts = new Set(aiCards.map(item => item.text));
      const mockCards = mockDeck(location, [...history, ...aiTexts], Math.max(0, 4 - aiCards.length));
      cards = [...aiCards, ...mockCards];
    } else {
      const fallback = topics.map(topic => card(topic.text, 'mock'));
      const remaining = mockDeck(location, [...history, ...fallback.map(item => item.text)], 4 - fallback.length);
      cards = [...fallback, ...remaining];
    }
  }
  cards ??= mockDeck(location, history, 4);

  const saved = await rpc(db, 'set_group_icebreaker', {
    p_user: userId, p_room: roomId, p_reserved_at: reservation.reservedAt, p_cards: cards,
  });
  if (!Array.isArray(saved?.cards) || saved.cards.length === 0) throw new HttpError(409, 'icebreaker-changed');
  return { cards: saved.cards, generatedAt: saved.generatedAt ?? null, pending: false };
}

export const GET = route(async ({ db, request, userId }) => {
  const roomId = requireUuid(new URL(request.url).searchParams.get('roomId'), 'room-id');
  return openGroupDeck(db, userId, roomId, false);
});

export const POST = route(async ({ db, input, userId }) => {
  const roomId = requireUuid(input.roomId, 'room-id');
  if (input.action !== 'refresh') throw new HttpError(422, 'invalid-action');
  return openGroupDeck(db, userId, roomId, true);
});
